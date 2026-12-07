// Illustrative construction staging by era. Medieval sites use timber scaffolding and a treadwheel crane. Early modern sites use timber scaffolding. Twentieth-century sites use metal tubes and helmets. Historical progress drives the height. Animation time drives decorative work.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const STEP_POLES = 3.2; // distanza fra i pali, metri
const STEP_LEVELS = 2.2; // interpiano dei ponti
const CLEARANCE = 1.5; // distanza dei pali dal muro

const P = (u, h, v) => new THREE.Vector3(u, h, -v);
const smooth = (x) => x * x * (3 - 2 * x);
/** Generate repeatable irregularities for individual poles. */
const sample = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Share materials and meshes across construction sites.
const geoPost = new THREE.CylinderGeometry(0.11, 0.16, 1, 6).translate(0, 0.5, 0);
const geoBeam = new THREE.CylinderGeometry(0.07, 0.08, 1, 5).rotateZ(Math.PI / 2);
const geoLattice = new THREE.BoxGeometry(1, 0.12, 1.15);
const geoStoneBlock = new THREE.BoxGeometry(1.1, 0.55, 0.75);
const geoTrunk = new THREE.CylinderGeometry(0.2, 0.22, 5, 6).rotateZ(Math.PI / 2);
const geoScale = (() => {
  const parts = [];
  for (const z of [-0.25, 0.25]) parts.push(new THREE.BoxGeometry(0.08, 2.6, 0.08).translate(0, 1.3, z));
  for (let k = 0; k < 7; k++) parts.push(new THREE.BoxGeometry(0.06, 0.06, 0.5).translate(0, 0.25 + k * 0.36, 0));
  return mergeGeometries(parts);
})();
const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, ...extra });
const MAT = {
  poles: mat(0x8b6038),
  current: mat(0x7a5432),
  lattices: mat(0xa88a5c),
  crane: mat(0x6e4a2a),
  stoneMaterial: mat(0xe9dfcc),
  pinkStone: mat(0xe2b9aa),
  trunks: mat(0x9c6d40),
  ground: new THREE.MeshStandardMaterial({ color: 0xd8c6a5, roughness: 1, transparent: true, opacity: 0, depthWrite: false }),
  tiles: mat(0xb0623e),
  skin: mat(0xe0b48f),
  metal: mat(0x9aa3a8, { roughness: 0.45, metalness: 0.6 }),
  planksMetal: mat(0x8a7a62),
  overalls: mat(0x2f4f7a),
  helmet: mat(0xf2efe6),
  brick: mat(0xc98b6a),
};
const eraFromYear = (year) => (year >= 1900 ? "twentiethCentury" : year >= 1500 ? "earlyModern" : "medieval");
// Muted wool and linen tunic colours.
const TUNICS = [0x8c4a32, 0x5d6b7a, 0x7b7446, 0x6e5034, 0xa38f6a, 0x6b4f5c].map((c) => mat(c));
const sharedGeometries = new Set([geoPost, geoBeam, geoLattice, geoStoneBlock, geoTrunk, geoScale]);
const materialsShared = new Set([...Object.values(MAT), ...TUNICS]);

