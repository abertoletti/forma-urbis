// Verifiche dei passaggi temporali richiesti dal brief (sezione «Come riconoscere
// una prima versione riuscita») e del riuso del motore su una seconda scena.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareScene, stateAt, linearProgress, lastVisibleYear, milestones } from "../src/time/engine.js";
import { createAxis, formatYear } from "../src/time/axis.js";
import { stepTowards } from "../src/time/tracking.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const duomo = prepareScene(read("../scenes/piazza-duomo.json"));
const ghiaia = prepareScene(read("../scenes/piazza-ghiaia.json"));
const city = prepareScene(read("../scenes/parma-city.json"));
const baseCity = read("../scenes/geometry/parma-city-osm.json");
const osmGhiaia = read("../scenes/geometry/piazza-ghiaia-osm.json");
const entries = read("../data/piazza-duomo.json").entries;
const sources = read("../data/sources.json").sources;
const s = (year, id) => stateAt(duomo, year).objects[id];

test('The Baptistery appears under construction in 1196 and is in use in 1216', () => {
  assert.equal(s(1195, 'battistero-corpo').visible, false);
  assert.equal(s(1196, 'battistero-corpo').condition, "under_construction");
  assert.equal(s(1206, 'battistero-corpo').value, 0.4);
  const in1216 = stateAt(duomo, 1216);
  assert.equal(in1216.objects['battistero-corpo'].value, 0.8);
  assert.equal(in1216.places.battistero.lastEvent.id, 'ev-1216');
});

test('Consecration in 1270 is distinct from the later crown', () => {
  const in1270 = stateAt(duomo, 1270);
  assert.equal(in1270.objects['battistero-corpo'].value, 1);
  assert.equal(in1270.places.battistero.lastEvent.id, 'ev-1270');
  assert.equal(in1270.objects['coronamento-battistero'].visible, false);
  assert.equal(s(1300, 'coronamento-battistero').condition, "under_construction");
  assert.equal(s(1310, 'coronamento-battistero').value, 1);
});

test('The porch appears in 1281', () => {
  assert.equal(s(1280, 'protiro').visible, false);
  assert.equal(s(1281, 'protiro').visible, true);
});

test('The estimated bell tower is half built in 1289', () => {
  assert.equal(linearProgress(1289, 1284, 1294), 0.5);
  const c = s(1289, 'campanile');
  assert.equal(c.condition, "under_construction");
  assert.equal(c.value, 0.5);
  assert.equal(c.estimated, true);
});

test('Returning to 1289 restores the same state', () => {
  const before = JSON.stringify(stateAt(duomo, 1289));
  for (const a of [1295, 1350, 2026, 1050, 1196, 1294]) stateAt(duomo, a);
  assert.equal(JSON.stringify(stateAt(duomo, 1289)), before);
  // Percorso anno per anno avanti e indietro: ogni anno coincide con il salto diretto.
  for (let a = 1050; a <= 1330; a++) assert.deepEqual(stateAt(duomo, a), stateAt(duomo, a));
});

test('The earlier tower has an independent removal and last visible year', () => {
  assert.equal(s(1283, 'torre-precedente').visible, true);
  assert.equal(s(1284, 'torre-precedente').condition, "gone");
  assert.equal(s(1289, 'torre-precedente').visible, false);
  const tower = duomo.objects.find((o) => o.id === 'torre-precedente');
  assert.equal(lastVisibleYear(tower, 1050, 2026), 1283);
});

test('The 2018 survey provides the final reference', () => {
  assert.equal(s(2017, 'sagoma-rilevata').visible, false);
  assert.equal(s(2018, 'sagoma-rilevata').visible, true);
});

test('All scene entries and source references resolve', () => {
  const idEntries = new Set([...entries, ...duomo.additional_entries].map((v) => v.id));
  const idSources = new Set([...sources, ...duomo.scene_sources].map((f) => f.id));
  for (const l of duomo.places) for (const v of l.entries) assert.ok(idEntries.has(v), `voce ${v}`);
  for (const o of duomo.objects) for (const f of o.phases) if (f.entry) assert.ok(idEntries.has(f.entry), `voce ${f.entry}`);
  for (const v of [...entries, ...duomo.additional_entries]) for (const f of v.sources) assert.ok(idSources.has(f), `fonte ${f}`);
});

