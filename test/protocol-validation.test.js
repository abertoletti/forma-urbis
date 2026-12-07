import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePackage, validateManifest } from "../protocol/validate.mjs";

function example() {
  const collections = Object.fromEntries(["sources", "evidence", "claims", "revisions", "scenes"].map((name) => [name, name + '.json']));
  const cityPackage = {
    manifest: { protocol: "2.0", id: "example", name: 'Città di prova', years: [-5, 2026], origin: [10, 44], collections },
    sources: [{ id: 's1', title: 'Inventario', author: "Archive", version: 'I', reference: 'Fondo 2', reuse: 'consultazione' }],
    evidence: [{ id: 'e1', source: 's1', locator: 'p. 7', observation: 'È presente il ponte.', limits: 'Non dà le dimensioni.' }],
    claims: [], revisions: [],
    scenes: [{ id: "square", name: "Square", objects: [{
      id: 'ponte', name: 'Ponte', geometry: { type: "point", position: [0, 0] },
      bases: { geometry: { illustrative: 'Segnaposto nel centro locale.' } }, phases: [],
    }] }],
  };
  phase(cityPackage, "present", "appearance", "presence-start", -5);
  return cityPackage;
}

function claim(p, id, property, value) {
  p.claims.push({ id, subject: 'ponte', property, value, precision: "documented", evidence: ['e1'], opposing: [], rationale: 'La carta colloca il ponte qui.' });
  p.revisions.push({ id: 'r-' + id, claim: id, state: "accepted", previous: null, evidence: ['e1'], author: 'Curatore', date: '2024-02-29', rationale: 'Passo controllato.' });
  return { revision: 'r-' + id };
}

function phase(p, id, type, property, value) {
  const base = claim(p, id, property, value);
  const time = Array.isArray(value) ? { from: value[0], to: value[1] } : { year: value };
  p.scenes[0].objects[0].phases.push({ id, type, ...time, base });
}

function failure(p, pattern, options) {
  const issues = validatePackage(p, options);
  assert(issues.some((msg) => pattern.test(msg)), `Expected ${pattern}; received ${JSON.stringify(issues)}`);
}

test('A configuration links the date and geometry to separate decisions', () => {
  const p = example();
  const o = p.scenes[0].objects[0];
  const configuration = {
    id: 'nuova-sede', year: 1300,
    base: claim(p, 'trasloco', "transformation", 1300),
    geometry: { type: "point", position: [2, 4] },
    bases: { position: claim(p, 'sede', "position", [2, 4]) },
  };
  o.configurations = [configuration];
  assert.deepEqual(validatePackage(p, { publication: true }), []);
  configuration.year = 1301;
  failure(p, /transformation for the same year/);
  configuration.year = 1300;
  o.configurations.push({ ...configuration, id: 'duplicato' });
  failure(p, /duplicate year/);
  o.configurations.pop();
  configuration.geometry.position = [3, 5];
  failure(p, /geometry inconsistent/);
});

test('Chosen dates, uncertainty bounds and qualitative notes can be verified', () => {
  const p = example();
  const o = p.scenes[0].objects[0];
  const base = claim(p, 'inclinata', "tilt", true);
  p.revisions.at(-1).roles = { e1: "context" };
  o.historicalNotes = [{ ...base, note: 'Il disegno omette la pendenza.' }];
  p.claims[0].uncertainty = { year: [-9, -4] };
  phase(p, "end", "demolition", "demolition", [2, 5]);
  const works = p.claims.at(-1);
  works.uncertainty = { to: [4, 6] };
  assert.deepEqual(validatePackage(p, { publication: true }), []);
  works.uncertainty.to = [3, 4];
  failure(p, /uncertainty/);
  o.historicalNotes[0].revision = 'manca';
  failure(p, /unknown revision/);
  p.revisions[0].roles = { ignota: "opposing" };
  failure(p, /requires a citation/);
});

test('A package can span ancient eras and include unmodelled research subjects', () => {
  const p = example();
  phase(p, 'chiusura', "disappearance", "presence-end", 3);
  phase(p, 'ricostruzione', "construction", "constructionPeriod", [10, 15]);
  phase(p, "demolition", "demolition", "demolition", [20, 25]);
  phase(p, 'iscrizione', "event", "attestation", 20);
  p.scenes[0].objects[0].phases.reverse();
  claim(p, 'casa', "attestation", 100);
  p.claims.at(-1).subject = 'casa';
  p.revisions.at(-1).state = "rejected";
  assert.deepEqual(validatePackage(p, { publication: true }), []);
});

