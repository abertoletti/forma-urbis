import * as THREE from 'three';

/** Pitched roof (or gabled wall top) over a rectangle, with the ridge along u or v. Contract: protocol/shapes/gable.json */
export const id = 'gable';

export function build(p) {
  const [hb, hg, hc] = p.h;
  const long = p.axis === 'u' ? p.u : p.v;
  const wide = p.axis === 'u' ? p.v : p.u;
  const w = wide[1] - wide[0];
  const s = new THREE.Shape();
  s.moveTo(-w / 2, hb);
  s.lineTo(w / 2, hb);
  s.lineTo(w / 2, hg);
  s.lineTo(0, hc);
  s.lineTo(-w / 2, hg);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: long[1] - long[0], bevelEnabled: false });
  const center = (wide[0] + wide[1]) / 2;
  if (p.axis === 'u') {
    // Rotate the local cross-section along the north axis.
    g.rotateY(Math.PI / 2);
    g.translate(long[0], 0, -center);
  } else {
    g.translate(center, 0, -long[1]);
  }
  return [g];
}

export function summit(p, top) {
  return { u: (p.u[0] + p.u[1]) / 2, v: (p.v[0] + p.v[1]) / 2, top };
}
