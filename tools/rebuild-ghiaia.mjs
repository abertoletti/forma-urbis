// Rebuild Piazza Ghiaia from the Mazzini street axis, the historical bridge and both river courses.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url));
const read = (p) => JSON.parse(readFileSync(`${root}/${p}`, 'utf8'));
const g = read("scenes/piazza-ghiaia.json");
const base = read("scenes/geometry/parma-city-osm.json");
const urbanFabric = read("scenes/geometry/urban-fabric-osm.json");
const r1 = (x) => Math.round(x * 10) / 10;

// Follow Strada Mazzini along the urban Via Emilia from west to east.
const mazzini = [];
const pieces = urbanFabric.roads.filter((s) => /^(Strada|Via) Giuseppe Mazzini$/.test(s.n ?? '')).map((s) => {
  const p = [];
  for (let i = 0; i < s.a.length; i += 2) p.push([s.a[i], s.a[i + 1]]);
  return p[0][0] > p.at(-1)[0] ? p.reverse() : p;
});
pieces.sort((a, b) => a[0][0] - b[0][0]);
for (const p of pieces) for (const q of p) if (!mazzini.length || q[0] > mazzini.at(-1)[0] + 0.5) mazzini.push(q);
// Extend the west end to the modern bank along the first segment.
const [a0, a1] = [mazzini[0], mazzini[1]];
const dir0 = [a0[0] - a1[0], a0[1] - a1[1]];
const l0 = Math.hypot(...dir0);
const WEST = 13; // metri oltre l'estremità OSM (-517): spalla ovest a circa x = -530
mazzini.unshift([a0[0] + (dir0[0] / l0) * WEST, a0[1] + (dir0[1] / l0) * WEST]);

function long(line, d) {
  let acc = 0;
  for (let i = 1; i < line.length; i++) {
    const l = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (acc + l >= d) {
      const t = (d - acc) / l;
      const p = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
      const dx = (line[i][0] - line[i - 1][0]) / l;
      const dy = (line[i][1] - line[i - 1][1]) / l;
      return { p, t: [dx, dy], n: [-dy, dx] };
    }
    acc += l;
  }
  throw new Error('oltre la linea');
}
const rectangle = (c, t, n, halfL, halfW) => [
  [c[0] - t[0] * halfL - n[0] * halfW, c[1] - t[1] * halfL - n[1] * halfW],
  [c[0] + t[0] * halfL - n[0] * halfW, c[1] + t[1] * halfL - n[1] * halfW],
  [c[0] + t[0] * halfL + n[0] * halfW, c[1] + t[1] * halfL + n[1] * halfW],
  [c[0] - t[0] * halfL + n[0] * halfW, c[1] - t[1] * halfL + n[1] * halfW],
].map((q) => q.map(r1));

// Use the documented 140 m length and eleven arches with an illustrative 8 m width.
const LENGTH = 140;
const ARCHES = 11;
const WIDTH = 8;
const ABUTMENT = 6;
const light = (LENGTH - 2 * ABUTMENT) / ARCHES;
const pier = 2.6;
// Use a straight bridge axis from the street to the bank.
const p0 = long(mazzini, 0).p;
const p1 = long(mazzini, LENGTH).p;
const lc = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
const T = [(p1[0] - p0[0]) / lc, (p1[1] - p0[1]) / lc];
const Nn = [-T[1], T[0]];
const onBridge = (d) => ({ p: [p0[0] + T[0] * d * (lc / LENGTH), p0[1] + T[1] * d * (lc / LENGTH)], t: T, n: Nn });
const bridgeGeometry = [];
for (const d of [ABUTMENT / 2, LENGTH - ABUTMENT / 2]) {
  const { p, t, n } = onBridge(d);
  bridgeGeometry.push({ shape: "polygon", points: rectangle(p, t, n, ABUTMENT / 2, WIDTH / 2 + 0.6), h: [0, 6.2] });
}
for (let k = 1; k < ARCHES; k++) {
  const { p, t, n } = onBridge(ABUTMENT + light * k);
  bridgeGeometry.push({ shape: "polygon", points: rectangle(p, t, n, pier / 2, WIDTH / 2 + 0.4), h: [0, 4.4] });
}
// Make the deck continuous from one abutment to the other.
{
  const { p, t, n } = onBridge(LENGTH / 2);
  bridgeGeometry.push({ shape: "polygon", points: rectangle(p, t, n, LENGTH / 2, WIDTH / 2), h: [4.4, 6.2] });
}
const bounds = [p0.map(r1), p1.map(r1)];
const bridgeCenter = onBridge(LENGTH / 2);

