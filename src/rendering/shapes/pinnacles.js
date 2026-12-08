import * as THREE from 'three';

/** Ring of small square pinnacles placed on the corners of a regular polygon. Contract: protocol/shapes/pinnacles.json */
export const id = 'pinnacles';

export function build(p) {
  const [h0, h1] = p.h;
  const out = [];
  for (let k = 0; k < p.sides; k++) {
    const a = THREE.MathUtils.degToRad((p.rotation ?? 0) + (k * 360) / p.sides);
    const u = p.center[0] + p.radius * Math.cos(a);
    const v = p.center[1] + p.radius * Math.sin(a);
    const g = new THREE.ConeGeometry(p.base_width * 0.75, h1 - h0, 4, 1, false, Math.PI / 4);
    g.translate(u, (h0 + h1) / 2, -v);
    out.push(g);
  }
  return out;
}

export function summit(p, top) {
  return { u: p.center[0], v: p.center[1], top };
}
