import * as THREE from 'three';

export const id = 'component';

function transforms(p) {
  const [x,y,z] = p.offset ?? [0,0,0];
  const [dx,dy,dz] = p.step ?? [0,0,0];
  const [sx,sy,sz] = p.scale ?? [1,1,1];
  return Array.from({length:p.repeat ?? 1}, (_,i) => new THREE.Matrix4()
    .makeRotationY(THREE.MathUtils.degToRad((p.rotation ?? 0) + i * (p.turn ?? 0)))
    .scale(new THREE.Vector3(sx,sz,sy))
    .setPosition(x + i*dx, z + i*dz, -y - i*dy));
}

export function build(p, {buildPart, locateParts}) {
  const children = locateParts(p.parts).flatMap(buildPart);
  return transforms(p).flatMap(matrix => children.map(child => {
    const g = child.clone().applyMatrix4(matrix);
    const inherited = child.userData.component ?? {};
    g.userData.component = {
      name: inherited.name ?? p.name,
      names: p.name ? [p.name, ...inherited.names ?? []] : inherited.names ?? [],
      material: inherited.material ?? p.material,
      color: inherited.color ?? p.color,
      detail: inherited.detail ?? p.detail,
      from: Math.max(inherited.from ?? -Infinity, p.from ?? -Infinity),
      until: Math.min(inherited.until ?? Infinity, p.until ?? Infinity),
      illustrative: Boolean(p.basis?.illustrative || inherited.illustrative),
    };
    return g;
  }));
}

// Ground footprints use the same transforms as the meshes, including inner courtyards.
export function plans(p, planRing) {
  const children = p.parts.flatMap(child => {
    if (child.shape === id) return plans(child, planRing);
    const ring = planRing(child);
    return ring ? [{ring, holes:child.holes ?? [], height:child.h?.[0] ?? 0}] : [];
  });
  return transforms(p).flatMap(m => children.map(child => {
    const map = ring => ring.map(([x,y]) => {
      const v = new THREE.Vector3(x,0,-y).applyMatrix4(m);
      return [v.x,-v.z];
    });
    return {ring:map(child.ring), holes:child.holes.map(map), height:child.height*m.elements[5]+m.elements[13],
      from:Math.max(child.from ?? -Infinity, p.from ?? -Infinity), until:Math.min(child.until ?? Infinity, p.until ?? Infinity)};
  }));
}
