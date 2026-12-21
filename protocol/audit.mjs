import { components, extrapolations } from './attributes.mjs';
import { compileAtlas } from './atlas.mjs';
import { cityToScene, osmRings } from './references.mjs';
import { activePlan, footprints, inFootprint, contains } from '../src/rendering/footprints.js';
import { resolveReferences } from '../src/rendering/references.js';
import { occupiesGround, stateAt } from '../src/time/engine.js';

// The audit is advisory. Missing knowledge is a research opportunity, not invalid data.
function box(ring) {
  const b = [Infinity,Infinity,-Infinity,-Infinity];
  for (const [x,y] of ring) {
    b[0] = Math.min(b[0],x); b[1] = Math.min(b[1],y);
    b[2] = Math.max(b[2],x); b[3] = Math.max(b[3],y);
  }
  return b;
}

function fabricIndex(model) {
  const excluded = new Set(model.scenes.flatMap(({scene}) => scene.excluded_base ?? []));
  const fabric = model.context.urbanFabric;
  const buildings = [];
  if (!fabric) {
    const base = model.context.base;
    for (const [i,flat] of (base.buildings ?? []).entries()) {
      if (excluded.has(base.buildings_id[i])) continue;
      const ring = flat.flatMap((x,j)=>j%2 ? [] : [[x,flat[j+1]]]);
      buildings.push({id:base.buildings_id[i], ring,bounds:box(ring),year:-Infinity});
    }
  }
  for (const b of fabric?.buildings ?? []) {
    const id = 'way/' + b.id;
    if (excluded.has(id)) continue;
    const ring = b.a.flatMap((x,i) => i%2 ? [] : [[x,b.a[i+1]]]);
    buildings.push({id,ring,bounds:box(ring),year:model.context.fabricYear ? -Infinity : b.year});
  }
  return buildings;
}

/** Approximate the union, counting each sampled point once even under several roofs. */
export function overlap(plan, buildings, lastYear) {
  const [x0,y0,x1,y1] = box(plan.ring);
  const nearby = buildings.filter(({bounds:[l,b,r,t],year}) => year <= lastYear && l<x1 && r>x0 && b<y1 && t>y0);
  if (!nearby.length) return null;
  const step = Math.max(0.25, (x1-x0)/240, (y1-y0)/240);
  let covered = 0, total = 0;
  const ids = new Set();
  for (let x=x0+step/2; x<x1; x+=step) for (let y=y0+step/2; y<y1; y+=step) {
    if (!inFootprint([x,y],plan)) continue;
    total++;
    const hit = nearby.find(({bounds:[l,b,r,t],ring}) => x>=l && x<=r && y>=b && y<=t && contains([x,y],ring));
    if (hit) { covered++; ids.add(hit.id); }
  }
  if (!covered) return null;
  return {percent:Math.round(1000*covered/total)/10, squareMetres:Math.round(covered*step*step*10)/10, step, buildings:[...ids]};
}

