// Extract present-day buildings, waterways, squares and parks in central Parma. Coordinates are local metres. Data © OpenStreetMap contributors, ODbL 1.0.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const destination = resolve(toolDirectory, "../cities/parma/context/parma-city-osm.json");
const ORIGIN = { lat: 44.80345, lon: 10.33065 };
const BBOX = [44.7885, 10.3115, 44.8135, 10.3445]; // sud, ovest, nord, est
// City landmarks with OSM identifiers checked on 11 November 2026.
const REFERENCES = {
  way: [651839804, 651830211, 432858748, 1279629538, 1173980943, 432859949, 25648309, 652080821, 25683090, 186277406, 124245410, 124245411, 124245413, 840960471, 840960472, 652460601],
  relation: [5425923, 9066514, 9075142, 9069179, 2398426],
};

const QUERY = `[out:json][timeout:120];
(
  way["building"](${BBOX});
  relation["building"](${BBOX});
  way["waterway"="river"](${BBOX});
  way["natural"="water"](${BBOX});
  relation["natural"="water"](${BBOX});
  way["place"="square"](${BBOX});
  way["leisure"="park"](${BBOX});
  relation["leisure"="park"](${BBOX});
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified|pedestrian|living_street|trunk)$"](${BBOX});
);
out geom;
(
  way(id:${REFERENCES.way.join(',')});
  relation(id:${REFERENCES.relation.join(',')});
);
out geom;`;

const SERVER = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

async function load() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2], 'utf8'));
  let wait = 4000;
  for (let attempt = 0; attempt < 6; attempt++) {
    const server = SERVER[attempt % SERVER.length];
    try {
      const r = await fetch(server, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'parma-nel-tempo-dev/0.1' },
        body: 'data=' + encodeURIComponent(QUERY),
      });
      if (r.ok) return await r.json();
      console.warn(`${server}: ${r.status}, nuovo tentativo fra ${wait / 1000} s`);
    } catch (e) {
      console.warn(`${server}: ${e.message}`);
    }
    await new Promise((ok) => setTimeout(ok, wait));
    wait *= 2;
  }
  throw new Error('Overpass non disponibile');
}

const kx = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const ky = 110540;
// Flatten coordinates to alternating east and north values rounded to half a metre.
const flatten = (geom) => geom.flatMap((p) => [Math.round((p.lon - ORIGIN.lon) * kx * 2) / 2, Math.round((p.lat - ORIGIN.lat) * ky * 2) / 2]);

function relationRings(rel, role = 'outer') {
  const axisSections = (rel.members ?? []).filter((m) => m.type === 'way' && (m.role || 'outer') === role && m.geometry).map((m) => m.geometry);
  const rings = [];
  const equal = (a, b) => a.lat === b.lat && a.lon === b.lon;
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

const raw = await load();
const out = { roads: [], buildings: [], buildings_id: [], named_buildings: [], references: [], waterways: [], rivers: [], squares: [], parks: [] };
const idReferences = new Set([...REFERENCES.way.map((i) => `way/${i}`), ...REFERENCES.relation.map((i) => `relation/${i}`)]);
const seen = new Set();
for (const e of raw.elements) {
  const t = e.tags ?? {};
  const rings = e.type === 'way' ? [e.geometry] : e.type === 'relation' ? relationRings(e) : [];
  const flat = rings.filter((a) => a && a.length >= 2).map(flatten);
  if (!flat.length) continue;
  const key = `${e.type}/${e.id}`;
  if (idReferences.has(key) && !out.references.some((r) => r.osm === key)) out.references.push({ osm: key, name: t.name ?? null, tag: Object.fromEntries(Object.entries(t).filter(([k]) => ['building', 'historic', 'barrier', 'bridge', 'place', 'amenity', 'leisure'].includes(k))), rings: flat });
  if (seen.has(key)) continue;
  seen.add(key);
  if (t.highway && !t.building && t.area !== 'yes') {
    out.roads.push(flat[0]);
    continue;
  }
  if (t.building) {
    for (const p of flat) {
      if (p.length < 8) continue;
      out.buildings.push(p);
      out.buildings_id.push(`${e.type}/${e.id}`);
    }
    if (t.name) out.named_buildings.push({ osm: `${e.type}/${e.id}`, name: t.name, rings: flat });
  } else if (t.waterway === 'river') out.rivers.push({ osm: `${e.type}/${e.id}`, name: t.name ?? null, line: flat[0] });
  else if (t.natural === 'water') out.waterways.push({ osm: `${e.type}/${e.id}`, name: t.name ?? null, rings: flat });
  else if (t.place === 'square') out.squares.push({ osm: `${e.type}/${e.id}`, name: t.name ?? null, rings: flat });
  else if (t.leisure === 'park') out.parks.push({ osm: `${e.type}/${e.id}`, name: t.name ?? null, rings: flat });
}

mkdirSync(dirname(destination), { recursive: true });
writeFileSync(
  destination,
  JSON.stringify({
    description: 'Base attuale del centro di Parma da OpenStreetMap, in coordinate locali (x est, y nord, metri). Stato attuale, non storico.',
    license: 'Dati © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
    extraction_date: new Date().toISOString().slice(0, 10),
    origin_wgs84: ORIGIN,
    bbox_wgs84: BBOX,
    projection: 'Equirettangolare locale: x = Δlon·111320·cos(lat0), y = Δlat·110540. Scarto stimato < 0,2% entro 1,5 km.',
    query_overpass: QUERY,
    ...out,
  }),
);
console.log(`Strade ${out.roads.length}, riferimenti ${out.references.length}, edifici ${out.buildings.length}, nominati ${out.named_buildings.length}, fiumi ${out.rivers.length}, acque ${out.waterways.length}, piazze ${out.squares.length}, parchi ${out.parks.length}`);