/** Create staging from wall footprints, height bounds, era and reduced-motion preference. */
export function createConstruction({ footprints, hMin, hMax, config = {}, reducedMotion }) {
  const group = new THREE.Group();
  group.name = "construction";
  const base = config.scaffolding_base ?? hMin;
  let era = config.era ?? "medieval";

  // Offset scaffolding from each wall and exclude poles inside adjacent footprints.
  const closed = footprints.filter((i) => i.closed || i.areaInner);
  const inside = (u, v, own) => closed.some((i) => i !== own && pointInPolygon(u, v, i.areaInner ?? i.points));
  const segments = [];
  for (const imp of footprints) {
    const pts = imp.points;
    const n = pts.length;
    const direction = imp.closed ? Math.sign(signedArea(pts)) || 1 : 1;
    const sides = imp.closed ? n : n - 1;
    for (let k = 0; k < sides; k++) {
      const [a, b] = [pts[k], pts[(k + 1) % n]];
      const lung = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (lung < 0.5) continue;
      // Counterclockwise rings have an outward normal to the right of each edge.
      let nu = (b[1] - a[1]) / lung;
      let nv = -(b[0] - a[0]) / lung;
      if (imp.closed) {
        nu *= direction;
        nv *= direction;
      } else if (imp.center) {
        const mu = (a[0] + b[0]) / 2 - imp.center[0];
        const mv = (a[1] + b[1]) / 2 - imp.center[1];
        if (mu * nu + mv * nv < 0) [nu, nv] = [-nu, -nv];
      }
      const axisSections = Math.max(1, Math.round(lung / STEP_POLES));
      let prior = null;
      for (let t = 0; t <= axisSections; t++) {
        const f = t / axisSections;
        const u = a[0] + (b[0] - a[0]) * f + nu * CLEARANCE;
        const v = a[1] + (b[1] - a[1]) * f + nv * CLEARANCE;
        const point = inside(u, v, imp) ? null : { u, v, top: imp.top };
        if (prior && point) segments.push({ a: prior, b: point, nu, nv, top: imp.top });
        prior = point;
      }
    }
  }
  const poles = [];
  const seen = new Map();
  for (const s of segments) {
    for (const k of ['a', 'b']) {
      const p = s[k];
      const key = `${p.u.toFixed(1)}:${p.v.toFixed(1)}`;
      if (seen.has(key)) {
        s[k] = seen.get(key);
        continue;
      }
      // Vary the diameter and lean of timber poles.
      const i = poles.length;
      Object.assign(p, { thickness: 0.8 + sample(i) * 0.45, inclU: (sample(i + 0.3) - 0.5) * 0.05, inclV: (sample(i + 0.7) - 0.5) * 0.05, extra: sample(i + 0.9) * 1.4 });
      seen.set(key, p);
      poles.push(p);
    }
  }

  const levelsMax = Math.ceil((hMax - base) / STEP_LEVELS) + 2;
  const nSeg = Math.max(1, segments.length);
  const iPoles = new THREE.InstancedMesh(geoPost, MAT.poles, Math.max(1, poles.length));
  const iCurrent = new THREE.InstancedMesh(geoBeam, MAT.current, nSeg * levelsMax);
  const diagonalInstances = new THREE.InstancedMesh(geoBeam, MAT.current, nSeg * levelsMax);
  const iLattices = new THREE.InstancedMesh(geoLattice, MAT.lattices, nSeg * 2);
  const iScale = new THREE.InstancedMesh(geoScale, MAT.current, nSeg * levelsMax);
  for (const m of [iPoles, iCurrent, diagonalInstances, iLattices, iScale]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
  }

  // Packed earth under the scaffold and material stores.
  const all = [...poles.map((p) => [p.u, p.v]), ...(config.materials ?? []).map((m) => m.position), ...(config.shed ? [config.shed] : [])];
  const bb = all.reduce((b, [u, v]) => [Math.min(b[0], u), Math.min(b[1], v), Math.max(b[2], u), Math.max(b[3], v)], [Infinity, Infinity, -Infinity, -Infinity]);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 40), MAT.ground.clone());
  ground.rotation.x = -Math.PI / 2;
  ground.position.copy(P((bb[0] + bb[2]) / 2, 0.12, (bb[1] + bb[3]) / 2));
  ground.scale.set((bb[2] - bb[0]) / 2 + 4, (bb[3] - bb[1]) / 2 + 4, 1);
  ground.receiveShadow = true;
  group.add(ground);

  // Stacks of squared stone and logs.
  const stoneMaterial = config.stoneMaterial === 'rosa' ? MAT.pinkStone : config.stoneMaterial === "brick" ? MAT.brick : MAT.stoneMaterial;
  const depots = [];
  for (const m of config.materials ?? []) {
    const g = new THREE.Group();
    g.position.copy(P(m.position[0], 0, m.position[1]));
    g.rotation.y = THREE.MathUtils.degToRad(m.rotation ?? 0);
    if (m.type === "trunks") {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) {
        const t = new THREE.Mesh(geoTrunk, MAT.trunks);
        t.position.set(0, 0.2 + r * 0.36, (c - (2 - r) / 2) * 0.42);
        t.castShadow = true;
        g.add(t);
      }
    } else {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - r; c++) for (let d = 0; d < 2; d++) {
        const t = new THREE.Mesh(geoStoneBlock, stoneMaterial);
        t.position.set((c - (3 - r) / 2) * 1.15, 0.28 + r * 0.56, (d - 0.5) * 0.8);
        t.rotation.y = ((c * 7 + r * 3 + d) % 5) * 0.03;
        t.castShadow = true;
        g.add(t);
      }
    }
    group.add(g);
    depots.push(g);
  }

  // A tiled shelter for the stonecutters.
  if (config.shed) {
    const g = new THREE.Group();
    for (const [x, z] of [[-2.3, -1.4], [2.3, -1.4], [-2.3, 1.4], [2.3, 1.4]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.6, 6), MAT.poles);
      post.position.set(x, 1.3, z);
      g.add(post);
    }
    const roofSlope = new THREE.BoxGeometry(5.4, 0.12, 1.85);
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(roofSlope, MAT.tiles);
      f.position.set(0, 2.95, s * 0.82);
      f.rotation.x = s * 0.42;
      g.add(f);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 0.9), MAT.trunks);
    bench.position.set(0, 0.4, 0);
    g.add(bench);
    g.traverse((m) => (m.castShadow = true));
    g.position.copy(P(config.shed[0], 0, config.shed[1]));
    g.rotation.y = THREE.MathUtils.degToRad(config.rotation_shed ?? 0);
    group.add(g);
  }

  // Mount the medieval treadwheel crane on the wall facing the depot.
  const withCrane = config.crane ?? (config.era ?? "medieval") === "medieval";
  const crane = withCrane ? createCrane(stoneMaterial) : null;
  if (crane) group.add(crane.group);
  const posCrane = config.position_crane ?? centerFootprints(footprints);
  const depot = config.materials?.[0]?.position ?? [posCrane[0] + 8, posCrane[1]];
  const directionDepot = Math.atan2(depot[1] - posCrane[1], depot[0] - posCrane[0]);

  // Place workers both on the ground and on the upper working deck.
  const workers = [];
  const nWorkers = config.workers ?? 4;
  for (let i = 0; i < nWorkers; i++) {
    const g = createWorker(TUNICS[i % TUNICS.length]);
    g.userData.tunic = TUNICS[i % TUNICS.length];
    group.add(g);
    const inElevation = i % 2 === 1 && segments.length > 0;
    const dep = config.materials?.[i % Math.max(1, config.materials?.length ?? 1)]?.position ?? posCrane;
    const post = poles.reduce((best, p) => (!best || Math.hypot(p.u - dep[0], p.v - dep[1]) < Math.hypot(best.u - dep[0], best.v - dep[1]) ? p : best), null) ?? { u: posCrane[0], v: posCrane[1] };
    workers.push({ g, inElevation, from: dep, a: [post.u, post.v], segment: segments[(i * 7) % nSeg], phase: i * 1.7, speed: 0.33 + (i % 3) * 0.07 });
  }

  // Update the site from construction progress.
  const dummy = new THREE.Object3D();
  let presence = 0; // 0 = cantiere smontato, 1 = allestito
  let target = 0;
  let elevation = base;
  let elevationDrawn = -1;
  let presenceDrawn = -1;
  group.visible = false;

  function arrangeScaffolding() {
    const k = smooth(presence);
    const scaffoldHeight = (top) => Math.max(0, (Math.min(elevation + 1.6, top + 1.2) - base) * k);
    let n = 0;
    for (const p of poles) {
      const h = scaffoldHeight(p.top);
      dummy.position.copy(P(p.u, base, p.v));
      const tube = era === "twentiethCentury";
      dummy.rotation.set(tube ? 0 : p.inclV, 0, tube ? 0 : p.inclU);
      dummy.scale.set(tube ? 0.55 : p.thickness, Math.max(0.001, h > 0 ? h + (tube ? 0.8 : p.extra) * k : 0), tube ? 0.55 : p.thickness);
      dummy.updateMatrix();
      iPoles.setMatrixAt(n++, dummy.matrix);
    }
    iPoles.count = n;

    let nc = 0;
    let nd = 0;
    let ng = 0;
    let ns = 0;
    segments.forEach((s, idx) => {
      const h = scaffoldHeight(s.top);
      const du = s.b.u - s.a.u;
      const dv = s.b.v - s.a.v;
      const lung = Math.hypot(du, dv);
      const ang = Math.atan2(dv, du); // angolo nel piano (u, v); in three z = -v
      const levels = Math.floor(h / STEP_LEVELS);
      const mu = (s.a.u + s.b.u) / 2;
      const mv = (s.a.v + s.b.v) / 2;
      for (let l = 1; l <= levels; l++) {
        const y = base + l * STEP_LEVELS;
        // Horizontal rails project past the poles for rope lashings.
        dummy.position.copy(P(mu, y, mv));
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(lung + (era === "twentiethCentury" ? 0.2 : 0.5), era === "twentiethCentury" ? 0.6 : 1, era === "twentiethCentury" ? 0.6 : 1);
        dummy.updateMatrix();
        iCurrent.setMatrixAt(nc++, dummy.matrix);
        // Brace alternating bays diagonally.
        if ((idx + l) % (era === "twentiethCentury" ? 2 : 3) === 0) {
          dummy.position.copy(P(mu, y - STEP_LEVELS / 2, mv));
          dummy.rotation.set(0, ang, 0);
          dummy.rotateZ(Math.atan2(STEP_LEVELS, lung));
          dummy.scale.set(Math.hypot(lung, STEP_LEVELS), 0.9, 0.9);
          dummy.updateMatrix();
          diagonalInstances.setMatrixAt(nd++, dummy.matrix);
        }
        // Connect decks by a ladder every five bays.
        if (idx % 5 === 0 && l < levels) {
          dummy.position.copy(P(mu - s.nu * 0.4, y - STEP_LEVELS + 0.1, mv - s.nv * 0.4));
          dummy.rotation.set(0, ang, 0);
          dummy.rotateZ(-0.32);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          iScale.setMatrixAt(ns++, dummy.matrix);
        }
      }
      // Use a working deck at the top and an intermediate platform.
      const floors = [...new Set([levels, Math.floor(levels / 2)])].filter((l) => l >= 1);
      for (const l of floors) {
        const y = base + l * STEP_LEVELS + 0.12;
        dummy.position.copy(P(mu - s.nu * 0.7, y, mv - s.nv * 0.7));
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(lung + 0.2, 1, 1);
        dummy.updateMatrix();
        iLattices.setMatrixAt(ng++, dummy.matrix);
      }
      s.bridgeElevation = base + Math.max(1, levels) * STEP_LEVELS + 0.2;
    });
    iCurrent.count = nc;
    diagonalInstances.count = nd;
    iLattices.count = ng;
    iScale.count = ns;
    for (const m of [iPoles, iCurrent, diagonalInstances, iLattices, iScale]) m.instanceMatrix.needsUpdate = true;
  }

  function update(t, dt) {
    if (reducedMotion) presence = target;
    else presence += (target - presence) * (1 - Math.exp(-dt / 0.35));
    if (Math.abs(presence - target) < 0.002) presence = target;
    group.visible = presence > 0.002;
    if (!group.visible) return false;
    if (Math.abs(elevation - elevationDrawn) > 0.005 || Math.abs(presence - presenceDrawn) > 0.001) {
      arrangeScaffolding();
      elevationDrawn = elevation;
      presenceDrawn = presence;
    }
    const k = smooth(presence);
    ground.material.opacity = 0.55 * k;
    for (const d of depots) d.scale.setScalar(Math.max(0.001, k));

    const time = reducedMotion ? 2.2 : t / 1000;

    // The crane rises with the wall and hoists a stone from the depot.
    if (crane) animateCrane(time, k);
    animateWorkers(time, k);
    return true;
  }

  function animateCrane(time, k) {
    const elevationCrane = Math.max(base, elevation) + 0.1;
    const cycle = (time * 0.14 + (config.phase ?? 0)) % 1;
    const ascent = smooth(Math.min(1, cycle / 0.55)) * (cycle < 0.8 ? 1 : 1 - smooth((cycle - 0.8) / 0.2));
    crane.group.position.copy(P(posCrane[0], elevationCrane, posCrane[1]));
    crane.group.rotation.y = directionDepot + (cycle > 0.55 && cycle < 0.8 ? smooth((cycle - 0.55) / 0.25) : cycle >= 0.8 ? 1 - smooth((cycle - 0.8) / 0.2) : 0) * 0.35;
    crane.group.scale.setScalar(Math.max(0.001, k));
    const yLow = 0.5 - elevationCrane;
    const yHigh = crane.tip.y - 1.4;
    crane.stoneBlock.position.set(crane.tip.x, yLow + (yHigh - yLow) * ascent, 0);
    const pos = crane.rope.geometry.attributes.position;
    pos.setXYZ(0, crane.tip.x, crane.tip.y, 0);
    pos.setXYZ(1, crane.stoneBlock.position.x, crane.stoneBlock.position.y + 0.3, 0);
    pos.setXYZ(2, crane.tip.x, crane.tip.y, 0);
    pos.setXYZ(3, 0, crane.axis.y, 0);
    pos.needsUpdate = true;
    crane.rope.geometry.computeBoundingSphere();
    // Turn the wheel during ascent and keep the operator at the bottom.
    crane.wheel.rotation.z = ascent * 10;
    crane.walker.position.y = crane.axis.y - 1.65 + (reducedMotion ? 0 : Math.abs(Math.sin(time * 6)) * 0.06);
  }

  function animateWorkers(time, k) {
    for (const o of workers) {
      const s = 0.5 - 0.5 * Math.cos(time * o.speed + o.phase);
      const returnValue = Math.sin(time * o.speed + o.phase) < 0 ? Math.PI : 0;
      if (o.inElevation && o.segment) {
        const seg = o.segment;
        const u = seg.a.u + (seg.b.u - seg.a.u) * s - seg.nu * 0.7;
        const v = seg.a.v + (seg.b.v - seg.a.v) * s - seg.nv * 0.7;
        o.g.position.copy(P(u, seg.bridgeElevation ?? base, v));
        o.g.rotation.y = Math.atan2(seg.b.v - seg.a.v, seg.b.u - seg.a.u) + returnValue;
      } else {
        o.g.position.copy(P(o.from[0] + (o.a[0] - o.from[0]) * s, 0, o.from[1] + (o.a[1] - o.from[1]) * s));
        o.g.rotation.y = Math.atan2(o.a[1] - o.from[1], o.a[0] - o.from[0]) + returnValue;
      }
      o.g.position.y += reducedMotion ? 0 : Math.abs(Math.sin(time * 7 + o.phase)) * 0.12;
      o.g.scale.setScalar(1.3 * Math.max(0.001, k));
    }
  }

  function applyEra() {
    const tube = era === "twentiethCentury";
    iPoles.material = tube ? MAT.metal : MAT.poles;
    iCurrent.material = diagonalInstances.material = iScale.material = tube ? MAT.metal : MAT.current;
    iLattices.material = tube ? MAT.planksMetal : MAT.lattices;
    for (const o of workers) {
      o.g.children[0].material = tube ? MAT.overalls : o.g.userData.tunic;
      o.g.children[2].visible = tube;
    }
    elevationDrawn = -1;
  }
  applyEra();

  return {
    group,
    /** Update the work height and active status. */
    set(nextValueElevation, active, year) {
      elevation = nextValueElevation;
      target = active ? 1 : 0;
      if (config.era_by_phase && active && year != null && eraFromYear(year) !== era) {
        era = eraFromYear(year);
        applyEra();
      }
    },
    update,
    /** Dispose of resources owned by this site when replacing the scene. */
    disposeResources() {
      group.removeFromParent();
      const geometries = new Set();
      const materials = new Set();
      group.traverse(node => {
        if (node.isInstancedMesh) node.dispose();
        if (node.geometry && !sharedGeometries.has(node.geometry)) geometries.add(node.geometry);
        if (node.material && !materialsShared.has(node.material)) materials.add(node.material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
    get visible() {
      return group.visible || target > 0;
    },
  };
}

/** A treadwheel crane has a braced axle, a walking wheel and a short fixed jib. */
function createCrane(stoneMaterial) {
  const group = new THREE.Group();
  const axis = new THREE.Vector3(0, 2.3, 0);
  // Axle supports.
  for (const z of [-1.1, 1.1]) {
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.7, 6), MAT.crane);
      leg.position.set(s * 0.65, 1.2, z);
      leg.rotation.z = s * 0.5;
      group.add(leg);
    }
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 2.8), MAT.crane);
  base.position.y = 0.12;
  group.add(base);
  // Spokes and treads for the walking wheel.
  const wheel = new THREE.Group();
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.09, 5, 28).translate(0, 0, -0.6), MAT.crane));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.09, 5, 28).translate(0, 0, 0.6), MAT.crane));
  for (let k = 0; k < 4; k++) {
    for (const z of [-0.6, 0.6]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.08, 0.08), MAT.crane);
      r.position.z = z;
      r.rotation.z = (k * Math.PI) / 4;
      wheel.add(r);
    }
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.25), MAT.crane);
    rung.position.set(Math.cos(a) * 1.85, Math.sin(a) * 1.85, 0);
    wheel.add(rung);
  }
  wheel.position.copy(axis);
  // The fixed jib points outward.
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 6.5, 6), MAT.crane);
  const tilt = 0.62;
  arm.position.set(Math.sin(tilt) * 3.25 + 0.4, axis.y + Math.cos(tilt) * 3.25, 0);
  arm.rotation.z = -tilt;
  const tip = new THREE.Vector3(Math.sin(tilt) * 6.5 + 0.4, axis.y + Math.cos(tilt) * 6.5, 0);
  const stoneBlock = new THREE.Mesh(geoStoneBlock, stoneMaterial);
  const rope = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0x4a3622 }),
  );
  rope.frustumCulled = false;
  const walker = createWorker(TUNICS[0]);
  walker.scale.setScalar(1.2);
  walker.position.set(0, axis.y - 1.65, 0);
  group.add(wheel, arm, stoneBlock, rope, walker);
  group.traverse((m) => (m.castShadow = m.isMesh));
  return { group, wheel, stoneBlock, rope, tip, axis, walker };
}

