// Build the Parma source catalogue and audit relationships between scene phases, dates, entries and sources. Run node tools/verify-sources.mjs and add --link to check external references.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const root = resolve(toolDirectory, '..');
const read = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const withLink = process.argv.includes('--link');

const SCENES = ["scenes/parma-city.json", "scenes/piazza-duomo.json", "scenes/piazza-ghiaia.json", "scenes/teatro-regio.json", "scenes/dated-heritage.json"];
const cityPackage = read("data/sources.json");
const entriesCityPackage = read("data/piazza-duomo.json").entries;
const research = read("scenes/research/dated-structures.json");
const walls = read("scenes/research/historical-walls.json");

// Classify sources by their domain and description.
function domain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
function category(f) {
  const d = domain(f.url ?? '');
  const t = `${f.type ?? ''} ${f.title ?? ''}`.toLowerCase();
  if (/wikidata\.org/.test(d)) return 'Wikidata';
  if (/wikipedia\.org/.test(d) || /wikipedia/.test(t)) return 'Enciclopedia collaborativa';
  if (/openstreetmap|openhistoricalmap|overpass/.test(d + t)) return 'Dato geografico collaborativo';
  if (/istat|geoportale|servizigis|regione\.emilia-romagna\.it\/(wms|wfs)|uso del suolo|wms|wfs/.test(d + t)) return 'Dato geografico istituzionale';
  if (/catalogo|sigec|beniculturali|cultura\.gov|bbcc\.regione|patrimonioculturale|iccd/.test(d + t)) return 'Catalogo del patrimonio';
  if (/carta|mappa|cartograf|foto aeree|volo/.test(t)) return 'Cartografia storica';
  if (/tesi|thesis|unipr|polimi|polito|unipd|universit|air\.|paideia|accadem|treccani/.test(d + t)) return 'Pubblicazione accademica o enciclopedica';
  if (/comune\.parma|teatroregioparma|piazzaduomoparma|diocesi|cattedrale|museo|pilotta|fondazione/.test(d + t)) return 'Ente o istituzione del luogo';
  return 'Divulgazione e fonti secondarie';
}
function reliability(f, cat) {
  if (f.reliability) return f.reliability;
  if (cat === 'Wikidata' || cat === 'Enciclopedia collaborativa' || cat === 'Dato geografico collaborativo') return 'W';
  if (/Catalogo|istituzionale|accademica|Cartografia|Ente/.test(cat)) return 'A';
  return 'B';
}

// Collect sources from the original dataset and scene research.
const sources = new Map(); // id → fonte normalizzata
const add = (f, file) => {
  const id = f.id;
  const existing = sources.get(id);
  if (existing) {
    if (!existing.file.includes(file)) existing.file.push(file);
    return;
  }
  const cat = category(f);
  sources.set(id, {
    id,
    title: f.title ?? id,
    category: cat,
    reliability: reliability(f, cat),
    url: f.url ?? null,
    domain: domain(f.url ?? ''),
    period: f.represented_period ?? null,
    content: f.content ?? null,
    reuse: f.access_and_reuse ?? null,
    file: [file],
    entries: [],
    places: new Set(),
  });
};
for (const f of cityPackage.sources) add(f, "data/sources.json");
for (const p of SCENES) for (const f of read(p).scene_sources ?? []) add(f, p);
// Research sources use the R- prefix in the heritage layer.
for (const f of research.sources) add({ ...f, id: `R-${f.id}` }, "scenes/research/dated-structures.json");
// Overlay updated URLs and verification notes onto the original source records.
const corrections = read("scenes/research/source-corrections.json").sources;
for (const [id, c] of Object.entries(corrections)) {
  const f = sources.get(id);
  if (!f) continue;
  if (c.url) Object.assign(f, { url_original: f.url, url: c.url, domain: domain(c.url) });
  if (c.reliability) f.reliability = c.reliability;
  f.review_note = c.note;
}

// Collect dated evidence entries.
const entries = new Map();
const addEntry = (v, file) => entries.set(v.id, { ...v, file });
for (const v of entriesCityPackage) addEntry(v, "data/piazza-duomo.json");
for (const p of SCENES) for (const v of read(p).additional_entries ?? []) addEntry(v, p);

const problems = { missingSources: [], missingEntries: [], inconsistentPhases: [], collaborativeOnly: [], withoutValidate: [], duplicates: [], orphans: [] };

// Resolve each source reference and record where it is used.
for (const v of entries.values()) {
  for (const id of v.sources ?? []) {
    const f = sources.get(id);
    if (!f) problems.missingSources.push({ entry: v.id, source: id, file: v.file });
    else {
      f.entries.push(v.id);
      if (v.place_id) f.places.add(`${v.file.replace(/^.*\//, '').replace('.json', '')}/${v.place_id}`);
    }
  }
}

