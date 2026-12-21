// City discovery, the index of the national map, the generic city page, redirects of earlier
// addresses and the preview of a package outside the repository (tools/site.mjs).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkCities } from '../tools/check-cities.mjs';
import { cityFiles, cityIndex, cityPage, cityUpdates, discoverCities, legacyRedirects, redirectPage, startPreview } from '../tools/site.mjs';
import { availableCities, bookmarkTarget, cityDestination, recentCities } from '../src/landing/explorable.js';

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

test('Public pages use the shared site icons and the right logo for their background', async () => {
  for (const name of ['index','metodo','contribuire','docs/city-protocol','segnala','city']) {
    const html = await readFile(new URL('../'+name+'.html',import.meta.url),'utf8');
    assert.match(html,/rel="icon"[^>]+branding\/web\/favicon\.svg"/);
    assert.match(html,/rel="apple-touch-icon"[^>]+branding\/web\/apple-touch-icon\.png"/);
    assert.equal(html.match(/name="theme-color"/g)?.length,1);
    if (name !== 'city') assert.ok(html.includes('branding/brand/logo-' + (name === 'index' ? 'reverse' : 'color') + '.svg'));
  }
});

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
  assert.ok(page.includes('<a class="city-brand" href="../../"><h1>Parma'));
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

test('Home page chapters and historical sheets resolve to Parma assets and a real place', async () => {
  const home = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const parma = new URL('../cities/parma/', import.meta.url);
  const scenes = JSON.parse(await readFile(new URL('scenes.json', parma), 'utf8'));
  const { maps } = JSON.parse(await readFile(new URL('layers.json', parma), 'utf8'));
  const link = home.match(/id="feature-source" href="([^"]+)"/)[1];
  const view = new URLSearchParams(link.split('#')[1].replaceAll('&amp;', '&'));
  const scene = scenes.find(item => item.id === view.get('scene'));
  assert.ok(scene.places.some(place => place.id === view.get('place')));
  const years = section => [...section.matchAll(/data-year="(\d+)"/g)].map(match => Number(match[1]));
  const chapters = years(home.match(/class="chapters"[^>]*>([\s\S]*?)<\/div>/)[1]);
  assert.ok(chapters.includes(Number(view.get('year'))));
  for (const year of chapters) {
    const frame = await readFile(new URL(`../src/landing/img/parma-${year}.webp`, import.meta.url));
    assert.equal(frame.toString('ascii', 8, 12), 'WEBP');
  }
  const sheets = years(home.match(/class="sheet"[^>]*>([\s\S]*?)<\/div>/)[1]);
  assert.ok(sheets.length);
  for (const year of sheets) {
    const sheet = maps.find(item => item.year === year);
    assert.ok(sheet?.url, `Missing attribution for ${year}`);
    assert.ok((await readFile(new URL(sheet.file, parma))).length);
  }
});

test('The national map precedes the optional city story and starts without a city card', async () => {
  const home = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(home, /id="city-map"[\s\S]*id="progetto"[\s\S]*id="storia"/);
  assert.match(home, /id="map-prompt"[^>]*hidden/);
  assert.match(home, /id="city-card" hidden/);
  assert.match(home, /<h1 id="headline">L’Italia/);
});

test('A city without artwork switches from contribution to 3D as soon as its package exists', () => {
  const city = { id: '037006', name: 'Bologna' };
  const draft = cityDestination(city, {});
  assert.equal(draft.href, './contribuire.html?city=Bologna');
  const index = { cities: [{ istat: city.id, href: './cities/bologna/' }] };
  const ready = cityDestination(city, availableCities(index));
  assert.equal(ready.href, './cities/bologna/');
  assert.equal(ready.contribution, draft.href);
  assert.notEqual(ready.action, draft.action);
  const name = "L'Aquila";
  const target = new URL(cityDestination({ name }, {}).href, 'https://example.org/');
  assert.equal(target.searchParams.get('city'), name);
});

test('Recent cities follow the first-parent content commits, ignoring platform and notes-only changes', async t => {
  const root = await tree(t, { alfa: { name: 'Alfa' }, beta: { name: 'Beta' } });
  assert.equal(cityUpdates(root).size, 0);
  const git = (...args) => execFileSync('git', args, { cwd: root, env: {
    ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date,
    GIT_AUTHOR_EMAIL: 'test@example.org', GIT_COMMITTER_EMAIL: 'test@example.org',
    GIT_AUTHOR_NAME: 'Test', GIT_COMMITTER_NAME: 'Test',
  } });
  let date = '2024-01-01T10:00:00Z';
  git('init', '-q', '-b', 'main');
  git('add', 'cities');
  git('commit', '-qm', 'Add two cities');
  const reports = await discoverCities(root, { strict: true });
  const first = cityIndex(reports, cityUpdates(root));
  assert.deepEqual(recentCities(first.cities).map(c => c.name), ['Alfa', 'Beta']);
  date = '2024-01-02T10:00:00Z';
  git('checkout', '-qb', 'update');
  await writeFile(path.join(root, 'cities/beta/sheet.png'), 'image fixture');
  git('add', 'cities');
  git('commit', '-qm', 'Update Beta');
  date = '2024-01-03T10:00:00Z';
  git('checkout', '-q', 'main');
  git('merge', '--no-ff', '-qm', 'Integrate Beta', 'update');
  date = '2024-01-04T10:00:00Z';
  await writeFile(path.join(root, 'cities/alfa/notes.md'), 'Minor correction');
  await writeFile(path.join(root, 'index.html'), 'Home');
  git('add', '.');
  git('commit', '-qm', 'Update unrelated files');
  const updates = cityUpdates(root);
  assert.equal(updates.get('alfa'), '2024-01-01T10:00:00.000Z');
  assert.equal(updates.get('beta'), '2024-01-03T10:00:00.000Z');
  const index = cityIndex(reports, updates);
  assert.deepEqual(recentCities(index.cities).map(c => c.name), ['Beta', 'Alfa']);
  assert.deepEqual(index.cities.map(c => c.name), ['Alfa', 'Beta']);
});

test('The recent list skips unknown dates, limits its size and does not change the default city', () => {
  const cities = ['Roma', 'Milano', 'Bari', 'Parma', 'Modena'].map((name, i) => ({
    name, updatedAt: i === 4 ? undefined : new Date(2026, 0, i + 1).toISOString(),
  }));
  assert.deepEqual(recentCities(cities).map(c => c.name), ['Parma', 'Bari', 'Milano']);
  assert.equal(cities[0].name, 'Roma');
  assert.deepEqual(recentCities([{ name: 'A', updatedAt: 'bad' }, { name: 'B' }]), []);
});