export function auditPackage(pkg, files = {}) {
  const model = compileAtlas(pkg, files);
  const buildings = fabricIndex(model);
  const findings = [];
  const [start,end] = pkg.manifest.years;
  const {research} = model;
  const seen = new Set();
  for (const {scene,osm} of model.scenes) {
    for (const o of scene.objects) {
      const add = (code, task, data={}) => findings.push({scene:scene.id,object:o.id,code,task,...data});
      if (['land_use','mapSheet','water','ghiaia'].includes(o.material)) continue;
      const first = Math.max(start,o.geometry_from ?? start);
      const last = Math.min(end,(o.geometry_until ?? end+1)-1);
      if (first > last) continue;
      const dates = new Set([first,last]);
      const sample = t => {
        if (!Number.isFinite(t)) return;
        for (const y of [t-1,t,t+1]) if (y && y>=first && y<=last) dates.add(y);
      };
      for (const f of o.phases) {
        const year = f.year ?? f.from;
        sample(year);
        sample(f.a);
        if (year < first || year > last) continue;
        if (f.open_start) add('complete-at-start','Find evidence of completion or use openConstruction.',{year,claim:f.entry});
        if (f.type === 'openConstruction') add('open-site','Find the next dated state of the construction site.',{year,claim:f.entry});
        if (f.type === 'attestation') add('first-attestation','Search for an earlier record of this building.',{year,claim:f.entry});
      }
      for (const rule of o.baseReplacements ?? []) {
        sample(rule.from);
        sample(rule.until);
      }
      for (const attr of o.attributes ?? []) {
        for (const y of [attr.observedYear,attr.validFrom,attr.validUntil]) sample(y);
      }
      for (const {from,until} of components(o.geometry)) {
        sample(from);
        sample(until);
      }
      const raw = research.objects.get(scene.id+'/'+o.id.split('~')[0]);
      for (const phase of raw?.phases ?? []) {
        const claim = research.claims.get(research.revisions.get(phase.base.revision)?.claim);
        if (phase.type==='event' && claim?.property==='incomplete' && phase.year>=first && phase.year<=last) {
          const state = stateAt({...scene,objects:[o],places:[]},phase.year).objects[o.id];
          if (state.value>=1) add('complete-during-works','Check the completed volume against the unfinished-building record.',{year:phase.year,claim:claim.id});
        }
      }
      if (o.point_marker) add('missing-plan','Find a dated plan or survey before adding a volume.');
      else if (['hypothetical','estimated'].includes(o.rendering.height)) add('height','Find a measured elevation and its date.');
      if (o.rendering.height==='unrepresented' && !o.point_marker && o.geometry.some(g=>g.h?.[1]>1))
        add('unrepresented-height','Check the volume against the declared absence of a height.');
      if (o.rendering.position==='estimated' && !o.survey) add('position','Estimate the horizontal error from identifiable control points.');
      const occupiedDates = [];
      const reported = new Set();
      for (const year of [...dates].sort((a,b) => a-b)) {
        if (!year) continue;
        const state = stateAt({...scene,objects:[o],places:[]},year).objects[o.id];
        if (occupiesGround(state)) occupiedDates.push(year);
        if (!state.visible) continue;
        for (const {property,part} of extrapolations(o,year)) {
          const key = JSON.stringify([property,part]);
          if (reported.has(key)) continue;
          reported.add(key);
          const observations = o.attributes.filter(a => a.property === property && a.part === part)
            .map(({observedYear,validFrom,validUntil,basis,persistence}) => {
              const claim = research.claims.get(research.revisions.get(basis.revision)?.claim);
              const sources = [...new Set((claim?.evidence ?? []).map(id => research.evidence.get(id)?.source).filter(Boolean))];
              return {observedYear,validFrom,validUntil,persistence,revision:basis.revision,sources};
            });
          add('measurement-period','Check whether the measurement applies in this year.',{property,part,year,observations});
        }
      }
      if (!buildings.length || !occupiedDates.length || o.point_marker) continue;
      const frame = {offset:scene.reference.position_city,rotation:scene.reference.rotation_degrees};
      const parts = resolveReferences(o.geometry,{ringsOsm:id=>osmRings(id,model.context.base,osm).map(r=>r.map(p=>cityToScene(p,frame)))});
      for (const f of footprints(parts,scene.reference)) {
        const use = occupiedDates.filter(y=>activePlan(f,y));
        if (!use.length) continue;
        const hit = overlap(f,buildings,Math.max(...use));
        if (!hit || hit.percent < 5) continue;
        const year = Math.max(...use);
        const replacements = (o.baseReplacements ?? [])
          .filter(rule => hit.buildings.includes(rule.way) && year >= (rule.from ?? -Infinity) && year <= (rule.until ?? Infinity))
          .map(({way,ring}) => ({way,extent:ring ? 'partial' : 'whole'}));
        add('base-overlap','Inspect the overlap before clipping and check the base after removal.',{
          ...hit, year, mask:o.maskBase!==false, ...(replacements.length && {replacements}),
        });
      }
    }
  }
  for (const c of pkg.claims) {
    if (c.opposing.length) findings.push({claim:c.id,code:'conflict',task:'Compare contrary passages and document the chosen interpretation.',evidence:c.opposing});
    for (const e of [...c.evidence,...c.opposing]) {
      const item = research.evidence.get(e);
      if (item?.witness && item.witness!==item.source && !seen.has(e)) {
        seen.add(e);
        findings.push({evidence:e,code:'indirect',task:'Check the original witness separately from the consulted reproduction.',source:item.source,witness:item.witness});
      }
    }
  }
  for (const r of pkg.revisions) if (r.openQuestions && research.chains.get(r.claim)?.at(-1)?.id===r.id)
    findings.push({claim:r.claim,code:'review',task:r.openQuestions});
  return {city:pkg.manifest.id, contextChecked:!!buildings.length, findings};
}