// Compare the dates of scene phases with their supporting entries.
const yearEntry = (v) => [v?.time?.year_from ?? null, v?.time?.end_year ?? v?.time?.year_from ?? null];
const countPrecision = { documented: 0, estimated: 0, conventional: 0, other: 0 };
for (const p of SCENES) {
  const scene = read(p);
  for (const o of scene.objects) {
    for (const f of o.phases ?? []) {
      countPrecision[f.precision in countPrecision ? f.precision : "other"]++;
      if (!f.entry) continue;
      const v = entries.get(f.entry);
      if (!v) {
        problems.missingEntries.push({ file: p, object: o.id, entry: f.entry });
        continue;
      }
      if (f.precision !== "documented") continue;
      const [from, a] = yearEntry(v);
      const fFrom = f.from ?? f.year;
      const fA = f.a ?? f.year;
      const ok = from == null || (fFrom >= from - 1 && fFrom <= (a ?? from) + 1) || (fA >= from - 1 && fA <= (a ?? from) + 1);
      if (!ok) problems.inconsistentPhases.push({ file: p, object: o.id, phase: `${f.type} ${fFrom}${fA !== fFrom ? `–${fA}` : ''}`, entry: v.id, entryYears: `${from ?? '?'}–${a ?? '?'}` });
    }
  }
  // Identify places supported only by collaborative sources.
  for (const l of scene.places) {
    const ids = l.entries.flatMap((id) => entries.get(id)?.sources ?? []);
    if (!ids.length) continue;
    const levels = ids.map((id) => sources.get(id)?.reliability ?? 'W');
    if (levels.every((x) => x === 'W')) {
      const marked = l.entries.every((id) => entries.get(id)?.validate);
      problems.collaborativeOnly.push({ file: p, place: l.id, name: l.name, marked });
      if (!marked) problems.withoutValidate.push({ file: p, place: l.id });
    }
  }
}

// Count references outside entries, including population, walls and event notes.
const usesData = new Map();
function walk(x, file) {
  if (Array.isArray(x)) return x.forEach((y) => walk(y, file));
  if (!x || typeof x !== 'object') return;
  for (const [k, v] of Object.entries(x)) {
    if (k === "source" && typeof v === 'string') usesData.set(v, [...(usesData.get(v) ?? []), file]);
    else if (k === "sources" && Array.isArray(v) && v.every((y) => typeof y === 'string')) for (const id of v) usesData.set(id, [...(usesData.get(id) ?? []), file]);
    else walk(v, file);
  }
}
for (const p of SCENES) walk({ ...read(p), additional_entries: [], scene_sources: [] }, p);
walk(walls, "scenes/research/historical-walls.json");
for (const [id, file] of usesData) {
  const fo = sources.get(id) ?? sources.get(`R-${id}`);
  if (fo) fo.usesData = [...new Set(file)];
}

// Report duplicate URLs and unused sources.
const byUrl = new Map();
for (const f of sources.values()) {
  if (!f.url) continue;
  const k = f.url.replace(/\/$/, '').replace(/^http:/, 'https:');
  byUrl.set(k, [...(byUrl.get(k) ?? []), f.id]);
}
for (const [url, ids] of byUrl) if (ids.length > 1) problems.duplicates.push({ url, ids });
// Geometry sources also support the map and terrain layers.
const GEOMETRY = /^(OSM|RER-|R-18|R-19|ISTAT|OHM|T-)/;
for (const f of sources.values()) if (!f.entries.length && !f.usesData?.length && !GEOMETRY.test(f.id) && !/^F0/.test(f.id)) problems.orphans.push(f.id);

// Check external links when requested.
async function check(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const r = await fetch(url, { method: method, redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'parma-nel-tempo-dev/0.1' } });
      if (r.ok || method === 'GET') return r.status;
    } catch (e) {
      if (method === 'GET') return `errore: ${e.cause?.code ?? e.name}`;
    }
  }
  return "failure";
}
if (withLink) {
  const list = [...sources.values()].filter((f) => f.url && !/wikidata\.org/.test(f.domain));
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async (f) => (f.link = await check(f.url))));
  }
}

