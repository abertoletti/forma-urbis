import * as THREE from 'three';

/** Regular right prism (octagonal baptisteries, towers, drums). Contract: protocol/shapes/prism.json */
export const id = 'prism';

/** Three.js cylinder angles use sine for x and cosine for z, requiring a quarter-turn from the local plane. */
const angleThree = (degrees) => THREE.MathUtils.degToRad(degrees + 90);

export function build(p) {
  const [h0, h1] = p.h;
  const g = new THREE.CylinderGeometry(p.radius, p.radius, h1 - h0, p.sides, 1, false, angleThree(p.rotation ?? 0));
  g.translate(p.center[0], (h0 + h1) / 2, -p.center[1]);
  return [g];
}

export function plan(p) { return scaffold(p).points; }

export function summit(p, top) {
  return { u: p.center[0], v: p.center[1], top };
}

export function scaffold(p) {
  const points = [];
  for (let k = 0; k < p.sides; k++) {
    const a = THREE.MathUtils.degToRad((p.rotation ?? 0) + (k * 360) / p.sides);
    points.push([p.center[0] + p.radius * Math.cos(a), p.center[1] + p.radius * Math.sin(a)]);
  }
  return { points, closed: true };
}
