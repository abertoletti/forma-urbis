// Convert Parma 2011 ISTAT census sections from WGS84 GeoJSON into local coordinates. E8–E16 count residential buildings by age. Run node tools/convert-census.mjs INPUT.geojson. Source: ISTAT territorial boundaries and census variables, CC BY 4.0.
// Source: https://www.istat.it/storage/cartografia/basi_territoriali/WGS_84_UTM/2011/R08_11_WGS84.zip
// Source: https://www.istat.it/storage/cartografia/variabili-censuarie/dati-cpa_2011.zip

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const ORIGIN = { lat: 44.80345, lon: 10.33065 };
const kx = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const ky = 110540;
const gj = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const FIELDS = ['P1', 'E1', 'E3', 'E8', 'E9', 'E10', 'E11', 'E12', 'E13', 'E14', 'E15', 'E16'];
const sections = [];
for (const f of gj.features) {
  const p = f.properties;
  if (p.E8 == null && p.E3 == null) continue;
  const polygons = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((poli) => poli.map((ring) => ring.flatMap(([lon, lat]) => [Math.round((lon - ORIGIN.lon) * kx), Math.round((lat - ORIGIN.lat) * ky)])));
  // Keep sections intersecting the approximately 9.5 × 8 km extent of the urban fabric.
  const xs = polygons.flatMap((pp) => pp[0].filter((_, i) => i % 2 === 0));
  const ys = polygons.flatMap((pp) => pp[0].filter((_, i) => i % 2 === 1));
  if (Math.max(...xs) < -5000 || Math.min(...xs) > 5000 || Math.max(...ys) < -4200 || Math.min(...ys) > 4300) continue;
  sections.push({ id: String(p.SEZ2011), polygons, data: Object.fromEntries(FIELDS.map((c) => [c, Number(p[c]) || 0])) });
}
writeFileSync(
  resolve(toolDirectory, "../cities/parma/context/parma-census-sections.json"),
  JSON.stringify({
    source: 'ISTAT, censimento 2011: sezioni di censimento e variabili sull’età degli edifici residenziali (CC BY 4.0)',
    legend: { E8: 'prima del 1919', E9: '1919–1945', E10: '1946–1960', E11: '1961–1970', E12: '1971–1980', E13: '1981–1990', E14: '1991–2000', E15: '2001–2005', E16: 'dopo il 2005', P1: 'popolazione residente', E3: 'edifici a uso residenziale' },
    sections,
  }),
);
console.log(`Sezioni ${sections.length}`);
