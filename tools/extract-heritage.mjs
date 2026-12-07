// Build the dated heritage layer from modern OSM footprints, Wikidata dates and documented local research. Track the source behind each generated entry.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyHeights } from "./apply-heights.mjs";

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const destination = resolve(toolDirectory, "../scenes/dated-heritage.json");
const ORIGIN = { lat: 44.80345, lon: 10.33065 };
const BBOX = [44.785, 10.3, 44.82, 10.352];
const WINDOW = { from: -183, a: 2026 };
const cache = process.argv[2];

// Skip places already modelled with institutional sources in the detailed scenes.
const ALREADY_MODELLED = new Set(['Q610546', 'Q3672337', 'Q1287889', 'Q2883692', 'Q822085', 'Q1507811', 'Q3678371', 'Q1160800', 'Q3603222', 'Q2096472', 'Q3891285', 'Q3886652', 'Q21194420', 'Q3902212', 'Q3902483', 'Q21192701']);
// Exclude institutions and other non-building subjects whose dates could be mistaken for building dates.
const TYPES_EXCLUDED = /museo|biblioteca|universit|agenzia|accademia|collezione|liceo|azienda|archivio|autorit|ferrovia|linea ferroviaria|editore|organizzazione|ente|fondazione|scuola|istituto|ciclo di affreschi|reflecting pool|sacrari|gruppo di sculture/i;
const TYPES_EXCLUDED_OSM = new Set(['bench', 'water_tap', 'coworking_space', 'city', 'school', 'university', 'library', 'hospital', 'arts_centre']);

const kx = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const ky = 110540;
const project = (lon, lat) => [Math.round((lon - ORIGIN.lon) * kx * 2) / 2, Math.round((lat - ORIGIN.lat) * ky * 2) / 2];

async function overpass(query) {
  const server = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(server[i % server.length], { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'parma-nel-tempo-dev/0.1' }, body: 'data=' + encodeURIComponent(query) });
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((ok) => setTimeout(ok, 4000 * (i + 1)));
  }
  throw new Error('Overpass non disponibile');
}
async function sparql(query) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch('https://query.wikidata.org/sparql?' + new URLSearchParams({ query, format: 'json' }), { headers: { 'User-Agent': 'parma-nel-tempo-dev/0.1 (research prototype)', Accept: 'application/sparql-results+json' } });
    if (r.ok) return r.json();
    console.warn(`Wikidata: HTTP ${r.status}, attendo 65 s`);
    await new Promise((ok) => setTimeout(ok, 65000));
  }
  throw new Error('Wikidata non disponibile');
}
const readCache = (name) => (cache && existsSync(join(cache, name)) ? JSON.parse(readFileSync(join(cache, name), 'utf8')) : null);
const saveCache = (name, data) => cache && (mkdirSync(cache, { recursive: true }), writeFileSync(join(cache, name), JSON.stringify(data)));

// Fetch OSM elements with Wikidata tags and geometry.
const osm = readCache('osm.json') ?? (await overpass(`[out:json][timeout:120];(nwr["wikidata"](${BBOX}););out geom;`));
saveCache('osm.json', osm);
function rings(e) {
  if (e.type === 'node') return [];
  if (e.type === 'way') return e.geometry ? [e.geometry] : [];
  const axisSections = (e.members ?? []).filter((m) => m.type === 'way' && (m.role || 'outer') === 'outer' && m.geometry).map((m) => m.geometry);
  const out = [];
  const equal = (a, b) => a.lat === b.lat && a.lon === b.lon;
  while (axisSections.length) {
    let a = axisSections.shift();
    let changed = true;
    while (changed && !equal(a[0], a.at(-1))) {
      changed = false;
      for (let i = 0; i < axisSections.length; i++) {
        const t = axisSections[i];
        if (equal(a.at(-1), t[0])) a = a.concat(t.slice(1));
        else if (equal(a.at(-1), t.at(-1))) a = a.concat(t.slice(0, -1).reverse());
        else continue;
        axisSections.splice(i, 1);
        changed = true;
        break;
      }
    }
    out.push(a);
  }
  return out;
}
const byQid = new Map();
for (const e of osm.elements) {
  const t = e.tags ?? {};
  const q = (t.wikidata ?? '').split(';')[0].trim();
  if (!q.startsWith('Q') || ALREADY_MODELLED.has(q)) continue;
  if (TYPES_EXCLUDED_OSM.has(t.amenity) || TYPES_EXCLUDED_OSM.has(t.place) || t.boundary || t.waterway || t.landuse || (t.railway && !t.building) || (t.highway && t.bridge !== 'yes' && t.area !== 'yes' && t.highway !== 'pedestrian')) continue;
  const list = byQid.get(q) ?? [];
  list.push(e);
  byQid.set(q, list);
}

