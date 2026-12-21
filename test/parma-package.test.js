// The Parma package (cities/parma) and the atlas compiler (protocol/atlas.mjs).
// The compiled model was proved equal to the model of the first Parma atlas (v1 scene files) before
// those files were removed; the digest fixture keeps that proof: any change to the package, the
// compiler or the engine that alters what visitors see changes the digest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readPackage, readContext } from '../protocol/package.mjs';
import { validatePackage, validateContext } from '../protocol/validate.mjs';
import { compileAtlas, contextFiles, contextAssets, placeResearch } from '../protocol/atlas.mjs';
import { atlasDigest } from '../protocol/atlas-digest.mjs';
import { cityStateAt, prepareCity, yearIndex } from '../protocol/engine.mjs';
import { stateAt, placeObjectIds, lastVisibleYear } from '../src/time/engine.js';

const root = new URL('../', import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
const MANIFEST = path('cities/parma/city.json');

async function load(manifest) {
  const pkg = await readPackage(manifest);
  const { files, issues } = await readContext(manifest, pkg);
  return { pkg, files, issues };
}

const parma = await load(MANIFEST);
const model = compileAtlas(parma.pkg, parma.files);

test('The Parma package validates, with its context files', () => {
  assert.deepEqual(parma.issues, []);
  assert.deepEqual(validatePackage(parma.pkg), []);
  assert.deepEqual(validateContext(parma.pkg, parma.files), []);
  const publication = validatePackage(parma.pkg, { publication: true });
  assert(publication.length > 0 && publication.every((issue) => /state proposed/.test(issue)), 'Only the review state blocks publication');
});

test('The compiled model matches the committed digest', () => {
  const fixture = JSON.parse(readFileSync(new URL('fixtures/parma-atlas-digest.json', import.meta.url), 'utf8'));
  assert.deepEqual(atlasDigest(model), fixture, 'If the change is intended, run node protocol/atlas-digest.mjs --write and review the diff');
});

test('Context files are listed from the manifest, scene OSM and layer catalogue', () => {
  const paths = contextFiles(parma.pkg, parma.files).map((f) => f.path);
  for (const p of ['context/parma-city-osm.json', 'context/dated-urban-fabric.json', 'layers.json', 'context/piazza-duomo-osm.json', 'context/dated-vegetation.json']) assert(paths.includes(p), p);
  assert.deepEqual(contextAssets(parma.pkg, parma.files).map((a) => a.path).sort(), ['maps/carta-storica-1853.png', 'maps/foto-raf-1943.jpg', 'maps/volo-gai-1954.jpg']);
  // Without the catalogue, the vegetation file it names is not known yet.
  assert(!contextFiles(parma.pkg).some((f) => f.path === 'context/dated-vegetation.json'));
});

test('The protocol engine agrees with the atlas engine on every historical year', () => {
  // The protocol counts years without a year 0 (yearIndex); Parma's only phase before the era is a
  // step at -183, so no interpolation crosses year 0 and the two agree on every year except 0.
  const city = prepareCity(parma.pkg);
  const scenes = new Map(model.scenes.map(({ scene }) => [scene.id, scene]));
  for (let year = parma.pkg.manifest.years[0]; year <= parma.pkg.manifest.years[1]; year++) {
    if (year === 0) continue;
    assert.equal(yearIndex(year), year < 0 ? year + 1 : year);
    for (const protocolScene of cityStateAt(city, year).scenes) {
      const atlas = stateAt(scenes.get(protocolScene.id), year).objects;
      for (const o of protocolScene.objects) {
        if (!atlas[o.id]) continue; // left out of the atlas (inAtlas: false)
        assert.equal(o.value, atlas[o.id].value, `${protocolScene.id}/${o.id} ${year}`);
      }
    }
  }
});

test('A details panel reaches every place’s evidence chain', () => {
  let chains = 0;
  for (const { scene } of model.scenes) {
    for (const place of scene.places) {
      const research = placeResearch(model, `${scene.id}/${place.id}`);
      assert(research, `${scene.id}/${place.id}`);
      for (const { claim, revisions, current, citations } of research.claims) {
        assert(claim && revisions.length && current, claim?.id);
        for (const c of citations) assert(c.evidence && c.source, `${claim.id}: ${c.evidence?.id}`);
        chains++;
      }
    }
  }
  assert(chains > 0);
});

test('Packages without atlas fields compile with defaults', async () => {
  for (const dir of ['examples/parma-baptistery', 'cities/modena', 'trials/bologna', 'trials/parma']) {
    const { pkg, files } = await load(path(`${dir}/city.json`));
    const atlas = compileAtlas(pkg, files);
    assert.equal(atlas.protocol, pkg.manifest.protocol);
    for (const { scene } of atlas.scenes) {
      assert(scene.cameras.oblique && scene.cameras.overhead, `${dir}: cameras`);
      assert.equal(scene.axis.length, 1, `${dir}: one axis segment`);
      for (const o of scene.objects) {
        assert(scene.places.some((l) => l.id === o.place_id && l.objects.includes(o.id)), `${dir}/${o.id}: own place`);
        assert(o.geometry.length > 0, `${dir}/${o.id}: geometry`);
      }
      for (let year = atlas.window.from; year <= atlas.window.a; year++) stateAt(scene, year);
      for (const place of scene.places) assert(placeResearch(atlas, `${scene.id}/${place.id}`), place.id);
    }
    assert(atlas.entries.length > 0, `${dir}: entries`);
  }
});

test('A declared place tracks its active geometry in both directions until a real demolition', () => {
  const pkg = minimal();
  const raw = pkg.scenes[0];
  const bridge = raw.objects[0];
  bridge.place = 'passaggio';
  raw.places = [{ id: bridge.place, name: 'Passaggio', label: [0, 0, 1], objects: [bridge.id], claims: ['c1'] }];
  const base = { revision: 'r1', illustrative: 'Esempio grafico.' };
  bridge.configurations = [1353, 1300].map(year => ({
    id: 'forma-' + year, year, base, bases: bridge.bases, geometry: { type: 'point', position: [1, 2] },
  }));
  bridge.phases.push({ id: 'rimozione', type: 'demolition', year: 1900, base });
  assert.deepEqual(validatePackage(pkg), []);
  const { scene } = compileAtlas(pkg).scenes[0];
  const place = scene.places[0];
  for (const [year, id, condition] of [
    [1199, 'ponte', 'presence_unknown'], [1299, 'ponte', 'present'],
    [1300, 'ponte~forma-1300', 'present'], [1352, 'ponte~forma-1300', 'present'],
    [1353, 'ponte~forma-1353', 'present'], [1663, 'ponte~forma-1353', 'present'],
    [1900, 'ponte~forma-1353', 'gone'], [1352, 'ponte~forma-1300', 'present'], [1200, 'ponte', 'present'],
  ]) {
    const state = stateAt(scene, year);
    assert.deepEqual(placeObjectIds(place, state), [id]);
    assert.equal(state.objects[id].condition, condition);
    assert.equal(Object.values(state.objects).filter(o => o.visible).length, Number(condition === 'present'));
  }
  assert.equal(Math.max(...scene.objects.map(o => lastVisibleYear(o, 1200, 2026))), 1899);
  bridge.appearance = { inAtlas: false };
  const hidden = compileAtlas(pkg).scenes[0].scene;
  assert.deepEqual(hidden.objects, []);
  assert.deepEqual(hidden.places, []);
});

test('A configuration change during construction preserves progress and does not create a second site', async () => {
  const { pkg } = await load(path('trials/bologna/city.json'));
  const tower = pkg.scenes[0].objects[0];
  tower.configurations[0].year = 1114;
  tower.configurations[0].base = { revision: tower.configurations[0].base.revision, illustrative: 'Prova di un cambio di geometria durante i lavori.' };
  const { scene } = compileAtlas(pkg).scenes[0];
  for (const year of [1113, 1114, 1115, 1113]) {
    const state = stateAt(scene, year);
    const ids = placeObjectIds(scene.places[0], state);
    assert.equal(ids.length, 1);
    assert.equal(state.objects[ids[0]].value, (year - 1109) / 10);
    assert.equal(Object.values(state.objects).filter(s => s.condition === 'under_construction').length, 1);
  }
});

test('A 2.0 point, line and volume become a column, ribbon and polygon', async () => {
  const pkg = minimal('2.0');
  pkg.scenes[0].objects.push(
    { ...pkg.scenes[0].objects[0], id: 'strada', geometry: { type: 'line', points: [[0, 0], [10, 0]], width: 4 } },
    { ...pkg.scenes[0].objects[0], id: 'torre', geometry: { type: 'volume', ring: [[0, 0], [4, 0], [4, 4]], height: 20 } },
  );
  pkg.claims.push({ ...pkg.claims[0], id: 'c-strada', subject: 'strada' }, { ...pkg.claims[0], id: 'c-torre', subject: 'torre' });
  pkg.revisions.push({ ...pkg.revisions[0], id: 'r-strada', claim: 'c-strada' }, { ...pkg.revisions[0], id: 'r-torre', claim: 'c-torre' });
  pkg.scenes[0].objects[1].phases = [{ ...pkg.scenes[0].objects[0].phases[0], base: { revision: 'r-strada' } }];
  pkg.scenes[0].objects[2].phases = [{ ...pkg.scenes[0].objects[0].phases[0], base: { revision: 'r-torre' } }];
  assert.deepEqual(validatePackage(pkg), []);
  const { objects } = compileAtlas(pkg).scenes[0].scene;
  assert.deepEqual(objects.filter(o => o.point_marker).map(o => o.id), ['ponte']);
  const shapes = objects.map((o) => o.geometry.map((g) => g.shape).join());
  assert.deepEqual(shapes, ['column', 'ribbon', 'polygon']);
});

// --- Invalid 2.1 packages ---------------------------------------------------------------------

function minimal(protocol = '2.1') {
  const collections = Object.fromEntries(['sources', 'evidence', 'claims', 'revisions', 'scenes'].map((n) => [n, `${n}.json`]));
  return {
    manifest: { protocol, id: 'prova', name: 'Prova', years: [-5, 2026], origin: [10, 44], collections },
    sources: [{ id: 's1', title: 'Inventario', author: 'Archivio', version: 'I', reference: 'Fondo 2', reuse: 'consultazione' }],
    evidence: [{ id: 'e1', source: 's1', locator: 'p. 7', observation: 'È presente il ponte.', limits: 'Non dà le dimensioni.' }],
    claims: [{ id: 'c1', subject: 'ponte', property: 'presence-start', value: 1200, precision: 'documented', evidence: ['e1'], opposing: [], rationale: 'La carta lo mostra.' }],
    revisions: [{ id: 'r1', claim: 'c1', state: 'accepted', previous: null, evidence: ['e1'], author: 'Curatore', date: '2024-02-29', rationale: 'Passo controllato.' }],
    scenes: [{ id: 'piazza', name: 'Piazza', objects: [{
      id: 'ponte', name: 'Ponte', geometry: { type: 'point', position: [0, 0] },
      bases: { geometry: { illustrative: 'Segnaposto.' } },
      phases: [{ id: 'p1', type: 'appearance', year: 1200, base: { revision: 'r1' } }],
    }] }],
  };
}

function rejects(pkg, pattern) {
  const issues = validatePackage(pkg);
  assert(issues.some((issue) => pattern.test(issue)), `Expected ${pattern}; received ${JSON.stringify(issues)}`);
}

test('A minimal 2.1 package is valid', () => {
  assert.deepEqual(validatePackage(minimal()), []);
  assert.deepEqual(validatePackage(minimal(), { publication: true }), []);
});

test('A 2.0 manifest cannot use 2.1 fields', () => {
  const pkg = minimal('2.0');
  pkg.scenes[0].objects[0].appearance = { mode: 'presence', color: '#ffffff' };
  rejects(pkg, /appearance: requires protocol "2\.1" in the manifest/);
});

test('Overlapping phases and impossible transitions are rejected', () => {
  const pkg = minimal();
  pkg.scenes[0].objects[0].phases.unshift({ id: 'p0', type: 'construction', from: 1150, to: 1250, base: { revision: 'r1', illustrative: 'Cantiere ipotetico.' } });
  rejects(pkg, /p1: overlaps the previous physical phase \(starts 1200, previous ends 1250\)/);
  rejects(pkg, /p1: appearance of an object that is already present/);
});

test('A fade needs a direction', () => {
  const pkg = minimal();
  pkg.scenes[0].objects[0].phases.push({ id: 'p2', type: 'fade', from: 1300, to: 1310, base: { revision: 'r1', illustrative: 'Confronto.' } });
  assert.deepEqual(validatePackage(pkg), ["/scenes/0/objects/0/phases/1: must have required property 'direction' (direction)"]);
});

test('Objects, places and events must agree', () => {
  const unknown = minimal();
  unknown.scenes[0].objects[0].place = 'altrove';
  rejects(unknown, /piazza\/ponte: unknown place altrove; declare it in the scene places/);

  const event = minimal();
  event.scenes[0].places = [{ id: 'ponte', name: 'Ponte', label: [0, 0, 5], objects: ['ponte'], claims: ['c1'] }];
  event.scenes[0].objects[0].place = 'ponte';
  event.scenes[0].events = [{ id: 'ev', place: 'ponte', year: 1201, title: 'Costruito', base: { revision: 'r1' } }];
  rejects(event, /events\/ev: year 1201 inconsistent with the value of claim c1; match it or explain the choice in base\.illustrative/);
  event.scenes[0].events[0].year = 1200;
  assert.deepEqual(validatePackage(event), []);
});

test('Composite parts are checked against the shape kit and the reference shapes', () => {
  const kit = minimal();
  kit.scenes[0].objects[0].geometry = { type: 'composite', parts: [{ shape: 'obelisco' }] };
  rejects(kit, /parts\/0: part: unknown shape "obelisco"; available shapes: .*docs\/shape-kit\.md/);
  const reference = minimal();
  reference.scenes[0].objects[0].geometry = { type: 'composite', parts: [{ shape: 'footprint_osm', osm: 'way/1' }] };
  rejects(reference, /parts\/0: footprint_osm: missing parameter "h"/);
});

test('Context references need the files the manifest declares', () => {
  const pkg = minimal();
  pkg.scenes[0].objects[0].geometry = { type: 'composite', parts: [{ shape: 'mapSheet', sheet: 'carta' }] };
  rejects(pkg, /piazza\/ponte: a mapSheet part requires appearance\.material "mapSheet"/);
  pkg.scenes[0].objects[0].appearance = { mode: 'opacity', material: 'mapSheet' };
  assert.deepEqual(validatePackage(pkg), []);
  assert.deepEqual(validateContext(pkg, {}), ['piazza/ponte/geometry/parts/0: mapSheet needs manifest.context.layers']);
  pkg.manifest.context = { layers: 'layers.json' };
  assert.deepEqual(validateContext(pkg, {}), ['manifest.context.layers: cannot read layers.json; the path is relative to the manifest']);
});