function createWorker(tunic) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.7, 3, 8), tunic);
  body.position.y = 0.6;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), MAT.skin);
  head.position.y = 1.32;
  // Only twentieth-century workers wear hard hats.
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.23, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), MAT.helmet);
  helmet.position.y = 1.36;
  helmet.visible = false;
  body.castShadow = true;
  g.add(body, head, helmet);
  return g;
}

function centerFootprints(footprints) {
  const imp = footprints.find((i) => i.closed) ?? footprints[0];
  const c = imp.points.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
  return [c[0] / imp.points.length, c[1] / imp.points.length];
}

/** Create a dust puff for appearances and demolition. */
export function createDust(world) {
  const tex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(214,196,164,0.9)');
    gr.addColorStop(1, 'rgba(214,196,164,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const puffs = [];
  return {
    emit(center, radius, height) {
      const n = 36;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(n * 3);
      const vel = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + sample(i) * 0.3;
        const r = radius * (0.6 + sample(i + 0.5) * 0.5);
        pos.set([center.x + Math.cos(a) * r, center.y + sample(i + 0.2) * height, center.z + Math.sin(a) * r], i * 3);
        vel.push([Math.cos(a) * 2.2, 1 + sample(i + 0.8) * 1.5, Math.sin(a) * 2.2]);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.PointsMaterial({ size: 7, map: tex, transparent: true, depthWrite: false, opacity: 0.9 });
      const points = new THREE.Points(geo, m);
      points.frustumCulled = false;
      world.add(points);
      puffs.push({ points, vel, life: 0 });
    },
    update(dt) {
      for (let i = puffs.length - 1; i >= 0; i--) {
        const s = puffs[i];
        s.life += dt;
        const pos = s.points.geometry.attributes.position;
        for (let k = 0; k < s.vel.length; k++) {
          pos.setXYZ(k, pos.getX(k) + s.vel[k][0] * dt, pos.getY(k) + s.vel[k][1] * dt, pos.getZ(k) + s.vel[k][2] * dt);
        }
        pos.needsUpdate = true;
        s.points.material.opacity = Math.max(0, 0.9 * (1 - s.life / 1.6));
        s.points.material.size = 7 + s.life * 6;
        if (s.life > 1.6) {
          world.remove(s.points);
          s.points.geometry.dispose();
          s.points.material.dispose();
          puffs.splice(i, 1);
        }
      }
      return puffs.length > 0;
    },
  };
}

function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function pointInPolygon(u, v, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ui, vi] = pts[i];
    const [uj, vj] = pts[j];
    if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inside = !inside;
  }
  return inside;
}
