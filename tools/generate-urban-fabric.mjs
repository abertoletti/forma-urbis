// Assign illustrative construction periods to modern Parma buildings and streets using historical walls, surveys and census data.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateDatedFabric } from '../pipeline/urban-fabric.mjs';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(resolve(toolDirectory, '..', p), 'utf8'));
const urbanFabric = read("scenes/geometry/urban-fabric-osm.json");
const use = read("scenes/geometry/parma-land-use.json");
const walls = existsSync(resolve(toolDirectory, "../scenes/research/historical-walls.json")) ? read("scenes/research/historical-walls.json") : { walls: [] };
const istat = existsSync(resolve(toolDirectory, "../scenes/geometry/parma-census-sections.json")) ? read("scenes/geometry/parma-census-sections.json") : null;
const profile = read('scenes/research/parma-fabric-profile.json');
const channels = read('scenes/piazza-ghiaia.json').objects.filter(o => o.shift).map(o => ({
  line: o.geometry[0].line,
  radius: (o.shift.width_riverbed ?? o.geometry[0].width) / 2 + 4,
  year: o.phases.find(f => f.type === 'demolition').year + 1,
}));
const base = read('scenes/geometry/parma-city-osm.json');
const constraints = (walls.constraints ?? []).map(v => {
  const feature = [...base.references, ...base.named_buildings].find(e => e.osm === v.osm);
  if (!feature) throw new Error(`Missing reference footprint ${v.osm}`);
  const ring = feature.rings[0];
  const line = Array.from({ length: ring.length / 2 }, (_, i) => ring.slice(i * 2, i * 2 + 2));
  return { ...v, ring, line };
});
const { buildings, roads, rules } = generateDatedFabric(urbanFabric, {
  ...profile, use, walls, istat, constraints, channels,
});
writeFileSync(
  process.argv[2] ?? resolve(toolDirectory, "../scenes/geometry/dated-urban-fabric.json"),
  JSON.stringify({
    description: 'Tessuto anonimo datato: sagome OSM attuali con un’epoca di comparsa ricavata da cinte storiche, uso del suolo 1853–2023 e censimento ISTAT 2011. Forme e altezze illustrative; le proporzioni per periodo seguono le fonti.',
    rules: { ...rules, u1853: rules.survey, survey: undefined },
    sources: ['OpenStreetMap (ODbL)', 'Regione Emilia-Romagna, uso del suolo (CC BY 4.0)', ...(istat ? [istat.source] : []), ...(walls.source ? [walls.source] : [])],
    buildings,
    roads,
  }),
);
console.log(`Edifici ${buildings.length}, strade ${roads.length}`, rules);
