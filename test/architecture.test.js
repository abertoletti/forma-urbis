import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { validAt } from '../protocol/attributes.mjs';
import { framePlace } from '../src/rendering/camera-mode.js';
import { MeshBasicMaterial, Box3, Vector3 } from 'three';
import { readPackage, impact } from '../protocol/package.mjs';
import { checkHistory } from '../protocol/history.mjs';
import { auditPackage, overlap } from '../protocol/audit.mjs';
import { validatePackage } from '../protocol/validate.mjs';
import { cityStateAt, prepareCity } from '../protocol/engine.mjs';
import { compileAtlas, placeResearch } from '../protocol/atlas.mjs';
import { shapes, validatePart } from '../protocol/shapes/index.mjs';
import { templates, template } from '../tools/architecture.mjs';
import { interpretScene, stateAt, occupiesGround } from '../src/time/engine.js';
import { buildPart } from '../src/rendering/shapes/index.js';
import { detailLevel, showDetail, highlightPart, minimumDetail, renderingStatus, hasEvidence } from '../src/rendering/fidelity.js';
import { footprints, activePlan, inFootprint } from '../src/rendering/footprints.js';
import { createContextMask } from '../src/rendering/context-mask.js';

const path = 'trials/bologna-architecture/city.json';
const draft = await readPackage(path);
const model = compileAtlas(draft);
const scene = model.scenes[0].scene;
const city = prepareCity(draft);
const state = (year, id, reading = scene) => stateAt(reading,year).objects[id];
const object = (p,id) => p.scenes[0].objects.find(o => o.id === id);

test('Draft history protects evidence without granting publication', () => {
  assert.deepEqual(validatePackage(draft), []);
  assert(validatePackage(draft,{publication:true}).some(s => s.includes('state proposed')));
  execFileSync(process.execPath,['tools/city.mjs','history',path,path]);
  const changed = structuredClone(draft);
  for (const e of changed.evidence) e.observation += '!';
  assert(checkHistory(draft,changed).some(s => s.includes('historical record changed')));
  changed.manifest.protocol = '2.1';
  assert(validatePackage(changed).some(s => s.includes('requires protocol "2.2"')));
});

test('Unknown progress has no invented fraction, even at the 1475 attestation', () => {
  const id = 'domus-bentivoglio';
  for (const [year,condition] of [[1459,'presence_unknown'],[1460,'construction_unknown'],
    [1475,'construction_unknown'],[1506,'construction_unknown'],[1507,'gone'],[1475,'construction_unknown']]) {
    const record = cityStateAt(city,year).scenes[0].objects.find(o => o.id === id);
    assert.equal(record.condition,condition);
    assert.equal(state(year,id).condition,condition);
    assert.equal(record.value,0);
    assert.equal(hasEvidence(state(year,id),year),condition === 'construction_unknown');
    if (year === 1475) assert.equal(record.events.length,1);
  }
  assert.equal(state(1566,'palazzo-banchi').value,1/3);
  assert.equal(state(1568,'palazzo-banchi').condition,'present');
});

test('A dated first attestation does not imply an earlier absence', () => {
  const p = structuredClone(draft);
  object(p,'artenisi').phases[0].type = 'attestation';
  p.claims.find(c => c.id === 'c-artenisi-1141').property = 'attestation';
  assert.deepEqual(validatePackage(p),[]);
  const reading = compileAtlas(p).scenes[0].scene;
  assert.equal(state(1140,'artenisi',reading).condition,'presence_unknown');
  assert.equal(state(1141,'artenisi',reading).condition,'present');
  assert(auditPackage(p).findings.some(f => f.code === 'first-attestation'));
});

test('An alternative affects a single tower and leaves the primary reading intact', () => {
  const id = 'guidozagni';
  const reading = interpretScene(scene,id,'c-guidozagni-1917','iccd');
  assert(scene.objects.find(o => o.id === id).point_marker);
  assert.equal(state(1918,id,reading).visible,true);
  assert.equal(state(1919,id,reading).condition,'gone');
  assert.equal(state(1918,id).condition,'gone');
  assert.deepEqual(state(1918,'artenisi',reading),state(1918,'artenisi'));
  const p = structuredClone(draft);
  const alt = object(p,id).phases.find(f => f.alternatives).alternatives[0];
  Object.assign(alt,{year:1920,evidence:'gozz-artenisi-1141'});
  const issues = validatePackage(p).join('\n');
  assert.match(issues,/invalid alternative year/);
  assert.match(issues,/alternative must cite evidence/);
});

test('A dated measurement is traceable and extrapolation remains visible', () => {
  const o = scene.objects.find(o => o.id === 'artenisi');
  const {claims} = placeResearch(model,'centro/torri-mercato-di-mezzo');
  assert(claims.some(c => c.current.id === o.attributes[0].basis.revision));
  for (const year of [1874,1875,1876])
    assert.equal(renderingStatus(o,state(year,o.id),year).expired,year !== 1875);
  const p = structuredClone(draft);
  Object.assign(object(p,o.id).attributes[0],{value:77,part:'unknown',validUntil:1874});
  const issues = validatePackage(p).join('\n');
  assert.match(issues,/inverted attribute/);
  assert.match(issues,/unknown component/);
  assert.match(issues,/value differs/);
  const report = auditPackage(draft);
  assert.equal(report.contextChecked,false);
  for (const code of ['measurement-period','missing-plan','open-site','conflict','indirect','review'])
    assert(report.findings.some(f => f.code === code),code);
});