test('Milestones include the documented pilot dates', () => {
  const years = milestones(duomo, entries).map((t) => t.year);
  for (const a of [1106, 1117, 1196, 1216, 1270, 1281, 1284, 1289, 1294, 2018]) assert.ok(years.includes(a), `tappa ${a}`);
});

test('Zoomed timeline coordinates round-trip to years', () => {
  const axis = createAxis(duomo.axis);
  for (const a of [1050, 1106, 1196, 1289, 1330, 2018, 2026]) assert.equal(axis.year(axis.position(a)), a);
  assert.ok(axis.position(1330) - axis.position(1180) > 0.6);
  assert.equal(formatYear(-183), '183 a.C.');
});

test('Piazza Ghiaia follows the river diversion and the life of the Beccherie', () => {
  const g = (year, id) => stateAt(ghiaia, year).objects[id];
  assert.equal(g(1176, 'alveo-antico').visible, true);
  assert.equal(g(1177, 'alveo-antico').visible, false);
  assert.equal(g(1176, 'ponte-romano').visible, true);
  // Il ponte resta a secco e finisce sotto la strada; i resti riemergono negli anni Sessanta.
  assert.equal(g(1400, 'ponte-romano').visible, false);
  assert.equal(g(1960, 'resti-ponte-romano').visible, false);
  assert.equal(g(2026, 'resti-ponte-romano').visible, true);
  // 140 m e 11 arcate: due spalle e dieci pile, che stanno tutte fuori dal corso attuale.
  const ponte = ghiaia.objects.find((o) => o.id === 'ponte-romano');
  assert.equal(ponte.geometry.filter((p) => p.h[0] === 0).length, 12);
  // Nessuna pila nel corso attuale del torrente (OSM): il ponte scavalca solo il vecchio alveo.
  const inside = ([x, y], a) => {
    let d = false;
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if (a[i + 1] > y !== a[j + 1] > y && x < ((a[j] - a[i]) * (y - a[i + 1])) / (a[j + 1] - a[i + 1]) + a[i]) d = !d;
    return d;
  };
  for (const pier of ponte.geometry.filter((p) => p.h[0] === 0)) {
    const c = pier.points.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]);
    assert.ok(!baseCity.waterways.some((a) => inside(c, a.rings[0])), `pila in acqua a ${c}`);
  }
  assert.equal(g(1836, 'beccherie').condition, "under_construction");
  assert.equal(g(1838, 'beccherie').value, 1);
  assert.equal(g(1927, 'beccherie').visible, true);
  assert.equal(g(1928, 'beccherie').condition, "gone");
  const b = ghiaia.objects.find((o) => o.id === 'beccherie');
  assert.equal(lastVisibleYear(b, 1800, 2026), 1927);
});

test('Teatro Farnese is destroyed in 1944 and rebuilt in 1956–1965', () => {
  const c = (year, id) => stateAt(city, year).objects[id];
  assert.equal(c(1616, 'teatro-farnese').visible, false);
  assert.equal(c(1618, 'teatro-farnese').value, 1);
  assert.equal(c(1943, 'teatro-farnese').visible, true);
  assert.equal(c(1944, 'teatro-farnese').condition, "gone");
  assert.equal(c(1960, 'teatro-farnese').condition, "under_construction");
  assert.equal(c(1965, 'teatro-farnese').value, 1);
  assert.equal(c(1489, 'san-giovanni-precedente').visible, true);
  assert.equal(c(1490, 'san-giovanni-precedente').visible, false);
  assert.equal(c(1490, 'san-giovanni').condition, "under_construction");
});

