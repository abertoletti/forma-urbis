import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { normalizeOsm } from '../pipeline/osm.mjs';
import { generateVegetation } from '../pipeline/vegetation.mjs';
import { checkRivers, readSceneLayers } from '../pipeline/scene-layers.mjs';
import { mapRequest } from '../pipeline/wms-map.mjs';
import { createPreviewServer } from '../protocol/preview.mjs';
import { createWatercourse, watercourseVisible } from '../src/rendering/water.js';

test('OSM plants and downstream order survive import and schematic generation', () => {
  const way = (id, tags) => ({ type: 'way', id, nodes: [2, 1], tags });
  const raw = { elements: [
    { type: 'node', id: 1, lat: 44, lon: 10, tags: { natural: 'tree' } },
    { type: 'node', id: 2, lat: 44, lon: 10.001 },
    way(3, { natural: 'tree_row' }),
    way(4, { waterway: 'stream', width: '4.5 m' }),
    way(5, { waterway: 'stream', tunnel: 'culvert' }),
  ] };
  const { vegetationFeatures, rivers } = normalizeOsm(raw, [10, 44]);
  assert.deepEqual(vegetationFeatures.map(({ kind }) => kind), ['tree', 'row']);
  const vegetation = generateVegetation(vegetationFeatures, () => 1853);
  assert.ok(vegetation.trees.length > 4);
  assert.equal(vegetation.trees[2], 1853);
  assert.deepEqual(generateVegetation(vegetationFeatures, () => 1853), vegetation);
  assert.deepEqual(rivers.map(({ id, width }) => ({ id, width })), [{ id: 'osm-4', width: 4.5 }]);
  assert.ok(rivers[0].points[0][0] > rivers[0].points[1][0]);
});

test('water follows longitudinal metres and dated alignments have exclusive end years', () => {
  const river = { id: 'test-river', name: 'Test river', width: 5, points: [[0, 0], [3, 4], [6, 0]], from: 1000, until: 1177 };
  checkRivers([river]);
  assert.deepEqual([999, 1000, 1176, 1177].map(year => watercourseVisible(river, year)), [false, true, true, false]);
  assert.throws(() => checkRivers([{ ...river, from: 1177 }]), /years/);
  const mesh = createWatercourse(river, { value: 0 });
  assert.deepEqual([...mesh.geometry.getAttribute('aFlow').array], [0, -1, 0, 1, 5, -1, 5, 1, 10, -1, 10, 1]);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('WMS request uses longitude, latitude axis order', () => {
  const spec = { endpoint: 'https://example.test/ows?key=public', layer: 'atlas', bounds: { west: 10, south: 44, east: 11, north: 45 }, width: 200 };
  const request = mapRequest(spec);
  assert.equal(request.url.searchParams.get('BBOX'), '10,44,11,45');
  assert.equal(request.url.searchParams.get('CRS'), 'CRS:84');
  assert.equal(request.url.searchParams.get('key'), 'public');
  assert.ok(request.height > request.width);
  assert.throws(() => mapRequest({ ...spec, width: 4097 }), /dimensions/);
});

test('preview serves only the enumerated map assets for the matching catalogue', async t => {
  const manifest = JSON.parse(await readFile(new URL('../trials/parma/city.json', import.meta.url), 'utf8'));
  const path = new URL('../parma-layers.json', import.meta.url);
  await assert.rejects(readSceneLayers(path, { ...manifest, id: 'other' }), /match the city/);
  const layers = await readSceneLayers(path, manifest);
  assert.ok(layers.data.vegetation.trees.length > 4);
  assert.equal(layers.data.rivers.filter(river => watercourseVisible(river, 1177)).length, 1);
  const server = createPreviewServer({ manifest }, null, layers).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const catalog = await (await fetch(base + '/scene-layers.json')).json();
  const map = catalog.maps.find(entry => entry.year === 1853);
  const response = await fetch(new URL(map.file, base), { method: 'HEAD' });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^image\//);
  assert.equal((await fetch(base + '/map-assets/unlisted.png', { method: 'HEAD' })).status, 404);
});
