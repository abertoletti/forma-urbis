import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readPackage } from "../protocol/package.mjs";
import { checkHistory } from "../protocol/history.mjs";

const file = new URL("../examples/parma-baptistery/city.json", import.meta.url);
const before = await readPackage(fileURLToPath(file));
const copy = () => structuredClone(before);

test('Identical releases and catalogue corrections preserve history', () => {
  const after = copy();
  assert.deepEqual(checkHistory(before, after), []);
  Object.assign(after.sources[0], { reference: 'Segnatura corretta', title: 'Titolo corretto', reuse: 'Condizioni aggiornate' });
  assert.deepEqual(checkHistory(before, after), []);
  after.manifest.id = 'bologna';
  assert.match(checkHistory(before, after).join('\n'), /different cities/);
});

test('Reviewed claims, decisions, cited editions and used evidence survive publication', () => {
  const after = copy();
  after.revisions[1].rationale = 'Sovrascrittura della decisione';
  after.claims[0].rationale = 'Sovrascrittura della tesi';
  after.evidence[0].locator = 'p. 7';
  after.sources[0].version = 'Seconda edizione';
  const issues = checkHistory(before, after);
  assert.equal(issues.length, 4);
  for (const collection of ["revisions", "claims", "evidence", "sources"]) {
    assert(issues.some((failure) => failure.startsWith(collection + '/')));
  }
});

test('A challenge appends opposing evidence to the historical record', () => {
  const after = copy();
  const evidenceItem = { ...after.evidence[0], id: 'nuova-lettura', observation: 'Ipotesi diversa sulla data.' };
  after.evidence.push(evidenceItem);
  const revision = { ...after.revisions[1], id: 'avvio-r3', previous: 'avvio-r2', state: "contested", evidence: [evidenceItem.id], rationale: 'La nuova lettura mette in discussione la data.' };
  after.revisions.push(revision);
  after.scenes[0].objects[0].phases[0].base.revision = revision.id;
  assert.deepEqual(checkHistory(before, after), []);
  const additional = structuredClone(after);
  additional.evidence.at(-1).observation = 'Lettura alterata';
  assert.match(checkHistory(after, additional).join('\n'), /evidence\/nuova-lettura/);
});

test('A corrected date creates a new claim and preserves earlier decisions', () => {
  const after = copy();
  after.claims.push({ ...after.claims[0], id: 'altra-data', value: 1197, precision: "estimated" });
  after.revisions.push({ ...after.revisions[1], id: 'avvio-r3', previous: 'avvio-r2', state: "superseded", replacedBy: 'altra-data' });
  after.revisions.push({ ...after.revisions[1], id: 'nuova-r1', previous: null, claim: 'altra-data' });
  Object.assign(after.scenes[0].objects[0].phases[0], { year: 1197, base: { revision: 'nuova-r1' } });
  assert.deepEqual(checkHistory(before, after), []);
});

test('Unused historical records remain addressable by ID', () => {
  const archive = copy();
  const source = { ...archive.sources[0], id: 'fonte-archivio' };
  const evidenceItem = { ...archive.evidence[0], id: 'lettura-archivio', source: source.id };
  const aff = { ...archive.claims[0], id: 'tesi-archivio', evidence: [evidenceItem.id] };
  const rev = { ...archive.revisions[0], id: 'decisione-archivio', claim: aff.id, state: "rejected", evidence: [evidenceItem.id] };
  for (const [collection, record] of Object.entries({ sources: source, evidence: evidenceItem, claims: aff, revisions: rev })) {
    archive[collection].push(record);
  }
  const issues = checkHistory(archive, before);
  assert.equal(issues.length, 4);
  assert(issues.every((msg) => msg.includes('historical record removed')));
});

test('Uncited research can be edited before its first review', () => {
  const work = copy();
  work.sources.push({ ...work.sources[0], id: 'fonte-inventariata' });
  work.evidence.push({ ...work.evidence[0], id: 'lettura-in-bozza' });
  work.claims.push({ ...work.claims[0], id: 'tesi-in-bozza' });
  const after = structuredClone(work);
  after.sources.at(-1).version = 'Prima edizione';
  after.evidence.at(-1).observation = 'Annotazione precisata';
  after.claims.at(-1).rationale = 'Argomento precisato';
  assert.deepEqual(checkHistory(work, after), []);
});

test('Renaming preserves published aliases and allows full retirement', () => {
  const beforeWithAliases = copy();
  beforeWithAliases.scenes[0].objects[0].aliases = ['ottagono'];
  const after = structuredClone(beforeWithAliases);
  const o = after.scenes[0].objects[0];
  o.aliases.push(o.id);
  o.id = "building";
  assert.deepEqual(checkHistory(beforeWithAliases, after), []);
  o.aliases.shift();
  assert.match(checkHistory(beforeWithAliases, after).join('\n'), /historical IDs and aliases/);
  after.scenes = [];
  assert.deepEqual(checkHistory(beforeWithAliases, after), []);
});

test('Merging preserves subject IDs and rejects ambiguous splits', () => {
  const separate = copy();
  const o = separate.scenes[0].objects[0];
  const source = separate.claims[0];
  const aff = { ...source, id: 'pianta', subject: 'ottagono' };
  separate.claims.push(aff);
  separate.revisions.push({ ...separate.revisions[1], id: 'pianta-r1', claim: aff.id, previous: null });
  const event = { ...o.phases[0], base: { revision: 'pianta-r1' } };
  separate.scenes[0].objects.push({
    id: 'ottagono', name: 'Edificio ottagonale', geometry: { type: "point", position: [0, 0] },
    bases: { geometry: { illustrative: 'Posizione indicativa.' } }, phases: [event],
  });
  const joined = structuredClone(separate);
  joined.scenes[0].objects.pop();
  joined.scenes[0].objects[0].aliases = ['ottagono'];
  assert.deepEqual(checkHistory(separate, joined), []);
  assert.match(checkHistory(joined, separate).join('\n'), /historical IDs and aliases/);
});