test('Observation dates are independent of historical bounds and explanations', () => {
  const p = structuredClone(draft);
  const a = object(p,'artenisi').attributes[0];
  Object.assign(a,{observedYear:2020,persistence:'Estensione ipotetica del rilievo.'});
  assert.match(validatePackage(p).join('\n'),/requires protocol "2.3"/);
  p.manifest.protocol = '2.3';
  assert.deepEqual(validatePackage(p),[]);
  assert(validAt(a,1875));
  assert(!validAt(a,2020));
  const report = auditPackage(p);
  const finding = report.findings.find(f => f.object === 'artenisi' && f.code === 'measurement-period');
  assert.equal(finding.observations[0].observedYear,2020);
  assert(finding.observations[0].sources.length);
  delete a.validFrom;
  delete a.validUntil;
  assert(validAt(a,2020));
  assert(!validAt(a,1875));
  assert(!validAt(a,2021));
});

test('Extrapolation follows active configurations, parents and equivalent measurements', () => {
  const part = {shape:'component',name:'facade',from:1600,until:1700,parts:[
    {shape:'component',name:'arch',from:1500,parts:[courtyard]},
  ]};
  const item = {property:'height',part:'arch',observedYear:1610};
  const o = {geometry:[part],attributes:[item,{...item,observedYear:1650}],geometry_until:1690};
  const s = {visible:true,condition:'present',phase:{precision:'documented'}};
  const status = y => renderingStatus(o,s,y);
  for (const y of [1599,1610,1650,1690,1701]) assert.equal(status(y).expired,false);
  assert(status(1600).expired);
  assert(!status(1600).documented);
  const c = buildPart(part)[0].userData.component;
  assert.deepEqual(c.names,['facade','arch']);
  assert.equal(highlightPart(status(1600),c,'documentary'),'outside');
  const schematic = {...status(1600),inferred:true};
  assert.equal(highlightPart(schematic,c,'documentary'),'outside');
  assert.equal(highlightPart(schematic,{names:['roof']},'documentary'),'inferred');
  assert(!highlightPart(status(1600),{names:['facade','window']},'documentary'));
  assert(!highlightPart(status(1600),c,'immersive'));
  item.part = 'facade';
  assert(highlightPart(status(1650),c,'documentary'));
});

test('Documented testimony supports a location for one year without inventing a volume', () => {
  const p = structuredClone(draft);
  p.manifest.protocol = '2.3';
  const id = 'domus-bentivoglio';
  const o = object(p,id);
  const event = o.phases[1];
  event.testimony = {kind:'presence'};
  // No physical timeline: the sole event must work independently.
  o.phases = [event];
  assert.deepEqual(validatePackage(p),[]);
  const reading = compileAtlas(p).scenes[0].scene;
  const engine = prepareCity(p);
  for (const y of [1474,1475,1476,1475]) {
    const s = state(y,id,reading);
    const record = cityStateAt(engine,y).scenes[0].objects.find(o => o.id === id);
    assert.deepEqual(record.testimonies,s.testimonies);
    assert.equal(s.value,0);
    assert.equal(s.visible,false);
    assert.equal(hasEvidence(s,y),y === 1475);
    assert(!renderingStatus({},s,y).documented);
    assert(!occupiesGround(s));
    if (y === 1475) assert.equal(s.testimonies[0].revision,event.base.revision);
  }
  event.testimony.part = 'lost';
  assert.match(validatePackage(p).join('\n'),/inactive or unknown/);
  delete event.testimony.part;
  event.base.illustrative = 'Ipotesi';
  assert.match(validatePackage(p).join('\n'),/non-illustrative/);
});

test('Open sites use the same clipping years in the audit and the viewer', () => {
  const p = structuredClone(draft);
  const id = 'domus-bentivoglio';
  const o = object(p,id);
  const ring = o.geometry.parts[0].points.flat();
  p.manifest.context = {osm:'test.json'};
  const files = {'test.json':{buildings:[ring], buildings_id:['way/9']}};
  const hit = () => auditPackage(p,files).findings.find(f => f.code === 'base-overlap' && f.object === id);
  assert.equal(hit().percent,100);
  assert.equal(hit().year,1506);
  assert.equal(hit().mask,true);
  o.maskBase = false;
  assert.equal(hit().mask,false);
  for (const y of [1459,1460,1475,1506,1507,1475])
    assert.equal(occupiesGround(state(y,id)),y>=1460 && y<1507);
});

