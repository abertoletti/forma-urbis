// Extract current OSM footprints around Piazza Duomo and convert them into the scene reference system. Data © OpenStreetMap contributors, ODbL 1.0.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const destination = resolve(toolDirectory, "../cities/parma/context/piazza-duomo-osm.json");

// Use the WGS84 centre of Piazza Duomo as the origin.
const ORIGIN = { lat: 44.80345, lon: 10.33065 };
const RADIUS = 140;

const QUERY = `[out:json][timeout:25];
(
  way["building"](around:${RADIUS},${ORIGIN.lat},${ORIGIN.lon});
  relation["building"](around:${RADIUS},${ORIGIN.lat},${ORIGIN.lon});
  way["highway"="pedestrian"](around:${RADIUS},${ORIGIN.lat},${ORIGIN.lon});
);
out geom;`;

// OSM feature IDs in the scene were checked on 11 November 2026.
const ROLES = {
  'way/179584053': 'cattedrale',
  'way/256827723': 'battistero',
  'way/1116016670': 'campanile-duomo',
  'way/25646460': 'piazza-duomo',
  'way/25933695': 'piazzale-battistero',
  'relation/9068691': "palace-vescovile",
};

async function load() {
  const file = process.argv[2];
  if (file) return JSON.parse(readFileSync(file, 'utf8'));
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'parma-nel-tempo-dev/0.1' },
    body: 'data=' + encodeURIComponent(QUERY),
  });
  if (!response.ok) throw new Error(`Overpass ${response.status}`);
  return response.json();
}

const kx = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const ky = 110540;
// Round east and north coordinates in metres to the nearest decimetre.
const project = (p) => [
  Math.round((p.lon - ORIGIN.lon) * kx * 10) / 10,
  Math.round((p.lat - ORIGIN.lat) * ky * 10) / 10,
];

function relationRings(rel) {
  // Join outer way segments into closed rings.
  const axisSections = rel.members.filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry).map((m) => m.geometry.map(project));
  const rings = [];
  while (axisSections.length) {
    let ring = axisSections.shift();
    let changed = true;
    while (changed && !equal(ring[0], ring.at(-1))) {
      changed = false;
      for (let i = 0; i < axisSections.length; i++) {
        const t = axisSections[i];
        if (equal(ring.at(-1), t[0])) ring = ring.concat(t.slice(1));
        else if (equal(ring.at(-1), t.at(-1))) ring = ring.concat(t.slice(0, -1).reverse());
        else continue;
        axisSections.splice(i, 1);
        changed = true;
        break;
      }
    }
    rings.push(ring);
  }
  return rings;
}
const equal = (a, b) => a[0] === b[0] && a[1] === b[1];

const raw = await load();
const elements = [];
for (const e of raw.elements) {
  const key = `${e.type}/${e.id}`;
  const t = e.tags ?? {};
  const road = t.highway === 'pedestrian' && t.area !== 'yes' && t.place !== 'square';
  let rings;
  if (e.type === 'way') rings = [e.geometry.map(project)];
  else if (e.type === 'relation') rings = relationRings(e);
  else continue;
  elements.push({
    osm: key,
    role: ROLES[key] ?? (road ? "road" : t.building ? "context" : 'spazio'),
    name: t.name ?? null,
    type: road ? "line" : "polygon",
    height_osm: t.height ? Number(t.height) : null,
    rings,
  });
}

mkdirSync(dirname(destination), { recursive: true });
writeFileSync(
  destination,
  JSON.stringify(
    {
      description: 'Sagome attuali da OpenStreetMap in coordinate locali. Stato rilevato, non medievale.',
      license: 'Dati © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
      extraction_date: new Date().toISOString().slice(0, 10),
      origin_wgs84: ORIGIN,
      projection: 'Equirettangolare locale: x = Δlon·111320·cos(lat0), y = Δlat·110540, metri. Scarto stimato < 0,1% entro 150 m.',
      query_overpass: QUERY,
      elements,
    },
    null,
    0,
  ),
);
console.log(`Scritti ${elements.length} elementi in ${destination}`);
