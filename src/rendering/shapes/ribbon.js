import * as polygon from './polygon.js';

/** Band of constant or per-vertex width along a centre line (channels, walls, embankments), extruded like a polygon. Contract: protocol/shapes/ribbon.json */
export const id = 'ribbon';

/** Plan outline: the left offset of the line, then the right offset in reverse. */
export function plan({ line, width }) {
  const sx = [];
  const dx = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nu, nv] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const w = (Array.isArray(width) ? width[i] : width) / 2;
    sx.push([line[i][0] + nu * w, line[i][1] + nv * w]);
    dx.push([line[i][0] - nu * w, line[i][1] - nv * w]);
  }
  return [...sx, ...dx.reverse()];
}

export function build(p) {
  return polygon.build({ h: p.h, points: plan(p) });
}

export function summit(p, top) {
  return polygon.summit({ points: plan(p) }, top);
}

export function scaffold(p) {
  return polygon.scaffold({ points: plan(p) });
}
