import * as THREE from 'three';

/** Stepped seating between corresponding inner and outer polylines. Contract: protocol/shapes/grandstand.json */
export const id = 'grandstand';

export function build({ inner, outer, steps = 10, h: [h0, hi, he], closed = false }) {
  const pos = [];
  const n = inner.length;
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const quad = (a, b, c, d) => {
    // Order each quad counterclockwise as seen from its outward normal.
    for (const q of [a, b, c, a, c, d]) pos.push(q[0], q[1], -q[2]);
  };
  const sides = closed ? n : n - 1;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps;
      const t1 = (k + 1) / steps;
      const y0 = k === 0 ? hi : hi + ((he - hi) * k) / steps;
      const y1 = hi + ((he - hi) * (k + 1)) / steps;
      const [a0, a1, b0, b1] = [lerp(inner[i], outer[i], t0), lerp(inner[i], outer[i], t1), lerp(inner[j], outer[j], t0), lerp(inner[j], outer[j], t1)];
      // Generate a vertical riser and horizontal tread for each step.
      quad([a0[0], y0 - (k === 0 ? 0 : 0), a0[1]], [b0[0], y0, b0[1]], [b0[0], y1, b0[1]], [a0[0], y1, a0[1]]);
      quad([a0[0], y1, a0[1]], [b0[0], y1, b0[1]], [b1[0], y1, b1[1]], [a1[0], y1, a1[1]]);
    }
    // Close the field-side parapet and rear wall.
    quad([inner[i][0], h0, inner[i][1]], [inner[j][0], h0, inner[j][1]], [inner[j][0], hi, inner[j][1]], [inner[i][0], hi, inner[i][1]]);
    quad([outer[j][0], h0, outer[j][1]], [outer[i][0], h0, outer[i][1]], [outer[i][0], he, outer[i][1]], [outer[j][0], he, outer[j][1]]);
  }
  // Close the sawtooth side profile of an open grandstand down to the ground.
  if (!closed) {
    for (const i of [0, n - 1]) {
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps;
        const t1 = (k + 1) / steps;
        const y1 = hi + ((he - hi) * (k + 1)) / steps;
        const [a0, a1] = [lerp(inner[i], outer[i], t0), lerp(inner[i], outer[i], t1)];
        quad([a0[0], h0, a0[1]], [a1[0], h0, a1[1]], [a1[0], y1, a1[1]], [a0[0], y1, a0[1]]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return [g];
}

export function summit(p, top) {
  const n = p.outer.length;
  return { u: p.outer.reduce((s, q) => s + q[0], 0) / n, v: p.outer.reduce((s, q) => s + q[1], 0) / n, top };
}

export function scaffold(p) {
  return { points: p.closed ? p.outer : [...p.outer, ...[...p.inner].reverse()], closed: true };
}