// Route the former riverbed under the middle of the bridge toward Piazza Ghiaia.
const lineOld = [[-576, -600], [-562, -470], [-536, -360], [-503, -255], bridgeCenter.p.map(r1), [-450, -70], [-433, 10], [-420, 90], [-420, 170], [-432, 250], [-448.5, 320]];

// Use the OSM centreline and measured polygon width for the present river.
const newLine = g.objects.find((o) => o.id === 'alveo-antico').shift.new_line;
const rings = base.waterways.map((a) => a.rings[0]);
function widthIn(p, n) {
  // Measure bank distances along the centreline normal.
  const cuts = [];
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [x1, y1, x2, y2] = [ring[j], ring[j + 1], ring[i], ring[i + 1]];
      const den = n[0] * (y2 - y1) - n[1] * (x2 - x1);
      if (Math.abs(den) < 1e-9) continue;
      const s = ((x1 - p[0]) * (y2 - y1) - (y1 - p[1]) * (x2 - x1)) / den;
      const u = ((x1 - p[0]) * n[1] - (y1 - p[1]) * n[0]) / den;
      if (u >= 0 && u <= 1 && Math.abs(s) < 120) cuts.push(s);
    }
  }
  const sx = Math.max(...cuts.filter((s) => s < 0));
  const dx = Math.min(...cuts.filter((s) => s > 0));
  return Number.isFinite(sx) && Number.isFinite(dx) ? [r1(-sx), r1(dx)] : null;
}
const widths = newLine.map((p, i) => {
  const a = newLine[Math.max(0, i - 1)];
  const b = newLine[Math.min(newLine.length - 1, i + 1)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return widthIn(p, [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]) ?? [20, 20];
});

// Write the reconstructed scene.
const ogg = (id) => g.objects.find((o) => o.id === id);
const channel = ogg('alveo-antico');
channel.geometry = [{ shape: "ribbon", line: lineOld, width: 70, h: [0, 0.5] }];
channel.shift = {
  new_line: newLine,
  new_widths: widths,
  width_riverbed: 110,
  duration_seconds: 9,
  // Time event captions to progress through the river animation.
  captions: [
    { from: 0, title: '1177 · La piena', text: 'Secondo la tradizione una piena eccezionale gonfia il torrente, che esce dal suo letto e allaga le rive attorno al ponte della via Emilia.', sources: ['E01', 'E06'] },
    { from: 0.3, title: 'La rotta', text: 'L’acqua apre un nuovo letto più a ovest, dove scorre ancora oggi.', sources: ['E01', 'C13'] },
    { from: 0.65, title: 'Il vecchio letto resta asciutto', text: 'I detriti chiudono gli archi del ponte romano, che resta a secco; sul greto abbandonato nascerà la Ghiaia. Alcune fonti datano la piena al 1180.', sources: ['E01', 'E06'] },
  ],
  source_line: 'Corso attuale da OpenStreetMap (way 1273115809, 718882858, 1193285073); larghezze misurate sul poligono delle acque OSM.',
};
channel.rendering.note = 'Ricostruzione schematica: passa sotto la metà del ponte romano di 140 m e risale lungo la Ghiaia (il nome viene dal greto). Larghezza dell’acqua indicativa (70 m), entro la luce del ponte. Lo spostamento del torrente è animato in pochi secondi: è un’illustrazione, la durata non rappresenta il fenomeno reale. Prima del 1177 il corso attuale in questo tratto è nascosto.';
// Omit the abandoned riverbed overlay where it would obscure streets and buildings.
g.objects = g.objects.filter((o) => o.id !== "riverbed-Ancient");
channel.unselectable = true;
{
  const t = g.places.find((l) => l.id === 'torrente-parma');
  t.name = 'Il torrente cambia corso (1177)';
  t.short_name = 'Il torrente cambia corso';
  t.period = 'Fino al 1177 (tradizione)';
  // Keep the divergence of the former and current channels accessible as an information marker.
  t.informational = true;
  t.point_label = [-566, 12, -478];
  t.objects = ['alveo-antico'];
  t.description = 'Qui il torrente si divideva fra il corso antico e quello di oggi. Fino alla piena del 1177 piegava verso est e passava sotto il ponte romano della via Emilia, dove oggi sono la Ghiaia e strada Mazzini; con la piena aprì il corso attuale, più a ovest (E01, E02, E06). Il vecchio letto rimase asciutto e la città lo occupò: la piazza della Ghiaia ne conserva il nome. Il vecchio corso in scena è una ricostruzione schematica; il corso attuale viene da OpenStreetMap. Gli scavi di piazza Ghiaia (2010–2012) hanno trovato difese spondali in legno a circa 8 m di profondità (E06).';
}

const ponte = ogg('ponte-romano');
ponte.name = 'Ponte romano (Pons Lapidis)';
ponte.material = "ruin";
ponte.mode = "opacity";
ponte.initial_value = 1;
ponte.rendering = { shape: "schematic", position: "estimated", height: "hypothetical", note: `Lunghezza (circa 140 m) e numero di arcate (11) dalle fonti; tracciato lungo l’asse di strada Mazzini, la via Emilia urbana. Volume schematico: larghezza (8 m), altezza e forma delle arcate sono ipotesi: le arcate sono rese come pile e impalcato rettilineo. La posizione lungo la strada è stimata: i resti visibili (OSM) cadono nelle prime arcate da ovest, sotto la rampa del Ponte di Mezzo. Estremi: ${JSON.stringify(bounds)}.` };
ponte.phases = [
  { type: "fade", from: 1177, a: 1300, direction: "disappear", precision: "conventional", entry: 'g-ponte-interramento', label: 'Il ponte a secco viene inglobato nella strada', note: 'Dopo lo spostamento del torrente il ponte resta all’asciutto e viene progressivamente interrato sotto la via Emilia. La durata è convenzionale: il processo non è datato nelle fonti raccolte.' },
];
ponte.labels = { present: 'Ponte della via Emilia, 11 arcate', gone: 'Interrato sotto strada Mazzini' };
ponte.geometry = bridgeGeometry;
// The underpass remains became visible after their discovery in 1966.
g.objects = g.objects.filter((o) => o.id !== 'resti-ponte-romano');
g.objects.splice(g.objects.indexOf(ponte) + 1, 0, {
    id: 'resti-ponte-romano',
    place_id: 'ponte-romano',
    name: 'Resti del ponte nel sottopasso',
    mode: "presence",
    initial_value: 0,
    material: "ruin",
    rendering: { shape: "schematic", position: "current_outline", height: "estimated", note: 'Sagoma attuale dei resti visibili (OSM), estrusa a 1,5 m: si trovano sotto il livello stradale.' },
    phases: [{ type: "appearance", year: 1966, precision: "estimated", entry: 'g-ponte-ritrovamento', note: 'Riemerso nel 1966 durante i lavori su strada Mazzini (Wikipedia, comunicato del restauro 2018); Meer dice «anni Sessanta».' }],
    labels: { not_yet_present: 'Ancora interrati', present: 'Due arcate visibili nel sottopasso' },
    geometry: [{ shape: "footprint_osm", osm: 'way/186295157', h: [0, 1.5] }],
  });
const place = g.places.find((l) => l.id === 'ponte-romano');
place.objects = ['ponte-romano', 'resti-ponte-romano'];
place.point_label = [r1(bridgeCenter.p[0]), 12, r1(bridgeCenter.p[1])];
place.description = 'Ponte della via Emilia lungo circa 140 m, con undici arcate disuguali; ricostruito in pietra da Teodorico nel 493 sulle fondazioni romane. Dopo la piena del 1177 resta all’asciutto e finisce sotto la strada; riemerge nel 1966 durante i lavori su strada Mazzini. Due arcate sono visibili nel sottopasso (C13, E01, E06, E08).';
place.entries = ['g-ponte', 'g-ponte-misure', 'g-1177', 'g-ponte-interramento', 'g-ponte-ritrovamento'];

const sources = [
  { id: 'E06', type: 'Articolo divulgativo', represented_period: 'Età romana–XII secolo', title: 'Parma romana: il torrente, il ponte, le monete (Meer)', area: 'Parma', content: 'Ponte di circa 140 m con 11 arcate lungo la via Emilia; due arcate nel sottopasso di strada Mazzini; ritrovamento negli anni Sessanta; piena del 1177 o 1180; difese spondali in legno negli scavi della Ghiaia (2010–2012).', access_and_reuse: 'Articolo consultabile; da verificare sulle pubblicazioni scientifiche (A. Morigi, Università di Parma).', url: 'https://www.meer.com/it/81091-parma-romana-il-torrente-il-ponte-le-monete' },
  { id: 'E08', type: 'Enciclopedia', represented_period: 'Età romana–1966', title: 'Pons Lapidis, Wikipedia', area: 'Parma', content: 'Circa 140 m e undici arcate di differente ampiezza; riemerso nel 1966 durante lavori su strada Mazzini.', access_and_reuse: 'CC BY-SA: da usare come riscontro.', url: 'https://it.wikipedia.org/wiki/Pons_Lapidis' },
  { id: 'E07', type: 'Banca dati archeologica', represented_period: 'Età augustea', title: 'Pons Lapidis, Vici.org', area: 'Parma', content: 'Ponte in muratura di circa 140 m con undici arcate di forma diversa; ne restano le fondazioni.', access_and_reuse: 'CC BY-SA 4.0 (metadati CC0).', url: 'https://vici.org/vici/58081' },
];
for (const f of sources) if (!g.scene_sources.some((x) => x.id === f.id)) g.scene_sources.push(f);
const entry = (id, label, precision, from, a, text, sourcesV, type) => ({ id, place_id: 'ponte-romano', category: "history", type, time: { label, precision, year_from: from, end_year: a }, subject: 'Ponte romano', evidence_or_hypothesis: text, described_precision: precision === "period" ? 'Datazione per periodo' : 'Data documentata', reference: sourcesV.map((f) => g.scene_sources.find((x) => x.id === f)?.title ?? f).join('; '), sources: sourcesV, url_main: g.scene_sources.find((x) => x.id === sourcesV[0])?.url ?? null, origin: { sheet: 'ricerca di sviluppo 12/11/2026', row: null }, validate: "Raccolta il 12/11/2026, riverificata il 13/11/2026 (docs/sources/manual-review.md)." });
const addedEntries = [
  entry('g-ponte-misure', 'Età augustea; 493', "period", null, null, 'Ponte lungo circa 140 m con undici arcate disuguali, sulla via Emilia; Teodorico lo ricostruisce nel 493 mantenendo le fondazioni.', ['E06', 'E08', 'C13'], "constructionPeriod"),
  entry('g-ponte-interramento', 'Dopo il 1177', "period", null, null, 'Rimasto all’asciutto, il ponte viene inglobato nella via Emilia urbana e scompare sotto il livello stradale.', ['C13', 'E01'], "transformation"),
  entry('g-ponte-ritrovamento', '1966', "year", 1966, 1966, 'Il ponte riemerge durante i lavori su strada Mazzini; due arcate restano visibili nel sottopasso.', ['E08', 'E06', 'C13'], 'ritrovamento'),
];
for (const v of addedEntries) {
  const i = g.additional_entries.findIndex((x) => x.id === v.id);
  if (i >= 0) g.additional_entries[i] = v;
  else g.additional_entries.push(v);
}
g.events = g.events.filter((e) => !['eg-1965-p', 'eg-1966-p'].includes(e.id));
g.events.push({ id: 'eg-1966-p', year: 1966, place_id: 'ponte-romano', entry: 'g-ponte-ritrovamento', title: 'Riemerge il ponte romano', state: 'Due arcate visibili nel sottopasso' });
// Model the abandoned gravel bed from 1177 and the later fair and market from 1227 according to the cited tradition.
if (!g.scene_sources.some((x) => x.id === 'E09'))
  g.scene_sources.push({ id: 'E09', type: 'Portale turistico', represented_period: 'XIII secolo–oggi', title: 'Piazza Ghiaia, Parma Welcome', area: 'Parma', content: 'Mercato lungo il torrente dal 1232; Beccherie di Nicola Bettoli 1836–1838.', access_and_reuse: 'Portale del turismo; data senza fonte indicata.', url: 'https://parmawelcome.it/en/place/piazza-ghiaia-2/' });
{
  const v = {
    id: 'g-fiera-1227', place_id: 'piazza-ghiaia', category: "history", type: "use",
    time: { label: '1227, secondo la tradizione', precision: "year", year_from: 1227, end_year: 1227 },
    subject: 'Ghiaia Grande',
    evidence_or_hypothesis: 'Secondo la tradizione nel 1227 si tiene nella Ghiaia Grande la prima fiera di sant’Ercolano; da allora il greto è mercato cittadino e, per secoli, mercato del bestiame (fino al 1838). Parma Welcome indica il 1232. Fra il 1177 e questa data il vecchio letto resta una distesa di sassi e ghiaia: le fonti non dicono se fosse coltivato o costruito.',
    described_precision: 'Data della tradizione',
    reference: 'Piazza Ghiaia, Wikipedia; Parma Welcome; Meer',
    sources: ['C18', 'E09', 'E06'],
    url_main: 'https://it.wikipedia.org/wiki/Piazza_Ghiaia',
    origin: { sheet: 'ricerca di sviluppo 16/11/2026', row: null },
    validate: 'Riverificata il 16/11/2026: solo fonti secondarie (Wikipedia rimanda a piazzaghiaia.it); manca un documento medievale. Statuti del 1255 da controllare.',
  };
  const i = g.additional_entries.findIndex((x) => x.id === v.id);
  if (i >= 0) g.additional_entries[i] = v;
  else g.additional_entries.push(v);
}
{
  const area = ogg('area-ghiaia');
  area.name = 'Ghiaia Grande, poi Piazza Ghiaia';
  area.phases = [{ type: "appearance", year: 1227, precision: "estimated", entry: 'g-fiera-1227', note: 'Data della tradizione per la prima fiera; prima l’area è greto abbandonato.' }];
  area.labels = { not_yet_present: 'Alveo, poi greto abbandonato', present: 'Luogo di fiera e mercato' };
  const l = g.places.find((x) => x.id === 'piazza-ghiaia');
  l.period = 'Mercato dal XIII secolo (tradizione: 1227)';
  l.description = 'Fino al 1177 qui scorre il torrente. Dopo la piena il vecchio letto resta una distesa di sassi e ghiaia, da cui viene il nome. Dal XIII secolo (secondo la tradizione nel 1227, per altri nel 1232) la Ghiaia Grande è luogo di fiera e mercato del bestiame; diventa una piazza ordinata solo nell’Ottocento, con le Beccherie (1836–1838) e il mercato cittadino (1851; C17, C18). La sagoma mostrata è quella attuale.';
  l.entries = ['g-1177', 'g-fiera-1227', 'g-mercato-1851', 'g-box-1996'];
  g.pin.names = [
    { until: 1176, label: 'Ponte romano', place: 'ponte-romano' },
    { until: 1226, label: 'Ghiaia, greto abbandonato' },
    { until: 1835, label: 'Ghiaia Grande' },
  ];
  g.events = g.events.filter((e) => e.id !== 'eg-1227');
  g.events.push({ id: 'eg-1227', year: 1227, place_id: 'piazza-ghiaia', entry: 'g-fiera-1227', title: 'Prima fiera nella Ghiaia (tradizione)', state: 'Fiera e mercato del bestiame' });
}
g.events.sort((a, b) => a.year - b.year);
writeFileSync(`${root}/scenes/piazza-ghiaia.json`, JSON.stringify(g, null, 1) + '\n');
console.log({ bounds, center: bridgeCenter.p.map(r1), light: r1(light), widths: widths.map((l) => r1(l[0] + l[1])) });
