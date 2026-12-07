const ENDPOINT = 'https://overpass-api.de/api/interpreter';
const MAP_ENDPOINT = 'https://api.openstreetmap.org/api/0.6/map.json';
export const OSM_LICENSE = 'ODbL 1.0';
export const OSM_CREDIT = '© OpenStreetMap contributors';
const CLASSES = { motorway: 1, trunk: 1, primary: 1, secondary: 2, tertiary: 2, residential: 3, unclassified: 3, living_street: 3, pedestrian: 4, service: 5 };
const BUILDING_TYPES = new Set(['church', 'cathedral', 'industrial', 'warehouse', 'garage', 'garages', 'shed', 'roof', 'apartments', 'house', 'detached', 'school', 'retail', 'commercial']);

export function validateBounds(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)) {
    throw new Error('Expected bounds [south, west, north, east]');
  }
  const [south, west, north, east] = bounds;
  if (south < -90 || north > 90 || west < -180 || east > 180 || south >= north || west >= east) {
    throw new Error('Invalid WGS84 bounds');
  }
}

export async function fetchOsm(bounds) {
  validateBounds(bounds);
  const [south, west, north, east] = bounds;
  const request = new URL(north - south <= .015 && east - west <= .015 ? MAP_ENDPOINT : ENDPOINT);
  if (request.href.startsWith(MAP_ENDPOINT)) {
    request.searchParams.set('bbox', [west, south, east, north].join(','));
  } else {
    request.searchParams.set('data', `[out:json][timeout:45];(way["building"](${bounds});way["natural"="water"](${bounds});way["waterway"~"^(river|stream|canal|drain)$"](${bounds});node["natural"="tree"](${bounds});way["natural"~"^(tree_row|wood)$"](${bounds});way["landuse"~"^(forest|grass|meadow)$"](${bounds});way["leisure"="garden"](${bounds});way["leisure"="park"](${bounds});way["place"="square"](${bounds});way["highway"~"^(${Object.keys(CLASSES).join('|')})$"](${bounds}););out geom;`);
  }
  const response = await fetch(request, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'city-history/0.1' } });
  if (!response.ok) throw new Error('OSM request failed: HTTP ' + response.status);
  const data = await response.json();
  if (!Array.isArray(data.elements) || data.remark) throw new Error('OSM returned an incomplete snapshot');
  return data;
}

export function projector([lon, lat], precision = 1) {
  const x = 111320 * Math.cos(lat * Math.PI / 180);
  return ([longitude, latitude]) => [Math.round((longitude - lon) * x * precision) / precision, Math.round((latitude - lat) * 110540 * precision) / precision];
}

function surfaceKind(tags) {
  if (tags?.natural === 'water') return 'water';
  if (tags?.leisure === 'park') return 'park';
  if (tags?.place === 'square') return 'square';
}

const WATER_WIDTH = { river: 14, canal: 8, stream: 3, drain: 1.5 };

function vegetationKind(tags) {
  if (tags?.natural === 'wood' || tags?.landuse === 'forest') return 'wood';
  if (tags?.natural === 'tree_row') return 'row';
  if (['park', 'garden'].includes(tags?.leisure) || ['grass', 'meadow'].includes(tags?.landuse)) return 'lawn';
}

function geometryOf(way, nodes) {
  const values = way.geometry ?? way.nodes?.map(id => nodes.get(id));
  return values?.every(p => p && Number.isFinite(p.lon) && Number.isFinite(p.lat)) ? values : undefined;
}

