import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkHistory } from '../protocol/history.mjs';
import { readPackage } from '../protocol/package.mjs';

const previous = fileURLToPath(new URL('../trials/bologna/previous-release-v1.json', import.meta.url));
const current = fileURLToPath(new URL('../trials/bologna/city.json', import.meta.url));

test('The original Bologna publication retains its research history after import', async () => {
  const snapshot = await readPackage(previous);
  assert.equal(snapshot.manifest.protocol, '2.0');
  assert.deepEqual(checkHistory(snapshot, await readPackage(current)), []);
});

test('A split legacy package preserves identifiers, Italian titles and custom claim values', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'city-legacy-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const original = JSON.parse(await readFile(previous, 'utf8'));
  const freeValue = [{ tipo: 'originale', data: 'data incerta', nome: 'Testimone' }];
  const last = { ...original.affermazioni[0], id: 'nuova-lettura', proprieta: 'trascrizione', valore: freeValue };
  original.affermazioni.push(last);
  for (const [collection, relative] of Object.entries(original.manifesto.raccolte)) {
    const file = path.join(directory, relative);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(original[collection]));
  }
  const manifestPath = path.join(directory, 'citta.json');
  await writeFile(manifestPath, JSON.stringify(original.manifesto));
  const result = await readPackage(manifestPath);
  assert.equal(result.sources[0].title, original.fonti[0].titolo);
  assert.equal(result.claims.at(-1).id, last.id);
  assert.deepEqual(result.claims.at(-1).value, freeValue);
});
