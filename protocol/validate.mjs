import { attributeBases, components } from './attributes.mjs';
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { validatePart } from './shapes/index.mjs';
import { isReferencePart, validateReferencePart, osmRings } from './references.mjs';

const schema = JSON.parse(readFileSync(new URL('./schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv({ allErrors: true });
const checkPackage = ajv.compile(schema);
const checkManifest = ajv.compile({ $ref: "#/definitions/manifest", definitions: schema.definitions });

function structureErrors(validate, value) {
  if (validate(value)) return [];
  // An "if/then" rule also reports the failed "then" branch; the specific error is listed with it.
  return validate.errors.filter(({ keyword }) => keyword !== 'if').map(({ instancePath, message, params }) => {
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

// A basis cites a revision whose claim is about the object (its ID or an alias) or, in 2.1, the
// place that groups it. An illustrative 2.1 basis may borrow another known subject's claim.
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
  if (claim && !claimSubjects(object).includes(claim.subject)) {
    if (!base.illustrative) {
      issues.push(`${context}: claim ${claim.id} applies to ${claim.subject}, expected ${[object.id, object.place].filter(Boolean).join(' or ')}`);
    } else if (indices.subjects && !indices.subjects.has(claim.subject)) {
      issues.push(`${context}: claim ${claim.id} applies to ${claim.subject}, which is not an object, place or city of this package`);
    }
  }
  return claim;
}

/** Subjects a claim may name to support a record of this object (or of a place, for scene events). */
export function claimSubjects(object) {
  return [object.id, ...(object.aliases ?? []), ...(object.place ? [object.place] : [])];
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
  if (geometry.type === "composite") {
    for (const [i, part] of geometry.parts.entries()) {
      const problems = isReferencePart(part) ? validateReferencePart(part) : validatePart(part);
      for (const problem of problems) issues.push(`${location}/geometry/parts/${i}: ${problem}`);
    }
    return;
  }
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
export const temporalProperties = {
  event: ["event", "attestation", "work-start", "incomplete"],
  openConstruction: ["work-start", "incomplete"],
  attestation: ["attestation"],
  appearance: ["presence", "presence-start"],
  construction: ["constructionPeriod"],
  demolition: ["demolition"],
  disappearance: ["presence-end"],
  fade: ["presence", "presence-start", "presence-end", "transformation"],
};

/** Why a claim does not date a phase strictly: "property", "value" or null when it does. */
export function phaseMismatch(phase, claim) {
  if (!temporalProperties[phase.type].includes(claim.property)) return "property";
  if (!isDeepStrictEqual(claim.value, phase.year ?? [phase.from, phase.to])) return "value";
  return null;
}

/** Why a claim does not date a scene event strictly: the year must be the value or an interval endpoint. */
export function eventMismatch(event, claim) {
  const value = claim.value;
  if (value === event.year) return null;
  if (Array.isArray(value) && value.length === 2 && value.includes(event.year)) return null;
  return "value";
}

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

// Fields each 2.0 record may carry. Anything else is a 2.1 feature and needs protocol "2.1".
const FIELDS_20 = {
  manifest: ["protocol", "id", "name", "origin", "years", "collections"],
  source: ["id", "title", "author", "reference", "version", "reuse"],
  evidence: ["id", "source", "locator", "witness", "observation", "limits"],
  claim: ["id", "subject", "property", "value", "precision", "evidence", "opposing", "rationale", "uncertainty"],
  revision: ["id", "claim", "previous", "roles", "state", "author", "date", "rationale", "evidence", "replacedBy"],
  scene: ["id", "name", "objects"],
  object: ["id", "aliases", "name", "geometry", "bases", "phases", "configurations", "historicalNotes"],
  phase: ["id", "type", "year", "from", "to", "staging", "base"],
};

function features21(p) {
  const found = [];
  const extra = (record, kind, where) => {
    for (const key of Object.keys(record)) if (!FIELDS_20[kind].includes(key)) found.push(`${where}: ${key}`);
  };
  extra(p.manifest, "manifest", "manifest");
  if (p.manifest.collections.population) found.push("manifest: collections.population");
  if (p.population?.length) found.push("population");
  for (const r of p.sources) extra(r, "source", `source ${r.id}`);
  for (const r of p.evidence) extra(r, "evidence", `evidence ${r.id}`);
  for (const r of p.claims) extra(r, "claim", `claim ${r.id}`);
  for (const r of p.revisions) extra(r, "revision", `revision ${r.id}`);
  for (const scene of p.scenes) {
    extra(scene, "scene", `scene ${scene.id}`);
    for (const o of scene.objects) {
      extra(o, "object", `${scene.id}/${o.id}`);
      if (!o.phases.length) found.push(`${scene.id}/${o.id}: object without phases`);
      if (o.geometry.type === "composite") found.push(`${scene.id}/${o.id}: composite geometry`);
      for (const f of o.phases) {
        extra(f, "phase", `${scene.id}/${o.id}/${f.id}`);
        if (f.type === "fade") found.push(`${scene.id}/${o.id}/${f.id}: fade`);
        if (f.base.illustrative) found.push(`${scene.id}/${o.id}/${f.id}: illustrative phase basis`);
      }
      for (const c of o.configurations ?? []) if (c.base.illustrative) found.push(`${scene.id}/${o.id}/${c.id}: illustrative basis`);
    }
  }
  return found;
}

// Physical presence over time for 2.1 objects. Phases may touch (one ends in the year the next
// starts); when they share a year, the later declaration wins, as in the atlas engine.
function validateTimeline21(object, context, issues) {
  const physical = object.phases.map((f, i) => ({ f, i })).filter(({ f }) => f.type !== "event")
    .sort((x, y) => (x.f.year ?? x.f.from) - (y.f.year ?? y.f.from) || x.i - y.i);
  let presence = object.initialPresence ?? 0;
  let end = -Infinity;
  for (const { f } of physical) {
    const start = f.year ?? f.from;
    if (start < end) issues.push(`${context}/${f.id}: overlaps the previous physical phase (starts ${start}, previous ends ${end})`);
    const removes = f.type === "demolition" || f.type === "disappearance" || (f.type === "fade" && f.direction === "disappear");
    const adds = ["appearance", "attestation"].includes(f.type) || (f.type === "fade" && f.direction === "appear");
    if (removes && presence === 0) issues.push(`${context}/${f.id}: ${f.type} of an object that is not present; add an earlier phase or initialPresence`);
    if (adds && presence === 1) issues.push(`${context}/${f.id}: ${f.type} of an object that is already present`);
    if (f.type === "construction") {
      const from = f.startValue ?? 0, to = f.endValue ?? 1;
      if (to < from) issues.push(`${context}/${f.id}: construction progress decreases (startValue ${from} > endValue ${to})`);
      presence = to;
    } else if (f.type === 'openConstruction') {
      if (presence === 1) issues.push(context + ': open construction on an already complete object');
      presence = 0.5; // Only a sentinel for validating the next transition.
    } else presence = removes ? 0 : adds ? 1 : presence;
    end = f.year ?? f.to;
  }
}

function checkSpan(span, where, issues, strict = true) {
  if (strict ? span.to <= span.from : span.to < span.from) issues.push(`${where}: expected from ${strict ? '<' : '<='} to`);
}

function validateScene21(scene, p, indices, history, publication, issues) {
  const [start, end] = p.manifest.years;
  const where = `scene ${scene.id}`;
  const inRange = (year) => year >= start && year <= end;
  const objects = new Map(scene.objects.map((o) => [o.id, o]));
  const places = new Map((scene.places ?? []).map((l) => [l.id, l]));
  if (scene.initialYear !== undefined && !inRange(scene.initialYear)) issues.push(`${where}: initialYear ${scene.initialYear} outside the manifest years`);
  const timeline = scene.timeline;
  if (timeline?.window) {
    checkSpan(timeline.window, `${where}/timeline/window`, issues);
    if (!inRange(timeline.window.from) || !inRange(timeline.window.to)) issues.push(`${where}/timeline/window: outside the manifest years ${start}..${end}`);
  }
  for (const [i, segment] of (timeline?.axis ?? []).entries()) {
    const at = `${where}/timeline/axis/${i}`;
    checkSpan(segment, at, issues);
    if (i > 0 && segment.from !== timeline.axis[i - 1].to) issues.push(`${at}: must start where the previous segment ends (${timeline.axis[i - 1].to})`);
    if (!inRange(segment.from) || !inRange(segment.to)) issues.push(`${at}: outside the manifest years ${start}..${end}`);
  }
  for (const [i, span] of (timeline?.unmodelled ?? []).entries()) checkSpan(span, `${where}/timeline/unmodelled/${i}`, issues, false);
  for (const [i, span] of (timeline?.planned ?? []).entries()) checkSpan(span, `${where}/timeline/planned/${i}`, issues);
  const names = scene.marker?.names ?? [];
  for (const [i, name] of names.entries()) {
    if (i > 0 && name.until <= names[i - 1].until) issues.push(`${where}/marker/names/${i}: until must increase`);
    if (name.place && !places.has(name.place)) issues.push(`${where}/marker/names/${i}: unknown place ${name.place}`);
  }
  if (scene.objects.some((o) => o.appearance?.cutaway) && !scene.cutaway) {
    issues.push(`${where}: objects declare appearance.cutaway but the scene has no cutaway`);
  }
  if ((scene.places || scene.events) && !scene.places?.length && scene.events?.length) issues.push(`${where}: events need places`);
  for (const l of scene.places ?? []) {
    const at = `${where}/places/${l.id}`;
    if (l.viewBearing != null && !['2.3','2.4'].includes(p.manifest.protocol)) issues.push(at + ': viewBearing requires protocol "2.3"');
    checkReferences(l.claims, indices.claims, at, issues);
    for (const id of l.objects) {
      const o = objects.get(id);
      if (!o) issues.push(`${at}: unknown object ${id} in this scene`);
      else if (o.place !== l.id) issues.push(`${at}: lists ${id}, whose place is ${o.place ?? 'not set'}`);
    }
    if (l.visibleFrom !== undefined && l.visibleUntil !== undefined && l.visibleUntil < l.visibleFrom) issues.push(`${at}: visibleUntil precedes visibleFrom`);
  }
  for (const o of scene.objects) {
    if (o.place !== undefined && !places.has(o.place)) issues.push(`${where}/${o.id}: unknown place ${o.place}; declare it in the scene places`);
    if (scene.places?.length && o.place === undefined) issues.push(`${where}/${o.id}: set place to one of the scene places`);
  }
  indexRecords(scene.events ?? [], `${where}/events`, issues);
  for (const e of scene.events ?? []) {
    const at = `${where}/events/${e.id}`;
    if (!places.has(e.place)) issues.push(`${at}: unknown place ${e.place}`);
    if (!inRange(e.year)) issues.push(`${at}: year ${e.year} outside the manifest years`);
    // A claim about the place or about one of its objects supports the place's event.
    const subject = { id: e.place, aliases: scene.objects.filter((o) => o.place === e.place).map((o) => o.id) };
    const claim = activeBasis(e.base, subject, at, indices, history, publication, issues);
    if (claim && !e.base.illustrative && eventMismatch(e, claim)) {
      issues.push(`${at}: year ${e.year} inconsistent with the value of claim ${claim.id}; match it or explain the choice in base.illustrative`);
    }
  }
}

function validateObject21(scene, object, location, indices, history, publication, issues) {
  const parts = object.geometry.type === "composite" ? object.geometry.parts : [];
  const material = object.appearance?.material;
  const layerParts = { land_use: "landUse", mapSheet: "mapSheet" };
  for (const part of parts) {
    const expected = layerParts[part.shape];
    if (expected && material !== expected) issues.push(`${location}: a ${part.shape} part requires appearance.material "${expected}"`);
  }
  if ((material === "landUse" || material === "mapSheet") && parts.some((part) => !layerParts[part.shape])) {
    issues.push(`${location}: appearance.material "${material}" accepts only ${material === "landUse" ? "land_use" : "mapSheet"} parts`);
  }
  if (object.staging && !object.phases.some((f) => f.type === "construction")) issues.push(`${location}: staging requires a construction phase`);
  const effect = object.effect;
  if (effect) {
    if (parts.length !== 1 || parts[0].shape !== "ribbon") issues.push(`${location}/effect: channelShift requires geometry with exactly one ribbon part (the former channel)`);
    if (effect.newWidths && effect.newWidths.length !== effect.newLine.length) issues.push(`${location}/effect: newWidths needs one [left, right] pair per newLine point`);
    if (!object.phases.some((f) => f.type === "demolition" || f.type === "disappearance")) issues.push(`${location}/effect: channelShift runs when the object is removed; add a demolition or disappearance phase`);
    for (const [i, caption] of (effect.captions ?? []).entries()) {
      if (i > 0 && caption.from < effect.captions[i - 1].from) issues.push(`${location}/effect/captions/${i}: from must not decrease`);
      activeBasis(caption.base, object, `${location}/effect/captions/${i}`, indices, history, publication, issues);
    }
  }
}

function validateExtensions(o, manifest, where, indices, history, publication, issues) {
  const parts = [o, ...o.configurations ?? []].flatMap(f => f.geometry.parts ?? []);
  if (o.baseReplacements) {
    if (manifest.protocol !== '2.4') issues.push(where + ': baseReplacements requires protocol "2.4"');
    if (!manifest.context?.urban && !manifest.context?.urbanFabric) issues.push(where + ': baseReplacements requires an urban context or urbanFabric');
    if (![o, ...o.configurations ?? []].some(f => ['volume','composite'].includes(f.geometry.type))) {
      issues.push(where + ': baseReplacements requires a volume or composite configuration');
    }
    for (const [i, rule] of o.baseReplacements.entries()) {
      const field = where + '/baseReplacements/' + i;
      if (rule.from > rule.until) issues.push(field + ': inverted interval');
      if (rule.ring) validateGeometry({type:'volume', ring:rule.ring},field,issues);
    }
  }
  const extended = o.phases.some(f => f.testimony) || o.attributes?.some(a => a.observedYear != null || a.persistence);
  if (extended && !['2.3','2.4'].includes(manifest.protocol)) issues.push(where + ': requires protocol "2.3" in the manifest');
  const modern = extended || o.attributes || o.survey || o.maskBase != null ||
    o.phases.some(f => f.alternatives || ['openConstruction', 'attestation'].includes(f.type)) ||
    parts.some(p => ['component', 'profile', 'arcade', 'mesh'].includes(p.shape));
  if (!modern) return;
  if (!['2.2','2.3','2.4'].includes(manifest.protocol)) issues.push(where + ': requires protocol "2.2" in the manifest');
  const names = new Set();
  for (const {part, field} of components(parts)) {
    if (part.name) names.add(part.name);
    if ((part.from != null || part.until != null) && !part.basis) issues.push(where + '/' + field + ': explain component dates in basis');
  }
  for (const [field, base] of attributeBases(o)) {
    if (base.revision) activeBasis(base, o, where + '/' + field, indices, history, publication, issues);
  }
  for (const attr of o.attributes ?? []) {
    if (!attr.basis.illustrative && attr.value !== undefined) {
      const claim = indices.claims.get(indices.revisions.get(attr.basis.revision)?.claim);
      if (claim?.property === attr.property && !isDeepStrictEqual(claim.value,attr.value))
        issues.push(where + ': attribute value differs from claim ' + claim.id + ', explain with illustrative');
    }
    if (attr.validFrom > attr.validUntil) issues.push(where + ': inverted attribute validity');
    if (attr.part && !names.has(attr.part)) issues.push(where + ': unknown component ' + attr.part);
  }
  for (const f of o.phases.filter(f => f.testimony)) {
    const at = where + '/' + f.id;
    const claim = indices.claims.get(indices.revisions.get(f.base.revision)?.claim);
    if (f.type !== 'event' || f.base.illustrative || claim?.category === 'graphicExample' ||
        claim?.precision !== 'documented' || (f.precision && f.precision !== 'documented'))
      issues.push(at + ': testimony needs a documented, non-illustrative event');
    if (f.testimony.part) {
      const form = (o.configurations ?? []).filter(c => c.year <= f.year).sort((a,b) => b.year-a.year)[0] ?? o;
      if (![...components(form.geometry.parts)].some(c => c.part.name === f.testimony.part && c.from <= f.year && f.year <= c.until))
        issues.push(at + ': testimony refers to an inactive or unknown component ' + f.testimony.part);
    }
  }
  if (o.survey?.source) checkReferences([o.survey.source], indices.sources, where + '/survey', issues);
  for (const f of o.phases.filter(f => f.alternatives)) {
    const at = where + '/' + f.id;
    if (f.year == null || f.type === 'event') issues.push(at + ': alternatives require a physical step');
    const claim = indices.claims.get(indices.revisions.get(f.base.revision)?.claim);
    const [min, max] = claim?.uncertainty?.year ?? manifest.years;
    indexRecords(f.alternatives, at + '/alternatives', issues);
    for (const alt of f.alternatives) {
      if (!claim || ![...claim.evidence, ...claim.opposing].includes(alt.evidence)) issues.push(at + ': alternative must cite evidence of this claim');
      if (alt.year === f.year || alt.year < Math.max(min, manifest.years[0]) || alt.year > Math.min(max, manifest.years[1])) issues.push(at + ': invalid alternative year');
      validateTimeline21({...o, phases:o.phases.map(p => p === f ? {...p,year:alt.year} : p)}, at + '/' + alt.id, issues);
    }
  }
}

export function validatePackage(cityPackage, { publication = false } = {}) {
  const issues = validateStructure(cityPackage);
  if (issues.length) return issues;
  issues.push(...validateManifest(cityPackage.manifest));
  const v21 = cityPackage.manifest.protocol !== "2.0";
  if (!v21) {
    for (const feature of features21(cityPackage)) issues.push(`${feature}: requires protocol "2.1" in the manifest`);
    if (issues.length) return issues;
  }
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
  if (v21) {
    const places = cityPackage.scenes.flatMap((s) => s.places ?? []);
    const placeIds = indexRecords(places, "places", issues);
    indices.subjects = new Set([...byName.keys(), ...placeIds.keys(), cityPackage.manifest.id]);
    const roles = cityPackage.scenes.filter((s) => s.role === "city");
    if (roles.length > 1) issues.push(`scenes: only one scene can have role "city" (found ${roles.map((s) => s.id).join(', ')})`);
  }
  const [start, end] = cityPackage.manifest.years;
  for (const scene of cityPackage.scenes) {
    for (const object of scene.objects) {
      const location = `${scene.id}/${object.id}`;
      if (object.certainty?.positionSource) checkReferences([object.certainty.positionSource], indices.sources, `${location}/certainty/positionSource`, issues);
      for (const note of object.historicalNotes ?? []) {
        activeBasis(note, object, location + "/historicalNotes", indices, history, publication, issues);
      }
      validateExtensions(object, cityPackage.manifest, location, indices, history, publication, issues);
      validateConfiguration(object, location, object, indices, history, publication, issues);
      const configurations = [...(object.configurations ?? [])].sort((a, b) => a.year - b.year);
      indexRecords(configurations, location + "/configurations", issues);
      for (const [i, configuration] of configurations.entries()) {
        const context = `${location}/configurations/${configuration.id}`;
        if (configuration.year < start || configuration.year > end || configuration.year === configurations[i - 1]?.year) {
          issues.push(`${context}: duplicate year or year outside the manifest range`);
        }
        const a = activeBasis(configuration.base, object, context, indices, history, publication, issues);
        if (a && !configuration.base.illustrative && (a.property !== "transformation" || a.value !== configuration.year)) {
          issues.push(`${context}: expected a transformation for the same year`);
        }
        validateConfiguration(configuration, context, object, indices, history, publication, issues);
      }
      indexRecords(object.phases, location, issues);
      if (v21 && !object.phases.length && object.initialPresence === undefined) {
        issues.push(`${location}: add a phase, or initialPresence when the object is present for the whole period`);
      }
      if (v21) validateTimeline21(object, location, issues);
      else validateTimeline(object.phases, location, issues);
      for (const f of object.phases) {
        const context = `${location}/${f.id}`;
        if (f.staging) {
          const current = configurations.filter(s => s.year <= f.from).at(-1) ?? object;
          const during = configurations.filter(s => s.year > f.from && s.year < f.to);
          if ([current, ...during].some(s => !['volume', 'composite'].includes(s.geometry.type))) {
            issues.push(`${context}: staging requires construction of a volume`);
          }
        }
        const first = f.year ?? f.from, last = f.year ?? f.to;
        if (first < start || last > end) issues.push(`${context}: year outside the manifest range`);
        if (f.from !== undefined && f.to <= f.from) issues.push(`${context}: expected an interval with from < to`);
        const a = activeBasis(f.base, object, context, indices, history, publication, issues);
        if (!a || f.base.illustrative) continue;
        const mismatch = phaseMismatch(f, a);
        const hint = v21 ? '; match the claim or explain the rendering choice in base.illustrative' : '';
        if (mismatch === "property") {
          issues.push(`${context}: for ${f.type} expected a claim property of ${temporalProperties[f.type].join(' or ')}, found ${a.property}${hint}`);
        } else if (mismatch === "value") {
          issues.push(`${context}: date inconsistent with the value of claim ${a.id}${hint}`);
        }
      }
      if (v21) validateObject21(scene, object, location, indices, history, publication, issues);
    }
    if (v21) validateScene21(scene, cityPackage, indices, history, publication, issues);
  }
  for (const [i, item] of (cityPackage.population ?? []).entries()) {
    const at = `population/${i} (${item.year})`;
    if (item.year < start || item.year > end) issues.push(`${at}: year outside the manifest range`);
    const claim = activeBasis(item.base, { id: cityPackage.manifest.id }, at, indices, history, publication, issues);
    if (claim && !item.base.illustrative && claim.property !== "population") issues.push(`${at}: expected a claim with property population, found ${claim.property}`);
  }
  return issues;
}

/**
 * Check the context files a 2.1 package declares, once they are loaded. `files` maps each
 * package-relative path to its parsed JSON; a missing key means the file could not be read.
 * Pure: the caller reads the files (protocol/package.mjs readContext does it in Node).
 */
export function validateContext(cityPackage, files) {
  const issues = [];
  const { manifest } = cityPackage;
  const context = manifest.context ?? {};
  const [lon, lat] = manifest.origin;
  const load = (path, where) => {
    if (!Object.hasOwn(files, path)) {
      issues.push(`${where}: cannot read ${path}; the path is relative to the manifest`);
      return null;
    }
    return files[path];
  };
  const sameOrigin = (data, path, where) => {
    const o = data?.origin_wgs84;
    if (o && (o.lon !== lon || o.lat !== lat)) issues.push(`${where}: ${path} was projected from origin ${o.lon}, ${o.lat}, not the manifest origin ${lon}, ${lat}`);
  };
  const base = context.osm ? load(context.osm, "manifest.context.osm") : null;
  if (base) {
    sameOrigin(base, context.osm, "manifest.context.osm");
    for (const key of ["buildings", "roads", "squares", "parks", "waterways"]) {
      if (!Array.isArray(base[key])) issues.push(`manifest.context.osm: ${context.osm} needs a ${key} array`);
    }
  }
  const fabric = context.urbanFabric ? load(context.urbanFabric, "manifest.context.urbanFabric") : null;
  if (fabric && (!Array.isArray(fabric.buildings) || !Array.isArray(fabric.roads))) issues.push(`manifest.context.urbanFabric: ${context.urbanFabric} needs buildings and roads arrays`);
  const tramways = context.tramways ? load(context.tramways, "manifest.context.tramways") : null;
  if (tramways && !Array.isArray(tramways.lines)) issues.push(`manifest.context.tramways: ${context.tramways} needs a lines array`);
  const landUse = context.landUse ? load(context.landUse, "manifest.context.landUse") : null;
  if (landUse) {
    sameOrigin(landUse, context.landUse, "manifest.context.landUse");
    if (!Array.isArray(landUse.editions)) issues.push(`manifest.context.landUse: ${context.landUse} needs an editions array`);
  }
  const layers = context.layers ? load(context.layers, "manifest.context.layers") : null;
  if (layers && (layers.version !== 1 || layers.city !== manifest.id || !isDeepStrictEqual(layers.origin, manifest.origin))) {
    issues.push(`manifest.context.layers: ${context.layers} must have version 1, city "${manifest.id}" and the manifest origin`);
  }
  const urban = context.urban ? load(context.urban, "manifest.context.urban") : null;
  if (urban && (urban.version !== 1 || urban.city !== manifest.id || !isDeepStrictEqual(urban.origin, manifest.origin))) {
    issues.push(`manifest.context.urban: ${context.urban} must have version 1, city "${manifest.id}" and the manifest origin`);
  }
  const buildings = (fabric ?? urban?.historical ?? urban?.modern)?.buildings;
  const ways = new Set(Array.isArray(buildings) ? buildings.map(b => 'way/' + b.id) : []);
  for (const scene of cityPackage.scenes) for (const way of scene.excludedBase ?? []) ways.delete(way);
  const sheets = new Set((layers?.maps ?? []).map((m) => m.id));
  const editions = new Set((landUse?.editions ?? []).map((e) => e.year));
  for (const scene of cityPackage.scenes) {
    const sceneOsm = scene.osm ? load(scene.osm, `scene ${scene.id}/osm`) : null;
    if (sceneOsm) {
      sameOrigin(sceneOsm, scene.osm, `scene ${scene.id}/osm`);
      if (!Array.isArray(sceneOsm.elements)) issues.push(`scene ${scene.id}/osm: ${scene.osm} needs an elements array`);
    }
    for (const object of scene.objects) {
      for (const [i, rule] of (object.baseReplacements ?? []).entries()) {
        if (!ways.has(rule.way)) issues.push(`${scene.id}/${object.id}/baseReplacements/${i}: missing or excluded urban building ${rule.way}`);
      }
      if (object.geometry.type !== "composite") continue;
      for (const [i, part] of object.geometry.parts.entries()) {
        const at = `${scene.id}/${object.id}/geometry/parts/${i}`;
        if (part.shape === "footprint_osm" || part.shape === "outline_osm") {
          if (!base && !sceneOsm) {
            // A declared file that cannot be read is reported once, above.
            if (!context.osm && !scene.osm) issues.push(`${at}: ${part.shape} needs manifest.context.osm or scene osm`);
            continue;
          }
          const rings = osmRings(part.osm, base, sceneOsm).filter((ring) => ring.length >= (part.shape === "footprint_osm" ? 3 : 2));
          if (!rings.length) {
            issues.push(`${at}: ${part.osm} has no usable ring in ${[context.osm, scene.osm].filter(Boolean).join(' or ')}`);
            continue;
          }
          if (part.shape === "footprint_osm") {
            const { osm, ...rest } = part;
            for (const ring of rings) {
              for (const problem of validatePart({ ...rest, shape: "polygon", points: ring })) issues.push(`${at} (${osm}): ${problem}`);
            }
          }
        } else if (part.shape === "land_use") {
          if (!context.landUse) issues.push(`${at}: land_use needs manifest.context.landUse`);
          else if (!landUse) continue;
          else if (!editions.has(part.edition)) issues.push(`${at}: edition ${part.edition} is not in ${context.landUse} (${[...editions].join(', ')})`);
        } else if (part.shape === "mapSheet") {
          if (!context.layers) issues.push(`${at}: mapSheet needs manifest.context.layers`);
          else if (!layers) continue;
          else if (!sheets.has(part.sheet)) issues.push(`${at}: map ${part.sheet} is not in ${context.layers} (${[...sheets].join(', ')})`);
        }
      }
    }
  }
  return issues;
}
