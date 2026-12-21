// Compile a validated city package (protocol 2.0–2.4) and its loaded context files into the
// in-memory model the atlas engine consumes (src/main.js and createView in src/rendering/viewer.js).
// Browser- and Node-safe: no Node built-ins. Context files are loaded by the caller (see
// contextFiles) and passed as a map from package-relative path to parsed JSON.
import { attributeBases, testimoniesOf } from './attributes.mjs';
import { prepareScene } from '../src/time/engine.js';
import { osmRings } from './references.mjs';

// Protocol enumerations → the vocabulary the atlas engine reads today.
const ENGINE = {
  material: { gravel: 'ghiaia', landUse: 'land_use' },
  roof: { flat: 'plane' },
  stone: { pink: 'rosa', brick: 'brick', light: 'chiara' },
  stagingMaterial: { stoneBlocks: 'conci', logs: 'trunks' },
  position: { currentOutline: 'current_outline' },
  height: { documentedFinal: 'documented_final' },
  category: { graphicExample: 'graphic_example', modernSurvey: 'modern_survey' },
  population: { count: 'dato' },
  labels: { present: 'present', notYetPresent: 'not_yet_present', gone: 'gone', underConstruction: 'under_construction', underDemolition: 'under_demolition' },
};
const engineValue = (table, value) => table[value] ?? value;
const PRECISION_TEXT = { documented: 'Documentata', estimated: 'Stimata', conventional: 'Convenzionale' };
const EVENT_TITLES = { event: 'Evento documentato', attestation: 'Attestazione', 'work-start': 'Inizio dei lavori' };

const formatYear = (year) => (year < 0 ? `${-year} a.C.` : String(year));
const optional = (key, value) => (value === undefined || value === null ? {} : { [key]: value });
const neg = (value) => 0 - value; // never produces -0

function dirname(path) {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i + 1);
}

