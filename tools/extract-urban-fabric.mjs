// Legacy Parma entry point for the shared OpenStreetMap importer.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchOsm, normalizeOsm, OSM_CREDIT, OSM_LICENSE } from '../pipeline/osm.mjs';

const origin = [10.33065, 44.80345];
export const BBOX = [44.768, 10.272, 44.842, 10.392];
const cache = process.argv[2];
const file = cache && join(cache, 'tessuto-grezzo.json');
const cached = file && await readFile(file, 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
const raw = cached ? JSON.parse(cached) : await fetchOsm(BBOX);
if (file && !cached) {
  await mkdir(cache, { recursive: true });
  await writeFile(file, JSON.stringify(raw));
}

const { buildings, roads } = normalizeOsm(raw, origin, { preserveOrder: true });
await writeFile(new URL('../cities/parma/context/urban-fabric-osm.json', import.meta.url), JSON.stringify({
  description: 'Edifici e strade attuali di tutta Parma da OpenStreetMap, coordinate locali (x est, y nord, metri). Base del tessuto datato.',
  license: `Dati ${OSM_CREDIT}, ${OSM_LICENSE}`,
  extraction_date: raw.osm3s?.timestamp_osm_base?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
  origin_wgs84: { lat: origin[1], lon: origin[0] },
  bbox_wgs84: BBOX,
  buildings,
  roads,
}));
console.log(`Buildings: ${buildings.length}, roads: ${roads.length}`);