// Read dates and entity types from Wikidata.
const qids = [...byQid.keys()];
const wd = readCache('wd.json') ?? (await sparql(`SELECT ?item ?itemLabel ?inizio ?inizioPrec ?fine ?finePrec ?apertura ?tipoLabel ?architettoLabel WHERE {
 VALUES ?item { ${qids.map((q) => 'wd:' + q).join(' ')} }
 OPTIONAL { ?item p:P571/psv:P571 [wikibase:timeValue ?inizio; wikibase:timePrecision ?inizioPrec] }
 OPTIONAL { ?item p:P576/psv:P576 [wikibase:timeValue ?fine; wikibase:timePrecision ?finePrec] }
 OPTIONAL { ?item wdt:P1619 ?apertura }
 OPTIONAL { ?item wdt:P31 ?tipo }
 OPTIONAL { ?item wdt:P84 ?architetto }
 SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". } }`));
saveCache('wd.json', wd);
const lost = readCache('wd-perduti.json') ?? (await new Promise((ok) => setTimeout(ok, 65000)).then(() => sparql(`SELECT DISTINCT ?item ?itemLabel ?coord ?inizio ?inizioPrec ?fine ?finePrec ?tipoLabel WHERE {
  ?item wdt:P131 wd:Q2683 ; wdt:P625 ?coord .
  { ?item wdt:P576 [] } UNION { ?item wdt:P31 wd:Q82117 } UNION { ?item wdt:P31 wd:Q12280 }
  OPTIONAL { ?item p:P571/psv:P571 [wikibase:timeValue ?inizio; wikibase:timePrecision ?inizioPrec] }
  OPTIONAL { ?item p:P576/psv:P576 [wikibase:timeValue ?fine; wikibase:timePrecision ?finePrec] }
  OPTIONAL { ?item wdt:P31 ?tipo }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". } }`)));
saveCache('wd-perduti.json', lost);

function collect(response) {
  const m = new Map();
  for (const b of response.results.bindings) {
    const q = b.item.value.split('/').pop();
    const x = m.get(q) ?? { q, name: b.itemLabel?.value, starts: [], ends: [], openings: [], types: new Set(), architects: new Set(), coord: b.coord?.value };
    const data = (v, p) => ({ year: Number.parseInt(v.slice(0, v.indexOf('-', 1)), 10), precision: Number(p) });
    if (b.start && !x.starts.some((d) => d.year === data(b.start.value, b.startPrior.value).year)) x.starts.push(data(b.start.value, b.startPrior.value));
    if (b.end && !x.ends.some((d) => d.year === data(b.end.value, b.previousEnd.value).year)) x.ends.push(data(b.end.value, b.previousEnd.value));
    if (b.opening) x.openings.push(Number.parseInt(b.opening.value.slice(0, 4), 10));
    if (b.typeLabel) x.types.add(b.typeLabel.value);
    if (b.architectLabel) x.architects.add(b.architectLabel.value);
    m.set(q, x);
  }
  return m;
}
const data = collect(wd);
const missingData = collect(lost);