test('The schema validates versions, coordinates, paths and civil dates', () => {
  const p = example();
  for (const path of ['../f.json', './f.json', 'x/../f.json', '/f.json', 'x//f.json', 'C:\\f.json', 'r%2Ff.json']) {
    assert(validateManifest({ ...p.manifest, collections: { ...p.manifest.collections, sources: path } }).length, path);
  }
  assert.deepEqual(validateManifest({ ...p.manifest, collections: { ...p.manifest.collections, sources: "research/sources.json" } }), []);
  assert(validateManifest({ ...p.manifest, protocol: '1.1' }).length);
  assert(validateManifest({ ...p.manifest, origin: [91, 93] }).length);
  assert(validateManifest({ ...p.manifest, years: [2, 1] }).length);
  assert(validateManifest({ ...p.manifest, years: [0, 1] }).length);
  p.revisions[0].date = '2023-02-29';
  failure(p, /civil date/);
  p.revisions[0].failure = 1;
  failure(p, /failure/);
});

test('References, object identity and temporal values are checked', () => {
  const p = example();
  p.claims[0].opposing = ['e1', 'e2'];
  failure(p, /supporting and opposing/);
  failure(p, /unknown reference e2/);
  p.sources.push({ ...p.sources[0] });
  failure(p, /duplicate ID s1/);
  p.claims[0].subject = "port";
  failure(p, /expected ponte/);
  p.claims[0].value = -3;
  failure(p, /date inconsistent/);
  p.claims[0].property = "attestation";
  failure(p, /for appearance/);
});

test('Historical aliases remain unique across scenes', () => {
  const p = example();
  const o = p.scenes[0].objects[0];
  o.aliases = ['ponte-antico'];
  p.claims[0].subject = 'ponte-antico';
  assert.deepEqual(validatePackage(p, { publication: true }), []);
  o.aliases.push(o.aliases[0]);
  assert(validatePackage(p).length, 'Due alias identici nello stesso oggetto devono essere respinti');
  o.aliases = ['ponte-antico', o.id];
  failure(p, /alias ponte already used/);
  o.aliases = ['ponte-antico'];
  const otherScene = structuredClone(p.scenes[0]);
  otherScene.id = "center";
  otherScene.objects[0].id = "other";
  p.scenes.push(otherScene);
  failure(p, /alias ponte-antico already used/);
  otherScene.objects[0].id = 'ponte-antico';
  delete otherScene.objects[0].aliases;
  failure(p, /alias ponte-antico already used/);
});

test('Drafts allow proposals and publication checks the current decision', () => {
  const p = example();
  const r = p.revisions[0];
  r.state = "proposed";
  assert.deepEqual(validatePackage(p), []);
  failure(p, /state proposed/, { publication: true });
  p.revisions.push({ ...r, id: 'r2', previous: r.id, state: "contested", rationale: 'La lettura della legenda è controversa.' });
  failure(p, /outdated/);
  p.scenes[0].objects[0].phases[0].base.revision = 'r2';
  assert.deepEqual(validatePackage(p), []);
  failure(p, /without a current acceptance/, { publication: true });
  r.state = "accepted";
  assert.deepEqual(validatePackage(p, { publication: true }), []);
  p.revisions[1].state = "rejected";
  failure(p, /state rejected/);
  p.revisions.push({ ...p.revisions[1], id: 'r3', previous: 'r2', state: "contested" });
  p.scenes[0].objects[0].phases[0].base.revision = 'r3';
  failure(p, /without a current acceptance/, { publication: true });
  p.revisions.push({ ...p.revisions[2], id: 'r4', previous: 'r3', state: "accepted" });
  p.scenes[0].objects[0].phases[0].base.revision = 'r4';
  assert.deepEqual(validatePackage(p, { publication: true }), []);
});

test('Revision chains reject multiple roots, branches, cycles and cross-claim links', () => {
  const p = example();
  const r = p.revisions[0];
  p.revisions.push({ ...r, id: 'r2' });
  failure(p, /second root/);
  p.revisions[1].previous = r.id;
  p.revisions.push({ ...r, id: 'r3', previous: r.id });
  failure(p, /branches/);
  r.previous = 'r2';
  failure(p, /cyclic/);
  claim(p, "hypothesis", "presence", -1);
  p.revisions.at(-1).previous = 'r2';
  failure(p, /another claim/);
});

