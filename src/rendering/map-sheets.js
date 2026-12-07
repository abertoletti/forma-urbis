import * as THREE from 'three';

const loader = new THREE.TextureLoader();
function loadMapSheet(file, onLoad) {
  const t = loader.load(file, onLoad);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Draw georeferenced maps on the ground, using transparency for ink layers. */
export function materialMapSheet(prim, onLoad) {
  const m = new THREE.MeshBasicMaterial({ map: loadMapSheet(prim.file, onLoad), transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
  if (prim.ink) {
    const c = new THREE.Color(prim.ink);
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
  diffuseColor.rgb = vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)});`);
    };
    m.customProgramCacheKey = () => `carta-${prim.ink}`;
  }
  return m;
}
export function mapSheetExtent(bounds, [longitude, latitude]) {
  const x = 111320 * Math.cos(latitude * Math.PI / 180);
  const y = 110540;
  return [
    [(bounds.west - longitude) * x, (bounds.south - latitude) * y],
    [(bounds.east - longitude) * x, (bounds.north - latitude) * y],
  ];
}

/** Construct a local plane from geographic image bounds. */
export function geometryMapSheet(prim, origin) {
  const [[x0, y0], [x1, y1]] = mapSheetExtent(prim.bounds, origin);
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, prim.elevation ?? 0.03, -(y0 + y1) / 2);
  return g;
}
