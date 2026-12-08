// Download georeferenced historical maps and aerial photography from the Regione Emilia-Romagna WMS.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchMapRaster } from '../pipeline/wms-map.mjs';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const directory = resolve(toolDirectory, "../cities/parma/maps");
export const BOUNDS = { west: 10.3, south: 44.784, east: 10.356, north: 44.822 };
const WIDTH = 2048;
const HEIGHT = Math.round((WIDTH * ((BOUNDS.north - BOUNDS.south) * 110540)) / ((BOUNDS.east - BOUNDS.west) * 111320 * Math.cos((44.80345 * Math.PI) / 180)));

const MAPS = [
  // Use PNG to preserve transparency in linework overlays.
  { file: "carta-storica-1853.png", service: "carta_storica_regionale_1853", layer: "carta_storica_regionale_1853", title: 'Carta storica regionale 1853 (Carta Topografica Austriaca)', format: 'image/png' },
  { file: 'foto-raf-1943.jpg', service: 'FotoRAF', layer: 'FotoRAF', title: 'Fotografie aeree RAF 1943–44' },
  { file: 'volo-gai-1954.jpg', service: 'voloGAI1954', layer: 'VoloGAI1954', title: 'Volo GAI 1954–55' },
];

mkdirSync(directory, { recursive: true });
for (const c of MAPS) {
  const { bytes: data } = await fetchMapRaster({
    endpoint: `https://servizigis.regione.emilia-romagna.it/wms/${c.service}`,
    layer: c.layer, bounds: BOUNDS, width: WIDTH, height: HEIGHT, format: c.format ?? 'image/jpeg',
  });
  writeFileSync(resolve(directory, c.file), data);
  console.log(`${c.file}: ${(data.length / 1024).toFixed(0)} KB, ${WIDTH}×${HEIGHT}`);
}
writeFileSync(resolve(directory, 'README.md'), `Carte e foto aeree da servizigis.regione.emilia-romagna.it (WMS), Regione Emilia-Romagna, licenza CC BY 4.0.\nRiquadro CRS:84 ${JSON.stringify(BOUNDS)}, ${WIDTH}×${HEIGHT} px.\n${MAPS.map((c) => `${c.file}: ${c.title} (layer ${c.layer})`).join('\n')}\n`);
