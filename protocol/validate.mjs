import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const schema = JSON.parse(readFileSync(new URL('./schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv({ allErrors: true });
const checkPackage = ajv.compile(schema);
const checkManifest = ajv.compile({ $ref: "#/definitions/manifest", definitions: schema.definitions });

function structureErrors(validate, value) {
  if (validate(value)) return [];
  return validate.errors.map(({ instancePath, message, params }) => {
    const name = params.missingProperty ?? params.additionalProperty ?? params.propertyName;
    return `${instancePath || '/'}: ${message}${name ? ' (' + name + ')' : ''}`;
  });
}

export function validateManifest(manifest) {
  const issues = structureErrors(checkManifest, manifest);
  if (issues.length) return issues;
  if (manifest.years[0] > manifest.years[1]) issues.push('manifest.years: inverted interval');
  const paths = Object.values(manifest.collections);
  if (new Set(paths).size !== paths.length) issues.push('manifest.collections: duplicate paths');
  return issues;
}

export function validateStructure(cityPackage) {
  return structureErrors(checkPackage, cityPackage);
}

function indexRecords(records, name, issues) {
  const byId = new Map();
  for (const record of records) {
    if (byId.has(record.id)) issues.push(`${name}: duplicate ID ${record.id}`);
    byId.set(record.id, record);
  }
  return byId;
}

function checkReferences(ids, index, context, issues) {
  for (const id of ids) {
    if (!index.has(id)) issues.push(`${context}: unknown reference ${id}`);
  }
}

function isValidDate(data) {
  const day = new Date(data + 'T00:00:00Z');
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === data;
}

function checkRevisions(cityPackage, indices, issues) {
  const roots = new Map();
  const successorsById = new Map();
  for (const r of cityPackage.revisions) {
    const location = `revision ${r.id}`;
    checkReferences([r.claim], indices.claims, location, issues);
    checkReferences(r.evidence, indices.evidence, location, issues);
    for (const id of Object.keys(r.roles ?? {})) {
      if (!r.evidence.includes(id)) issues.push(`${location}: role for ${id} requires a citation in the revision evidence`);
    }
    if (!isValidDate(r.date)) issues.push(`${location}: invalid civil date ${r.date}`);
    if (r.state === "superseded") {
      checkReferences([r.replacedBy], indices.claims, location, issues);
      if (r.replacedBy === r.claim) issues.push(`${location}: claim replaces itself`);
    }
    if (r.previous === null) {
      if (roots.has(r.claim)) issues.push(`${location}: second root for ${r.claim}`);
      roots.set(r.claim, r);
      continue;
    }
    const previous = indices.revisions.get(r.previous);
    if (!previous || previous.claim !== r.claim) {
      issues.push(`${location}: previous ${r.previous} missing or belongs to another claim`);
      continue;
    }
    if (previous.date > r.date) issues.push(`${location}: date precedes previous revision`);
    if (successorsById.has(previous.id)) issues.push(`${location}: history branches after ${previous.id}`);
    successorsById.set(previous.id, r);
  }
  const visited = new Set();
  const replacements = new Map();
  const publishable = new Set();
  for (const before of roots.values()) {
    let revision = before;
    let accepted = false;
    while (revision && !visited.has(revision.id)) {
      visited.add(revision.id);
      // A challenge preserves a previously accepted interpretation.
      // A proposal or rejection withdraws that acceptance.
      if (revision.state !== "contested") accepted = revision.state === "accepted";
      if (accepted) publishable.add(revision.id);
      const next = successorsById.get(revision.id);
      if (!next && revision.state === "superseded") {
        replacements.set(revision.claim, revision.replacedBy);
      }
      revision = next;
    }
  }
  for (const r of cityPackage.revisions) {
    if (!visited.has(r.id)) issues.push(`revision ${r.id}: cyclic chain or chain disconnected from root`);
  }
  const completed = new Set();
  for (const id of replacements.keys()) {
    const path = new Set();
    let current = id;
    while (replacements.has(current) && !completed.has(current)) {
      if (path.has(current)) {
        issues.push(`claim ${current}: replacement cycle`);
        break;
      }
      path.add(current);
      current = replacements.get(current);
    }
    for (const visited of path) completed.add(visited);
  }
  return { successorsById, publishable };
}

function activeBasis(base, object, context, indices, history, publication, issues) {
  const revision = indices.revisions.get(base.revision);
  if (!revision) {
    issues.push(`${context}: unknown revision ${base.revision}`);
    return;
  }
  if (history.successorsById.has(revision.id)) issues.push(`${context}: outdated revision ${revision.id}`);
  if (["rejected", "superseded"].includes(revision.state) || (publication && !history.publishable.has(revision.id))) {
    const reason = publication && revision.state === "contested" ? ' without a current acceptance' : '';
    issues.push(`${context}: revision ${revision.id} in state ${revision.state}${reason}`);
  }
  const claim = indices.claims.get(revision.claim);
  if (claim && claim.subject !== object.id && !object.aliases?.includes(claim.subject)) {
    issues.push(`${context}: claim ${claim.id} applies to ${claim.subject}, expected ${object.id}`);
  }
  return claim;
}

function orientation([ax, ay], [bx, by], [cx, cy]) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(a, b, p) {
  return orientation(a, b, p) === 0 && p.every((v, i) => v >= Math.min(a[i], b[i]) && v <= Math.max(a[i], b[i]));
}

function intersect(a, b, c, d) {
  if (onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b)) return true;
  return Math.sign(orientation(a, b, c)) * Math.sign(orientation(a, b, d)) < 0
    && Math.sign(orientation(c, d, a)) * Math.sign(orientation(c, d, b)) < 0;
}

function validateGeometry(geometry, location, issues) {
  if (geometry.type === "point") return;
  if (geometry.type === "line") {
    if (geometry.points.some((p, i, points) => i > 0 && isDeepStrictEqual(p, points[i - 1]))) {
      issues.push(`${location}: zero-length segment`);
    }
    return;
  }
  const ring = geometry.ring;
  const vertices = isDeepStrictEqual(ring[0], ring.at(-1)) ? ring.slice(0, -1) : ring;
  if (vertices.length < 3 || new Set(vertices.map((p) => p.join(','))).size !== vertices.length) {
    issues.push(`${location}: expected at least three distinct vertices without repetitions`);
    return;
  }
  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a = vertices[i], b = vertices[(i + 1) % n], c = vertices[(i + 2) % n];
    if (onSegment(a, b, c) || onSegment(b, c, a)) {
      issues.push(`${location}: adjacent edges overlap`);
      return;
    }
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (intersect(a, b, vertices[j], vertices[(j + 1) % n])) {
        issues.push(`${location}: self-intersecting ring`);
        return;
      }
    }
  }
}

