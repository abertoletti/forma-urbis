// Illustrative people and vehicles follow roads that exist in the selected year.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = {
  wood: 0x7a5432,
  ox: 0x8a6a4a,
  horse: 0x5e3b22,
  skin: 0xe0b48f,
  black: 0x2b2b2b,
  wheel: 0x3a2a1c,
  rubber: 0x222222,
  glass: 0x9fb6c4,
  metal: 0x9aa3a8,
  bus: 0xe0a12b,
  carriageTram: 0x3f5a3a,
};
// Clothing colours progress from undyed wool and linen to dark fabrics and modern colours.
const CLOTHING = {
  ancient: [0x8c4a32, 0x7b7446, 0x6e5034, 0xa38f6a, 0x5d5a4e, 0x9a8a6a],
  nineteenthCentury: [0x2f2f35, 0x4a3b30, 0x3c4a5a, 0x6b4f3a, 0x7a2f2f, 0x5a5a50],
  twentiethCentury: [0x2f4f7a, 0x7a2f2f, 0x3f6f4f, 0xc9b38a, 0x444444, 0x8a8a8a],
  today: [0x2f6fb7, 0xd8463c, 0x3fa06f, 0xe5c04a, 0x333333, 0xf2f2f2, 0x7c4fa8],
};
const COLORS_AUTO = { era: [0x1f2a24, 0x2b2b2b, 0x3a2f2a, 0x24324a], earlyModern: [0xb0b5ba, 0x2f4f7a, 0xd8463c, 0xf2f2f2, 0x333333, 0x6f7f5f, 0xc9a04a] };
const COLORS_SCOOTER = [0x9cc5b5, 0xd8d4c2, 0x7aa0c4];

/** Each figure type defines a period, sampling weight, display speed and model parts. */
const TYPES = [
  { type: "pedestrian", from: -1000, a: 3000, weight: () => 10, speed: 1.6, parts: (o) => figure(o.outfit) },
  { type: "cart", from: -1000, a: 1925, weight: (a) => (a < 1800 ? 3 : 1.2), speed: 1.4, parts: cart, roads: [1, 2, 3] },
  { type: "horse", from: -1000, a: 1930, weight: (a) => (a < 1850 ? 2 : 0.8), speed: 3, parts: (o) => horse(o, true), roads: [1, 2, 3] },
  { type: "carriage", from: 1600, a: 1925, weight: () => 1.5, speed: 3.5, parts: carriage, roads: [1, 2, 3] },
  { type: "bicycle", from: 1890, a: 3000, weight: (a) => (a < 1920 ? 1.2 : a < 1970 ? 4 : 2.5), speed: 4.5, parts: bicycle, roads: [1, 2, 3, 4] },
  { type: "auto_era", from: 1905, a: 1965, weight: (a) => (a < 1930 ? 0.8 : 2.5), speed: 8, parts: (o) => auto(o.vehicle, true), roads: [1, 2, 3], vehicles: COLORS_AUTO.era },
  { type: "bus", from: 1925, a: 3000, weight: () => 0.6, speed: 6, parts: bus, roads: [1, 2] },
  { type: 'scooter', from: 1946, a: 3000, weight: (a) => (a < 1980 ? 2.5 : 1.2), speed: 7, parts: scooter, roads: [1, 2, 3], vehicles: COLORS_SCOOTER },
  { type: 'auto', from: 1955, a: 3000, weight: (a) => (a < 1970 ? 3 : 6), speed: 9, parts: (o) => auto(o.vehicle, false), roads: [1, 2, 3, 5], vehicles: COLORS_AUTO.earlyModern },
];
const TRAM = { type: 'tram', parts: steamTram };
const clothingEra = (year) => (year < 1800 ? "ancient" : year < 1900 ? "nineteenthCentury" : year < 1970 ? "twentiethCentury" : "today");
/** Refresh when vehicles or clothing change, or at least every 25 years as roads open. */
const keyEra = (year) => `${TYPES.map((t) => (year >= t.from && year < t.a ? 1 : 0)).join('')}${clothingEra(year)}${Math.floor(year / 25)}`;

