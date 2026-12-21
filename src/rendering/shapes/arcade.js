import { build as extrude } from './profile.js';

export const id = 'arcade';

// Trace the underside of each arch as part of the outer contour, keeping the passage open.
export function build({ width, depth, height, spring, rise, pier, bays, pointed }) {
  const span = (width - pier * (bays + 1)) / bays;
  const points = [[0, 0]];
  for (let i = 0; i < bays; i++) {
    const x = pier + i * (pier + span);
    points.push([x, 0]);
    for (let j = 0; j <= 24; j++) {
      const t = Math.PI * j / 24;
      const y = pointed ? Math.sqrt(1 - Math.abs(Math.cos(t))) : Math.sin(t);
      points.push([x + span * (1 - Math.cos(t)) / 2, spring + rise * y]);
    }
    points.push([x + span, 0]);
  }
  points.push([width, 0], [width, height], [0, height]);
  return extrude({points, depth});
}

export function plan({width, depth}) {
  return [[0,0],[width,0],[width,depth],[0,depth]];
}