function validateTimeline(phases, context, issues) {
  const physical = phases.filter((f) => f.type !== "event").sort((x, y) => (x.year ?? x.from) - (y.year ?? y.from));
  let present = false;
  let end = -Infinity;
  for (const f of physical) {
    const start = f.year ?? f.from;
    const adds = f.type === "appearance" || f.type === "construction";
    if (start <= end) issues.push(`${context}/${f.id}: overlapping physical phases`);
    if (present === adds) {
      const reason = present ? 'object already present' : 'missing prior physical presence';
      issues.push(`${context}/${f.id}: ${reason}`);
    }
    present = adds;
    end = f.year ?? f.to;
  }
}

function supportsGeometry(g, a, illustrative) {
  if (isDeepStrictEqual(g, a.value)) return true;
  if (!illustrative) return false;
  if (Object.hasOwn(g, a.property) && isDeepStrictEqual(g[a.property], a.value)) return true;
  if (!a.value || typeof a.value !== 'object' || Array.isArray(a.value)) return false;
  const property = Object.keys(a.value);
  return property.length > 0 && property.every((k) => Object.hasOwn(g, k) && isDeepStrictEqual(g[k], a.value[k]));
}

// A claim must support the phase semantics as well as its date.
const temporalProperties = {
  event: ["event", "attestation", "work-start"],
  appearance: ["presence", "presence-start"],
  construction: ["constructionPeriod"],
  demolition: ["demolition"],
  disappearance: ["presence-end"],
};

function validateConfiguration({ geometry, bases }, location, object, indices, history, publication, issues) {
  validateGeometry(geometry, location, issues);
  for (const [field, base] of Object.entries(bases)) {
    if (!base.revision) continue;
    const context = `${location}/bases/${field}`;
    const a = activeBasis(base, object, context, indices, history, publication, issues);
    if (!a) continue;
    const consistent = field === "geometry"
      ? supportsGeometry(geometry, a, base.illustrative)
      : a.property === field && isDeepStrictEqual(a.value, geometry[field]);
    if (!consistent) issues.push(`${context}: geometry inconsistent with the property or value of claim ${a.id}`);
  }
}