// Build the catalogue, grouping records for the same URL.
const orderAtt = { A: 0, B: 1, W: 2 };
const absorbed = new Set();
for (const { ids } of problems.duplicates) {
  const group = ids.map((id) => sources.get(id)).sort((a, b) => orderAtt[a.reliability] - orderAtt[b.reliability] || b.entries.length - a.entries.length);
  const [first, ...others] = group;
  first.aliases = others.map((x) => x.id);
  for (const x of others) {
    absorbed.add(x.id);
    first.entries.push(...x.entries);
    for (const l of x.places) first.places.add(l);
    first.file = [...new Set([...first.file, ...x.file])];
    first.usesData = [...new Set([...(first.usesData ?? []), ...(x.usesData ?? [])])];
  }
}
// Keep seed sources that provide context before the detailed scenes cite them.
for (const f of sources.values()) if (/^F0/.test(f.id) && !f.entries.length && !f.usesData?.length) f.state = 'contesto del pacchetto iniziale, non citata in scena';
const list = [...sources.values()]
  .filter((f) => !absorbed.has(f.id))
  .map((f) => ({ ...f, places: [...f.places].sort(), entries: f.entries.length }))
  .sort((a, b) => a.category.localeAppear(b.category) || a.id.localeAppear(b.id));
const summary = {
  sources: list.length,
  identificativi: sources.size,
  by_reliability: Object.fromEntries(['A', 'B', 'W'].map((k) => [k, list.filter((f) => f.reliability === k).length])),
  by_category: Object.fromEntries([...new Set(list.map((f) => f.category))].sort().map((c) => [c, list.filter((f) => f.category === c).length])),
  entries: entries.size,
  phases_by_precision: countPrecision,
  problems: Object.fromEntries(Object.entries(problems).map(([k, v]) => [k, v.length])),
};
writeFileSync(
  resolve(root, "scenes/research/source-catalog.json"),
  JSON.stringify({ description: "Catalogo unico delle fonti, generato da strumenti/verifica-fonti.mjs: non modificarlo a mano.", generated: new Date().toISOString().slice(0, 10), walls_historic: walls.source, summary, problems, sources: list }, null, 1) + '\n',
);

// Write the human-readable source audit.
const rows = [];
rows.push('# Verifica automatica delle fonti', '', `Generato da \`tools/verify-sources.mjs\` il ${new Date().toISOString().slice(0, 10)}. Non modificare a mano.`, '');
rows.push('## Riepilogo', '', `- Fonti distinte: **${summary.sources}** (${summary.identificativi} identificativi nei dati; quelle con lo stesso indirizzo sono riunite come alias)`, `- Per attendibilità: A istituzionali o accademiche ${summary.by_reliability.A}, B secondarie ${summary.by_reliability.B}, W collaborative (Wikipedia, Wikidata, OSM) ${summary.by_reliability.W}`, `- Voci datate: **${summary.entries}**`, `- Fasi in scena: documentate ${countPrecision.documented}, stimate ${countPrecision.estimated}, convenzionali ${countPrecision.conventional}`, '');
rows.push('| Categoria | Fonti |', '|---|---|', ...Object.entries(summary.by_category).map(([c, n]) => `| ${c} | ${n} |`), '');
const table = (title, header, elements, row) => {
  rows.push(`## ${title} (${elements.length})`, '');
  if (!elements.length) return rows.push('Nessuno.', '');
  rows.push(header, header.replace(/[^|]+/g, '---'), ...elements.map(row), '');
};
table('Voci che citano fonti inesistenti', '| Voce | Fonte | File |', problems.missingSources, (x) => `| ${x.entry} | ${x.source} | ${x.file} |`);
table('Fasi che rimandano a voci inesistenti', '| Oggetto | Voce | File |', problems.missingEntries, (x) => `| ${x.object} | ${x.entry} | ${x.file} |`);
table('Fasi «documentate» con anni diversi dalla voce', '| Oggetto | Fase | Voce | Anni della voce | File |', problems.inconsistentPhases, (x) => `| ${x.object} | ${x.phase} | ${x.entry} | ${x.entryYears} | ${x.file} |`);
table('Luoghi con sole fonti collaborative', '| Luogo | Nome | Marcato «da verificare» |', problems.collaborativeOnly, (x) => `| ${x.place} | ${x.name} | ${x.marked ? 'sì' : '**no**'} |`);
table('Stesso indirizzo con più identificativi', '| Indirizzo | Identificativi |', problems.duplicates, (x) => `| ${x.url} | ${x.ids.join(', ')} |`);
table('Fonti non citate da nessuna voce', '| Fonte |', problems.orphans.map((id) => ({ id })), (x) => `| ${x.id} |`);
if (withLink) table('Indirizzi che non rispondono', '| Fonte | Indirizzo | Esito |', list.filter((f) => f.link && f.link !== 200), (f) => `| ${f.id} | ${f.url} | ${f.link} |`);
mkdirSync(resolve(root, "docs/sources"), { recursive: true });
writeFileSync(resolve(root, "docs/sources/automated-review.md"), rows.join('\n') + '\n');
console.log(JSON.stringify(summary, null, 1));
