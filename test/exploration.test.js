import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, PerspectiveCamera, Scene, Vector3 } from 'three';
import { resizeCamera } from '../src/rendering/atlas-scene.js';
import { clearView, fabricObstacles, frameWithContext } from '../src/rendering/sightlines.js';
import { framePlace } from '../src/rendering/camera-mode.js';
import { createAxis, parseYear, shiftYear, century } from '../src/time/axis.js';
import { phaseNote } from '../src/time/phase-note.js';
import { createFigures } from '../src/rendering/street-life.js';
import { model, scene } from './helpers/parma-model.mjs';

test('A point marker and a label without geometry both frame the surrounding square', () => {
  const center = new Vector3(134, 0, -27);
  for (const size of [new Vector3(5, 8, 5), new Vector3()]) {
    const box = new Box3().setFromCenterAndSize(center.clone().setY(size.y / 2), size);
    const { position, target } = framePlace(box, true);
    const camera = new PerspectiveCamera(34, 1, 1, 12000);
    camera.position.copy(position);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const [width, height] of [[1350, 620], [390, 320]]) {
      resizeCamera(camera, width, height);
      for (const x of [-50, 50]) for (const z of [-40, 40]) {
        const corner = center.clone().add(new Vector3(x, 0, z)).project(camera);
        assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1 && Math.abs(corner.z) < 1);
      }
    }
  }
});

test('Camera framing still follows the size of buildings and groups of distant markers', () => {
  const frame = (size, markers) => framePlace(new Box3().setFromCenterAndSize(new Vector3(0, size.y / 2, 0), size), markers);
  const distance = ({ position, target }) => position.distanceTo(target);
  const small = new Vector3(10, 8, 10);
  assert.ok(distance(frame(small, false)) < distance(frame(small, true)));
  assert.ok(distance(frame(new Vector3(500, 8, 20), true)) > 500);
  assert.equal(frame(new Vector3(12, 96, 12), false).target.y, 48);
});

test('Preferred bearings look over a square but towards a building facade', () => {
  const box = new Box3(new Vector3(-3,0,-3), new Vector3(3,8,3));
  for (const marker of [false,true]) {
    const {position,target} = framePlace(box,marker,false,90);
    const d = position.sub(target);
    assert.ok(Math.abs(d.z) < 1e-8 && d.x > 0);
    assert.equal(d.y > d.x, marker);
  }
});

test('Focus avoids a street front without changing scale or hiding the base', () => {
  const frame = { position:new Vector3(0,4,30), target:new Vector3(0,2,0) };
  const samples = [new Vector3(0,1,0)];
  const fabric = { buildings:[{id:1,year:1900,h:8,a:[-10,-9,10,-9,10,-12,-10,-12]}] };
  const obstacles = fabricObstacles(fabric,new Set());
  const improved = clearView(frame,samples,obstacles);
  assert.ok(improved.position.y > frame.position.y);
  assert.ok(Math.abs(improved.position.distanceTo(frame.target) - frame.position.distanceTo(frame.target)) < 1e-8);
  assert.equal(improved.target,frame.target);
  const clipped = {ring:[[-15,-8],[15,-8],[15,-13],[-15,-13]],holes:[]};
  assert.equal(clearView(frame,samples,obstacles,[clipped]),frame);
  assert.deepEqual(fabricObstacles(fabric,new Set(['way/1'])),[]);
  assert.equal(clearView(frame,samples,[]),frame);
  assert.equal(frameWithContext(frame,[],new Set(),obstacles,2000),frame);
});

test('An open street inside an irregular footprint bounding box keeps the requested bearing', () => {
  const frame = {position:new Vector3(0,4,30),target:new Vector3(0,2,0)};
  const fabric = { buildings:[{id:2,year:1900,h:8,a:[-10,-9,-2,-9,-2,-32,2,-32,2,-9,10,-9,10,-34,-10,-34]}] };
  const obstacles = fabricObstacles(fabric,new Set());
  assert.equal(clearView(frame,[new Vector3(0,1,0)],obstacles),frame);
});

