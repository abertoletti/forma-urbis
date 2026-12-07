// Look up monument heights in the regional topographic database of Emilia-Romagna and retain provenance for each match.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyHeights } from "./apply-heights.mjs";

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const path = (p) => resolve(toolDirectory, '..', p);
const FILE = path("scenes/research/dbtr-heights.json");
const heritage = JSON.parse(readFileSync(path("scenes/dated-heritage.json"), 'utf8'));
const ORIGIN = { lat: 44.80345, lon: 10.33065 };
const kx = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const lonlat = ([x, y]) => [ORIGIN.lon + x / kx, ORIGIN.lat + y / 110540];
const SERVICE = 'https://servizigis.regione.emilia-romagna.it/wms/dbtr';
const count = (s) => (s == null || s === 'Null' ? null : Number(String(s).replace(',', '.')));

const area = (p) => Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0) / 2);
function inside(x, y, p) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
/** Choose a point inside the footprint, using the centroid when it is inside. */
function interiorPoint(p) {
  const c = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const border = (x, y) => {
    let d = Infinity;
    for (let i = 0; i < p.length; i++) {
      const [a, b] = [p[i], p[(i + 1) % p.length]];
      const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l2));
      d = Math.min(d, Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1])));
    }
    return d;
  };
  if (inside(c[0], c[1], p) && border(c[0], c[1]) > 2) return c;
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  let best = c;
  let dm = -1;
  for (let i = 1; i < 20; i++)
    for (let j = 1; j < 20; j++) {
      const x = Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / 20;
      const y = Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / 20;
      if (!inside(x, y, p)) continue;
      const d = border(x, y);
      if (d > dm) [best, dm] = [[x, y], d];
    }
  return best;
}
async function info(bbox, width, i, j) {
  const q = new URLSearchParams({ SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: 'GetFeatureInfo', LAYERS: "UVL_Unita_volumetrica,EDI_Edificio", QUERY_LAYERS: "UVL_Unita_volumetrica,EDI_Edificio", STYLES: '', CRS: 'CRS:84', BBOX: bbox.join(','), WIDTH: width, HEIGHT: width, I: i, J: j, INFO_FORMAT: 'application/geojson', FEATURE_COUNT: 200 });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`${SERVICE}?${q}`, { headers: { 'User-Agent': 'parma-nel-tempo-dev/0.1' } });
      if (r.ok) return (await r.json()).features ?? [];
    } catch {}
    await new Promise((f) => setTimeout(f, 1500));
  }
  return null;
}
const property = (f) => f.properties ?? {};
const eUvl = (f) => 'H_uvl' in property(f);
const eEdi = (f) => 'Tipo Edificio' in property(f) || 'Identificativo' in property(f);

async function download() {
  const out = { source: 'Regione Emilia-Romagna, DBTR (WMS GetFeatureInfo)', data: new Date().toISOString().slice(0, 10), note: 'h_principale: altezza (H_uvl) del volume di area maggiore; h_massima: volume più alto. Altezze di gronda per volume, rilievo 2012.', buildings: {} };
  const candidates = heritage.objects.filter((o) => o.geometry.some((g) => g.shape === "polygon" && g.h?.[0] === 0 && g.h[1] >= 4));
  for (const o of candidates) {
    const outline = o.geometry.filter((g) => g.shape === "polygon" && g.h?.[0] === 0).map((g) => g.points).sort((a, b) => area(b) - area(a))[0];
    const [px, py] = interiorPoint(outline);
    const [lon, lat] = lonlat([px, py]);
    const d = 0.000005;
    const qui1 = await info([lon - d, lat - d, lon + d, lat + d], 3, 1, 1);
    const building = qui1?.find(eEdi);
    if (!building) {
      out.buildings[o.id] = { found: false };
      console.log(o.id, o.name, '— nessun edificio');
      continue;
    }
    const id = property(building).Identificativo;
    const ll = outline.map(lonlat);
    const bbox = [Math.min(...ll.map((q) => q[0])), Math.min(...ll.map((q) => q[1])), Math.max(...ll.map((q) => q[0])), Math.max(...ll.map((q) => q[1]))];
    const all = (await info(bbox, 1, 0, 0)) ?? [];
    const volumes = [...all, ...qui1].filter(eUvl).filter((f) => property(f).Edi_id_e === id);
    const unique = [...new Map(volumes.map((f) => [property(f).Objectid ?? property(f).Id_e, f])).values()].map((f) => ({ h: count(property(f).H_uvl), area: count(property(f)['SHAPE.AREA']), base: count(property(f).B_uvl) })).filter((v) => v.h > 0);
    if (!unique.length) {
      out.buildings[o.id] = { found: true, building: id, type: property(building)['Tipo Edificio'], volumes: 0 };
      console.log(o.id, o.name, '— edificio senza volumi');
      continue;
    }
    const main = unique.sort((a, b) => (b.area ?? 0) - (a.area ?? 0))[0];
    out.buildings[o.id] = { name: o.name, found: true, building: id, type: property(building)['Tipo Edificio'], volumes: unique.length, h_main: main.h, area_main: main.area, h_max: Math.max(...unique.map((v) => v.h)), elevation_base: main.base };
    console.log(o.id, o.name, `— ${property(building)['Tipo Edificio']}, ${unique.length} volumi, principale ${main.h} m, max ${out.buildings[o.id].h_max} m`);
  }
  writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n');
  return out;
}

const heights = process.argv.includes("--Apply") && existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : await download();
const n = applyHeights(heritage, heights);
writeFileSync(path("scenes/dated-heritage.json"), JSON.stringify(heritage, null, 1) + '\n');
console.log(`Altezze applicate a ${n} edifici.`);
