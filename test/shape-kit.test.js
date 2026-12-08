import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { shapeIds, shapes, validatePart } from "../protocol/shapes/index.mjs";
import { builders, buildPart, locateParts, scaffoldFootprints } from "../src/rendering/shapes/index.js";
import { referenceIds, resolveReferences } from "../src/rendering/references.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const sorted = (list) => [...list].sort();
const contractIds = readdirSync(new URL("../protocol/shapes/", import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const rendererIds = readdirSync(new URL("../src/rendering/shapes/", import.meta.url)).filter((f) => f.endsWith('.js') && f !== 'index.js').map((f) => f.slice(0, -3));

test('Contracts, renderer modules and both registries list the same shapes', () => {
  assert.deepEqual(sorted(contractIds), shapeIds);
  assert.deepEqual(sorted(rendererIds), shapeIds);
  assert.deepEqual(sorted(Object.keys(builders)), shapeIds);
  for (const id of shapeIds) {
    assert.equal(shapes.get(id).id, id);
    assert.equal(builders[id].id, id);
    assert.equal(typeof builders[id].build, 'function', id);
  }
});

test('Each contract is documented and closed to unknown parameters', () => {
  for (const [id, { title, description, params }] of shapes) {
    assert.ok(title && description, id);
    assert.equal(params.$schema, 'http://json-schema.org/draft-07/schema#', id);
    assert.equal(params.additionalProperties, false, id);
    assert.deepEqual(params.properties.shape, { const: id, description: `Always "${id}".` });
    for (const [name, property] of Object.entries(params.properties)) assert.ok(property.description, `${id}.${name} has no description`);
  }
});

test('Every example validates and builds finite, non-empty geometry', () => {
  for (const [id, { example }] of shapes) {
    assert.deepEqual(validatePart(example), [], id);
    const geometries = buildPart(locateParts([example])[0]);
    assert.ok(geometries.length > 0, id);
    for (const g of geometries) {
      const position = g.attributes.position.array;
      assert.ok(position.length >= 9, `${id} builds an empty geometry`);
      assert.ok(position.every(Number.isFinite), `${id} builds non-finite positions`);
    }
  }
});

test('Every Parma package part is a documented reference or a valid kit part', () => {
  let parts = 0;
  for (const scene of read('../cities/parma/scenes.json')) {
    for (const o of scene.objects) {
      for (const [i, part] of (o.geometry?.parts ?? []).entries()) {
        parts++;
        if (referenceIds.includes(part.shape)) continue;
        assert.deepEqual(validatePart(part), [], `${scene.id}/${o.id}/geometry/parts/${i}`);
      }
    }
  }
  assert.ok(parts > 300);
});

test('References are resolved to kit parts before building', () => {
  const rings = { 'way/1': [[[0, 0], [10, 0], [10, 8], [0, 8]], [[1, 1], [2, 1]]] };
  const geometry = [
    { shape: "footprint_osm", osm: 'way/1', h: [0, 12] },
    { shape: "dome", center: "centroid", radius: 3, h: [12, 20] },
    { shape: "outline_osm", osm: 'way/1' },
  ];
  const parts = locateParts(resolveReferences(geometry, { ringsOsm: (id) => rings[id] ?? [] }));
  assert.deepEqual(parts.map((p) => p.shape ?? p.overlay), ["polygon", "dome", "outline"]);
  assert.deepEqual(parts[1].center, [5, 4]);
  assert.equal(geometry[1].center, "centroid");
  assert.deepEqual(scaffoldFootprints(parts, 0), [{ points: rings['way/1'][0], closed: true, top: 20 }]);
});

test('Unknown shapes and wrong parameters are rejected with a useful message', () => {
  assert.match(validatePart({ shape: "trullo", center: [0, 0] })[0], /unknown shape "trullo".*docs\/shape-kit\.md/);
  assert.match(validatePart({ shape: "iron_of_horse" })[0], /unknown shape "iron_of_horse"/);
  assert.deepEqual(validatePart({ shape: "cuboid", u: [0, 1], v: [0, 1], h: [0, 1], height: 3 }), ['cuboid: unknown parameter "height" (allowed: shape, u, v, h)']);
  assert.deepEqual(validatePart({ shape: "column", center: [0, 0], h: [0, 1] }), ['column: missing parameter "radius"']);
  assert.match(validatePart({ shape: "apse", center: [0, 0], radius: 2, direction: "north", h: [0, 5] })[0], /apse\/direction: .*\+u, -u, \+v, -v/);
  assert.match(validatePart({ shape: "gable", u: [0, 1], v: [0, 1], axis: 'u', h: [0, 1] })[0], /gable\/h: must NOT have fewer than 3 items/);
  assert.deepEqual(validatePart(null), ['part: expected an object with a "shape" field']);
  assert.throws(() => buildPart({ shape: "trullo", h: [0, 1] }), /Unknown shape "trullo".*central shape kit.*docs\/shape-kit\.md/);
});
