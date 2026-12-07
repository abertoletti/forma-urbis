import { yearIndex, yearFromIndex } from '../protocol/engine.mjs';
import { distancePolyline } from '../src/rendering/paths.js';

const hash = (n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const interpolateYear = (from, to, share) => {
  const start = yearIndex(from);
  return yearFromIndex(Math.round(start + share * (yearIndex(to) - start)));
};

function inside(x, y, ring) {
  let d = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
const insidePolygon = (x, y, poli) => inside(x, y, poli[0]) && !poli.slice(1).some((opening) => inside(x, y, opening));
const bbox = (ring) => {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ring.length; i += 2) b = [Math.min(b[0], ring[i]), Math.min(b[1], ring[i + 1]), Math.max(b[2], ring[i]), Math.max(b[3], ring[i + 1])];
  return b;
};
const withBbox = (polygons) => polygons.map((p) => ({ p, b: bbox(p[0]) }));
const search = (list, x, y) => list.find(({ p, b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && insidePolygon(x, y, p));
const centroid = (a) => {
  let sx = 0;
  let sy = 0;
  const n = a.length / 2;
  for (let i = 0; i < a.length; i += 2) (sx += a[i]), (sy += a[i + 1]);
  return [sx / n, sy / n];
};

// ISTAT 2011 age classes range from E8 (before 1919) to E16 (after 2005).
const PERIODS = [
  { field: 'E8', from: 1854, a: 1918 },
  { field: 'E9', from: 1919, a: 1945 },
  { field: 'E10', from: 1946, a: 1960 },
  { field: 'E11', from: 1961, a: 1970 },
  { field: 'E12', from: 1971, a: 1980 },
  { field: 'E13', from: 1981, a: 1990 },
  { field: 'E14', from: 1991, a: 2000 },
  { field: 'E15', from: 2001, a: 2005 },
  { field: 'E16', from: 2006, a: 2011 },
];
export function buildingHeight(year, e) {
  if (e.l) return Math.min(60, Math.max(3, e.l * 3.3));
  if (['garage', 'garages', 'shed', 'roof'].includes(e.t)) return 3;
  if (['industrial', 'warehouse'].includes(e.t)) return 8 + hash(e.id) * 3;
  const [min, max] = year < 1600 ? [8, 12] : year < 1853 ? [10, 15] : year < 1919 ? [11, 16] : year < 1946 ? [12, 18] : year < 1971 ? [15, 24] : year < 1991 ? [11, 19] : [9, 15];
  return Math.round((min + hash(e.id + 7) * (max - min)) * 10) / 10;
}

// Historic extents constrain an illustrative reconstruction based on current footprints.
// City documents supply the surveys, masks, and explicit local dating assumptions.
export function generateDatedFabric(urbanFabric, {
  use, walls = { walls: [] }, istat, constraints = [], channels = [],
  center, corePlacement, surveyYear, firstLaterSurveyFrom, buildingFallback,
  emptyCensusFallback, roadFallback, historicRoads = [],
}) {
  const yearMin = (x, y) => Math.max(-Infinity, ...channels.filter(a =>
    distancePolyline(x, y, a.line) < a.radius).map(a => a.year));
  // Process historical enclosures from the oldest to the newest.
  const earliestSurvey = withBbox(use.editions.find(e => e.year === surveyYear)?.classes.urbanized ?? []);
  const wallsSorted = walls.walls
    .slice()
    .sort((a, b) => a.year - b.year)
    .map((c) => ({ ...c, polygons: (c.use_reference_survey ?? c.use_1853) ? earliestSurvey : withBbox([[c.ring.flat()]]) }));
  const wallOf = (x, y) => (search(earliestSurvey, x, y) ? wallsSorted.find((c) => search(c.polygons, x, y)) : null);
  const yearInWall = (c, id) => (c.fill_until ? interpolateYear(c.year, c.fill_until, hash(id + 3)) : c.year);
  const editionsModern = use.editions.filter((e) => e.year > surveyYear).map((e) => ({ year: e.year, polygons: withBbox(Object.entries(e.classes).filter(([c]) => c !== "urban_vegetation").flatMap(([, v]) => v)) }));

  const sections = istat ? istat.sections.map((s) => ({ ...s, polygon: withBbox(s.polygons)[0] ? withBbox(s.polygons) : [] })) : [];

  // Combine the walled footprint with the reference survey.
  const rule = { wall: 0, survey: 0, istat: 0, use: 0, remainder: 0 };
  const fromIstat = new Map(); // Census section → buildings
  const result = new Map();
  for (const e of urbanFabric.buildings) {
    const [x, y] = centroid(e.a);
    const wall = wallOf(x, y);
    if (wall) {
      // Optionally place a fraction of the core before the first enclosure year.
      const core = corePlacement && wall === wallsSorted[0] && Math.hypot(x - center[0], y - center[1]) < corePlacement.radius && hash(e.id + 11) < corePlacement.fraction;
      result.set(e, core ? yearFromIndex(yearIndex(wall.year) - corePlacement.leadYears) : yearInWall(wall, e.id));
      if (core) rule.core = (rule.core ?? 0) + 1;
      rule.wall++;
      continue;
    }
    const sez = istat && sections.find((s) => s.polygon.length && search(s.polygon, x, y));
    if (sez) {
      const list = fromIstat.get(sez) ?? [];
      list.push({ e, distance: Math.hypot(x - center[0], y - center[1]), inSurvey: Boolean(search(earliestSurvey, x, y)) });
      fromIstat.set(sez, list);
      continue;
    }
    if (search(earliestSurvey, x, y)) {
      result.set(e, surveyYear);
      rule.survey++;
      continue;
    }
    const ed = editionsModern.find((ed) => search(ed.polygons, x, y));
    if (ed) {
      // A survey provides an upper bound on the date of a building.
      const previous = editionsModern[editionsModern.indexOf(ed) - 1]?.year ?? firstLaterSurveyFrom ?? surveyYear;
      result.set(e, interpolateYear(previous, ed.year, hash(e.id)));
      rule.use++;
      continue;
    }
    if (!buildingFallback) continue;
    result.set(e, interpolateYear(...buildingFallback, hash(e.id)));
    rule.remainder++;
  }

  // Distribute the ISTAT age classes within each census section.
  for (const [sez, list] of fromIstat) {
    list.sort((a, b) => a.distance - b.distance);
    const counts = PERIODS.map((p) => Math.max(0, Number((sez.data ?? sez.date)?.[p.field]) || 0));
    const total = counts.reduce((s, c) => s + c, 0);
    if (!total) {
      for (const { e, inSurvey } of list) if (inSurvey || emptyCensusFallback != null) result.set(e, inSurvey ? surveyYear : emptyCensusFallback);
      continue;
    }
    let k = 0;
    list.forEach(({ e, inSurvey }, i) => {
      // Use the cumulative share within each section to select its building period.
      const elevation = ((i + 0.5) / list.length) * total;
      let cumulative = 0;
      k = counts.findIndex((c) => (cumulative += c) >= elevation);
      const p = PERIODS[Math.max(0, k)];
      const year = p.field === 'E8' && inSurvey ? surveyYear : interpolateYear(p.from, p.a, hash(e.id));
      result.set(e, year);
      rule.istat++;
    });
  }

  // Allow scattered settlements on roads outside the city walls.
  for (const b of walls.villages ?? []) {
    for (const [e, year] of result) {
      if (year <= b.end_year || hash(e.id + 29) >= b.elevation) continue;
      const [x, y] = centroid(e.a);
      if (!b.lines.some((l) => distancePolyline(x, y, l) < b.radius)) continue;
      result.set(e, interpolateYear(b.year_from, b.end_year, hash(e.id + 31)));
      rule.villages = (rule.villages ?? 0) + 1;
    }
  }

  // Reserve the footprints and surrounding bands of dated sites.
  const constrainedYear = (x, y, year) => {
    for (const v of constraints) {
      if (inside(x, y, v.ring)) return Math.max(year, v.inside_from);
      if (distancePolyline(x, y, v.line) < v.band) return Math.max(year, v.band_from);
    }
    return year;
  };
  for (const [e, year] of result) {
    const nextValue = constrainedYear(...centroid(e.a), year);
    if (nextValue !== year) {
      result.set(e, nextValue);
      rule.constraints = (rule.constraints ?? 0) + 1;
    }
  }

  // Date a street from nearby buildings or its enclosing city wall.
  const grid = new Map();
  const cell = (x, y) => `${Math.floor(x / 60)}:${Math.floor(y / 60)}`;
  for (const [e, year] of result) {
    const [x, y] = centroid(e.a);
    const k = cell(x, y);
    grid.set(k, Math.min(grid.get(k) ?? Infinity, year));
  }
  const yearNearby = (x, y) => {
    let m = Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) m = Math.min(m, grid.get(`${Math.floor(x / 60) + dx}:${Math.floor(y / 60) + dy}`) ?? Infinity);
    return m;
  };
  const roads = urbanFabric.roads.flatMap((s) => {
    const [x, y] = centroid(s.a);
    const wall = wallOf(x, y);
    let year = wall ? Math.min(wall.year, yearNearby(x, y)) : yearNearby(x, y);
    const route = historicRoads.find(({ prefix }) => s.n?.startsWith(prefix));
    if (route) year = Math.min(year, route.year);
    if (!Number.isFinite(year)) year = roadFallback ?? Infinity;
    if (!route?.crossesChannels) year = Math.max(year, yearMin(x, y));
    return Number.isFinite(year) ? [{ c: s.c, a: s.a, year }] : [];
  });

  const buildings = urbanFabric.buildings.flatMap((e) => {
    if (!result.has(e)) return [];
    const year = Math.max(result.get(e), yearMin(...centroid(e.a)));
    if (year !== result.get(e)) rule.channel = (rule.channel ?? 0) + 1;
    return [{ id: e.id, a: e.a, year, h: buildingHeight(year, e) }];
  });
  return { rules: rule, buildings, roads };
}

export function generateModernFabric(urbanFabric, year) {
  return {
    surfaces: urbanFabric.surfaces ?? [],
    buildings: urbanFabric.buildings.map(e => ({ id: e.id, a: e.a, year, h: buildingHeight(year, e) })),
    roads: urbanFabric.roads.map(s => ({ c: s.c, a: s.a, year })),
  };
}
