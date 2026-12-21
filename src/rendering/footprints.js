import { planRing } from './shapes/index.js';
import { plans } from './shapes/component.js';

export function footprints(parts, reference = {}) {
  const angle = (reference.rotation_degrees ?? 0) * Math.PI / 180;
  const [x,y] = reference.position_city ?? [0,0];
  const c = Math.cos(angle), s = Math.sin(angle);
  const city = ring => ring.map(([u,v]) => [x + c*u + s*v, y - s*u + c*v]);
  return plans({parts}, planRing).filter(f => Math.abs(f.height) < 0.1)
    .map(f => ({...f, ring:city(f.ring), holes:f.holes.map(city)}));
}

export function contains([x,y], ring) {
  let hit = false;
  for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
    const [a,b] = ring[i], [c,d] = ring[j];
    if ((b>y) !== (d>y) && x < (c-a)*(y-b)/(d-b)+a) hit = !hit;
  }
  return hit;
}

export const inFootprint = (point, f) => contains(point, f.ring) && !f.holes.some(h => contains(point, h));
export const activePlan = (plan, year) => year >= plan.from && year <= plan.until;
