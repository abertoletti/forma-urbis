import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Row of evenly spaced round columns from one point to another. Contract: protocol/shapes/colonnade.json */
export const id = 'colonnade';

export function build(p) {
  const [h0, h1] = p.h;
  const out = [];
  for (let k = 0; k < p.n; k++) {
    const f = p.n === 1 ? 0.5 : k / (p.n - 1);
    const g = new THREE.CylinderGeometry(p.radius, p.radius, h1 - h0, 10);
    g.translate(p.from[0] + (p.to[0] - p.from[0]) * f, (h0 + h1) / 2, -(p.from[1] + (p.to[1] - p.from[1]) * f));
    out.push(g);
  }
  return [mergeGeometries(out)];
}