// Apply researched corrections and additional structures.
const research = JSON.parse(readFileSync(resolve(toolDirectory, "../scenes/research/dated-structures.json"), 'utf8'));
// The ring avenues follow the historical walls recorded in ICCD12308794.
const AVENUES = /^Viale (Vittorio Bottego|Mentana|Antonio Fratti|Partigiani d'Italia|San Michele|Giovanni Berenini|Caprera|della Vittoria|dei Mille|Paolo Toschi|Piacenza|Arturo Toscanini|Gorizia|Tanara|Fratti|Bottego|Vittoria|Toschi|Toscanini|Berenini|Pasini)/;
const idResearch = research.additions.flatMap((a) => [...(a.geometry.osm ?? []), ...(a.geometry.parallel_to ? [a.geometry.parallel_to] : [])]);
const namesResearch = research.additions.filter((a) => a.geometry.names).map((a) => a.geometry.names);
const osmResearch =
  readCache('osm-ricerca.json') ??
  (await overpass(`[out:json][timeout:120];
(
  ${idResearch.filter((i) => i.startsWith('way/')).length ? `way(id:${idResearch.filter((i) => i.startsWith('way/')).map((i) => i.slice(4)).join(',')});` : ''}
  ${namesResearch.map((r) => `way["highway"]["name"~${JSON.stringify(r)}](${BBOX});`).join('\n  ')}
  way["highway"]["name"~${JSON.stringify(AVENUES.source)}](${BBOX});
);
out geom;`));
saveCache('osm-ricerca.json', osmResearch);
const sourcesResearch = new Map(research.sources.map((f) => [f.id, f]));

// Convert source records into scene objects.
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
function formatDate({ year, precision }) {
  if (precision <= 7) return `${ROMAN[Math.ceil(year / 100)] ?? year} secolo`;
  if (precision === 8) return `anni ${Math.floor(year / 10) * 10}`;
  return String(year);
}
/** Use the beginning of a century or decade as the conventional navigation year. */
const yearNavigation = ({ year, precision }) => (precision <= 7 ? (Math.ceil(year / 100) - 1) * 100 + 1 : precision === 8 ? Math.floor(year / 10) * 10 : year);
const precisionScene = ({ precision }) => (precision <= 8 ? "conventional" : "estimated");

function category(types, tag) {
  const t = [...types].join(' ').toLowerCase() + ' ' + Object.values(tag).join(' ').toLowerCase();
  if (/ponte|bridge/.test(t)) return { cat: 'ponte', h: [2.2, 3.6], color: '#d6c7a9' };
  if (/porta|barriera|gate|arco/.test(t)) return { cat: "port", h: [0, 10], color: '#d9b48f' };
  if (/torre|torrione|tower/.test(t)) return { cat: "tower", h: [0, 20], color: '#d6bc98' };
  if (/basilica|cattedrale/.test(t)) return { cat: "church", h: [0, 24], color: '#ead8b6' };
  if (/chiesa|oratorio|church|chapel/.test(t)) return { cat: "church", h: [0, 17], color: '#ead8b6' };
  if (/monastero|convento|abbazia|seminario/.test(t)) return { cat: 'monastero', h: [0, 13], color: '#e4d3b4' };
  if (/teatro|auditorium|theatre/.test(t)) return { cat: 'teatro', h: [0, 18], color: '#e9cfa9' };
  if (/stadio|stadium|impianto/.test(t)) return { cat: 'impianto', h: [0, 12], color: '#cfd3c6' };
  if (/cimitero/.test(t)) return { cat: 'cimitero', h: [0, 4], color: '#d5d2c2' };
  if (/monumento|fontana|statua|tempietto|memorial|monument/.test(t)) return { cat: 'monumento', h: [0, 6], color: '#e2d6c0' };
  if (/stazione/.test(t)) return { cat: 'stazione', h: [0, 12], color: '#d8c9b0' };
  if (/strada|piazza|viale/.test(t)) return { cat: 'spazio', h: [0.2, 0.5], color: '#e3d9c4' };
  return { cat: "palace", h: [0, 14], color: "#ecdcc0" };
}

const places = [];
const objects = [];
const entriesOut = [];
const sources = [];
const events = [];
const discarded = [];
function add(q, info, geometry, center, lost) {
  if ([...info.types].some((t) => TYPES_EXCLUDED.test(t)) && ![...info.types].some((t) => /chiesa|palazzo|edificio|porta|ponte|teatro|oratorio|monastero/i.test(t))) {
    discarded.push(`${q} ${info.name}: istituzione (${[...info.types].join(', ')})`);
    return;
  }
  const starts = [...info.starts].sort((a, b) => a.year - b.year);
  if (!starts.length && info.openings.length) starts.push({ year: Math.min(...info.openings), precision: 9, opening: true });
  const end = [...info.ends].sort((a, b) => a.year - b.year)[0];
  if (!starts.length && !end) {
    discarded.push(`${q} ${info.name}: nessuna data`);
    return;
  }
  const correction = research.corrections[q];
  const { cat, h, color } = correction?.category ? { ...category(info.types, geometry.tag ?? {}), cat: correction.category } : category(info.types, geometry.tag ?? {});
  const id = q.toLowerCase();
  const phases = [];
  const before = starts[0];
  const alwaysPresent = !before || yearNavigation(before) <= WINDOW.from;
  if (before && !alwaysPresent) phases.push({ type: "appearance", year: yearNavigation(before), precision: precisionScene(before), entry: `${id}-inizio` });
  if (end) phases.push({ type: "demolition", year: yearNavigation(end), precision: precisionScene(end), entry: `${id}-fine` });
  const sourceId = `W-${q}`;
  sources.push({ id: sourceId, type: 'Wikidata', represented_period: starts.map(formatDate).join('; ') || '—', title: `${info.name} (${q}), Wikidata`, area: 'Parma', content: `Elemento Wikidata: ${[...info.types].join(', ')}${info.architects.size ? `; architetto: ${[...info.architects].join(', ')}` : ''}.`, access_and_reuse: 'CC0. Dati collaborativi: date e tipologie da verificare sulle fonti citate nell’elemento.', url: `https://www.wikidata.org/wiki/${q}` });
  const entryIds = [];
  starts.forEach((d, i) => {
    const vid = i === 0 ? `${id}-inizio` : `${id}-inizio-${i}`;
    entryIds.push(vid);
    entriesOut.push({ id: vid, place_id: id, category: "history", type: i === 0 ? (d.opening ? "opening" : "constructionPeriod") : 'ricostruzione', time: { label: formatDate(d), precision: d.precision >= 9 ? "year" : "period", year_from: d.precision >= 9 ? d.year : null, end_year: d.precision >= 9 ? d.year : null }, subject: info.name, evidence_or_hypothesis: i === 0 ? (d.opening ? 'Data di apertura registrata in Wikidata.' : 'Data di fondazione o costruzione registrata in Wikidata.') : 'Ulteriore data di costruzione o rifacimento registrata in Wikidata.', described_precision: d.precision >= 9 ? 'Anno da Wikidata' : d.precision === 8 ? 'Decennio da Wikidata' : 'Secolo da Wikidata', reference: `Wikidata ${q}, ${d.opening ? 'P1619' : 'P571'}`, sources: [sourceId], url_main: `https://www.wikidata.org/wiki/${q}`, origin: { sheet: 'Wikidata', row: null }, validate: 'Dato collaborativo Wikidata: da verificare in redazione.' });
    if (i > 0 && d.precision >= 9 && d.year >= WINDOW.from) events.push({ id: `${id}-ev-${i}`, year: d.year, place_id: id, entry: vid, title: `${info.name}: rifacimento`, state: `Rifacimento registrato nel ${d.year}` });
  });
  if (end) {
    entryIds.push(`${id}-fine`);
    entriesOut.push({ id: `${id}-fine`, place_id: id, category: "history", type: "demolition", time: { label: formatDate(end), precision: end.precision >= 9 ? "year" : "period", year_from: end.precision >= 9 ? end.year : null, end_year: end.precision >= 9 ? end.year : null }, subject: info.name, evidence_or_hypothesis: 'Fine dell’esistenza (demolizione, distruzione o soppressione) registrata in Wikidata.', described_precision: end.precision >= 9 ? 'Anno da Wikidata' : 'Periodo da Wikidata', reference: `Wikidata ${q}, P576`, sources: [sourceId], url_main: `https://www.wikidata.org/wiki/${q}`, origin: { sheet: 'Wikidata', row: null }, validate: 'Dato collaborativo Wikidata: da verificare in redazione.' });
  }
  // Prefer institutional or academic research when it corrects a Wikidata date.
  if (correction) {
    const newEntries = (correction.date ?? []).concat(correction.additional_dates ?? []).map((d, i) => vocaResearch(`${id}-ric-${i}`, id, correction.name ?? info.name, d));
    entriesOut.push(...newEntries);
    entryIds.unshift(...newEntries.map((v) => v.id));
    if (correction.phases) {
      phases.length = 0;
      phases.push(...correction.phases.map((f) => ({ ...f, entry: entryOfPhase(f, newEntries) ?? entryIds[0] })));
    }
    for (const d of correction.date ?? []) if (d.year != null && d.year >= WINDOW.from) events.push({ id: `${id}-ev-ric-${d.year}`, year: d.year, place_id: id, entry: newEntries[0].id, title: `${correction.name ?? info.name}: ${d.text.replace(/\.$/, '').toLowerCase()}`, state: d.text });
  }
  const withVolume = geometry.primitives.length > 0;
  places.push({
    id,
    name: info.name.charAt(0).toUpperCase() + info.name.slice(1),
    period: [starts[0] && formatDate(starts[0]), end && `gone ${formatDate(end)}`].filter(Boolean).join(' · '),
    existing: !end,
    category: cat,
    description: `${[...info.types].join(', ')}${info.architects.size ? `, architetto ${[...info.architects].join(', ')}` : ''}. Le date vengono da Wikidata e vanno verificate; ${withVolume ? 'il volume è la sagoma attuale (OSM) estrusa a una quota indicativa' : lost ? 'non esiste più: la posizione è un punto indicativo da Wikidata' : 'la posizione è un punto indicativo'}.`,
    point_label: [center[0], h[1] + 6, center[1]],
    entries: entryIds,
    objects: [id],
    wikidata: q,
  });
  objects.push({
    id,
    place_id: id,
    name: info.name,
    mode: phases.some((f) => f.type === "construction") ? "growth" : "presence",
    initial_value: alwaysPresent && !correction?.phases ? 1 : 0,
    construction: phases.some((f) => f.type === "construction") ? { era_by_phase: true, crane: false, workers: 4, note: 'Ponteggi e operai illustrano un cantiere della propria epoca: non sono documentati per questa struttura.' } : undefined,
    color,
    rendering: { shape: withVolume ? "schematic" : "hypothetical", position: withVolume ? "current_outline" : "hypothetical", height: "estimated", note: withVolume ? `Sagoma attuale (OSM) estrusa a ${h[1]} m, quota indicativa per tipologia (${cat}).` : 'Segnaposto in coordinate Wikidata: forma e dimensioni non documentate.' },
    phases,
    labels: { not_yet_present: before ? `Non ancora costruito (${formatDate(before)})` : 'Non ancora costruito', present: before ? `Presente (${formatDate(before)})` : "Present", gone: end ? `Scomparso (${formatDate(end)})` : "Gone" },
    ...(withVolume && FACADES[cat] ? { facade: FACADES[cat] } : {}),
    geometry: withVolume ? [...geometry.primitives, ...(correction?.dome ? [{ shape: "dome", center: "centroid", ...correction.dome }] : [])] : [{ shape: "column", center, radius: 3, h: [0, 5] }],
  });
}

// Select the facade shader by building type.
const FACADES = {
  church: { type: "church", brick: true },
  monastero: { type: "church", brick: true },
  palace: { type: "palace", shutters: true },
  theater: { type: "palace" },
  tower: { type: "wall", brick: true },
  port: { type: "wall", brick: true },
  walls: { type: "wall", brick: true, roof: "plane" },
};

for (const [q, elements] of byQid) {
  const info = data.get(q);
  if (!info) continue;
  const primitives = [];
  let tag = {};
  let sum = [0, 0, 0];
  for (const e of elements) {
    tag = { ...tag, ...e.tags };
    const bridgeLine = e.type === 'way' && e.tags?.bridge === 'yes' && e.tags?.highway;
    if (bridgeLine) {
      const line = e.geometry.map((p) => project(p.lon, p.lat));
      primitives.push({ shape: "ribbon", line, width: 12, h: [2.2, 3.6] });
      for (const [x, y] of line) sum = [sum[0] + x, sum[1] + y, sum[2] + 1];
      continue;
    }
    for (const a of rings(e)) {
      if (a.length < 4) continue;
      const points = a.map((p) => project(p.lon, p.lat));
      const { h } = category(info.types, e.tags ?? {});
      primitives.push({ shape: "polygon", points, h });
      for (const [x, y] of points) sum = [sum[0] + x, sum[1] + y, sum[2] + 1];
    }
    if (e.type === 'node') {
      const [x, y] = project(e.lon, e.lat);
      sum = [sum[0] + x, sum[1] + y, sum[2] + 1];
    }
  }
  const center = sum[2] ? [Math.round(sum[0] / sum[2]), Math.round(sum[1] / sum[2])] : [0, 0];
  add(q, info, { primitives, tag }, center, false);
}
for (const [q, info] of missingData) {
  if (byQid.has(q) || ALREADY_MODELLED.has(q) || !info.coord) continue;
  const [lon, lat] = info.coord.replace(/Point\(|\)/g, '').split(' ').map(Number);
  if (lat < BBOX[0] || lat > BBOX[2] || lon < BBOX[1] || lon > BBOX[3]) continue;
  add(q, info, { primitives: [], tag: {} }, project(lon, lat), true);
}

// Add structures from local research.
/** Choose the entry whose dates contain the phase year, then use the nearest entry as a fallback. */
function entryOfPhase(f, entries) {
  const year = f.year ?? f.from;
  const withYears = entries.filter((v) => v.time.year_from != null);
  const inside = withYears.find((v) => year >= v.time.year_from - 1 && year <= (v.time.end_year ?? v.time.year_from) + 1);
  if (inside) return inside.id;
  const nearby = withYears.sort((a, b) => Math.abs(a.time.year_from - year) - Math.abs(b.time.year_from - year))[0];
  return (nearby ?? entries[0])?.id;
}
function vocaResearch(vid, place, subject, d) {
  const sourcesId = d.sources.map((f) => `R-${f}`);
  const worst = d.sources.map((f) => sourcesResearch.get(f)?.reliability ?? 'W').sort().at(-1);
  return { id: vid, place_id: place, category: "history", type: "research", time: { label: d.label, precision: d.year == null ? "period" : d.end_year ? "interval" : "year", year_from: d.year ?? null, end_year: d.end_year ?? d.year ?? null }, subject, evidence_or_hypothesis: d.text, described_precision: { A: 'Fonte istituzionale o accademica', B: 'Fonte secondaria', W: 'Wikipedia, da verificare' }[worst], reference: d.sources.map((f) => sourcesResearch.get(f)?.title ?? f).join('; '), sources: sourcesId, url_main: sourcesResearch.get(d.sources[0])?.url ?? null, origin: { sheet: 'ricerca di sviluppo 11/11/2026', row: null }, validate: 'Raccolta l’11/11/2026; da verificare in redazione.' };
}
for (const f of research.sources) sources.push({ id: `R-${f.id}`, type: f.type, represented_period: '—', title: f.title, area: 'Parma', content: f.content, access_and_reuse: `Attendibilità ${f.reliability}${f.reliability === 'W' ? ' (Wikipedia, CC BY-SA: da usare come riscontro)' : ''}.`, url: f.url });
const roadsById = new Map(osmResearch.elements.filter((e) => e.type === 'way').map((e) => [`way/${e.id}`, e]));
const lineOf = (e) => e.geometry.map((p) => project(p.lon, p.lat));
const STYLES = {
  ponte: { h: [2.2, 3.6], color: '#cdbb98' },
  road: { h: [0.14, 0.34], color: '#d4c6ad' },
  walls: { h: [0, 9], color: '#c48a6a' },
  port: { h: [0, 11], color: '#d0a07c' },
  tower: { h: [0, 110], color: '#d6b48e' },
  palace: { h: [0, 14], color: "#ecdcc0" },
  theater: { h: [0, 16], color: '#e9cfa9' },
};
// Join present-day street segments into one historical route.
const roadsUrbanFabric = JSON.parse(readFileSync(resolve(toolDirectory, "../scenes/geometry/urban-fabric-osm.json"), 'utf8')).roads;
function path({ names, from, a, limit = [-Infinity, Infinity], anchor = 45 }) {
  const re = new RegExp(names);
  const direction = [a[0] - from[0], a[1] - from[1]];
  const next = (p) => p[0] * direction[0] + p[1] * direction[1];
  const pieces = roadsUrbanFabric
    .filter((s) => re.test(s.n ?? ''))
    .map((s) => {
      const pts = [];
      for (let i = 0; i < s.a.length; i += 2) pts.push([s.a[i], s.a[i + 1]]);
      return pts;
    })
    .filter((pts) => pts.some(([x]) => x >= limit[0] && x <= limit[1]));
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  let end = from;
  const line = [];
  const used = new Set();
  for (;;) {
    let best = null;
    pieces.forEach((pts, i) => {
      if (used.has(i)) return;
      for (const rov of [false, true]) {
        const q = rov ? [...pts].reverse() : pts;
        const d = dist(q[0], end);
        // Follow segments toward the destination, excluding side branches and parallel carriageways.
        if (next(q.at(-1)) <= next(end) + 1) continue;
        if ((line.length ? d < anchor : true) && (!best || d < best.d)) best = { d, q, i };
      }
    });
    if (!best) break;
    used.add(best.i);
    for (const q of best.q) if (!line.length || dist(q, line.at(-1)) > 1) line.push(q);
    end = line.at(-1);
  }
  return line.filter(([x]) => x >= limit[0] && x <= limit[1]);
}

for (const a of research.additions) {
  const styles = STYLES[a.category] ?? STYLES.palace;
  const g = a.geometry;
  const primitives = [];
  const ribbon = (line) => primitives.push({ shape: "ribbon", line, width: g.width ?? 12, h: styles.h });
  for (const id of g.osm ?? []) {
    const e = roadsById.get(id);
    if (!e) continue;
    const line = lineOf(e);
    const closed = line.length > 3 && line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1] && !e.tags?.highway;
    if (closed) primitives.push({ shape: "polygon", points: line, h: styles.h });
    else ribbon(line);
  }
  if (g.path) ribbon(path(g.path));
  if (g.names) for (const e of osmResearch.elements) if (e.type === 'way' && new RegExp(g.names).test(e.tags?.name ?? '')) ribbon(lineOf(e));
  if (g.avenues) for (const e of osmResearch.elements) if (e.type === 'way' && AVENUES.test(e.tags?.name ?? '') && ['primary', 'secondary', 'tertiary', 'trunk', 'residential', 'unclassified'].includes(e.tags?.highway)) ribbon(lineOf(e));
  if (g.parallel_to && roadsById.get(g.parallel_to)) ribbon(lineOf(roadsById.get(g.parallel_to)).map(([x, y]) => [x + g.shift[0], y + g.shift[1]]));
  let center = null;
  if (g.point) {
    center = project(g.point[1], g.point[0]);
    if (!a.only_point && g.dimensions) {
      const [dx, dy, hz] = g.dimensions;
      primitives.push({ shape: "cuboid", u: [center[0] - dx / 2, center[0] + dx / 2], v: [center[1] - dy / 2, center[1] + dy / 2], h: [0, hz] });
    }
  }
  if (!center) {
    const all = primitives.flatMap((p) => p.line ?? p.points ?? []);
    if (!all.length) {
      discarded.push(`${a.id}: geometria non trovata`);
      continue;
    }
    // Place road and wall labels on their paths.
    center = a.point_label ?? (a.category === "road" || a.category === 'mura' ? all[Math.floor(all.length / 2)] : all.reduce((s, q) => [s[0] + q[0] / all.length, s[1] + q[1] / all.length], [0, 0]).map(Math.round));
  }
  const entriesA = a.date.map((d, i) => vocaResearch(`${a.id}-${i}`, a.id, a.name, d));
  entriesOut.push(...entriesA);
  for (const d of a.date) if (d.year != null && d.year >= WINDOW.from && d.year <= WINDOW.a) events.push({ id: `${a.id}-ev-${d.year}`, year: d.year, place_id: a.id, entry: entriesA[0].id, title: `${a.name}: ${d.text.split('.')[0].toLowerCase()}`, state: d.text });
  const withConstruction = a.phases.some((f) => f.type === "construction");
  const mode = a.category === 'mura' || withConstruction ? "growth" : a.phases.some((f) => f.type === "fade") ? "opacity" : "presence";
  places.push({
    id: a.id,
    name: a.name,
    period: a.date.map((d) => d.label).join(' · '),
    existing: !a.gone,
    category: a.category,
    description: `${a.date.map((d) => `${d.label}: ${d.text}`).join(' ')}${a.hypothetical_position ? ' La posizione in scena è indicativa.' : ''}`,
    point_label: [center[0], styles.h[1] + 8, center[1]],
    entries: entriesA.map((v) => v.id),
    objects: primitives.length ? [a.id] : [],
    scale: a.scale ?? (a.category === 'ponte' || a.category === 'mura' || a.category === "tower" ? "mixed" : "nearby"),
    ...(a.visible_until ? { visible_until: a.visible_until } : {}),
    ...(a.visible_from != null ? { visible_from: a.visible_from } : {}),
  });
  if (!primitives.length) continue;
  objects.push({
    id: a.id,
    place_id: a.id,
    name: a.name,
    mode,
    initial_value: a.initial_value ?? 0,
    color: a.color ?? styles.color,
    rendering: { shape: a.hypothetical_position ? "hypothetical" : "schematic", position: a.hypothetical_position ? "hypothetical" : "current_outline", height: "estimated", note: a.rendering_note ?? (a.category === 'mura' ? 'Tracciato indicativo lungo i viali che sostituirono le mura (fonte ICCD): spessore e altezza sono schematici; i bastioni veri sono visibili nella carta del 1828.' : a.category === "road" ? 'Sede stradale attuale (OSM) resa come nastro: la larghezza è indicativa.' : a.category === 'ponte' ? 'Impalcato del ponte attuale (OSM) a quota indicativa.' : 'Volume schematico a dimensioni indicative.') },
    phases: a.phases.map((f) => ({ ...f, entry: entryOfPhase(f, entriesA) })),
    labels: { not_yet_present: 'Non ancora costruito', present: a.name, gone: a.category === 'mura' ? 'Mura abbattute' : "Gone", under_demolition: 'In demolizione' },
    ...(FACADES[a.category] && primitives.some((p) => p.shape === "polygon") ? { facade: FACADES[a.category] } : {}),
    ...(withConstruction ? { construction: { era_by_phase: true, crane: false, workers: 4, note: 'Ponteggi e operai illustrano un cantiere della propria epoca: non sono documentati per questa struttura.' } } : { construction: false }),
    geometry: primitives,
  });
}

