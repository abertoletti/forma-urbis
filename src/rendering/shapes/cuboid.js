import * as THREE from 'three';

/** Axis-aligned box spanning the u, v and h intervals. Contract: protocol/shapes/cuboid.json */
export const id = 'cuboid';

export function build(p) {
  const [h0, h1] = p.h;
  const g = new THREE.BoxGeometry(p.u[1] - p.u[0], h1 - h0, p.v[1] - p.v[0]);
  g.translate((p.u[0] + p.u[1]) / 2, (h0 + h1) / 2, -(p.v[0] + p.v[1]) / 2);
  return [g];
}

export function plan(p) { return scaffold(p).points; }

export function summit(p, top) {
  return { u: (p.u[0] + p.u[1]) / 2, v: (p.v[0] + p.v[1]) / 2, top };
}

export function scaffold(p) {
  return { points: [[p.u[0], p.v[0]], [p.u[1], p.v[0]], [p.u[1], p.v[1]], [p.u[0], p.v[1]]], closed: true };
}