export function normalizeEnvironment(raw, origin, { preserveOrder = false } = {}) {
  const project = projector(origin, 2);
  const nodes = new Map(raw.elements.filter(e => e.type === 'node').map(e => [e.id, e]));
  const vegetationFeatures = [], rivers = [];
  const elements = preserveOrder ? raw.elements : [...raw.elements].sort((a, b) => a.id - b.id);
  for (const e of elements) {
    const tags = e.tags;
    if (!tags) continue;
    if (e.type === 'node' && tags.natural === 'tree' && Number.isFinite(e.lon) && Number.isFinite(e.lat)) {
      vegetationFeatures.push({ id: e.id, kind: 'tree', a: project([e.lon, e.lat]) });
    }
    if (e.type !== 'way') continue;
    const kind = vegetationKind(tags);
    const water = WATER_WIDTH[tags.waterway];
    if (!kind && !water) continue;
    const geometry = geometryOf(e, nodes);
    if (!geometry?.length) continue;
    const points = geometry.map(p => project([p.lon, p.lat]));
    const [x0, y0] = points[0], [x1, y1] = points.at(-1);
    const closed = points.length >= 4 && x0 === x1 && y0 === y1;
    if (kind && (kind === 'row' ? points.length >= 2 : closed || (preserveOrder && points.length >= 4))) {
      vegetationFeatures.push({ id: e.id, kind, a: points.flat(), park: tags.leisure === 'park' });
    }
    if (typeof water !== 'number' || tags.tunnel === 'culvert' || tags.tunnel === 'yes' ||
        tags.location === 'underground' || tags.intermittent === 'yes') continue;
    const path = points.filter(([x, y], i) => !i || x !== points[i - 1][0] || y !== points[i - 1][1]);
    if (path.length < 2) continue;
    const parsedWidth = /^\d+(?:\.\d+)?(?:\s*m)?$/.test(tags.width ?? '') ? Number.parseFloat(tags.width) : NaN;
    const measured = Number.isFinite(parsedWidth) && parsedWidth > 0 && parsedWidth <= 500;
    rivers.push({ id: 'osm-' + e.id, name: tags.name ?? tags.waterway, points: path, width: measured ? parsedWidth : water });
  }
  return { vegetationFeatures, rivers };
}

export function normalizeOsm(raw, origin, { preserveOrder = false } = {}) {
  if (!Array.isArray(raw?.elements) || raw.remark) throw new Error('Expected a complete OSM JSON snapshot');
  if (!Array.isArray(origin) || origin.length !== 2 || !origin.every(Number.isFinite)) throw new Error('Expected an origin [longitude, latitude]');
  const project = projector(origin);
  const nodes = new Map(raw.elements.filter(e => e.type === 'node').map(e => [e.id, e]));
  const ways = raw.elements.filter(e => e.type === 'way' && (e.tags?.building || Object.hasOwn(CLASSES, e.tags?.highway) || (!preserveOrder && surfaceKind(e.tags))));
  if (!preserveOrder) ways.sort((a, b) => a.id - b.id);
  const buildings = [], roads = [], surfaces = [];
  for (const way of ways) {
    const tags = way.tags;
    const geometry = geometryOf(way, nodes);
    if (!geometry) continue;
    const points = geometry.map(p => project([p.lon, p.lat]));
    if (!preserveOrder) {
      for (let i = points.length - 1; i > 0; i--) {
        if (points[i][0] === points[i - 1][0] && points[i][1] === points[i - 1][1]) points.splice(i, 1);
      }
    }
    const a = points.flat();
    const first = points[0], last = points.at(-1);
    const closed = points.length >= 4 && first[0] === last[0] && first[1] === last[1];
    const kind = surfaceKind(tags);
    if (!preserveOrder && kind && closed) surfaces.push({ id: way.id, kind, a });
    if (tags.building) {
      if (points.length < 4 || (!preserveOrder && !closed)) continue;
      const levels = Number.parseFloat(tags['building:levels']);
      buildings.push({ id: way.id, a, l: Number.isFinite(levels) ? levels : undefined, t: BUILDING_TYPES.has(tags.building) ? tags.building : undefined });
    } else if (points.length >= 2 && Object.hasOwn(CLASSES, tags.highway)) {
      roads.push({ id: way.id, c: CLASSES[tags.highway], a, n: tags.name });
    }
  }
  return { buildings, roads, surfaces, ...(!preserveOrder && normalizeEnvironment(raw, origin)) };
}
