import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Drum, half-ellipsoid dome and lantern, drawn with the object's dome material. Contract: protocol/shapes/dome.json */
export const id = 'dome';

/** Draw with the object's roofing material (`dome_color`) and without edge lines. */
export const surface = 'roof';

export function build(p) {
  const [h0, h1] = p.h;
  // Build the drum, dome and lantern from the declared schematic measurements.
  const [cu, cv] = p.center;
  const r = p.radius;
  const drum = p.drum ?? r * 0.5;
  const lantern = r * 0.45;
  const domeShell = Math.max(1, h1 - h0 - drum - lantern);
  const pieces = [
    new THREE.CylinderGeometry(r, r, drum, 32).translate(0, h0 + drum / 2, 0),
    new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, domeShell / r, 1).translate(0, h0 + drum, 0),
    new THREE.CylinderGeometry(r * 0.16, r * 0.18, lantern * 0.7, 12).translate(0, h0 + drum + domeShell + lantern * 0.35, 0),
    new THREE.ConeGeometry(r * 0.2, lantern * 0.3, 12).translate(0, h0 + drum + domeShell + lantern * 0.85, 0),
  ].map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of pieces) g.deleteAttribute('uv');
  const g = mergeGeometries(pieces);
  g.translate(cu, 0, -cv);
  return [g];
}

/** Place a `"centroid"` dome at the centre of the bounding box of the object's plan rings. */
export function locate(p, { planPoints }) {
  if (p.center !== 'centroid' || !planPoints.length) return p;
  const us = planPoints.map((q) => q[0]);
  const vs = planPoints.map((q) => q[1]);
  return { ...p, center: [(Math.min(...us) + Math.max(...us)) / 2, (Math.min(...vs) + Math.max(...vs)) / 2] };
}

export function summit(p, top) {
  return { u: p.center[0], v: p.center[1], top };
}
