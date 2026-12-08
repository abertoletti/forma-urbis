import * as THREE from 'three';
import * as polygon from './polygon.js';

/** Elliptical horseshoe (theatre tiers, exedrae) open toward −u, extruded like a polygon. Contract: protocol/shapes/horseshoe.json */
export const id = 'horseshoe';

/** Plan outline: the outer arc, then the inner arc in reverse when the band has a thickness. */
export function plan({ center: [cu, cv], semiaxes: [a, b], thickness, arc_half_angle: A }) {
  const n = 40;
  const arch = (sa, sb) => {
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const t = THREE.MathUtils.degToRad(-A + (2 * A * k) / n);
      pts.push([cu + sa * Math.cos(t), cv + sb * Math.sin(t)]);
    }
    return pts;
  };
  const outer = arch(a, b);
  if (!thickness) return outer;
  return [...outer, ...arch(a - thickness, b - thickness).reverse()];
}

export function build(p) {
  return polygon.build({ h: p.h, points: plan(p) });
}

export function summit(p, top) {
  return { u: p.center[0], v: p.center[1], top };
}

export function scaffold(p) {
  return polygon.scaffold({ points: plan(p) });
}
