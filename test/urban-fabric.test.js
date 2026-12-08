import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { normalizeOsm } from '../pipeline/osm.mjs';
import { generateDatedFabric } from '../pipeline/urban-fabric.mjs';

const origin = [10, 44];
const nodes = [
  { type: 'node', id: 1, lat: 44, lon: 10 },
  { type: 'node', id: 2, lat: 44, lon: 10.0001 },
  { type: 'node', id: 3, lat: 44.0001, lon: 10.0001 },
];
const ways = [
  { type: 'way', id: 32, tags: { place: 'square' }, nodes: [1, 2, 3, 1] },
  { type: 'way', id: 31, tags: { highway: 'residential' }, nodes: [2, 3] },
  { type: 'way', id: 30, tags: { building: 'house', 'building:levels': '2' }, nodes: [1, 2, 3, 1] },
];
const read = async file => JSON.parse(await readFile(file, 'utf8'));

test('OSM API nodes and Overpass geometry produce the same deterministic streets and buildings', () => {
  const withNodes = normalizeOsm({ elements: [...nodes, ...ways] }, origin);
  const withGeometry = normalizeOsm({ elements: ways.toReversed().map(way => ({
    ...way, nodes: undefined, geometry: way.nodes.map(id => nodes.find(node => node.id === id)),
  })) }, origin);
  assert.deepEqual(withNodes, withGeometry);
  assert.deepEqual(withNodes.buildings[0].a, [0, 0, 8, 0, 8, 11, 0, 0]);
  assert.equal(withNodes.roads[0].c, 3);
  assert.equal(withNodes.surfaces[0].kind, 'square');
});

test('Historical fabric omits unplaced buildings and respects the former channel', () => {
  const base = normalizeOsm({ elements: [...nodes, ...ways] }, origin);
  base.buildings.push({ id: 99, a: [700, 701, 712, 701, 711, 713, 700, 701] });
  const result = generateDatedFabric(base, {
    center: [0, 0],
    surveyYear: 1230,
    use: { editions: [{ year: 1230, classes: { urbanized: [[[-25, -25, 30, -25, 30, 30, -25, 30]]] } }] },
    channels: [{ line: [[4, -10], [4, 20]], radius: 5, year: 1250 }],
  });
  assert.deepEqual(result.buildings.map(b => [b.id, b.year, b.h]), [[30, 1250, 6.6]]);
  assert.equal(result.roads[0].year, 1250);
});

test('The Parma production fabric regenerates with the shared implementation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'parma-fabric-'));
  try {
    const file = join(dir, 'fabric.json');
    execFileSync(process.execPath, ['tools/generate-urban-fabric.mjs', file]);
    const baseline = await read('cities/parma/context/dated-urban-fabric.json');
    const actual = await read(file);
    assert.deepEqual(actual.roads, baseline.roads);
    assert.deepEqual(actual.rules, baseline.rules);
    assert.deepEqual(actual.sources, baseline.sources);
    assert.equal(actual.buildings.length, baseline.buildings.length);
    for (const [i, { h, ...geometry }] of actual.buildings.entries()) {
      const { h: referenceHeight, ...referenceGeometry } = baseline.buildings[i];
      assert.deepEqual(geometry, referenceGeometry);
      assert.ok(Math.abs(h - referenceHeight) < 1e-8, 'The same calculation may vary slightly across JS runtimes');
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('The context command creates a snapshot tied to the package and preview rejects a different city', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'city-context-'));
  try {
    const input = join(dir, 'osm.json'), output = join(dir, 'context.json');
    const example = 'examples/parma-baptistery/city.json';
    const { origin: [lon, lat] } = await read(example);
    const bounds = [lat - .01, lon - .01, lat + .01, lon + .01].join(',');
    await writeFile(input, JSON.stringify({
      elements: [...nodes.map(n => ({ ...n, lon: n.lon + lon - 10, lat: n.lat + lat - 44 })), ...ways],
    }));
    const args = ['tools/city.mjs', 'context', example, bounds, output, '--snapshot', input, '--date', '2026-12-07'];
    const summary = JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8' }));
    assert.equal(summary.buildings, 1);
    const context = await read(output);
    assert.equal(context.modern.roads[0].year, 2026);
    assert.equal(context.modern.surfaces[0].kind, 'square');
    assert.equal(context.source.credit, '© OpenStreetMap contributors');
    assert.equal(context.historical, undefined);
    assert.throws(() => execFileSync(process.execPath, ['tools/city.mjs', 'preview', 'trials/bologna/city.json', '--context', output], { stdio: 'pipe' }),
      error => error.stderr.toString().includes('match the city manifest and origin'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
