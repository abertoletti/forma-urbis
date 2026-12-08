import * as THREE from 'three';

/** Half-cylinder with a half-cone roof, opening toward one of the four local directions. Contract: protocol/shapes/apse.json */
export const id = 'apse';

const ROOF_HEIGHT = 3.2;

export function build(p) {
  const [h0, h1] = p.h;
  const start = { '+u': 0, '-u': Math.PI, '+v': Math.PI / 2, '-v': -Math.PI / 2 }[p.direction];
  const [cu, cv] = p.center;
  const body = new THREE.CylinderGeometry(p.radius, p.radius, h1 - h0, 28, 1, false, start, Math.PI);
  body.translate(cu, (h0 + h1) / 2, -cv);
  const roof = new THREE.ConeGeometry(p.radius * 1.04, ROOF_HEIGHT, 28, 1, false, start, Math.PI);
  roof.translate(cu, h1 + ROOF_HEIGHT / 2, -cv);
  return [body, roof];
}

export function summit(p, top) {
  return { u: p.center[0], v: p.center[1], top: top + ROOF_HEIGHT };
}

export function scaffold(p, top) {
  const middle = { '+u': 0, '-u': 180, '+v': 90, '-v': -90 }[p.direction];
  const points = [];
  for (let k = 0; k <= 8; k++) {
    const a = THREE.MathUtils.degToRad(middle - 90 + (k * 180) / 8);
    points.push([p.center[0] + p.radius * Math.cos(a), p.center[1] + p.radius * Math.sin(a)]);
  }
  return { points, closed: false, center: p.center, areaInner: points, top: top + ROOF_HEIGHT };
}
