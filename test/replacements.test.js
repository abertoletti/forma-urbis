import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, BoxGeometry, Mesh, Vector3 } from 'three';
import { readPackage } from '../protocol/package.mjs';
import { validateContext, validatePackage } from '../protocol/validate.mjs';
import { compileAtlas } from '../protocol/atlas.mjs';
import { auditPackage } from '../protocol/audit.mjs';
import { buildingReplacements, replacedAt } from '../src/rendering/building-replacements.js';
import { createUrbanFabricDated } from '../src/rendering/urban-fabric.js';
import { framingRecords } from '../src/rendering/camera-mode.js';
import { clearView, fabricObstacles, frameWithContext } from '../src/rendering/sightlines.js';

const draft = await readPackage('trials/bologna-architecture/city.json');
const fabric = {buildings:[
  {id:123, a:[240,30,260,30,260,46,240,46], year:1100, h:12},
  {id:124, a:[260,30,270,30,270,46,260,46], year:1100, h:12},
],roads:[]};
const files = {'base.json':fabric};
const ring = [[240,30],[260,30],[260,35],[240,35]];
const rule = {way:'way/123',ring,from:1800,until:1918};

function example() {
  const p = structuredClone(draft);
  p.manifest.protocol = '2.4';
  p.manifest.context = {urbanFabric:'base.json'};
  p.scenes[0].objects.find(o=>o.id==='artenisi').baseReplacements = [structuredClone(rule)];
  return p;
}

test('A dated frontage survives compilation and the audit retains the original overlap', () => {
  const p = example();
  assert.deepEqual(validatePackage(p),[]);
  assert.deepEqual(validateContext(p,files),[]);
  const o = compileAtlas(p,files).scenes[0].scene.objects.find(o=>o.id==='artenisi');
  assert.deepEqual(o.baseReplacements,[rule]);
  const hit = auditPackage(p,files).findings.find(f=>f.object==='artenisi' && f.code==='base-overlap');
  assert.equal(hit.percent,100);
  assert.deepEqual(hit.replacements,[{way:rule.way,extent:'partial'}]);
  p.manifest.protocol = '2.3';
  assert.match(validatePackage(p).join(' '),/requires protocol "2.4"/);
});

test('Reject malformed or unrelated targets, including excluded buildings and points', () => {
  const p = example(), s = p.scenes[0];
  const o = s.objects.find(o=>o.id==='artenisi');
  for (const bad of [{way:'node/123'},{...rule,from:1920},{...rule,until:0},
    {...rule,ring:[ring[0],ring[2],ring[1],ring[3]]},{...rule,ring:[...ring,ring[0]]}]) {
    o.baseReplacements = [bad];
    assert.ok(validatePackage(p).some(issue=>issue.includes('baseReplacements')));
  }
  o.baseReplacements = [rule];
  assert.match(validateContext(p,{'base.json':{buildings:[],roads:[]}}).join(' '),/way\/123/);
  s.excludedBase = [rule.way];
  assert.match(validateContext(p,files).join(' '),/excluded urban building/);
  s.objects.find(o=>o.id==='guidozagni').baseReplacements = [rule];
  assert.match(validatePackage(p).join(' '),/requires a volume/);
});

test('Only the addressed building and its shadow are cut, including on reverse playback', () => {
  const forms = [
    {id:'early',baseReplacements:[rule],maskBase:false},
    {id:'late',baseReplacements:[{way:rule.way,from:1919}]},
    {id:'point',point_marker:true,baseReplacements:[{way:'way/124'}]},
  ];
  const cuts = buildingReplacements([{scene:{id:'s',objects:forms}}]);
  const records = new Map(forms.map(o=>['s/'+o.id,{occupies:true,container:{visible:true}}]));
  const {buildings,materialRoads} = createUrbanFabricDated(fabric,new Set(),[],-Infinity,true,cuts);
  const a = buildings.geometry.getAttribute('aReplacement');
  assert.equal(a.getX(0),cuts.heads.get(rule.way));
  assert.equal(a.getX(a.count-1),0);
  assert.equal(cuts.heads.has('way/124'),false);
  for (const material of [buildings.material,buildings.customDepthMaterial,materialRoads]) {
    const shader = {uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <clipping_planes_fragment>'};
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uReplacements?.value,material===materialRoads ? undefined : cuts.texture);
  }
  for (const year of [1799,1800,1918,1919,1918,1799]) {
    cuts.update(records,year);
    const rules = cuts.active.get(rule.way);
    assert.equal(replacedAt(rules,[245,32]),year>=1800);
    assert.equal(replacedAt(rules,[245,42]),year>=1919);
    const version = cuts.texture.version;
    cuts.update(records,year);
    assert.equal(cuts.texture.version,version);
  }
  records.get('s/early').occupies = false;
  cuts.update(records,1900);
  assert.equal(cuts.active.size,0);
  records.get('s/late').container.visible = false;
  cuts.update(records,1920);
  assert.equal(cuts.active.size,0);
  assert.equal(buildingReplacements([{scene:{objects:[forms[2]]}}]),null);
});

test('A front view ignores distant points and inactive configurations while preserving the overview', () => {
  const solid = {current:true,data:{},container:{visible:true},group:{visible:true},mesh:[{userData:{active:true}}]};
  const point = {...solid,data:{point_marker:true}};
  const records = [point,{...solid,current:false},solid,{...solid,unknown:true},{...solid,filtered:true}];
  assert.deepEqual(framingRecords(records,true),[solid]);
  assert.equal(framingRecords(records,false).length,4);
  assert.deepEqual(framingRecords([point],true),[point]);
});

test('Occlusion tests see an open passage inside a bounding box and sample both wings of a long facade', () => {
  const frame = {position:new Vector3(0,8,90),target:new Vector3(0,5,0)};
  const wall = new Mesh(new BoxGeometry(100,10,2));
  wall.position.set(0,5,0);
  wall.updateMatrixWorld();
  const record = {container:{visible:true},group:{visible:true},mesh:[wall]};
  const gate = new Mesh(new BoxGeometry(2,15,2));
  gate.position.set(8,7.5,20);
  gate.updateMatrixWorld();
  const box = new Box3(new Vector3(-10,0,18),new Vector3(10,15,22));
  assert.equal(clearView(frame,[new Vector3(0,2,0)],[{box,mesh:gate}]),frame);
  const building = {id:123,year:1900,h:11,a:[-44,-8,-34,-8,-34,-14,-44,-14]};
  const obstacles = fabricObstacles({buildings:[building]},new Set());
  const focus = replacements => frameWithContext(frame,[record],new Set([record]),obstacles,2000,null,replacements);
  assert.notEqual(focus(),frame);
  assert.equal(focus(new Map([[rule.way,[{way:rule.way}]]])),frame);
  assert.notEqual(focus(new Map([[rule.way,[rule]]])),frame);
});