/** Resolve a path relative to a file inside the package. */
function joinPath(from, relative) {
  const parts = (dirname(from) + relative).split('/');
  const out = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

/**
 * List the context JSON files to load, as { role, path } with package-relative paths. Pass the files
 * loaded so far: the layer catalogue names the dated vegetation file, which is listed once the
 * catalogue is available. Load until the list stops growing.
 */
export function contextFiles(cityPackage, loaded = {}) {
  const context = cityPackage.manifest.context ?? {};
  const list = Object.entries(context).map(([role, path]) => ({ role: `manifest.context.${role}`, path }));
  for (const scene of cityPackage.scenes) if (scene.osm) list.push({ role: `scene ${scene.id}/osm`, path: scene.osm });
  const layers = context.layers && loaded[context.layers];
  if (layers?.vegetation?.file) list.push({ role: `${context.layers}: vegetation`, path: joinPath(context.layers, layers.vegetation.file) });
  const seen = new Set();
  return list.filter(({ path }) => !seen.has(path) && seen.add(path));
}

/** Image files the package references through its layer catalogue, as package-relative paths. */
export function contextAssets(cityPackage, files = {}) {
  const catalogue = cityPackage.manifest.context?.layers;
  const layers = catalogue && files[catalogue];
  return (layers?.maps ?? []).map((m) => ({ id: m.id, path: joinPath(catalogue, m.file) }));
}

// ---------------------------------------------------------------------------------------------
// Research records

function researchIndex(p) {
  const byId = (list) => new Map(list.map((r) => [r.id, r]));
  const revisions = byId(p.revisions);
  const successors = new Map(p.revisions.filter((r) => r.previous).map((r) => [r.previous, r]));
  const chains = new Map();
  for (const root of p.revisions.filter((r) => r.previous === null)) {
    const chain = [];
    for (let r = root; r && !chain.includes(r); r = successors.get(r.id)) chain.push(r);
    chains.set(root.claim, chain);
  }
  return { sources: byId(p.sources), evidence: byId(p.evidence), claims: byId(p.claims), revisions, chains };
}

const claimOf = (research, base) => research.revisions.get(base.revision)?.claim;

/** The evidence chain of one claim: revisions root → current and every cited item with its role. */
export function claimResearch(research, claimId) {
  const claim = research.claims.get(claimId);
  if (!claim) return null;
  const revisions = research.chains.get(claimId) ?? [];
  const current = revisions.at(-1) ?? null;
  const roles = new Map(claim.evidence.map((id) => [id, 'supporting']));
  for (const id of claim.opposing) roles.set(id, 'opposing');
  for (const id of current?.evidence ?? []) if (current.roles?.[id] || !roles.has(id)) roles.set(id, current.roles?.[id] ?? 'discussed');
  const citations = [...roles].map(([id, role]) => {
    const evidence = research.evidence.get(id);
    return { role, evidence, source: research.sources.get(evidence?.source), witness: evidence?.witness ? research.sources.get(evidence.witness) : null };
  });
  return { claim, revisions, current, citations };
}

/**
 * Everything a details panel needs for one place ("scene/place"): its claims with their revision
 * chains and evidence, and the bases of each object's geometry and phases.
 */
export function placeResearch(model, key) {
  const place = model.research.places.get(key);
  if (!place) return null;
  const objects = place.objects.map((id) => model.research.objects.get(`${place.scene}/${id}`)).filter(Boolean);
  const claimIds = [...place.claims];
  const add = (base) => {
    const id = base && claimOf(model.research, base);
    if (id && !claimIds.includes(id)) claimIds.push(id);
  };
  for (const o of objects) {
    for (const f of o.phases) add(f.base);
    for (const [, base] of attributeBases(o)) add(base);
    for (const c of o.configurations ?? []) {
      add(c.base);
      for (const base of Object.values(c.bases)) add(base);
    }
    for (const n of o.historicalNotes ?? []) add(n);
    for (const base of Object.values(o.bases ?? {})) if (base.revision) add(base);
  }
  for (const e of place.events) add(e.base);
  return {
    scene: place.scene,
    place: place.record,
    claims: claimIds.map((id) => claimResearch(model.research, id)).filter(Boolean),
    objects: objects.map((o) => ({
      id: o.id,
      name: o.name,
      bases: o.bases,
      phases: o.phases.map((f) => ({ id: f.id, type: f.type, year: f.year, from: f.from, to: f.to, base: f.base, claim: claimOf(model.research, f.base) ?? null })),
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Defaults for packages without atlas presentation data (2.0, or 2.1 without places)

function partPoints(part) {
  const out = [];
  const push = (p) => Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && out.push(p);
  if (part.shape === 'component') {
    const [x,y] = part.offset ?? [0,0];
    const [dx,dy] = part.step ?? [0,0];
    const [sx,sy] = part.scale ?? [1,1];
    const points = part.parts.flatMap(partPoints);
    for (let i=0; i<(part.repeat ?? 1); i++) {
      const t = ((part.rotation ?? 0) + i*(part.turn ?? 0))*Math.PI/180;
      for (const [a,b] of points.length ? points : [[0,0]]) push([x+dx*i+sx*a*Math.cos(t)-sy*b*Math.sin(t), y+dy*i+sx*a*Math.sin(t)+sy*b*Math.cos(t)]);
    }
    return out;
  }
  if (part.shape === 'mesh') return part.vertices;
  if (part.shape === 'arcade') return [[0,0],[part.width,0],[0,part.depth],[part.width,part.depth]];
  if (part.shape === 'profile') {
    if (part.depth) return part.points.flatMap(([u]) => [[u,0],[u,part.depth]]);
    const r = part.points.reduce((max,[radius]) => Math.max(max,radius),0);
    return [[-r,-r],[r,r],[-r,r],[r,-r]];
  }
  for (const key of ['points', 'line', 'inner', 'outer']) for (const p of part[key] ?? []) push(p);
  for (const key of ['center', 'from', 'to']) push(part[key]);
  if (Array.isArray(part.u) && Array.isArray(part.v)) for (const u of part.u) for (const v of part.v) out.push([u, v]);
  const r = part.radius ?? 0;
  if (r && Array.isArray(part.center)) out.push([part.center[0] - r, part.center[1] - r], [part.center[0] + r, part.center[1] + r]);
  return out;
}

function partTop(p) {
  if (p.shape === 'component') {
    const top = p.parts.reduce((z, child) => Math.max(z, partTop(child)),0);
    return top * (p.scale?.[2] ?? 1) + (p.offset?.[2] ?? 0) +
      Math.max(0, (p.step?.[2] ?? 0) * ((p.repeat ?? 1)-1));
  }
  if (p.shape === 'mesh') return p.vertices.reduce((top,v) => Math.max(top,v[2]),0);
  if (p.shape === 'profile') return p.points.reduce((top,v) => Math.max(top,v[1]),0);
  if (p.shape === 'arcade') return p.height;
  return Array.isArray(p.h) ? Math.max(...p.h) : 0;
}

function frameOf(parts) {
  const points = parts.flatMap(partPoints);
  const top = parts.reduce((z,p) => Math.max(z,partTop(p)),4);
  if (!points.length) return { center: [0, 0], radius: 40, top };
  let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity;
  for (const [x,y] of points) {
    x0 = Math.min(x0,x); x1 = Math.max(x1,x);
    y0 = Math.min(y0,y); y1 = Math.max(y1,y);
  }
  return { center: [(x0 + x1) / 2, (y0 + y1) / 2], radius: Math.max(30, Math.hypot(x1 - x0, y1 - y0) / 2), top };
}

/** Cameras in the engine's frame ([x, height, −north]) that frame the given parts. */
function autoCameras(parts) {
  const { center: [cx, cy], radius, top } = frameOf(parts);
  const distance = Math.max(120, radius * 3.4, top * 2.4);
  const [dx, dy, dz] = [-0.62, 0.62, 0.48].map((v) => v / Math.hypot(0.62, 0.62, 0.48));
  const target = [cx, Math.min(top * 0.3, 12), neg(cy)];
  return {
    oblique: { label: 'Tre quarti', position: [cx + dx * distance, target[1] + dy * distance, target[2] + dz * distance], target, radius_shadows: Math.max(110, radius * 3) },
    overhead: { label: 'Dall’alto', position: [cx, distance * 1.6, neg(cy) + 0.01], target: [cx, 0, neg(cy)], radius_shadows: Math.max(110, radius * 3) },
  };
}

function basesNote(bases, research) {
  const texts = Object.entries(bases ?? {}).map(([field, b]) => {
    if (b.illustrative) return b.illustrative;
    const precision = research.claims.get(claimOf(research, b))?.precision;
    const note = precision === 'documented' ? 'misura documentata' : precision === 'conventional' ? 'valore convenzionale' : 'misura stimata';
    return `${field}: ${note} (revisione ${b.revision})`;
  });
  return texts.length ? texts.join(' · ') : 'Geometria senza base dichiarata.';
}

/** 2.0 geometry → shape-kit parts, with the rendering certainty the atlas shows. */
function partsFrom20(object) {
  const g = object.geometry;
  const documented = (field) => Boolean((object.bases[field] ?? object.bases.geometry)?.revision);
  if (g.type === 'point') {
    return {
      parts: [{ shape: 'column', center: g.position, radius: 2.5, h: [0, 8] }],
      rendering: { shape: 'hypothetical', position: documented('position') ? 'documented' : 'estimated', height: 'hypothetical' },
      mode: 'presence',
    };
  }
  if (g.type === 'line') {
    return {
      parts: [{ shape: 'ribbon', line: g.points, width: g.width, h: [0, 0.6] }],
      rendering: { shape: 'schematic', position: documented('points') ? 'documented' : 'estimated', height: 'unrepresented' },
      mode: 'growth',
    };
  }
  return {
    parts: [{ shape: 'polygon', points: g.ring, h: [0, g.height] }],
    rendering: { shape: 'schematic', position: documented('ring') ? 'documented' : 'estimated', height: documented('height') ? 'measured' : 'estimated' },
    mode: 'growth',
  };
}

// ---------------------------------------------------------------------------------------------
// Objects, phases and places

function compilePhase(f, research, object) {
  if (f.type === 'event') return null;
  const timing = f.year !== undefined
    ? { year: f.year }
    : { from: f.from, a: f.to };
  const claim = research.claims.get(claimOf(research, f.base));
  return {
    type: f.type === 'disappearance' ? 'demolition' : f.type,
    ...timing,
    ...optional('direction', f.direction),
    ...optional('start_value', f.startValue),
    ...optional('end_value', f.endValue),
    entry: claim?.id,
    ...optional('illustrative', f.base.illustrative),
    ...optional('alternatives', f.alternatives),
    ...(claim?.precision === 'documented' && [object.id,object.place,...object.aliases ?? []].includes(claim.subject) &&
      claim.category !== 'graphicExample' && ['work-start','attestation','constructionPeriod','presence','presence-start','opening_construction','opening_at_culto','consacrazione','incomplete','inaugurazione','foundation'].includes(claim.property)
      && { evidence_year: Array.isArray(claim.value) ? claim.value[0] : claim.value }),
    ...optional('uncertainty', claim?.uncertainty),
    ...(claim?.property === 'work-start' && f.type === 'appearance' && { open_start:true }),
    ...optional('label', f.label),
    ...optional('note', f.note),
    precision: f.precision ?? claim?.precision ?? 'estimated',
    ...(f.showInTimeline === false && { show_in_timeline: false }),
    ...(object && f.staging && { _staging: f.staging }),
  };
}

function compileStaging(staging, phases) {
  if (staging === false) return false;
  if (!staging) {
    const era = phases.find((f) => f._staging)?._staging;
    return era ? { era } : false;
  }
  return {
    ...optional('crane', staging.crane),
    ...optional('era', staging.era),
    ...optional('era_by_phase', staging.eraFromYear),
    ...optional('materials', staging.materials?.map((m) => ({ type: engineValue(ENGINE.stagingMaterial, m.type), position: m.position, ...optional('rotation', m.rotation) }))),
    ...optional('note', staging.note),
    ...optional('shed', staging.shed),
    ...optional('rotation_shed', staging.shedRotation),
    ...optional('stoneMaterial', staging.stone && engineValue(ENGINE.stone, staging.stone)),
    ...optional('workers', staging.workers),
    ...optional('phase', staging.cycleOffset),
    ...optional('position_crane', staging.cranePosition),
    ...optional('scaffolding_base', staging.scaffoldingBase),
  };
}

function compileParts(parts, ctx, resolveFile) {
  return parts.map((part) => {
    if (part.shape !== 'mapSheet') return part;
    const sheet = (ctx.layers?.maps ?? []).find((m) => m.id === part.sheet);
    if (!sheet) throw new Error(`mapSheet ${part.sheet} is not in the layer catalogue`);
    return {
      shape: 'mapSheet',
      file: resolveFile(joinPath(ctx.layersPath, sheet.file)),
      bounds: sheet.bounds,
      ...optional('elevation', part.elevation),
      ...optional('ink', sheet.ink),
    };
  });
}

function compileObject(o, research, ctx, resolveFile) {
  const phases = o.phases.map((f) => compilePhase(f, research, o)).filter(Boolean);
  const a = o.appearance;
  const fallback = o.geometry.type === 'composite' ? null : partsFrom20(o);
  const geometry = o.geometry.type === 'point' && o.certainty?.height === 'unrepresented'
    ? [{ shape:'marker', center:o.geometry.position }]
    : fallback ? fallback.parts : compileParts(o.geometry.parts, ctx, resolveFile);
  const rendering = o.certainty
    ? {
      shape: o.certainty.shape,
      position: engineValue(ENGINE.position, o.certainty.position),
      height: engineValue(ENGINE.height, o.certainty.height),
      note: basesNote(o.bases, research),
      ...optional('height_note', o.certainty.heightNote),
      ...optional('position_source', o.certainty.positionSource),
    }
    : { ...(fallback?.rendering ?? { shape: 'schematic', position: 'estimated', height: 'estimated' }), note: basesNote(o.bases, research) };
  const construction = compileStaging(o.staging, phases);
  const labels = o.labels && Object.fromEntries(Object.entries(o.labels).map(([k, v]) => [ENGINE.labels[k], v]));
  const facade = a?.facade && {
    type: a.facade.type,
    ...optional('brick', a.facade.brick),
    ...optional('shutters', a.facade.shutters),
    ...optional('arches', a.facade.arches),
    ...optional('roof', a.facade.roof && engineValue(ENGINE.roof, a.facade.roof)),
    ...optional('windows', a.facade.windows),
  };
  const effect = o.effect && {
    new_line: o.effect.newLine,
    ...optional('new_widths', o.effect.newWidths),
    ...optional('source_line', o.effect.newLineSource),
    ...optional('width_riverbed', o.effect.riverbedWidth),
    ...optional('duration_seconds', o.effect.durationSeconds),
    captions: (o.effect.captions ?? []).map((c) => {
      const claim = research.claims.get(claimOf(research, c.base));
      return { from: c.from, title: c.title, text: c.text, sources: (claim?.evidence ?? []).map((id) => research.evidence.get(id)?.source).filter(Boolean) };
    }),
  };
  for (const f of phases) delete f._staging;
  return {
    id: o.id,
    place_id: o.place ?? o.id,
    name: o.name,
    mode: a?.mode ?? fallback?.mode ?? 'growth',
    ...(o.geometry.type === 'point' && { point_marker: true }),
    ...optional('material', a?.material && engineValue(ENGINE.material, a.material)),
    ...optional('opacity', a?.opacity),
    rendering,
    ...testimoniesOf(o),
    ...optional('attributes', o.attributes),
    ...optional('survey', o.survey),
    ...optional('maskBase', o.maskBase),
    ...optional('baseReplacements', o.baseReplacements),
    ...(Object.values(o.bases).some(b => b.illustrative) && { illustrative_geometry:true }),
    phases,
    geometry,
    ...optional('labels', labels),
    ...optional('color', a?.color),
    ...optional('dome_color', a?.roofColor),
    ...(construction !== undefined && (o.staging !== undefined || construction !== false || !o.appearance) && { construction }),
    ...optional('facade', facade),
    ...optional('initial_value', o.initialPresence),
    ...(a?.selectable === false && { unselectable: true }),
    ...(a?.dashedBorder && { dashed_border: true }),
    ...optional('shift', effect),
    ...optional('cutaway', a?.cutaway),
  };
}

/** Geometry changes share the original life cycle, including any ongoing work. */
function compileForms(o, research, ctx, resolveFile) {
  const original = compileObject(o, research, ctx, resolveFile);
  if (!o.configurations?.length) return [original];
  const changes = [...o.configurations].sort((a, b) => a.year - b.year);
  return [
    { ...original, geometry_until: changes[0].year },
    ...changes.map((c, i) => ({
      ...compileObject({ ...o, geometry: c.geometry, bases: c.bases }, research, ctx, resolveFile),
      id: `${o.id}~${c.id}`,
      geometry_from: c.year,
      ...optional('geometry_until', changes[i + 1]?.year),
    })),
  ];
}

function compilePlace(l) {
  return {
    id: l.id,
    name: l.name,
    ...optional('viewBearing', l.viewBearing),
    ...optional('short_name', l.shortName),
    ...optional('map_label', l.mapLabel),
    ...optional('period', l.period),
    ...optional('existing', l.existing),
    ...optional('description', l.description),
    ...optional('trivia', l.trivia),
    point_label: [l.label[0], l.label[2], l.label[1]],
    entries: l.claims,
    objects: l.objects,
    ...optional('scale', l.scale),
    ...optional('informational', l.informational),
    ...optional('visible_from', l.visibleFrom),
    ...optional('visible_until', l.visibleUntil),
    ...optional('note_visibilita', l.visibilityNote),
    ...optional('part', l.part),
    ...optional('category', l.category),
    ...optional('wikidata', l.wikidata),
  };
}

function periodOf(phases) {
  const years = phases.flatMap((f) => [f.year, f.from, f.to]).filter((y) => y !== undefined);
  if (!years.length) return '';
  const [a, b] = [Math.min(...years), Math.max(...years)];
  return a === b ? formatYear(a) : `${formatYear(a)}–${formatYear(b)}`;
}

/** Places and events for a scene that declares none: each object is its own place. */
function synthesizePlaces(scene, research) {
  const places = [];
  const events = [];
  for (const o of scene.objects) {
    const parts = o.geometry.type === 'composite' ? o.geometry.parts : partsFrom20(o).parts;
    const { center, top } = frameOf(parts);
    const claims = [];
    for (const f of o.phases) {
      const claim = claimOf(research, f.base);
      if (claim && !claims.includes(claim)) claims.push(claim);
      if (f.type === 'event') {
        const property = research.claims.get(claim)?.property;
        const title = `${EVENT_TITLES[property] ?? 'Evento'} · ${o.name}`;
        events.push({ id: `${o.id}.${f.id}`, year: f.year, place_id: o.id, entry: claim, title, state: title });
      }
    }
    const physical = o.phases.some((f) => f.type !== 'event');
    places.push({
      id: o.id,
      name: o.name,
      period: periodOf(o.phases),
      existing: true,
      description: (o.historicalNotes ?? []).map((n) => n.note).join(' ') || o.name,
      point_label: [center[0], top + 8, center[1]],
      entries: claims,
      objects: [o.id],
      ...(!physical && { informational: true }),
    });
  }
  return { places, events };
}

function compileScene(scene, index, p, research, ctx, resolveFile) {
  const [start, end] = p.manifest.years;
  const role = scene.role ?? (index === 0 ? 'city' : 'detail');
  const forms = new Map(scene.objects.filter((o) => o.appearance?.inAtlas !== false)
    .map((o) => [o.id, compileForms(o, research, ctx, resolveFile)]));
  const compiledObjects = [...forms.values()].flat();
  const synthesized = scene.places ? null : synthesizePlaces(scene, research);
  let places = synthesized ? synthesized.places : scene.places.map(compilePlace);
  let events = synthesized ? synthesized.events : (scene.events ?? []).map((e) => ({
    id: e.id, year: e.year, place_id: e.place, entry: claimOf(research, e.base), title: e.title, ...optional('state', e.state),
  }));
  // Records kept out of the 3D scene leave with the places they alone made up and their events.
  places = places.filter((l) => !l.objects.length || l.objects.some((id) => forms.has(id)))
    .map((l) => ({ ...l, objects: l.objects.flatMap((id) => (forms.get(id) ?? []).map((o) => o.id)) }));
  const kept = new Set(places.map((l) => l.id));
  events = events.filter((e) => kept.has(e.place_id));
  const parts = compiledObjects.flatMap((o) => o.geometry.filter((g) => !['mapSheet', 'land_use', 'outline_osm', 'footprint_osm'].includes(g.shape)));
  const t = scene.timeline ?? {};
  const window = t.window ?? { from: start, to: end };
  const cameras = scene.cameras
    ? Object.fromEntries(Object.entries(scene.cameras).map(([name, c]) => [name, {
      ...optional('label', c.label),
      position: [c.position[0], c.position[2], neg(c.position[1])],
      target: [c.target[0], c.target[2], neg(c.target[1])],
      ...optional('radius_shadows', c.shadowRadius),
    }]))
    : autoCameras(parts);
  const marker = scene.marker
    ? { point: [scene.marker.point[0], scene.marker.point[2], scene.marker.point[1]], label: scene.marker.label, ...optional('names', scene.marker.names) }
    : role === 'detail' ? (() => { const f = frameOf(parts); return { point: [f.center[0], f.top + 12, f.center[1]], label: scene.name }; })() : undefined;
  const raw = {
    id: scene.id,
    title: scene.name,
    ...optional('subtitle', scene.subtitle),
    ...optional('description', scene.description),
    ...(role === 'layer' && { layer: true }),
    reference: {
      rotation_degrees: scene.frame?.rotation ?? 0,
      position_city: scene.frame?.offset ?? [0, 0],
      ...optional('note', scene.frame?.note),
    },
    window: { from: window.from, a: window.to, ...optional('note', window.note) },
    ...optional('initial_year', scene.initialYear),
    axis: (t.axis ?? [{ from: window.from, to: window.to, weight: 1, label: `${formatYear(window.from)}–${formatYear(window.to)}` }])
      .map((s) => ({ from: s.from, a: s.to, weight: s.weight, label: s.label, ...optional('focus', s.focus) })),
    cameras,
    ...optional('pin', marker),
    ...optional('cutaway', scene.cutaway),
    ...optional('unmodelled_periods', t.unmodelled?.map((s) => ({ from: s.from, a: s.to, text: s.text }))),
    ...optional('estensioni_previste', t.planned?.map((s) => ({ from: s.from, a: s.to, label: s.label }))),
    ...optional('excluded_base', scene.excludedBase),
    ...optional('discarded', scene.rejectedCandidates),
    ...((scene.events || synthesized) && { events }),
    objects: compiledObjects,
    places,
  };
  return { role, scene: raw };
}

// ---------------------------------------------------------------------------------------------
// Entries, sources and population in the engine's shape

function compileEntry(claim, research, placeOfSubject) {
  const evidence = claim.evidence.map((id) => research.evidence.get(id)).filter(Boolean);
  const current = research.chains.get(claim.id)?.at(-1);
  const v = claim.value;
  const [from, to] = typeof v === 'number' ? [v, v] : Array.isArray(v) && v.length === 2 && v.every((y) => y === null || Number.isInteger(y)) ? v : [null, null];
  const granularity = claim.dating?.granularity ?? (typeof v === 'number' ? 'year' : from !== null ? 'interval' : 'period');
  const label = claim.dating?.label ?? (from === null ? '' : from === to ? formatYear(from) : `${formatYear(from)}–${to === null ? '' : formatYear(to)}`);
  const review = current && current.state !== 'accepted' ? (current.openQuestions ?? (claim.dating ? undefined : `Decisione in stato «${current.state}»: da verificare.`)) : current?.openQuestions;
  return {
    id: claim.id,
    place_id: placeOfSubject(claim.subject),
    category: engineValue(ENGINE.category, claim.category ?? 'history'),
    type: claim.property,
    time: { label, precision: granularity, year_from: from, end_year: to },
    subject: claim.title ?? claim.subject,
    evidence_or_hypothesis: claim.rationale,
    described_precision: claim.precisionNote ?? PRECISION_TEXT[claim.precision],
    reference: evidence[0]?.locator ?? '',
    sources: evidence.map((e) => e.source),
    ...optional('url_main', evidence[0]?.url),
    ...optional('validate', review),
  };
}

function compileSource(s) {
  return {
    id: s.id,
    title: s.title,
    type: s.kind ?? s.author,
    represented_period: s.period ?? s.version,
    ...optional('area', s.coverage),
    content: s.description ?? '',
    access_and_reuse: s.reuse,
    url: s.reference,
    ...optional('note', s.note),
  };
}

// ---------------------------------------------------------------------------------------------
// Context

function emptyBase(origin) {
  return { origin_wgs84: { lon: origin[0], lat: origin[1] }, roads: [], buildings: [], buildings_id: [], references: [], waterways: [], rivers: [], squares: [], parks: [], named_buildings: [] };
}

/**
 * Use an urban context file (city context command) as the atlas base. Its dated historical layer is
 * the anonymous fabric. Without one, the contemporary buildings and roads are drawn as they are on
 * the snapshot date in every year (fabricYear), without simulated street life.
 */
function fromUrbanContext(urban, origin) {
  const base = emptyBase(origin);
  for (const s of urban.modern?.surfaces ?? []) {
    const target = { park: base.parks, square: base.squares, water: base.waterways }[s.kind];
    target?.push({ osm: `surface/${s.id}`, rings: [s.a] });
  }
  const layer = urban.historical ?? urban.modern ?? { buildings: [], roads: [] };
  const vegetation = layer.vegetation && (layer.vegetation.trees.length || layer.vegetation.lawns.length || layer.vegetation.woods.length) ? layer.vegetation : null;
  return {
    base,
    urbanFabric: { buildings: layer.buildings, roads: layer.roads },
    vegetation,
    fabricYear: urban.historical ? null : Number(urban.snapshotDate.slice(0, 4)),
    fabricSources: urban.historical?.sources ?? [],
  };
}

function loadContext(p, files) {
  const declared = p.manifest.context ?? {};
  const get = (path) => (path ? files[path] ?? null : null);
  const urban = get(declared.urban);
  const derived = urban ? fromUrbanContext(urban, p.manifest.origin) : {};
  const layers = get(declared.layers);
  const vegetationPath = layers?.vegetation?.file ? joinPath(declared.layers, layers.vegetation.file) : null;
  const urbanFabric = get(declared.urbanFabric);
  return {
    origin: p.manifest.origin,
    base: get(declared.osm) ?? derived.base ?? emptyBase(p.manifest.origin),
    urbanFabric: urbanFabric ?? derived.urbanFabric ?? null,
    vegetation: get(vegetationPath) ?? derived.vegetation ?? null,
    tramways: get(declared.tramways),
    landUse: get(declared.landUse),
    layers,
    layersPath: declared.layers ?? '',
    // Contemporary context drawn the same in every year (see fromUrbanContext).
    ...(!urbanFabric && derived.fabricYear && { fabricYear: derived.fabricYear }),
    ...(derived.fabricSources?.length && { fabricSources: derived.fabricSources }),
    ...(urban && { urbanSource: urban.source, urbanDate: urban.dataDate ?? urban.snapshotDate }),
  };
}

// ---------------------------------------------------------------------------------------------

/**
 * Compile a validated package into the atlas model.
 * @param cityPackage { manifest, sources, evidence, claims, revisions, scenes, population? }
 * @param files map of package-relative path → parsed JSON for every path from contextFiles()
 * @param options.resolveFile maps a package-relative asset path (map sheet) to a URL; default identity
 */
export function compileAtlas(cityPackage, files = {}, { resolveFile = (path) => path } = {}) {
  const p = cityPackage;
  const research = researchIndex(p);
  const ctx = loadContext(p, files);
  // A package with research but no scene yet is shown as a research catalogue over an empty city.
  const scenes = p.scenes.length ? p.scenes : [{ id: p.manifest.id, name: p.manifest.name, role: 'city', objects: [], places: [] }];
  const compiled = scenes.map((scene, i) => compileScene(scene, i, p, research, ctx, resolveFile));
  const cityIndex = Math.max(0, compiled.findIndex((s) => s.role === 'city'));
  const cityRaw = compiled[cityIndex].scene;

  // Claims are entries when they carry a dating (2.1) or date a phase or scene event (2.0).
  const temporal = new Set();
  for (const scene of p.scenes) {
    for (const o of scene.objects) for (const f of o.phases) temporal.add(claimOf(research, f.base));
    for (const e of scene.events ?? []) temporal.add(claimOf(research, e.base));
  }
  const ownerOf = new Map();
  for (const scene of p.scenes) {
    for (const o of scene.objects) for (const id of [o.id, ...(o.aliases ?? [])]) ownerOf.set(id, o.place ?? o.id);
    for (const l of scene.places ?? []) ownerOf.set(l.id, l.id);
  }
  const entries = p.claims
    .filter((a) => a.dating || (!p.claims.some((c) => c.dating) && temporal.has(a.id)))
    .map((a) => compileEntry(a, research, (subject) => ownerOf.get(subject) ?? subject));

  const population = (p.population ?? []).map((item) => {
    const claim = research.claims.get(claimOf(research, item.base));
    return { year: item.year, type: engineValue(ENGINE.population, item.kind), text: item.text, ...optional('label', item.label), source: research.evidence.get(claim?.evidence[0])?.source };
  });

  // Index the protocol records behind each compiled place for the details panel.
  const places = new Map();
  const objects = new Map();
  for (const [i, scene] of scenes.entries()) {
    for (const o of scene.objects) objects.set(`${scene.id}/${o.id}`, o);
    for (const l of compiled[i].scene.places) {
      const record = scene.places?.find((x) => x.id === l.id) ?? null;
      places.set(`${scene.id}/${l.id}`, {
        scene: scene.id,
        record,
        objects: record ? record.objects : [l.id],
        claims: record ? record.claims : [],
        events: (scene.events ?? []).filter((e) => e.place === l.id),
      });
    }
  }

  const { layersPath, ...context } = ctx;
  context.maps = contextAssets(p, files).map((m) => ({ ...m, url: resolveFile(m.path) }));
  return {
    protocol: p.manifest.protocol,
    city: {
      id: p.manifest.id,
      name: p.manifest.name,
      origin: p.manifest.origin,
      years: p.manifest.years,
      ...optional('istat', p.manifest.istat),
      ...optional('description', p.manifest.description),
      ...optional('legend', p.manifest.legend),
      ...optional('credits', p.manifest.credits),
    },
    // True when the package has research records but no scene: the atlas lists the research catalogue.
    catalogue: !p.scenes.length,
    cityScene: cityRaw.id,
    window: cityRaw.window,
    initialYear: cityRaw.initial_year ?? p.manifest.years[0],
    population,
    scenes: compiled.map(({ scene }, i) => ({ scene: prepareScene(scene), osm: scenes[i].osm ? files[scenes[i].osm] ?? null : null })),
    entries,
    sources: p.sources.map(compileSource),
    context,
    research: { ...research, places, objects },
  };
}
