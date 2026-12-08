// City discovery, the index of the national map, the generic city page, redirects of earlier
// addresses and the preview of a package outside the repository (tools/site.mjs).
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkCities } from '../tools/check-cities.mjs';
import { cityFiles, cityIndex, cityPage, discoverCities, legacyRedirects, redirectPage, startPreview } from '../tools/site.mjs';
import { availableCities, bookmarkTarget } from '../src/landing/explorable.js';

const example = fileURLToPath(new URL('../examples/parma-baptistery/', import.meta.url));
const template = await readFile(new URL('../city.html', import.meta.url), 'utf8');

/** A tree with cities/<id>/ copied from the Baptistery example, with manifest changes. */
async function tree(t, cities) {
  const root = await mkdtemp(path.join(tmpdir(), 'atlas-site-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [id, changes] of Object.entries(cities)) {
    const directory = path.join(root, 'cities', id);
    await cp(example, directory, { recursive: true });
    const manifest = JSON.parse(await readFile(path.join(directory, 'city.json'), 'utf8'));
    await writeFile(path.join(directory, 'city.json'), JSON.stringify({ ...manifest, protocol: '2.1', id, ...changes }));
  }
  return root;
}

test('Every directory of cities/ with a city.json is discovered without a list', async (t) => {
  const root = await tree(t, { alfa: { istat: '034027' }, beta: { name: 'Beta' } });
  const reports = await discoverCities(root, { strict: true });
  assert.deepEqual(reports.map((r) => r.id), ['alfa', 'beta']);
  assert(reports.every((r) => r.published), 'Accepted research is published');
  const index = cityIndex(reports);
  assert.deepEqual(index.cities.map((c) => c.href), ['./cities/alfa/', './cities/beta/']);
  assert.equal(index.cities[0].istat, '034027');
  assert.equal(index.cities[1].istat, null);
});

test('A broken package stops the build and is skipped while developing', async (t) => {
  const root = await tree(t, { alfa: {}, rotto: { years: [1300, 1200] } });
  await assert.rejects(discoverCities(root, { strict: true }), /cities\/rotto\/city.json/);
  const warnings = [];
  const reports = await discoverCities(root, { warn: (message) => warnings.push(message) });
  assert.deepEqual(reports.map((r) => r.id), ['alfa']);
  assert.match(warnings[0], /rotto/);
});

test('Two packages cannot claim the same ISTAT code', async (t) => {
  const root = await tree(t, { alfa: { istat: '034027' }, beta: { istat: '034027' } });
  const reports = await checkCities(root);
  for (const report of reports) {
    assert.equal(report.published, false);
    assert(report.issues.some((issue) => /manifest.istat 034027 is also claimed by cities\/(alfa|beta)\/city.json/.test(issue)), report.issues.join('\n'));
  }
  await assert.rejects(discoverCities(root, { strict: true }), /also claimed/);
});

test('An ISTAT code needs protocol 2.1 and six digits', async (t) => {
  const old = await tree(t, { alfa: { protocol: '2.0', istat: '034027' } });
  assert((await checkCities(old))[0].issues.some((issue) => /2\.1/.test(issue)));
  const short = await tree(t, { alfa: { istat: '34027' } });
  assert((await checkCities(short))[0].issues.some((issue) => /istat/.test(issue)));
});

test('Publication status reaches the index and the national map', async (t) => {
  const root = await tree(t, { pubblicata: { istat: '034027' }, bozza: { istat: '036023' } });
  const revisions = path.join(root, 'cities/bozza/research/revisions.json');
  const list = JSON.parse(await readFile(revisions, 'utf8'));
  await writeFile(revisions, JSON.stringify(list.map((r) => ({ ...r, state: 'proposed' }))));
  const index = cityIndex(await discoverCities(root, { strict: true }));
  // Published cities come first.
  assert.deepEqual(index.cities.map((c) => [c.id, c.published, c.verified > 0]), [['bozza', false, false], ['pubblicata', true, true]]);
  const map = availableCities(index);
  assert.ok(map['034027'].verified > 0);
  assert.equal(map['036023'].verified, 0);
  assert.ok(map['036023'].claims > 0);
  assert.equal(map['036023'].href, './cities/bozza/');
});

test('The city page template fills title, description, loading text and badge from the package', () => {
  const manifest = { name: 'Parma', istat: '034027', description: 'Dalla colonia & oltre', years: [-183, 2026] };
  const page = cityPage(template.replace('src="/src/main.js"', 'src="./assets/city.js"'), manifest);
  assert.match(page, /<title>Parma · Forma Urbis<\/title>/);
  assert.match(page, /<meta name="description" content="Dalla colonia &amp; oltre" \/>/);
  assert.match(page, /<h2 class="loading-title">Parma · Forma Urbis<\/h2>\s*<p class="loading-subtitle">dal 183 a\.C\. a oggi<\/p>/);
  assert.match(page, /<h1>Parma · Forma Urbis<\/h1>/);
  assert.doesNotMatch(page, /Bozza/);
  assert.match(page, /href="\.\.\/\.\.\/segnala\.html\?city=Parma">Segnala un errore/);
  assert.match(page, /href="\.\.\/\.\.\/metodo\.html">Metodo/);
  assert.match(page, /href="\.\.\/\.\.\/\?city=Parma#mappa">Tutte le città/);
  assert.match(page, /href="\.\.\/\.\.\/contribuire\.html\?city=Parma">Partecipa/);
  assert.match(page, /src="\.\.\/\.\.\/assets\/city\.js"/);
  assert.doesNotMatch(page, /<!-- atlas:/);
  const published = cityPage(template, { name: 'Modena', years: [1098, 1100] });
  assert.match(published, /dal 1098 al 1100/);
  assert.match(published, /<meta name="description" content="Esplora Modena dal 1098 al 1100/);
  assert.throws(() => cityPage('<html></html>', manifest), /no slot/);
});

test('Earlier addresses redirect to cities/<id>/ with their query and hash', () => {
  const redirects = legacyRedirects([{ id: 'parma', name: 'Parma', istat: '034027' }, { id: 'modena', name: 'Modena', istat: '036023' }, { id: 'index', name: 'X' }]);
  assert.deepEqual(redirects.map((r) => [r.file, r.target]), [
    ['parma.html', './cities/parma/'],
    ['bozze/034027/index.html', '../../cities/parma/'],
    ['modena.html', './cities/modena/'],
    ['bozze/036023/index.html', '../../cities/modena/'],
  ]);
  const page = redirectPage('./cities/parma/', 'Parma');
  assert.match(page, /location\.replace\("\.\/cities\/parma\/" \+ location\.search \+ location\.hash\)/);
  assert.match(page, /<meta http-equiv="refresh" content="0; url=\.\/cities\/parma\/" \/>/);
  // The script runs before the meta refresh, so the hash of a deep link is kept.
  assert(page.indexOf('location.replace') < page.indexOf('http-equiv'));
  // Bookmarks of the home page that carried a view go to the city that has it.
  const index = { cities: [{ href: './cities/modena/', scenes: ['modena'], places: ['duomo'] }, { href: './cities/parma/', scenes: ['parma', 'piazza-duomo'], places: ['battistero'] }] };
  assert.equal(bookmarkTarget(index, '#scene=piazza-duomo&year=1196'), './cities/parma/');
  assert.equal(bookmarkTarget(index, '#luogo=piazza-duomo/battistero'), './cities/parma/');
  assert.equal(bookmarkTarget(index, '#year=1099'), './cities/modena/');
  assert.equal(bookmarkTarget(index, '#mappa'), null);
});

test('A package outside the repository is served with its files only', async (t) => {
  const external = await mkdtemp(path.join(tmpdir(), 'prova citta '));
  t.after(() => rm(external, { recursive: true, force: true }));
  await cp(example, external, { recursive: true });
  const served = await cityFiles(path.join(external, 'city.json'));
  assert.equal(served.snapshot, null);
  assert.deepEqual([...served.files.keys()].sort(), ['city.json', 'research/claims.json', 'research/evidence.json', 'research/revisions.json', 'research/sources.json', 'scenes.json']);
  assert.equal(served.published, true);
  const { close, url } = await startPreview(path.join(external, 'city.json'));
  t.after(close);
  assert.match(url, /\/cities\/parma\/$/);
  const page = await (await fetch(url)).text();
  assert.match(page, /<title>Parma · Battistero · Forma Urbis<\/title>/);
  assert.match(page, /src="\/src\/main\.js"/);
  assert.deepEqual(await (await fetch(url + 'city.json')).json(), JSON.parse(await readFile(path.join(external, 'city.json'), 'utf8')));
  assert.equal((await fetch(url + 'scenes.json')).status, 200);
  const index = await (await fetch(new URL('/cities/index.json', url))).json();
  assert.deepEqual(index.cities.map((c) => c.id), ['parma']);
  // Only the previewed package: no other city, and nothing outside the package.
  assert.equal((await fetch(new URL('/cities/modena/city.json', url))).status, 404);
  assert.notEqual((await fetch(url + '../../package.json')).headers.get('content-type'), 'application/json; charset=utf-8');
  const root = await fetch(new URL('/', url), { redirect: 'manual' });
  assert.equal(root.status, 302);
});

test('A preview with --context is served as one snapshot', async (t) => {
  const served = await cityFiles(fileURLToPath(new URL('../cities/modena/city.json', import.meta.url)), {
    context: fileURLToPath(new URL('../cities/modena/urban-context.json', import.meta.url)),
  });
  const snapshot = JSON.parse(served.snapshot);
  assert.equal(snapshot.manifest.context.urban, 'preview/urban-context.json');
  assert.equal(snapshot.manifest.collections, undefined);
  assert(served.files.has('preview/urban-context.json'));
  assert.equal(snapshot.claims.length, 2);
});
