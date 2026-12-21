import * as THREE from 'three';

export const id = 'profile';
const vectors = points => points.map(([x, y]) => new THREE.Vector2(x, y));

export function build(p) {
  if (p.segments) return [new THREE.LatheGeometry(vectors(p.points), p.segments)];
  const shape = new THREE.Shape(vectors(p.points));
  for (const hole of p.holes ?? []) shape.holes.push(new THREE.Path(vectors(hole)));
  return [new THREE.ExtrudeGeometry(shape, { depth: p.depth, bevelEnabled: false }).translate(0, 0, -p.depth)];
}
