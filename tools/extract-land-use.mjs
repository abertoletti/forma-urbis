// Fetch dated land-use editions from the regional WFS and convert their polygons into city coordinates.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const destination = resolve(toolDirectory, "../cities/parma/context/parma-land-use.json");
const ORIGIN = { lat: 44.80345, lon: 10.33065 };
const BBOX = { s: 44.78, w: 10.29, n: 44.83, e: 10.37 };
const WFS = 'https://servizigis.regione.emilia-romagna.it/wfs/uso_del_suolo';

const EDITIONS = [
  { year: 1853, label: '1853 (Carta Topografica Austriaca)', type: "portale_uso_del_suolo:_853_uso_suolo_storico_poligoni", storica: true },
  { year: 1977, label: '1976–78', type: "portale_uso_del_suolo:_976_78_uso_del_suolo_ed2024" },
  { year: 1994, label: '1994', type: "portale_uso_del_suolo:_994_uso_suolo_ed2021" },
  { year: 2003, label: '2003', type: "portale_uso_del_suolo:_003_uso_suolo_ed2021" },
  { year: 2008, label: '2008', type: "portale_uso_del_suolo:_008_uso_suolo_ed2018" },
  { year: 2014, label: '2014', type: "portale_uso_del_suolo:_014_uso_suolo_ed2018" },
  { year: 2017, label: '2017', type: "portale_uso_del_suolo:_017_uso_suolo_ed2020" },
  { year: 2020, label: '2020', type: "portale_uso_del_suolo:_020_uso_suolo_ed2023" },
  { year: 2023, label: '2023', type: "portale_uso_del_suolo:_023_uso_suolo_ed2025" },
];

const filterModern = `<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0" xmlns:gml="http://www.opengis.net/gml/3.2"><fes:And><fes:BBOX><fes:ValueReference>SHAPE</fes:ValueReference><gml:Envelope srsName="urn:ogc:def:crs:EPSG::4326"><gml:lowerCorner>${BBOX.s} ${BBOX.w}</gml:lowerCorner><gml:upperCorner>${BBOX.n} ${BBOX.e}</gml:upperCorner></gml:Envelope></fes:BBOX><fes:PropertyIsEqualTo><fes:ValueReference>COD_1</fes:ValueReference><fes:Literal>1</fes:Literal></fes:PropertyIsEqualTo><fes:PropertyIsNotEqualTo><fes:ValueReference>COD_TOT</fes:ValueReference><fes:Literal>1222</fes:Literal></fes:PropertyIsNotEqualTo></fes:And></fes:Filter>`;

function url(ed) {
  const p = new URLSearchParams({ service: 'WFS', version: '2.0.0', request: 'GetFeature', typeNames: ed.type, outputFormat: 'GEOJSON', srsName: 'urn:ogc:def:crs:EPSG::4326' });
  if (ed.storica) p.set('bbox', `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e},urn:ogc:def:crs:EPSG::4326`);
  else p.set('FILTER', filterModern);
  return `${WFS}?${p}`;
}

const kx = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const ky = 110540;
const project = ([lon, lat]) => [(lon - ORIGIN.lon) * kx, (lat - ORIGIN.lat) * ky];

/** Simplify in local metres using Douglas–Peucker. */
function simplify(pts, tol) {
  if (pts.length <= 4) return pts;
  // Split a closed ring at its farthest point and simplify both paths.
  const [x0, y0] = pts[0];
  const [xn, yn] = pts[pts.length - 1];
  if (x0 === xn && y0 === yn) {
    let k = 1;
    for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i][0] - x0, pts[i][1] - y0) > Math.hypot(pts[k][0] - x0, pts[k][1] - y0)) k = i;
    const a = simplifyOpen(pts.slice(0, k + 1), tol);
    const b = simplifyOpen(pts.slice(k), tol);
    return [...a, ...b.slice(1)];
  }
  return simplifyOpen(pts, tol);
}
function simplifyOpen(pts, tol) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const pier = [[0, pts.length - 1]];
  while (pier.length) {
    const [a, b] = pier.pop();
    let max = 0;
    let idx = -1;
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const l = Math.hypot(bx - ax, by - ay) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * pts[i][0] - (bx - ax) * pts[i][1] + bx * ay - by * ax) / l;
      if (d > max) [max, idx] = [d, i];
    }
    if (max > tol) {
      keep[idx] = 1;
      pier.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = (pts) => Math.abs(pts.reduce((s, [x, y], i) => s + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0) / 2);
const flatten = (pts) => pts.flatMap(([x, y]) => [Math.round(x), Math.round(y)]);

function category(props, storica) {
  if (storica) {
    const v = String(props.VALUE ?? '');
    return v.startsWith('1') ? "urbanized" : v.startsWith('5') ? "waterways" : null;
  }
  return { 1: "residential", 2: "industrial", 3: "sites", 4: "urban_vegetation" }[props.COD_2] ?? null;
}

async function download(ed) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url(ed), { headers: { 'User-Agent': 'parma-nel-tempo-dev/0.1' } });
    if (r.ok) return r.json();
    console.warn(`${ed.label}: HTTP ${r.status}, nuovo tentativo`);
    await new Promise((ok) => setTimeout(ok, 3000 * (attempt + 1)));
  }
  throw new Error(`Edizione ${ed.label} non disponibile`);
}

const editions = [];
for (const ed of process.env.ONLY ? EDITIONS.filter((e) => String(e.year) === process.env.ONLY) : EDITIONS) {
  const gj = await download(ed);
  const classes = {};
  let n = 0;
  for (const f of gj.features) {
    const c = category(f.properties, ed.storica);
    if (!c) continue;
    const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poli of polygons) {
      const rings = poli.map((r) => simplify(r.map(project), ed.storica ? 4 : 1.5)).filter((r) => r.length >= 4);
      if (!rings.length || area(rings[0]) < 150) continue;
      // Limit coverage to the approximately 6 × 5 km city view.
      const [cx, cy] = rings[0].reduce((s, p) => [s[0] + p[0] / rings[0].length, s[1] + p[1] / rings[0].length], [0, 0]);
      if (Math.abs(cx) > 3400 || Math.abs(cy) > 3000) continue;
      (classes[c] ??= []).push(rings.map(flatten));
      n++;
    }
  }
  editions.push({ year: ed.year, label: ed.label, level_wfs: ed.type, classes });
  console.log(`${ed.label}: ${n} poligoni`);
}

mkdirSync(dirname(destination), { recursive: true });
writeFileSync(
  destination,
  JSON.stringify({
    description: 'Costruito documentato per edizione: uso del suolo della Regione Emilia-Romagna, classi «territori modellati artificialmente» (strade escluse). 1853: urbanizzato e acque della copertura storica.',
    source: 'Regione Emilia-Romagna, Database dell’uso del suolo (WFS servizigis.regione.emilia-romagna.it/wfs/uso_del_suolo)',
    license: 'CC BY 4.0, Regione Emilia-Romagna',
    extraction_date: new Date().toISOString().slice(0, 10),
    origin_wgs84: ORIGIN,
    notes: 'Geometrie semplificate (tolleranza 1,5 m; 4 m per il 1853) e arrotondate al metro. Fotointerpretazione con unità minima cartografabile: i contorni sono generalizzati. Ogni poligono è [esterno, …fori].',
    editions,
  }),
);
console.log(`Scritto ${destination}`);