test('Calendar stops, keyboard steps and pointer positions all skip zero', () => {
  const axis = createAxis([{ from: -10, a: 10, weight: 1 }]);
  assert.equal(shiftYear(-1, 1), 1);
  assert.equal(shiftYear(1, -1), -1);
  assert.equal(shiftYear(-5, 10), 6);
  assert.equal(shiftYear(6, -10), -5);
  for (let n = 0; n <= 1000; n++) assert.notEqual(axis.year(n / 1000), 0);
  for (const y of [-10, -5, -1, 1, 2, 10]) assert.equal(axis.year(axis.position(y)), y);
  assert.equal(century(-183), 'II secolo a.C.');
  assert.equal(century(1), 'I secolo');
});

test('City bookmarks reject invalid numbers, respect explicit early dates and clamp to the window', () => {
  for (const value of ['1200a', '', '0', '-0', '1200.5', 'Infinity', '5e2', '99999999999999999999']) {
    assert.equal(parseYear(value, model.initialYear, model.window), model.initialYear);
  }
  assert.equal(parseYear('1195', model.initialYear, model.window), 1195);
  assert.equal(parseYear('-1', model.initialYear, model.window), -1);
  assert.equal(parseYear('-500', model.initialYear, model.window), model.window.from);
  assert.equal(parseYear('9999', model.initialYear, model.window), model.window.a);
});

test('A tram route appears on its first year even without a camera move or era change', () => {
  function trams() {
    const { group, update } = createFigures({
      world: new Scene(), reducedMotion: true, roads: [],
      tramways: [{ from: 1892, a: 1896, points: [[0, 0], [100, 0]] }],
    });
    return year => {
      update({ year, target: new Vector3(), distance: 120, dt: 0, t: 0 });
      return group.children.filter(item => item.visible).map(item => item.position.toArray());
    };
  }
  const moving = trams();
  assert.equal(moving(1891).length, 0);
  assert.equal(moving(1892).length, 2);
  assert.deepEqual(moving(1894), trams()(1894));
  assert.equal(moving(1897).length, 0);
  assert.equal(moving(1896).length, 2);
  assert.equal(moving(1891).length, 0);
});

test('The Parma theatre names match the transitions and the 1630 observation stays distinct from a count', () => {
  const marker = scene('teatro-regio').pin;
  const name = year => marker.names.find(item => year <= item.until)?.label ?? marker.label;
  assert.equal(name(1820), 'Monastero di Sant’Alessandro');
  assert.equal(name(1821), 'Nuovo Teatro Ducale');
  assert.equal(name(1848), 'Nuovo Teatro Ducale');
  assert.equal(name(1849), 'Teatro Reale');
  assert.equal(name(1859), 'Teatro Reale');
  assert.equal(name(1860), 'Teatro Regio');
  assert.equal(model.population.find(item => item.year === 1630).type, 'clue');
});

test('An interval is not evidence that the site was active for that duration', () => {
  const phase = { type: 'construction', from: 1075, a: 1100, precision: 'estimated', note: 'Datazione dei mattoni.' };
  const state = { phase, condition: 'under_construction', value: 0.6 };
  const entry = { time: { precision: 'interval', year_from: 1075, end_year: 1100 } };
  const note = precision => phaseNote(state, 1090, { precision }, entry);
  assert.match(note('estimated'), /1075–1100 è indicativo.*60%.*Datazione dei mattoni/);
  assert.doesNotMatch(note('documented'), /documentat/);
  phase.precision = 'documented';
  assert.doesNotMatch(note('estimated'), /documentat/);
  assert.match(note('documented'), /Lavori documentati/);
  assert.match(note('conventional'), /convenzionali/);
  phase.start_value = phase.end_value = 1;
  assert.match(note('estimated'), /ponteggi/);
  assert.doesNotMatch(note('estimated'), /documentat|60%/);
});
