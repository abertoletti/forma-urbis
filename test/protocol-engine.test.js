import assert from 'node:assert/strict';
import { test } from 'node:test';
import { yearFromIndex, configurationFor, yearIndex, prepareCity, cityStateAt } from "../protocol/engine.mjs";
import { stageVolume } from "../protocol/viewer/staging.js";

const prepare = (objects, years = [-5, 6]) => prepareCity({
  manifest: { years },
  scenes: [{ id: 'porto', objects }],
});
const objectAt = (city, year) => cityStateAt(city, year).scenes[0].objects[0];

test('Simultaneous events preserve unknown physical presence', () => {
  const city = prepare([{ id: 'approdo', phases: [
    { id: "attestation", type: "event", year: -1 },
    { id: 'rito', type: "event", year: -1 },
  ] }]);
  assert.deepEqual(objectAt(city, -1).events, ["attestation", 'rito']);
  assert.equal(objectAt(city, -1).visible, false);
  assert.equal(objectAt(city, -1).condition, "presence_unknown");
  assert.match(objectAt(city, -1).description, /non modellata/);
  assert.equal(objectAt(city, -1).phase, null);
  assert.deepEqual(objectAt(city, -2).events, []);
  assert.deepEqual(objectAt(city, 1).events, []);
});

test('Construction and demolition interpolate reversibly across the BCE boundary', () => {
  const city = prepare([{ id: 'molo', phases: [
    { id: "constructionPeriod", type: "construction", from: -2, to: 2 },
    { id: 'inaugurazione', type: "event", year: 2 },
    { id: 'smontaggio', type: "demolition", from: 4, to: 6 },
  ] }]);
  assert.equal(objectAt(city, -3).phase, null);
  assert.equal(objectAt(city, -2).condition, "under_construction");
  assert.equal(objectAt(city, -1).value, 1 / 3);
  assert.equal(objectAt(city, 1).value, 2 / 3);
  const end = objectAt(city, 2);
  assert.equal(end.value, 1);
  assert.equal(end.phase, "constructionPeriod");
  assert.deepEqual(end.events, ['inaugurazione']);
  assert.equal(objectAt(city, 5).value, .5);
  assert.equal(objectAt(city, 6).condition, "gone");
  assert.deepEqual(objectAt(city, 2), end);
  assert.throws(() => objectAt(city, 0), RangeError);
  assert.throws(() => objectAt(city, 7), RangeError);
});

test('Appearance, disappearance and instantaneous demolition persist', () => {
  for (const end of ["disappearance", "demolition"]) {
    const city = prepare([{ id: 'stazione', phases: [
      { id: "end", type: end, year: 5 }, { id: "start", type: "appearance", year: -2 },
    ] }]);
    assert.equal(objectAt(city, -3).visible, false);
    assert.equal(objectAt(city, -2).visible, true);
    assert.equal(objectAt(city, 4).value, 1);
    assert.equal(objectAt(city, 5).visible, false);
    assert.equal(objectAt(city, 6).phase, "end");
  }
});

test('Small positive progress remains visible', () => {
  const city = prepare([{ id: "walls", phases: [{ id: "works", type: "construction", from: -2000, to: 2 }] }], [-2000, 3]);
  assert.equal(objectAt(city, -2000).visible, false);
  const started = objectAt(city, -1999);
  assert.ok(started.value > 0 && started.value < .001);
  assert.equal(started.visible, true);
});

test('The slider steps directly from 1 BCE to 1 CE', () => {
  for (const y of [-20, -1, 1, 20]) assert.equal(yearFromIndex(yearIndex(y)), y);
  assert.equal(yearFromIndex(yearIndex(-1) + 1), 1);
});

test('An object changes configuration without acquiring implicit presence', () => {
  const tower = {
    id: "tower", geometry: { height: 60 },
    phases: [{ id: "presence", type: "appearance", year: -2 }, { id: "end", type: "disappearance", year: 2 }],
    configurations: [
      { id: 'sopralzo', year: 3, geometry: { height: 54 } },
      { id: 'riduzione', year: 1, geometry: { height: 48 } },
    ],
  };
  const city = prepare([tower]);
  assert.equal(objectAt(city, -1).configuration, null);
  assert.equal(configurationFor(tower, objectAt(city, -1)).geometry.height, 60);
  assert.equal(objectAt(city, 1).configuration, 'riduzione');
  assert.equal(objectAt(city, 1).visible, true);
  assert.equal(objectAt(city, 1).phase, "presence");
  assert.equal(configurationFor(tower, objectAt(city, 1)).geometry.height, 48);
  assert.equal(objectAt(city, 3).configuration, 'sopralzo');
  assert.equal(objectAt(city, 3).visible, false);
  assert.equal(objectAt(city, -1).configuration, null);
});

test('Medieval staging reuses the pilot geometry and respects reduced motion', () => {
  const geometry = { type: 'volume', ring: [[0, 0], [8.6, 0], [8.6, 8.6], [0, 8.6]], height: 51 };
  for (const idle of [true, false]) {
    const construction = stageVolume(geometry, "medieval", idle);
    construction.set(25.5, true);
    construction.update(1000, 10);
    assert.ok(construction.group.visible);
    assert.ok(construction.group.children.some(m => m.isInstancedMesh && m.count > 0));
    let wheel;
    construction.group.traverse(m => {
      if (m.geometry?.type === 'TorusGeometry') wheel = m.parent;
    });
    assert.ok(wheel);
    const angle = wheel.rotation.z;
    construction.update(3400, .02);
    assert.equal(wheel.rotation.z === angle, idle);
    construction.disposeResources();
  }
  assert.equal(stageVolume({ ...geometry, height: 200000 }, "medieval", true), null);
});