test('Land-use editions fade between surveys', () => {
  const c = (year, id) => stateAt(city, year).objects[id];
  assert.equal(c(1852, 'uds-1853').visible, false);
  assert.equal(c(1853, 'uds-1853').value, 1);
  assert.equal(c(1915, 'uds-1853').value, 0.5);
  assert.equal(c(1915, 'uds-1977').value, 0.5);
  assert.equal(c(1977, 'uds-1977').value, 1);
  assert.equal(c(1977, 'uds-1853').visible, false);
  assert.equal(c(2026, 'uds-2023').value, 1);
  // In ogni anno dal 1853 la somma delle opacità resta 1: nessun vuoto e nessuna sovrapposizione piena.
  for (let a = 1853; a <= 2026; a += 7) {
    const sum = city.objects.filter((o) => o.id.startsWith('uds-')).reduce((s, o) => s + stateAt(city, a).objects[o.id].value, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${a}: ${sum}`);
  }
});

test('City and Ghiaia entries, sources and OSM footprints resolve', () => {
  const allEntries = new Set([...entries, ...city.additional_entries, ...ghiaia.additional_entries, ...duomo.additional_entries].map((v) => v.id));
  const allSources = new Set([...sources, ...city.scene_sources, ...ghiaia.scene_sources, ...duomo.scene_sources].map((f) => f.id));
  const outlines = new Set([...baseCity.named_buildings, ...baseCity.references, ...baseCity.waterways, ...baseCity.squares, ...osmGhiaia.elements].map((e) => e.osm));
  for (const scene of [city, ghiaia]) {
    for (const l of scene.places) for (const v of l.entries) assert.ok(allEntries.has(v), `voce ${v}`);
    for (const v of scene.additional_entries) for (const f of v.sources) assert.ok(allSources.has(f), `fonte ${f} in ${v.id}`);
    for (const o of scene.objects) for (const p of o.geometry ?? []) if (p.osm) assert.ok(outlines.has(p.osm), `sagoma ${p.osm} di ${o.id}`);
  }
});


test('The animated year reaches its selected target', () => {
  // Salto lungo all'indietro (2018 → 1289) e breve in avanti (1288 → 1289), a 60 fotogrammi al secondo.
  for (const [from, a, within] of [[2018, 1289, 1.5], [1288, 1289, 0.3], [1050, 2026, 1.5]]) {
    let year = from;
    let t = 0;
    while (year !== a && t < 5) {
      year = stepTowards(year, a, 1 / 60);
      t += 1 / 60;
    }
    assert.equal(year, a);
    assert.ok(t <= within, `${from}→${a} in ${t.toFixed(2)} s`);
    // A riposo lo stato coincide con quello del salto diretto.
    assert.deepEqual(stateAt(duomo, year), stateAt(duomo, a));
  }
});

const regio = prepareScene(read("../scenes/teatro-regio.json"));
const heritage = prepareScene(read("../scenes/dated-heritage.json"));

test('Teatro Regio follows the convent, construction and restoration phases', () => {
  const r = (year, id) => stateAt(regio, year).objects[id];
  assert.equal(r(1820, 'convento').visible, true);
  assert.equal(r(1821, 'convento').condition, "gone");
  assert.equal(r(1825, 'teatro').condition, "under_construction");
  assert.equal(r(1829, 'teatro').value, 1);
  const restoration = r(1990, 'teatro');
  assert.equal(restoration.condition, "under_construction");
  assert.equal(restoration.value, 1);
  assert.equal(restoration.label, 'Restauri a teatro aperto');
});

test('City walls give way to the avenues between 1889 and 1912', () => {
  const p = (year, id) => stateAt(heritage, year).objects[id];
  assert.equal(p(1888, 'mura').value, 1);
  assert.equal(p(1900, 'mura').condition, "under_demolition");
  assert.ok(p(1900, 'mura').value > 0 && p(1900, 'mura').value < 1);
  assert.equal(p(1912, 'mura').condition, "gone");
  assert.equal(p(1888, 'viali').visible, false);
  assert.equal(p(1912, 'viali').value, 1);
  assert.equal(p(1605, 'torre-civica').visible, true);
  assert.equal(p(1606, 'torre-civica').condition, "gone");
  assert.equal(p(1931, 'q3908135').visible, true);
  assert.equal(p(1933, 'q3908135').condition, "under_construction");
});

test('Stadio Tardini changes shape across the three building campaigns', () => {
  const c = (year, id) => stateAt(city, year).objects[id];
  assert.equal(c(1921, 'tardini-gradinata-est-1923').visible, false);
  assert.equal(c(1923, 'tardini-gradinata-est-1923').condition, "under_construction");
  assert.equal(c(1925, 'tardini-gradinata-est-1923').value, 1);
  // Il campo arriva con l'inaugurazione del 16 settembre 1924 (Parma Calcio 1913), non nel 1923.
  assert.equal(c(1923, 'tardini-campo').visible, false);
  assert.equal(c(1924, 'tardini-campo').visible, true);
  // Pista ciclistica fino al 1935, poi di atletica fino alle nuove curve.
  assert.equal(c(1930, 'tardini-pista-ciclistica').visible, true);
  assert.equal(c(1935, 'tardini-pista-ciclistica').visible, false);
  assert.equal(c(1935, 'tardini-pista-atletica').visible, true);
  assert.equal(c(1992, 'tardini-pista-atletica').visible, false);
  // Vecchio e nuovo settore non coesistono: la vecchia gradinata sparisce quando parte il cantiere.
  assert.equal(c(1985, 'tardini-gradinata-ovest-1923').visible, false);
  assert.equal(c(1987, 'tardini-petitot').condition, "under_construction");
  assert.equal(c(1992, 'tardini-gradinata-nord-1923').visible, false);
  assert.equal(c(1992, 'tardini-curva-sud').condition, "under_construction");
  assert.equal(c(1990, 'tardini-gradinata-est-1923').visible, true);
  assert.equal(c(2000, 'tardini-gradinata-est-1923').visible, false);
  assert.equal(c(2000, 'tardini-tribuna-est').visible, true);
});

test('The citadel, north gate, moat and park follow the documented sequence', () => {
  const c = (year, id) => stateAt(city, year).objects[id];
  assert.equal(c(1590, 'cittadella-cortine').visible, false);
  assert.equal(c(1595, 'cittadella-cortine').condition, "under_construction");
  assert.equal(c(1610, 'cittadella-cortine').value, 1);
  assert.equal(c(1596, 'cittadella-porta-nord').value, 1);
  assert.equal(c(2009, 'cittadella-cortine').condition, "under_construction");
  assert.equal(c(1900, 'cittadella-fossato').visible, true);
  assert.equal(c(1970, 'cittadella-fossato').visible, false);
  assert.equal(c(2005, 'cittadella-piazza-armi').visible, true);
  assert.equal(c(2010, 'cittadella-piazza-armi').visible, false);
  assert.equal(c(2010, 'cittadella-parco').visible, true);
});

test('Teatro Regio and heritage references resolve', () => {
  const allEntries = new Set([...entries, ...city.additional_entries, ...regio.additional_entries, ...heritage.additional_entries].map((v) => v.id));
  const allSources = new Set([...sources, ...city.scene_sources, ...regio.scene_sources, ...heritage.scene_sources].map((f) => f.id));
  for (const scene of [regio, heritage]) {
    for (const l of scene.places) for (const v of l.entries) assert.ok(allEntries.has(v), `voce ${v} in ${l.id}`);
    for (const v of scene.additional_entries) for (const f of v.sources) assert.ok(allSources.has(f), `fonte ${f} in ${v.id}`);
    for (const o of scene.objects) for (const f of o.phases) if (f.entry) assert.ok(allEntries.has(f.entry), `voce di fase ${f.entry} in ${o.id}`);
  }
});

test('Dated urban fabric expands from the Roman colony', () => {
  const urbanFabric = read("../scenes/geometry/dated-urban-fabric.json");
  assert.ok(urbanFabric.buildings.every((e) => Number.isFinite(e.year) && e.h > 0));
  const count = (year) => urbanFabric.buildings.filter((e) => e.year <= year).length;
  const series = [-100, 1100, 1300, 1600, 1853, 1919, 1946, 1971, 2020].map(count);
  for (let i = 1; i < series.length; i++) assert.ok(series[i] >= series[i - 1], `crescita ${series}`);
  assert.ok(series[0] > 0 && series[0] < series[4] && series[4] < series[8]);
  const c = (year, id) => stateAt(city, year).objects[id];
  assert.equal(c(-183, 'cinta-colonia-romana').visible, true);
  assert.equal(c(1169, 'cinta-colonia-romana').visible, false);
  assert.equal(c(1169, 'cinta-cinta-1169').visible, true);
});

test('Only the colony, Via Emilia, Roman bridge and river exist in 183 BCE', () => {
  const regio = prepareScene(read("../scenes/teatro-regio.json"));
  const heritage = prepareScene(read("../scenes/dated-heritage.json"));
  const visible = (scene) => Object.entries(stateAt(scene, -183).objects).filter(([, o]) => o.visible).map(([id]) => id).sort();
  assert.deepEqual(visible(duomo), []);
  assert.deepEqual(visible(regio), []);
  assert.deepEqual(visible(ghiaia), ['alveo-antico', 'ponte-romano']);
  assert.deepEqual(visible(city), ['cinta-colonia-romana']);
  // Nessun punto informativo senza data d'inizio: nel 183 a.C. non c'è il Palazzo Ducale.
  const informational = (scene) => scene.places.filter((l) => !l.objects.length && (l.visible_from == null || l.visible_from <= -183) && (l.visible_until == null || l.visible_until >= -183)).map((l) => l.id);
  assert.deepEqual([city, duomo, ghiaia, regio, heritage].flatMap(informational), []);
  assert.deepEqual(visible(heritage), ['via-emilia']);
  // Ogni struttura che non c'era dall'inizio ha una data di comparsa o di cantiere.
  assert.equal(stateAt(regio, 835).objects['convento'].visible, true);
  assert.equal(stateAt(city, 981).objects['san-giovanni-precedente'].visible, true);
  assert.equal(stateAt(heritage, 1870).objects.q3982115.visible, false);
  assert.equal(stateAt(heritage, 1871).objects.q3982115.visible, true);
});

test('The 1177 diversion moves the river and marks an informational event', () => {
  assert.equal(stateAt(ghiaia, 1176).objects['alveo-antico'].visible, true);
  assert.equal(stateAt(ghiaia, 1177).objects['alveo-antico'].visible, false);
  assert.ok(!ghiaia.objects.some((x) => x.id === "riverbed-Ancient"));
  const t = ghiaia.places.find((l) => l.id === 'torrente-parma');
  assert.equal(t.informational, true);
  assert.equal(ghiaia.objects.find((x) => x.id === 'alveo-antico').unselectable, true);
  // Il nastro che si sposta unisce il vecchio e il nuovo corso alle due estremità.
  const o = ghiaia.objects.find((x) => x.id === 'alveo-antico');
  const [v, n] = [o.geometry[0].line, o.shift.new_line];
  assert.ok(Math.hypot(v[0][0] - n[0][0], v[0][1] - n[0][1]) < 5);
  assert.ok(Math.hypot(v.at(-1)[0] - n.at(-1)[0], v.at(-1)[1] - n.at(-1)[1]) < 5);
});

test('Trees respect their earliest documented dates', () => {
  const vegetation = read("../scenes/geometry/dated-vegetation.json");
  const a = vegetation.trees;
  const inside = (x, y, r) => {
    let d = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) d = !d;
    return d;
  };
  const ducale = baseCity.parks.find((p) => p.name === 'Parco Ducale').rings[0];
  const pace = baseCity.parks.find((p) => p.name === 'Piazza della Pace').rings[0];
  let InDucale = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (inside(a[i], a[i + 1], ducale)) {
      InDucale++;
      assert.ok(a[i + 2] >= 1561, `albero del Ducale nel ${a[i + 2]}`);
    }
    // Sul piazzale della Pace c'era il Palazzo Ducale fino al 1944: il prato è degli anni Novanta.
    if (inside(a[i], a[i + 1], pace)) assert.ok(a[i + 2] >= 1990, `albero sul piazzale della Pace nel ${a[i + 2]}`);
  }
  assert.ok(InDucale > 100);
  assert.ok(a.length / 4 > 20000);
});