function validateUncertainty(a, issues) {
  if (!a.uncertainty) return;
  const values = Array.isArray(a.value) && a.value.length === 2
    ? { from: a.value[0], to: a.value[1] } : { year: a.value };
  for (const [name, [min, max]] of Object.entries(a.uncertainty)) {
    const value = values[name];
    if (!Number.isSafeInteger(value) || value === 0 || min > value || value > max) {
      issues.push(`claim ${a.id}: uncertainty bounds for ${name} must contain the selected year`);
    }
  }
}

export function validatePackage(cityPackage, { publication = false } = {}) {
  const issues = validateStructure(cityPackage);
  if (issues.length) return issues;
  issues.push(...validateManifest(cityPackage.manifest));
  const indices = {};
  for (const type of ["sources", "evidence", "claims", "revisions", "scenes"]) {
    indices[type] = indexRecords(cityPackage[type], type, issues);
  }
  for (const e of cityPackage.evidence) {
    const sources = e.witness ? [e.source, e.witness] : [e.source];
    checkReferences(sources, indices.sources, `evidence ${e.id}`, issues);
  }
  for (const a of cityPackage.claims) {
    validateUncertainty(a, issues);
    checkReferences([...a.evidence, ...a.opposing], indices.evidence, `claim ${a.id}`, issues);
    if (a.opposing.some((id) => a.evidence.includes(id))) {
      issues.push(`claim ${a.id}: same evidence listed as supporting and opposing`);
    }
  }
  const history = checkRevisions(cityPackage, indices, issues);
  const objects = cityPackage.scenes.flatMap((s) => s.objects);
  const byName = indexRecords(objects, "objects", issues);
  for (const o of objects) {
    for (const aliases of o.aliases ?? []) {
      if (byName.has(aliases)) issues.push(`object ${o.id}: alias ${aliases} already used by ${byName.get(aliases).id}`);
      byName.set(aliases, o);
    }
  }
  const [start, end] = cityPackage.manifest.years;
  for (const scene of cityPackage.scenes) {
    for (const object of scene.objects) {
      const location = `${scene.id}/${object.id}`;
      for (const note of object.historicalNotes ?? []) {
        activeBasis(note, object, location + "/historicalNotes", indices, history, publication, issues);
      }
      validateConfiguration(object, location, object, indices, history, publication, issues);
      const configurations = [...(object.configurations ?? [])].sort((a, b) => a.year - b.year);
      indexRecords(configurations, location + "/configurations", issues);
      for (const [i, configuration] of configurations.entries()) {
        const context = `${location}/configurations/${configuration.id}`;
        if (configuration.year < start || configuration.year > end || configuration.year === configurations[i - 1]?.year) {
          issues.push(`${context}: duplicate year or year outside the manifest range`);
        }
        const a = activeBasis(configuration.base, object, context, indices, history, publication, issues);
        if (a && (a.property !== "transformation" || a.value !== configuration.year)) {
          issues.push(`${context}: expected a transformation for the same year`);
        }
        validateConfiguration(configuration, context, object, indices, history, publication, issues);
      }
      indexRecords(object.phases, location, issues);
      validateTimeline(object.phases, location, issues);
      for (const f of object.phases) {
        const context = `${location}/${f.id}`;
        if (f.staging) {
          const current = configurations.filter(s => s.year <= f.from).at(-1) ?? object;
          const during = configurations.filter(s => s.year > f.from && s.year < f.to);
          if ([current, ...during].some(s => s.geometry.type !== 'volume')) {
            issues.push(`${context}: staging requires construction of a volume`);
          }
        }
        const first = f.year ?? f.from, last = f.year ?? f.to;
        if (first < start || last > end) issues.push(`${context}: year outside the manifest range`);
        if (f.from !== undefined && f.to <= f.from) issues.push(`${context}: expected an interval with from < to`);
        const a = activeBasis(f.base, object, context, indices, history, publication, issues);
        if (a && !temporalProperties[f.type].includes(a.property)) {
          issues.push(`${context}: for ${f.type} expected a claim property of ${temporalProperties[f.type].join(' or ')}, found ${a.property}`);
        }
        if (a && !isDeepStrictEqual(a.value, f.year ?? [f.from, f.to])) {
          issues.push(`${context}: date inconsistent with the value of claim ${a.id}`);
        }
      }
    }
  }
  return issues;
}