// Build shared meshes lazily by type and colour.
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const prototypes = new Map();
function prototype(t, options) {
  const key = `${t.type}:${options.outfit}:${options.vehicle ?? ''}`;
  let g = prototypes.get(key);
  if (!g) {
    g = merge(t.parts(options));
    prototypes.set(key, g);
  }
  return g;
}
const colorTmp = new THREE.Color();
function merge(parts) {
  const ready = parts.map(({ g, color }) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    const c = new Float32Array(n.attributes.position.count * 3);
    colorTmp.setHex(color);
    for (let i = 0; i < c.length; i += 3) colorTmp.toArray(c, i);
    n.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return n;
  });
  const unit = mergeGeometries(ready);
  for (const g of ready) g.dispose();
  return unit;
}

/** Road inputs contain local coordinates and dates. Dated tram routes use their own paths. */
export function createFigures({ world, roads, tramways = [], reducedMotion }) {
  const group = new THREE.Group();
  group.name = "figures";
  world.add(group);
  const path = (pts, extra) => {
    let lung = 0;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push((lung += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])));
    return { pts, cum, lung, ...extra };
  };
  const lines = roads
    .map((s) => {
      const pts = [];
      for (let i = 0; i < s.a.length; i += 2) pts.push([s.a[i], s.a[i + 1]]);
      const cx = pts.reduce((x, p) => x + p[0], 0) / pts.length;
      const cy = pts.reduce((y, p) => y + p[1], 0) / pts.length;
      return path(pts, { category: s.c, year: s.year ?? -Infinity, end: Infinity, cx, cy });
    })
    .filter((l) => l.lung > 25);
  const tracks = tramways.map((l) => path(l.points, { category: 0, year: l.from, end: l.a ?? 3000 }));

  // Crossing a route boundary must also populate a stationary camera, in both directions.
  const eraAt = year => keyEra(year) + ':' + tracks.map(t => year >= t.year && year <= t.end ? 1 : 0).join('');
  const reserve = []; // Mesh riusate: nessuna allocazione quando cambia l'epoca
  let agenti = [];
  let center = null;
  let eraPopulate = null;
  let seed = 1;
  const sample = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const choose = (list) => list[Math.min(list.length - 1, Math.floor(sample() * list.length))];

  function populate(year, cx, cy) {
    center = [cx, cy];
    eraPopulate = eraAt(year);
    // A deterministic seed gives the same district and era the same figures.
    seed = (Math.abs((Math.round(cx / 160) * 73856093) ^ (Math.round(cy / 160) * 19349663) ^ (Math.floor(year / 25) * 83492791)) % 2147483646) + 1;
    const newItems = [];
    const add = (geometry, data) => {
      let mesh = reserve[newItems.length];
      if (!mesh) {
        mesh = new THREE.Mesh(geometry, material);
        reserve.push(mesh);
        group.add(mesh);
      }
      mesh.geometry = geometry;
      newItems.push({ g: mesh, ...data });
    };
    const clothing = CLOTHING[clothingEra(year)];
    for (const b of tracks) {
      if (year < b.year || year > b.end) continue;
      const nearby = b.pts.findIndex(([x, y]) => Math.hypot(x - cx, y - cy) < 500);
      if (nearby < 0) continue;
      for (let k = 0; k < 2; k++) {
        add(prototype(TRAM, { outfit: 0 }), { line: b, s: Math.max(0, Math.min(b.lung, b.cum[nearby] + (sample() - 0.5) * 600)), direction: sample() < 0.5 ? 1 : -1, speed: 5, side: 0, phase: 0, pedestrian: false });
      }
    }
    const nearby = lines.filter((l) => l.year <= year && Math.hypot(l.cx - cx, l.cy - cy) < 380);
    const types = TYPES.filter((t) => year >= t.from && year < t.a);
    const weightTot = types.reduce((s, t) => s + t.weight(year), 0);
    const count = nearby.length ? Math.min(90, 26 + nearby.length * 2) : 0;
    for (let i = 0; i < count; i++) {
      let r = sample() * weightTot;
      const t = types.find((x) => (r -= x.weight(year)) <= 0) ?? types[0];
      const allowed = t.roads ? nearby.filter((l) => t.roads.includes(l.category)) : nearby;
      if (!allowed.length) continue;
      const line = choose(allowed);
      const geometry = prototype(t, { outfit: choose(clothing), vehicle: t.vehicles ? choose(t.vehicles) : undefined });
      // Vehicles travel right of centre and pedestrians follow the edges.
      const pedestrian = t.type === "pedestrian";
      const side = pedestrian ? (sample() < 0.5 ? -1 : 1) * (2.5 + sample() * 1.5) : 1.6;
      add(geometry, { line, s: sample() * line.lung, direction: sample() < 0.5 ? 1 : -1, speed: t.speed * (0.75 + sample() * 0.5), side, phase: sample() * 10, pedestrian });
    }
    for (let i = newItems.length; i < reserve.length; i++) reserve[i].visible = false;
    agenti = newItems;
  }

  function positionAt(a) {
    const { pts, cum } = a.line;
    let i = a.i ?? 1;
    // Resume the search at the previous segment because figures move only a short distance each frame.
    while (i < cum.length - 1 && cum[i] < a.s) i++;
    while (i > 1 && cum[i - 1] > a.s) i--;
    a.i = i;
    const f = (a.s - cum[i - 1]) / Math.max(0.001, cum[i] - cum[i - 1]);
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1;
    const side = a.side * (a.pedestrian ? 1 : a.direction);
    a.g.position.set(x0 + dx * f + (dy / l) * side, 0.35, -(y0 + dy * f - (dx / l) * side));
    a.g.rotation.y = Math.atan2(dy, dx) + (a.direction < 0 ? Math.PI : 0);
  }

  return {
    group,
    /** Advance one frame and report whether any figures moved. */
    update({ year, target, distance, dt, t }) {
      const nearby = distance < 650;
      group.visible = nearby;
      if (!nearby) return false;
      const cx = target.x;
      const cy = -target.z;
      const jump = !center || Math.hypot(cx - center[0], cy - center[1]) > 160;
      const changeEra = eraPopulate !== eraAt(year);
      if (jump || changeEra) populate(year, cx, cy);
      let moved = jump || changeEra;
      for (const a of agenti) {
        // Between population updates, show figures only once their roads exist.
        const exists = year >= a.line.year && year <= a.line.end;
        if (a.g.visible !== exists) {
          a.g.visible = exists;
          moved = true;
        }
        if (!exists) continue;
        if (!reducedMotion) {
          a.s += a.direction * a.speed * dt;
          if (a.s > a.line.lung) (a.s = a.line.lung), (a.direction = -1);
          if (a.s < 0) (a.s = 0), (a.direction = 1);
          moved = true;
        }
        positionAt(a);
        if (a.pedestrian && !reducedMotion) a.g.position.y += Math.abs(Math.sin((t / 1000) * 7 + a.phase)) * 0.12;
      }
      return moved;
    },
  };
}