test('Superseded claims resolve to a replacement without cycles', () => {
  const p = example();
  claim(p, "second", "presence", -2);
  const [before, second] = p.revisions;
  Object.assign(before, { state: "superseded", replacedBy: second.claim });
  Object.assign(second, { state: "superseded", replacedBy: before.claim });
  failure(p, /replacement cycle/);
  second.replacedBy = 'inesistente';
  failure(p, /unknown reference/);
});

test('Phase dates respect the manifest and physical state', () => {
  const p = example();
  phase(p, 'demolire', "demolition", "demolition", [10, 20]);
  phase(p, 'riprendere', "construction", "constructionPeriod", [20, 40]);
  failure(p, /overlapping/);
  const constructionPeriod = p.scenes[0].objects[0].phases.at(-1);
  constructionPeriod.to = 10;
  failure(p, /from < to/);
  constructionPeriod.to = 2027;
  failure(p, /outside the manifest range/);
  p.scenes[0].objects[0].phases.shift();
  failure(p, /prior physical presence/);
});

test('Geometry can be documented, illustrative or mixed', () => {
  const p = example();
  const o = p.scenes[0].objects[0];
  o.geometry = { type: 'volume', ring: [[0, 0], [1, 0], [1, 1], [0, 0]], height: 5 };
  o.bases.geometry = claim(p, "shape", "geometry", structuredClone(o.geometry));
  assert.deepEqual(validatePackage(p), []);
  p.claims.at(-1).value = { ring: o.geometry.ring };
  failure(p, /geometry inconsistent/);
  o.bases.geometry.illustrative = 'Altezza schematica.';
  assert.deepEqual(validatePackage(p), []);
  p.claims.at(-1).value = 7;
  failure(p, /geometry inconsistent/);
  p.claims.at(-1).value = 5;
  p.claims.at(-1).property = "height";
  assert.deepEqual(validatePackage(p), []);
});

test('Invalid rings and zero-length segments fail validation', () => {
  const p = example();
  const o = p.scenes[0].objects[0];
  o.geometry = { type: 'volume', ring: [[0, 0], [1, 1], [0, 1], [1, 0]], height: 2 };
  failure(p, /self-intersecting/);
  o.geometry.ring = [[0, 0], [1, 0], [2, 0]];
  failure(p, /edges overlap/);
  o.geometry = { type: "line", points: [[0, 0], [0, 0]], width: 1 };
  failure(p, /zero-length/);
});

test('Individual geometry fields can have distinct evidence and estimates', () => {
  const p = example();
  const o = p.scenes[0].objects[0];
  const ring = [[0, 0], [1, 0], [0, 1]];
  o.geometry = { type: 'volume', ring, height: 5 };
  o.bases = { ring: claim(p, "footprint", "ring", ring), height: { illustrative: 'Quota indicativa.' } };
  assert.deepEqual(validatePackage(p), []);
  o.bases.height = claim(p, "survey", "height", 5);
  assert.deepEqual(validatePackage(p), []);
  p.claims.at(-1).property = "width";
  failure(p, /bases\/height: geometry inconsistent/);
  delete o.bases.height;
  assert(validatePackage(p).length, 'Un campo senza provenienza deve essere respinto');
  o.bases.geometry = { illustrative: 'Regola globale' };
  assert(validatePackage(p).length, 'Una base globale e una parziale sono alternative');
  o.geometry = { type: "line", points: [[0, 0], [1, 1]], width: 2 };
  o.bases = { points: { illustrative: 'Tracciato indicativo' }, width: { illustrative: 'Larghezza indicativa' } };
  assert.deepEqual(validatePackage(p), []);
});

test('Construction staging requires a volume', () => {
  const p = example();
  const o = p.scenes[0].objects[0];
  o.phases.length = 0;
  phase(p, 'costruire', "construction", "constructionPeriod", [10, 15]);
  o.phases[0].staging = "medieval";
  failure(p, /construction of a volume/);
  o.geometry = { type: 'volume', ring: [[0, 0], [1, 0], [0, 2]], height: 1 };
  assert.deepEqual(validatePackage(p), []);
  o.phases[0].staging = 'sconosciuto';
  assert(validatePackage(p).length);
  o.phases[0].staging = "earlyModern";
  o.phases[0].type = "demolition";
  assert(validatePackage(p).length);
});
