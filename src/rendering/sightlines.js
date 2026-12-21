import { Box3, Ray, Raycaster, Vector3 } from 'three';
import { replacedAt } from './building-replacements.js';
import { activePlan, inFootprint } from './footprints.js';

// Cache extents once. Narrow-phase checks use the actual ring, including
// irregular street fronts where a bounding box would block an empty street.
export function fabricObstacles(fabric, excluded) {
  return (fabric?.buildings ?? []).filter(b => !excluded.has('way/' + b.id)).map(b => {
    const box = new Box3();
    for (let i=0; i<b.a.length; i+=2) box.expandByPoint(new Vector3(b.a[i],0,-b.a[i+1]));
    box.max.y = b.h;
    return {box, ring:b.a, year:b.year, way:'way/' + b.id};
  });
}

function obstructed(start, end, obstacles, masks) {
  const ray = new Ray(start,end.clone().sub(start).normalize());
  const hit = new Vector3();
  const dx = end.x-start.x, dz = end.z-start.z;
  for (const {box,ring,rules,mesh} of obstacles) {
    if (!ray.intersectBox(box,hit) || hit.distanceToSquared(start) > end.distanceToSquared(start)) continue;
    if (mesh) {
      // A rotated nave or portico can fill its box with empty air. Cast
      // from the observer so single-sided faces and openings match the draw.
      const sight = new Raycaster(end,ray.direction.clone().negate(),0,start.distanceTo(end));
      if (sight.intersectObject(mesh,false).some(h => h.point.y <= box.max.y)) return true;
      continue;
    }
    if (!ring) return true;
    for (let j=ring.length-2,i=0; i<ring.length; j=i,i+=2) {
      const x = ring[i]-start.x, z = -ring[i+1]-start.z;
      const ex = ring[j]-ring[i], ez = ring[i+1]-ring[j+1];
      const det = dx*ez - dz*ex;
      if (Math.abs(det) < 1e-8) continue;
      const t = (x*ez-z*ex)/det, u = (x*dz-z*dx)/det;
      if (t <= 0 || t >= 1 || u < 0 || u > 1 || start.y + (end.y-start.y)*t > box.max.y) continue;
      const point = [start.x+t*dx,-start.z-t*dz];
      if (!replacedAt(rules,point) && !masks.some(plan => inFootprint(point,plan))) return true;
    }
  }
  return false;
}

// Probe the street level and upper storeys of each selected object. Use
// surface hits instead of the centre, which may be inside a court or a roof.
function facadeSamples(meshes, direction) {
  const box = new Box3();
  for (const m of meshes) box.expandByObject(m);
  if (box.isEmpty()) return [];
  const center = box.getCenter(new Vector3()), size = box.getSize(new Vector3());
  const cross = new Vector3(-direction.z,0,direction.x);
  const width = Math.abs(cross.x)*size.x + Math.abs(cross.z)*size.z;
  const cast = new Raycaster();
  const result = [];
  // A wide arcade may have dozens of bays. Probe the ends as well as
  // the centre so a large neighbour cannot hide a wing between probes.
  const columns = Math.min(19,Math.max(3,2*Math.ceil(width/20)+1));
  for (const y of [.12,.42,.76]) for (let i=0; i<columns; i++) {
    const x = columns === 3 ? (i-1)*.3 : .94*(i/(columns-1)-.5);
    const origin = center.clone().addScaledVector(cross,width*x).addScaledVector(direction,size.length()+1);
    origin.y = box.min.y + size.y*y;
    cast.set(origin,direction.clone().negate());
    const hit = cast.intersectObjects(meshes,false)[0];
    if (hit) result.push(hit.point.addScaledVector(direction,.15));
  }
  return result;
}

export function clearView(frame, samples, obstacles, masks = []) {
  if (!samples.length || !obstacles.length) return frame;
  const d = frame.position.clone().sub(frame.target);
  const elevation = Math.atan2(d.y,Math.hypot(d.x,d.z));
  const bearing = Math.atan2(d.x,-d.z);
  const distance = d.length();
  let best = frame.position, bestCost = Infinity;
  // Prefer the requested bearing. Trade a little elevation or azimuth for
  // a clear view, keeping distance stable so tall buildings stay in frame.
  for (const turn of [0,-15,15,-32,32]) {
    for (const degrees of [0,9,18,29,39]) {
      const pitch = elevation + degrees*Math.PI/180;
      if (pitch > 1.13) continue;
      const angle = bearing + turn*Math.PI/180;
      const pos = new Vector3(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),-Math.cos(angle)*Math.cos(pitch))
        .multiplyScalar(distance).add(frame.target);
      const lost = samples.filter(point => obstructed(point,pos,obstacles,masks)).length;
      const cost = lost/samples.length + (degrees + Math.abs(turn)*.8)/300;
      if (cost < bestCost) { best = pos; bestCost = cost; }
      if (!lost && !turn && !degrees) return frame;
      if (!lost) break;
    }
  }
  return {...frame,position:best};
}

// Only run on explicit focus, never while orbiting or scrubbing dates.
export function frameWithContext(frame, records, selected, fabric, year, fabricYear, replacements) {
  const direction = frame.position.clone().sub(frame.target).setY(0).normalize();
  const samples = [], masks = [];
  const range = frame.position.distanceTo(frame.target)*1.15;
  const obstacles = [];
  for (const b of fabric) {
    if (b.year > (fabricYear ?? year) || b.box.distanceToPoint(frame.target) >= range) continue;
    const rules = replacements?.get(b.way);
    if (!rules?.some(rule => !rule.ring)) obstacles.push(rules ? {...b,rules} : b);
  }
  for (const r of records) {
    if (!r.container.visible || r.environmental || r.marker) continue;
    if (r.occupies) for (const f of r.plans) if (activePlan(f,year)) masks.push(f);
    if (!r.group.visible || r.unknown) continue;
    const meshes = r.mesh.filter(m => m.userData.active !== false);
    if (selected.has(r)) {
      samples.push(...facadeSamples(meshes,direction));
    } else {
      for (const m of meshes) {
        const box = new Box3().setFromObject(m);
        box.max.y = Math.min(box.max.y,r.plane.constant);
        if (!box.isEmpty() && box.distanceToPoint(frame.target)<range) obstacles.push({box,mesh:m});
      }
    }
  }
  return clearView(frame,samples,obstacles,masks);
}