// Slightly exaggerate model dimensions for readability from above.
const part = (g, color, x = 0, y = 0, z = 0) => ({ g: g.translate(x, y, z), color });
const box = (l, a, p, color, x = 0, y = 0, z = 0) => part(new THREE.BoxGeometry(l, a, p), color, x, y, z);
const wheel = (r, color, x, z) => part(new THREE.CylinderGeometry(r, r, 0.15, 8).rotateX(Math.PI / 2), color, x, r, z);
const move = (parts, x, y, z) => parts.map((p) => ({ g: p.g.translate(x, y, z), color: p.color }));
function figure(outfit, scale = 1.3, x = 0, y = 0, z = 0) {
  const body = new THREE.CapsuleGeometry(0.24, 0.7, 2, 6).translate(0, 0.6, 0).scale(scale, scale, scale);
  const head = new THREE.SphereGeometry(0.2, 6, 5).translate(0, 1.32, 0).scale(scale, scale, scale);
  return [part(body, outfit, x, y, z), part(head, C.skin, x, y, z)];
}
function cart({ outfit }) {
  return [box(2.4, 0.5, 1.4, C.wood, -0.6, 1.0, 0), wheel(0.55, C.wheel, -0.6, 0.8), wheel(0.55, C.wheel, -0.6, -0.8), box(1.7, 1.0, 0.8, C.ox, 1.6, 0.9, 0), box(0.5, 0.5, 0.5, C.ox, 2.6, 1.2, 0), ...figure(outfit, 1.2, 1.4, 0, 1.0)];
}
function horse({ outfit }, withRider) {
  const legs = [[0.7, 0.2], [0.7, -0.2], [-0.7, 0.2], [-0.7, -0.2]].map(([x, z]) => box(0.15, 1.0, 0.15, C.horse, x, 0.5, z));
  return [box(1.9, 0.8, 0.6, C.horse, 0, 1.3, 0), box(0.5, 0.9, 0.35, C.horse, 1.0, 1.75, 0), ...legs, ...(withRider ? figure(outfit, 1.2, -0.1, 1.2, 0) : [])];
}
function carriage({ outfit }) {
  const wheels = [[0, 0.85], [0, -0.85], [-1.6, 0.85], [-1.6, -0.85]].map(([x, z]) => wheel(0.6, C.wheel, x, z));
  return [box(2.4, 1.5, 1.6, C.black, -0.8, 1.6, 0), ...wheels, ...move(horse({ outfit }, false), 2.2, 0, 0), ...figure(outfit, 1.2, 0.5, 1.6, 0)];
}
function bicycle({ outfit }) {
  return [wheel(0.4, C.rubber, 0.55, 0), wheel(0.4, C.rubber, -0.55, 0), box(1.1, 0.06, 0.06, C.metal, 0, 0.6, 0), ...figure(outfit, 1.2, -0.1, 0.45, 0)];
}
function scooter({ outfit, vehicle }) {
  return [box(1.6, 0.6, 0.6, vehicle, 0, 0.6, 0), wheel(0.3, C.rubber, 0.6, 0), wheel(0.3, C.rubber, -0.6, 0), ...figure(outfit, 1.2, -0.2, 0.55, 0)];
}
function auto(color, era) {
  const wheels = (dx, dz, r) => [[dx, dz], [dx, -dz], [-dx, dz], [-dx, -dz]].map(([x, z]) => wheel(r, C.rubber, x, z));
  if (era) return [box(3.6, 1.0, 1.6, color, 0, 1.0, 0), box(1.6, 0.9, 1.5, color, -0.4, 1.9, 0), ...wheels(1.2, 0.8, 0.45)];
  return [box(4.3, 0.8, 1.8, color, 0, 0.8, 0), box(2.2, 0.6, 1.6, C.glass, -0.2, 1.45, 0), ...wheels(1.4, 0.9, 0.35)];
}
function bus() {
  const wheels = [[3.8, 1.2], [3.8, -1.2], [-3.8, 1.2], [-3.8, -1.2]].map(([x, z]) => wheel(0.5, C.rubber, x, z));
  return [box(11, 2.6, 2.6, C.bus, 0, 1.8, 0), box(10.6, 0.7, 2.62, C.glass, 0, 2.3, 0), ...wheels];
}
/** Model the interurban steam tram as a locomotive and two carriages. */
function steamTram() {
  const parts = [box(4.2, 2.6, 2.2, C.black, 6.2, 1.7, 0), part(new THREE.CylinderGeometry(0.25, 0.3, 1.4, 8), C.black, 7.6, 3.6, 0)];
  for (const x of [0.5, -6.5]) {
    parts.push(box(6.2, 2.6, 2.4, C.carriageTram, x, 1.9, 0), box(6.4, 0.25, 2.6, C.wood, x, 3.3, 0));
    for (const dx of [-2, 2]) for (const z of [1, -1]) parts.push(wheel(0.45, C.rubber, x + dx, z));
  }
  return parts;
}
