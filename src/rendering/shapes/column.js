import * as THREE from 'three';

/** Single round column, pole or round tower. Contract: protocol/shapes/column.json */
export const id = 'column';

export function build(p) {
  const [h0, h1] = p.h;
  const g = new THREE.CylinderGeometry(p.radius, p.radius, h1 - h0, 12);
  g.translate(p.center[0], (h0 + h1) / 2, -p.center[1]);
  return [g];
}

export function summit(p, top) {
  return { u: p.center[0], v: p.center[1], top };
}
