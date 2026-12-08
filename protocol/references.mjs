// Context references inside composite geometry (protocol 2.1). A reference part points at data
// declared by the package instead of describing a form; the atlas resolves it before the shape kit
// builds anything (src/rendering/references.js). Browser- and Node-safe: no Node built-ins.

const OSM = /^(node|way|relation)\/[0-9]+$/;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const number = (value) => typeof value === 'number' && Number.isFinite(value);
const pair = (value) => Array.isArray(value) && value.length === 2 && value.every(number);

/** Reference parts: their parameters and what each one needs from the package context. */
export const referenceShapes = {
  footprint_osm: {
    description: 'Extruded OSM footprint: one polygon part per ring of the element.',
    params: { osm: 'OSM element, for example "way/123"', h: '[base, top] in metres' },
    required: ['osm', 'h'],
    check: (p) => (pair(p.h) && p.h[0] <= p.h[1] ? [] : ['h must be [base, top] with base <= top']),
  },
  outline_osm: {
    description: 'Dashed outline of an OSM element, drawn as a reference and never extruded.',
    params: { osm: 'OSM element', elevation: 'height of the line in metres (optional)' },
    required: ['osm'],
    check: () => [],
  },
  land_use: {
    description: 'Flat land-use survey edition from context.landUse, coloured by class.',
    params: { edition: 'survey year listed in context.landUse', elevation: 'draw height in metres (optional)' },
    required: ['edition'],
    check: (p) => (Number.isSafeInteger(p.edition) && p.edition !== 0 ? [] : ['edition must be a nonzero integer year']),
  },
  mapSheet: {
    description: 'Georeferenced map sheet listed in the layer catalogue (context.layers), drawn on the ground.',
    params: { sheet: 'map id in the layer catalogue', elevation: 'draw height in metres (optional)' },
    required: ['sheet'],
    check: (p) => (typeof p.sheet === 'string' && ID.test(p.sheet) ? [] : ['sheet must be a map id from the layer catalogue']),
  },
};

export const referenceIds = Object.keys(referenceShapes).sort();

export function isReferencePart(part) {
  return Boolean(part) && Object.hasOwn(referenceShapes, part.shape);
}

/** Check the parameters of a reference part without looking at the context. */
export function validateReferencePart(part) {
  const definition = referenceShapes[part.shape];
  const issues = [];
  const allowed = ['shape', ...Object.keys(definition.params)];
  for (const key of Object.keys(part)) {
    if (!allowed.includes(key)) issues.push(`${part.shape}: unknown parameter "${key}" (allowed: ${allowed.join(', ')})`);
  }
  for (const key of definition.required) {
    if (part[key] === undefined) issues.push(`${part.shape}: missing parameter "${key}"`);
  }
  if (issues.length) return issues;
  if (part.osm !== undefined && !OSM.test(part.osm)) issues.push(`${part.shape}/osm: expected "node/ID", "way/ID" or "relation/ID"`);
  if (part.elevation !== undefined && !number(part.elevation)) issues.push(`${part.shape}/elevation: expected a number`);
  return [...issues, ...definition.check(part).map((issue) => `${part.shape}/${issue}`)];
}

const flatToPoints = (flat) => {
  const points = [];
  for (let i = 0; i + 1 < flat.length; i += 2) points.push([flat[i], flat[i + 1]]);
  return points;
};

/**
 * Find the rings of an OSM element in city coordinates, first in the city base (context.osm),
 * then in the scene's own OSM file. Returns [] when the element is unknown.
 */
export function osmRings(id, base, sceneOsm) {
  const find = (list) => (Array.isArray(list) ? list.find((e) => e?.osm === id) : undefined);
  const element = base && (find(base.references) ?? find(base.named_buildings) ?? find(base.waterways) ?? find(base.squares) ?? find(base.parks));
  if (element) return element.rings.map(flatToPoints);
  return find(sceneOsm?.elements)?.rings ?? [];
}

/** Rotate and translate city coordinates into a scene frame. */
export function cityToScene([x, y], { offset = [0, 0], rotation = 0 } = {}) {
  const theta = (rotation * Math.PI) / 180;
  const [c, s] = [Math.cos(theta), Math.sin(theta)];
  return [(x - offset[0]) * c - (y - offset[1]) * s, (x - offset[0]) * s + (y - offset[1]) * c];
}
