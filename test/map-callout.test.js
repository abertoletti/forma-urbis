import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { coastBands, placeCallout } from '../src/landing/map-callout.js';

const load = async name => JSON.parse(await readFile(new URL('../src/landing/' + name, import.meta.url), 'utf8'));
const cities = await load('cities.json');
const bands = coastBands((await load('italy-map.json')).outline);

test('City labels clear the mainland, islands and every neighbouring pin', () => {
  const box = { width: 168, height: 66 };
  const stage = { width: 640, height: 572 };
  for (const { name, point: [x, y] } of cities) {
    const { left, top, docked } = placeCallout({ x, y }, box, stage, bands);
    const right = left + box.width, bottom = top + box.height;
    if (name === 'La Spezia') assert.ok(!docked && right < x);
    for (const band of bands) {
      assert.ok(right < band.left || left > band.right || bottom < band.top || top > band.bottom, name);
    }
    for (const { point: [px, py] } of cities) {
      assert.ok(right < px - 8 || left > px + 8 || bottom < py - 8 || top > py + 8, name);
    }
  }
});

test('When zoom leaves no margin, use the row below the drawing', () => {
  const stage = { width: 320, height: 288 };
  const obstacles = [{ left: 0, right: 320, top: 0, bottom: 288 }];
  const label = placeCallout({ x: 50, y: 170 }, { width: 135, height: 53 }, stage, obstacles);
  assert.ok(label.docked && label.top > stage.height);
});
