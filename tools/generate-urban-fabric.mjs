// Assign illustrative construction periods to modern Parma buildings and streets using historical walls, surveys and census data.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateDatedFabric } from '../pipeline/urban-fabric.mjs';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(resolve(toolDirectory, '..', p), 'utf8'));
const urbanFabric = read("cities/parma/context/urban-fabric-osm.json");
const use = read("cities/parma/context/parma-land-use.json");
const walls = existsSync(resolve(toolDirectory, "../cities/parma/context/historical-walls.json")) ? read("cities/parma/context/historical-walls.json") : { walls: [] };
const istat = existsSync(resolve(toolDirectory, "../cities/parma/context/parma-census-sections.json")) ? read("cities/parma/context/parma-census-sections.json") : null;
const profile = read('cities/parma/context/fabric-profile.json');
// Former river channels of the package (objects with a channelShift effect) stay free of buildings
// until the year after the river leaves them.
const channels = read('cities/parma/scenes.json').flatMap(scene => scene.objects).filter(o => o.effect?.type === 'channelShift').map(o => ({
  line: o.geometry.parts[0].line,
  radius: (o.effect.riverbedWidth ?? o.geometry.parts[0].width) / 2 + 4,
  year: o.phases.find(f => f.type === 'demolition').year + 1,
}));
const base = read('cities/parma/context/parma-city-osm.json');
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
  process.argv[2] ?? resolve(toolDirectory, "../cities/parma/context/dated-urban-fabric.json"),
  JSON.stringify({
    description: 'Tessuto anonimo datato: sagome OSM attuali con un’epoca di comparsa ricavata da cinte storiche, uso del suolo 1853–2023 e censimento ISTAT 2011. Forme e altezze illustrative; le proporzioni per periodo seguono le fonti.',
    rules: { ...rules, u1853: rules.survey, survey: undefined },
    sources: ['OpenStreetMap (ODbL)', 'Regione Emilia-Romagna, uso del suolo (CC BY 4.0)', ...(istat ? [istat.source] : []), ...(walls.source ? [walls.source] : [])],
    buildings,
    roads,
  }),
);
console.log(`Edifici ${buildings.length}, strade ${roads.length}`, rules);