test('Facade bearing is optional, measured from north and ignored overhead', () => {
  const p = structuredClone(draft);
  const place = p.scenes[0].places[0];
  place.viewBearing = 90;
  assert.match(validatePackage(p).join('\n'),/viewBearing requires/);
  p.manifest.protocol = '2.3';
  assert.deepEqual(validatePackage(p),[]);
  const bearing = compileAtlas(p).scenes[0].scene.places[0].viewBearing;
  const box = new Box3(new Vector3(0,0,0),new Vector3(20,25,30));
  const east = framePlace(box,false,false,bearing);
  assert(east.position.x > east.target.x);
  assert(Math.abs(east.position.z-east.target.z) < 1e-6);
  assert(framePlace(box,false,false,0).position.z < 0);
  assert.deepEqual(framePlace(box,false,true,bearing),framePlace(box,false,true));
  place.viewBearing = 360;
  assert(validatePackage(p).length);
});

test('Large features stay visible across zoom thresholds without retaining tiny details', () => {
  assert(showDetail(2,278,2));
  assert(showDetail(2,281,2,true));
  assert(!showDetail(2,330,2,true));
  assert(showDetail(2,351,15));
  assert(!showDetail(2,1500,3,true));
});

test('Impact includes survey sources and the cited component of a facade', () => {
  const uses = impact(draft,'sources','catasto-gregoriano-1835').uses;
  assert.equal(uses.filter(u => u.field === 'survey/source').length,3);
  const fields = impact(draft,'evidence','portici-banchi-passaggi').uses.map(u => u.field);
  assert(fields.includes('geometry/parts/0'));
  assert(fields.includes('attributes/0'));
});

test('Each editable template compiles to finite meshes at a usable level of detail', () => {
  for (const name of Object.keys(templates)) {
    const base = template(name);
    assert.deepEqual(validatePart(base),[]);
    const geometries = buildPart(base);
    assert(geometries.length);
    for (const g of geometries) {
      assert(g.attributes.position.array.every(Number.isFinite));
      assert(g.userData.component.illustrative);
    }
    base.offset[0] = 50;
    assert.equal(template(name).offset[0],0);
  }
  assert.deepEqual([900,500,130,50].map(detailLevel),[0,1,2,3]);
  assert.equal(minimumDetail(null,{detail:'close'}),3);
});

test('Reject malformed or excessively repeated custom forms', () => {
  const group = part => ({shape:'component',repeat:128,parts:[part]});
  const example = id => structuredClone(shapes.get(id).example);
  assert(validatePart(group(group(group(example('cuboid'))))).length);
  assert(validatePart({...example('arcade'),pier:900}).length);
  assert(validatePart({...example('mesh'),faces:[[0,1,3]]}).length);
  assert(validatePart({...example('profile'),points:[[0,0],[1,1]]}).length);
});

const square = (a,b) => [[a,a],[b,a],[b,b],[a,b]];
const courtyard = {shape:'polygon',points:square(0,10),holes:[square(2,8)],h:[0,12]};
const component = {shape:'component',parts:[courtyard],offset:[10,0,0],rotation:90,
  from:1400,until:1500,repeat:2,step:[12,0,0]};

test('Footprints follow nested transformations, dates and courtyards', () => {
  const [a,b] = footprints([component],{position_city:[30,30],rotation_degrees:90});
  assert(inFootprint([31,29],a));
  assert(!inFootprint([35,25],a));
  assert(inFootprint([31,17],b));
  assert.deepEqual([1399,1400,1500,1501].map(y => activePlan(a,y)),[false,true,true,false]);
  const roof = {id:'one',year:1450,ring:[[30,20],[40,20],[40,30],[30,30]],bounds:[30,20,40,30]};
  assert.equal(overlap(a,[roof],1449),null);
  const result = overlap(a,[roof,roof],1450);
  assert.equal(result.squareMetres,64);
  assert.equal(result.percent,100);
});

test('Overlap checks handle both flat base rings and dated fabric', () => {
  const p = structuredClone(draft);
  const a = object(p,'artenisi').geometry.ring.flat();
  for (const [key,data] of [['osm',{buildings:[a],buildings_id:['way/9']}],
    ['urbanFabric',{buildings:[{a,id:9,year:1900}],roads:[]}]]) {
    p.manifest.context = {[key]:'test.json'};
    const report = auditPackage(p,{'test.json':data});
    assert(report.findings.some(f => f.object === 'artenisi' && f.code === 'base-overlap' && f.percent === 100));
  }
});

test('The mask clears on demolition, preserves courtyards and avoids redundant redraws', t => {
  const calls = [];
  const ctx = new Proxy({}, {get:(_,key) => (...args) => calls.push([key,...args])});
  const original = globalThis.document;
  globalThis.document = {createElement:() => ({getContext:() => ctx})};
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document; });
  const record = {plans:footprints([component]),occupies:true,container:{visible:true}};
  const material = new MeshBasicMaterial();
  const update = createContextMask(new Map([['site',record]]),[material]);
  update(1410);
  update(1411);
  update(1501);
  assert.equal(calls.filter(([op]) => op === 'clearRect').length,2);
  assert.equal(calls.filter(([op]) => op === 'moveTo').length,4);
  assert.equal(calls.filter(([op,value]) => op === 'fill' && value === 'evenodd').length,2);
  update(1410);
  record.occupies = false;
  update(1410);
  assert.equal(calls.filter(([op]) => op === 'clearRect').length,4);
});