writeFileSync(
  destination,
  JSON.stringify(
    {
      version: 1,
      id: 'patrimonio',
      title: 'Patrimonio datato',
      subtitle: 'Edifici, ponti, strade e mura con date da Wikidata e dalla ricerca',
      layer: true,
      description: "Strato generato da strumenti/estrai-patrimonio.mjs: sagome OpenStreetMap (ODbL) collegate a Wikidata (CC0). Le date sono dati collaborativi da verificare.",
      extraction_date: new Date().toISOString().slice(0, 10),
      reference: { system: 'Coordinate della città (x est, y nord), metri', origin_wgs84: ORIGIN, rotation_degrees: 0, position_city: [0, 0] },
      window: WINDOW,
      axis: [{ from: WINDOW.from, a: WINDOW.a, weight: 1, label: "Finestra" }],
      cameras: { oblique: { position: [80, 1450, 1900], target: [-280, 0, 380] } },
      excluded_base: [...byQid.values()].flat().map((e) => `${e.type}/${e.id}`),
      scene_sources: sources,
      additional_entries: entriesOut,
      places,
      events,
      objects,
      discarded,
    },
    null,
    1,
  ),
);
console.log(`Luoghi ${places.length}, eventi ${events.length}, scartati ${discarded.length}`);

// Apply regional survey heights when the extraction is available.
const fileHeights = resolve(toolDirectory, "../scenes/research/dbtr-heights.json");
if (existsSync(fileHeights)) {
  const written = JSON.parse(readFileSync(destination, 'utf8'));
  const n = applyHeights(written, JSON.parse(readFileSync(fileHeights, 'utf8')));
  writeFileSync(destination, JSON.stringify(written, null, 1) + '\n');
  console.log(`Altezze DBTR applicate a ${n} edifici`);
}
