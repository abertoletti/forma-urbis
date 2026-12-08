// Regole di coerenza fra elementi che non possono coesistere: nulla di costruito dentro
// l'acqua, nulla sul vecchio letto del torrente finché ci scorre il fiume.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stateAt } from "../src/time/engine.js";
import { scene } from "./helpers/parma-model.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const ghiaia = scene('piazza-ghiaia');
const walls = read("../cities/parma/context/historical-walls.json");
const base = read("../cities/parma/context/parma-city-osm.json");
const urbanFabric = read("../cities/parma/context/dated-urban-fabric.json");

const channel = ghiaia.objects.find((o) => o.id === 'alveo-antico');
const old = channel.geometry[0].line;
const yearShift = channel.phases.find((f) => f.type === "demolition").year;
const halfWater = (channel.geometry[0].width ?? 70) / 2;
const stream = base.waterways.filter((a) => a.osm === 'relation/1332317').flatMap((a) => a.rings);

function distance(x, y, line) {
  let d = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return d;
}
function inside(x, y, a) {
  let d = false;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [a[i], a[i + 1], a[j], a[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
/** Punti ogni metro circa lungo un anello [[x, y], …]. */
function samples(ring) {
  const out = [];
  for (let i = 0; i + 1 < ring.length; i++) {
    const [a, b] = [ring[i], ring[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

test('City walls stay outside the modern river', () => {
  for (const c of walls.walls.filter((x) => x.ring)) {
    const wet = samples(c.ring).filter(([x, y]) => stream.some((a) => inside(x, y, a)));
    assert.equal(wet.length, 0, `${c.id}: ${wet.length} m di cinta nell’acqua`);
  }
});

test('Walls active before 1177 stay outside the old riverbed', () => {
  for (const c of walls.walls.filter((x) => x.ring && x.year < yearShift)) {
    const min = Math.min(...samples(c.ring).map(([x, y]) => distance(x, y, old)));
    assert.ok(min > halfWater, `${c.id}: a ${min.toFixed(1)} m dall’asse del vecchio corso`);
  }
});

test('Houses and roads avoid the riverbed before the river changes course', () => {
  const radius = halfWater;
  const centroid = (a) => {
    let [sx, sy] = [0, 0];
    for (let i = 0; i < a.length; i += 2) (sx += a[i]), (sy += a[i + 1]);
    return [sx / (a.length / 2), sy / (a.length / 2)];
  };
  const buildings = urbanFabric.buildings.filter((e) => e.year <= yearShift && distance(...centroid(e.a), old) < radius);
  assert.equal(buildings.length, 0, `${buildings.length} edifici nel vecchio letto prima del ${yearShift + 1}`);
  const roads = urbanFabric.roads.filter((s) => s.year > -183 && s.year <= yearShift && distance(...centroid(s.a), old) < radius);
  assert.equal(roads.length, 0, `${roads.length} strade nel vecchio letto prima del ${yearShift + 1}`);
});

test('Piazza Ghiaia appears after the river moves', () => {
  const square = ghiaia.objects.find((o) => o.id === 'area-ghiaia');
  const appearance = square.phases.find((f) => f.type === "appearance").year;
  assert.ok(appearance > yearShift, `la piazza compare nel ${appearance}, il torrente si sposta nel ${yearShift}`);
  assert.equal(stateAt(ghiaia, yearShift).objects['area-ghiaia'].visible, false);
});
