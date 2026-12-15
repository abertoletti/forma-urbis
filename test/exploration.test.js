import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { createAxis, parseYear, shiftYear, century } from '../src/time/axis.js';
import { phaseNote } from '../src/time/phase-note.js';
import { createFigures } from '../src/rendering/street-life.js';
import { model, scene } from './helpers/parma-model.mjs';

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
