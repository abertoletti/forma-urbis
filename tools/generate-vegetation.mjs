// Date modern OSM vegetation using recorded local changes before neighbourhood estimates.
// Reference sites include Parco Ducale (1561, regional heritage record 197002),
// Piazzale della Pace (1998), Stradone (1759–1767) and the ring avenues (1889–1912).
// The resulting scene layer is illustrative. Data © OpenStreetMap contributors, ODbL 1.0.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeEnvironment } from '../pipeline/osm.mjs';
import { generateVegetation, insideRing as inside } from '../pipeline/vegetation.mjs';
import { distancePolyline as distanceLine } from '../src/rendering/paths.js';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(resolve(toolDirectory, '..', p), 'utf8'));
const osm = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const urbanFabric = read("cities/parma/context/dated-urban-fabric.json");
const use = read("cities/parma/context/parma-land-use.json");
// Dated avenues of the heritage layer of the Parma package.
const heritage = read("cities/parma/scenes.json").find((scene) => scene.id === "patrimonio");

const hash = (n) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const bbox = (a) => {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < a.length; i += 2) b = [Math.min(b[0], a[i]), Math.min(b[1], a[i + 1]), Math.max(b[2], a[i]), Math.max(b[3], a[i + 1])];
  return b;
};
const withBbox = (polygons) => polygons.map((p) => ({ p, b: bbox(p[0]) }));
const search = (list, x, y) => list.find(({ p, b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inside(x, y, p[0]) && !p.slice(1).some((f) => inside(x, y, f)));
// Use current OSM outlines for Parco Ducale and Piazzale della Pace.
const urbanBase = read("cities/parma/context/parma-city-osm.json");
const ringDucale = urbanBase.parks.find((p) => p.name === 'Parco Ducale')?.rings[0] ?? null;
const ringPace = urbanBase.parks.find((p) => p.name === 'Piazza della Pace')?.rings[0] ?? null;
const linesOf = (id) => heritage.objects.find((o) => o.id === id)?.geometry.parts.map((g) => g.line) ?? [];
const avenues = linesOf('viali');
const avenue = linesOf('stradone');
const urb1853 = withBbox(use.editions.find((e) => e.year === 1853).classes.urbanized ?? []);
const editionsVegetation = use.editions.filter((e) => e.year > 1853).map((e) => ({ year: e.year, polygons: withBbox(e.classes.urban_vegetation ?? []) }));

// Index nearby dated roads and buildings on a grid.
const grid = new Map();
const cell = (x, y) => `${Math.floor(x / 40)}:${Math.floor(y / 40)}`;
const add = (a, year) => {
  for (let i = 0; i < a.length; i += 2) {
    const k = cell(a[i], a[i + 1]);
    const v = grid.get(k);
    if (v == null || year < v) grid.set(k, year);
  }
};
for (const s of urbanFabric.roads) add(s.a, s.year);
for (const e of urbanFabric.buildings) add(e.a.slice(0, 2), e.year);
const yearNearby = (x, y) => {
  let m = Infinity;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) m = Math.min(m, grid.get(`${Math.floor(x / 40) + dx}:${Math.floor(y / 40) + dy}`) ?? Infinity);
  return m;
};

const rule = { ducale: 0, avenue: 0, avenues: 0, use: 0, nearby: 0, remainder: 0 };
function yearOf(x, y, seed) {
  if (ringPace && inside(x, y, ringPace)) return (rule.pace = (rule.pace ?? 0) + 1, 1996 + Math.round(hash(seed) * 3));
  if (ringDucale && inside(x, y, ringDucale)) return (rule.ducale++, 1561 + Math.round(hash(seed) * 3));
  if (avenue.some((l) => distanceLine(x, y, l) < 24)) return (rule.avenue++, 1759 + Math.round(hash(seed) * 8));
  if (avenues.some((l) => distanceLine(x, y, l) < 26)) return (rule.avenues++, 1889 + Math.round(hash(seed) * 23));
  const ed = editionsVegetation.find((e) => search(e.polygons, x, y));
  if (ed) {
    const before = ed.year === 1977 ? 1950 : editionsVegetation[editionsVegetation.indexOf(ed) - 1].year;
    return (rule.use++, Math.round(before + hash(seed) * (ed.year - before)));
  }
  const nearby = yearNearby(x, y);
  if (Number.isFinite(nearby)) {
    const min = search(urb1853, x, y) ? -Infinity : 1853;
    return (rule.nearby++, Math.max(min, nearby) + 2 + Math.round(hash(seed) * 6));
  }
  return (rule.remainder++, 2015 + Math.round(hash(seed) * 8));
}

const { vegetationFeatures } = normalizeEnvironment(osm, [10.33065, 44.80345], { preserveOrder: true });
const { trees, lawns, woods } = generateVegetation(vegetationFeatures, yearOf);

writeFileSync(
  resolve(toolDirectory, "../cities/parma/context/dated-vegetation.json"),
  JSON.stringify({
    description: 'Verde datato: alberi, filari, parchi, prati e boschi di oggi (OpenStreetMap) con un anno di comparsa. Parco Ducale 1561, Stradone 1759–1767 e viali 1889–1912 da fonti; il resto da uso del suolo e dal tessuto vicino, in modo illustrativo.',
    license: 'OpenStreetMap contributors (ODbL); uso del suolo Regione Emilia-Romagna (CC BY 4.0)',
    sources: ['Catalogo del patrimonio culturale dell’Emilia-Romagna, scheda 197002 (Giardino ducale)', "scenes/dated-heritage.json: Stradone e viali"],
    rules: rule,
    format_trees: 'x, y, anno, taglia (0–1) ripetuti',
    trees,
    lawns,
    woods,
  }),
);
console.log(`Alberi ${trees.length / 4}, prati ${lawns.length}, boschi ${woods.length}`, rule);

/* Overpass query for the urban fabric bounds:
[out:json][timeout:160];(node["natural"="tree"](44.768,10.272,44.842,10.392);way["natural"="tree_row"](44.768,10.272,44.842,10.392);
way["natural"="wood"](44.768,10.272,44.842,10.392);way["landuse"~"^(forest|grass|meadow|farmland|orchard|vineyard)$"](44.768,10.272,44.842,10.392);
way["leisure"~"^(park|garden)$"](44.768,10.272,44.842,10.392););out geom;
*/
