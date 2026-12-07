import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { ringInPoints } from "./paths.js";

export const URBAN_SURFACES = {
  park: { color: 0xd6dcc0, elevation: .04 },
  square: { color: 0xe6dccb, elevation: .05 },
  water: { color: 0xa9c4cf, elevation: .06 },
};

export function createUrbanSurface(rings, color, elevation, withBorder = false) {
  const geos = [];
  const lines = [];
  for (const flat of rings) {
    const pts = ringInPoints(flat);
    if (pts.length < 3) continue;
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
    g.rotateX(-Math.PI / 2);
    g.translate(0, elevation, 0);
    geos.push(g.index ? g.toNonIndexed() : g);
    if (g.index) g.dispose();
    if (withBorder) for (let i = 0; i < pts.length - 1; i++) lines.push(new THREE.Vector3(pts[i][0], elevation + .02, -pts[i][1]), new THREE.Vector3(pts[i + 1][0], elevation + .02, -pts[i + 1][1]));
  }
  if (!geos.length) return null;
  for (const g of geos) g.deleteAttribute('uv');
  const material = new THREE.MeshStandardMaterial({ color: color, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, transparent: true });
  const geometry = mergeGeometries(geos);
  for (const part of geos) part.dispose();
  return { mesh: new THREE.Mesh(geometry, material), lines };
}

export function addUrbanSurfaces(group, surfaces) {
  for (const [kind, { color, elevation }] of Object.entries(URBAN_SURFACES)) {
    const rings = surfaces.filter(surface => surface.kind === kind).map(surface => surface.a);
    const surface = createUrbanSurface(rings, color, elevation);
    if (!surface) continue;
    surface.mesh.receiveShadow = true;
    surface.mesh.renderOrder = -20;
    group.add(surface.mesh);
  }
}
