import * as THREE from 'three';

/** Vertical extrusion of a plan polygon, optionally with holes. Contract: protocol/shapes/polygon.json */
export const id = 'polygon';

export function build(p) {
  const [h0, h1] = p.h;
  const shape = new THREE.Shape(p.points.map(([u, v]) => new THREE.Vector2(u, v)));
  // Pass inner rings as holes, including the space within bastions.
  for (const opening of p.holes ?? []) shape.holes.push(new THREE.Path(opening.map(([u, v]) => new THREE.Vector2(u, v))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.05, h1 - h0), bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, h0, 0);
  return [g];
}

export function plan(p) {
  return p.points;
}

export function summit(p, top) {
  const n = p.points.length;
  return { u: p.points.reduce((s, q) => s + q[0], 0) / n, v: p.points.reduce((s, q) => s + q[1], 0) / n, top };
}

export function scaffold(p) {
  return { points: p.points, closed: true };
}
