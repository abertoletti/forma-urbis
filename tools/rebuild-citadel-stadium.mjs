// Rebuild the Farnese citadel and Stadio Tardini geometry in the Parma city scene.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const path = (p) => resolve(toolDirectory, '..', p);
const read = (p) => JSON.parse(readFileSync(path(p), 'utf8'));
const city = read("scenes/parma-city.json");
const base = read("scenes/geometry/parma-city-osm.json");
const r1 = (n) => Math.round(n * 10) / 10;
const pt = (p) => [r1(p[0]), r1(p[1])];

const ring = (osm) => {
  const e = [...base.references, ...base.named_buildings, ...base.parks, ...base.squares].find((x) => x.osm === osm);
  if (!e) throw new Error(`${osm} non trovato`);
  const a = e.rings[0];
  const out = [];
  for (let i = 0; i < a.length; i += 2) out.push([a[i], a[i + 1]]);
  if (out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop();
  return out;
};
const signedArea = (p) => p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0) / 2;
function distanceBorder(x, y, p) {
  let d = Infinity;
  for (let i = 0; i < p.length; i++) {
    const [ax, ay] = p[i];
    const [bx, by] = p[(i + 1) % p.length];
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return d;
}
function inside(x, y, p) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
/** Offset the footprint boundary by a distance in metres. Positive distances point outward. */
function move(p, d) {
  const direction = Math.sign(signedArea(p)); // +1 antiorario
  const n = p.length;
  const normal = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [((b[1] - a[1]) / l) * direction, (-(b[0] - a[0]) / l) * direction];
  };
  const candidates = [];
  for (let i = 0; i < n; i++) {
    const [z, a, b] = [p[(i - 1 + n) % n], p[i], p[(i + 1) % n]];
    const n0 = normal(z, a);
    const n1 = normal(a, b);
    // Round corners from the previous edge normal to the next.
    let a0 = Math.atan2(n0[1], n0[0]);
    let a1 = Math.atan2(n1[1], n1[0]);
    let delta = a1 - a0;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.15));
    for (let k = 0; k <= steps; k++) {
      const t = a0 + (delta * k) / steps;
      candidates.push([a[0] + Math.cos(t) * d, a[1] + Math.sin(t) * d]);
    }
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = Math.max(1, Math.ceil(l / 2));
    for (let k = 1; k < m; k++) candidates.push([a[0] + ((b[0] - a[0]) * k) / m + n1[0] * d, a[1] + ((b[1] - a[1]) * k) / m + n1[1] * d]);
  }
  const valid = candidates.filter(([x, y]) => distanceBorder(x, y, p) > Math.abs(d) * 0.985 && inside(x, y, p) === d < 0);
  // Remove duplicates and nearly collinear points within 0.25 m.
  const out = [];
  for (const q of valid) {
    if (out.length && Math.hypot(q[0] - out.at(-1)[0], q[1] - out.at(-1)[1]) < 0.4) continue;
    while (out.length >= 2) {
      const [a, b] = [out.at(-2), out.at(-1)];
      const l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1;
      const deviation = Math.abs((q[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (q[1] - a[1])) / l;
      if (deviation < 0.25) out.pop();
      else break;
    }
    out.push(q);
  }
  return out.map(pt);
}

const entry = (id, place, subject, label, from, a, text, sources, type, describedPrecision, validate) => ({
  id,
  place_id: place,
  category: "history",
  type,
  time: { label, precision: from === a && from != null ? "year" : "period", year_from: from, end_year: a },
  subject,
  evidence_or_hypothesis: text,
  described_precision: describedPrecision,
  reference: sources.map((f) => city.scene_sources.find((x) => x.id === f)?.title ?? f).join('; '),
  sources,
  url_main: city.scene_sources.find((x) => x.id === sources[0])?.url ?? null,
  origin: { sheet: 'ricerca di sviluppo 18/11/2026', row: null },
  validate,
});
const place = (list, elements) => {
  for (const e of elements) {
    const i = list.findIndex((x) => x.id === e.id);
    if (i >= 0) list[i] = e;
    else list.push(e);
  }
};

// Construct the Farnese citadel.
const R = ring('way/651839804');
const VALIDATE_C = "Riverificata il 18/11/2026 sulle schede Samira 224887 e 197001 (docs/sources/manual-review.md).";
place(city.additional_entries, [
  entry('c-cittadella-dopoguerra', 'cittadella', 'Cittadella', 'Secondo dopoguerra', 1946, 1960, 'Dopo l’avvio della cessione al Comune (1946) il fossato viene ridotto, le caserme interne demolite e la porta sud ricostruita in modo pesante, perdendo le modanature in granito. Gli anni precisi non sono documentati.', ['C05', 'C06'], "transformation", 'Periodo dalle schede del catalogo', VALIDATE_C),
  entry('c-cittadella-restauro', 'cittadella', 'Cittadella', '2008–2010', 2008, 2010, 'Restauro del bastione di Santa Maria con scavi archeologici (2008–2010); il Comune promuove nel 2009 il recupero a parco pubblico (progetto dello studio Canali): consolidamento dei bastioni, ripristino delle due porte, oltre 12 ettari di verde.', ['C06', 'C05'], "restoration", 'Date dalle schede del catalogo', VALIDATE_C),
  entry('c-cittadella-caserma', 'cittadella', 'Cittadella', '1818; anni 1840–1850', 1818, 1859, 'Dal 1818 ospita per qualche tempo il Collegio militare; negli anni Quaranta e Cinquanta dell’Ottocento diventa caserma e magazzino militare. Nella piazza d’armi c’erano alloggi, stalle, depositi di munizioni e una chiesa.', ['C05'], "use", 'Date dalla scheda del catalogo', VALIDATE_C),
]);
const CONSTRUCTION_C = { type: "construction", from: 1591, a: 1605, precision: "estimated", entry: 'c-cittadella-cantiere', label: 'In costruzione', note: 'Inizio documentato (1591); il 1605 è un estremo convenzionale per «primi anni del Seicento».' };
const RESTORATION_C = { type: "construction", from: 2008, a: 2010, start_value: 1, end_value: 1, precision: "documented", entry: 'c-cittadella-restauro', label: 'Restauro dei bastioni' };
const RENDERING_C = (note) => ({ shape: "schematic", position: "current_outline", height: "estimated", note });
const external1 = move(R, 1);
const inner5 = move(R, -5);
const inner26 = move(R, -26);
const moat = move(R, 24);

// Centre each gate on its side and measure depth toward the exterior.
function port(center, from, a, wide, deep, insideM) {
  const l = Math.hypot(a[0] - from[0], a[1] - from[1]);
  const t = [(a[0] - from[0]) / l, (a[1] - from[1]) / l];
  let nrm = [t[1], -t[0]];
  // Make the normal point out of the citadel.
  if (inside(center[0] + nrm[0] * 5, center[1] + nrm[1] * 5, R)) nrm = [-nrm[0], -nrm[1]];
  const P = (s, q) => pt([center[0] + t[0] * s + nrm[0] * q, center[1] + t[1] * s + nrm[1] * q]);
  return [P(-wide / 2, -insideM), P(wide / 2, -insideM), P(wide / 2, deep), P(-wide / 2, deep)];
}
const portNorth = port([36, -1109], [26.5, -1112], [45, -1106.5], 24, 4, 8);
const portSouth = port([24, -1406], [93, -1431.5], [-46.5, -1380.5], 16, 3, 7);

const objectsC = [
  {
    id: 'cittadella-cortine',
    place_id: 'cittadella',
    name: 'Bastioni e cortine',
    mode: "growth",
    rendering: RENDERING_C('Perimetro bastionato dalla sagoma OSM; muro in mattoni spesso circa 6 m e alto 10 m, stime: le schede non danno misure. I bastioni hanno la cresta alla quota delle cortine (C05).'),
    phases: [CONSTRUCTION_C, RESTORATION_C],
    labels: { not_yet_present: 'Mura viscontee e isolati (demoliti dal 1591)', present: 'Pentagono con cinque bastioni' },
    facade: { type: "wall", brick: true, roof: "plane" },
    construction: {
      era: "earlyModern",
      era_by_phase: true,
      stoneMaterial: "brick",
      crane: false,
      workers: 10,
      materials: [
        { type: 'conci', position: [60, -1150] },
        { type: 'conci', position: [-60, -1300] },
        { type: "trunks", position: [200, -1300], rotation: 30 },
      ],
      shed: [40, -1180],
      note: 'Ponteggi in legno e operai illustrano un cantiere di fine Cinquecento (e del restauro 2008–2010): non sono documentati per la Cittadella.',
    },
    geometry: [{ shape: "polygon", points: external1, holes: [inner5], h: [0, 10] }],
  },
  {
    id: 'cittadella-terrapieni',
    place_id: 'cittadella',
    name: 'Terrapieni',
    mode: "growth",
    color: '#9aae74',
    construction: false,
    rendering: RENDERING_C('Terrapieni erbosi dietro le cortine (C05), larghi circa 21 m e appena più bassi del muro: misure stimate.'),
    phases: [CONSTRUCTION_C],
    labels: { not_yet_present: 'Non ancora costruiti', present: 'Terrapieni dietro le mura' },
    geometry: [{ shape: "polygon", points: inner5, holes: [inner26], h: [0, 9.4] }],
  },
  {
    id: 'cittadella-fossato',
    place_id: 'cittadella',
    name: "Fossato",
    mode: "opacity",
    color: '#7f9870',
    construction: false,
    rendering: { shape: "schematic", position: "estimated", height: 'unrepresented', note: "Fossato su tutto il perimetro (C05), largo qui 23 m: larghezza e presenza d’acqua non documentate. Ridotto nel dopoguerra: la dissolvenza è convenzionale." },
    phases: [
      { type: "appearance", year: 1591, precision: "estimated", entry: 'c-cittadella-cantiere' },
      { type: "fade", from: 1946, a: 1962, direction: "disappear", precision: "conventional", entry: 'c-cittadella-dopoguerra', label: 'Fossato ridotto', note: 'Il fossato viene ridotto nel dopoguerra; gli anni non sono documentati.' },
    ],
    labels: { not_yet_present: 'Non ancora scavato', present: 'Fossato attorno ai bastioni', gone: 'Ridotto nel dopoguerra' },
    geometry: [{ shape: "polygon", points: moat, holes: [external1], h: [0, 0.06] }],
  },
  {
    id: 'cittadella-piazza-armi',
    place_id: 'cittadella',
    name: 'Piazza d’armi',
    mode: "presence",
    color: '#d3c19a',
    rendering: { shape: "schematic", position: "estimated", height: 'unrepresented', note: 'Terreno della piazza d’armi. Alloggi, stalle, depositi e la chiesa che vi sorgevano (C05) non sono disegnati: la loro posizione non è documentata.' },
    phases: [
      { type: "appearance", year: 1591, precision: "estimated", entry: 'c-cittadella-cantiere' },
      { type: "demolition", year: 2010, precision: "estimated", entry: 'c-cittadella-restauro' },
    ],
    labels: { not_yet_present: 'Isolati della città', present: 'Piazza d’armi', gone: 'Diventata parco' },
    geometry: [{ shape: "polygon", points: inner26, h: [0, 0.03] }],
  },
  {
    id: 'cittadella-parco',
    place_id: 'cittadella',
    name: 'Parco della Cittadella',
    mode: "presence",
    color: '#a2b87e',
    rendering: { shape: "schematic", position: "current_outline", height: 'unrepresented', note: 'Prato del parco pubblico (oltre 12 ettari, C05).' },
    phases: [{ type: "appearance", year: 2010, precision: "estimated", entry: 'c-cittadella-restauro' }],
    labels: { not_yet_present: 'Non ancora parco', present: 'Parco pubblico' },
    geometry: [{ shape: "polygon", points: inner26, h: [0, 0.035] }],
  },
  {
    id: 'cittadella-porta-nord',
    place_id: 'cittadella',
    name: 'Porta nord',
    mode: "growth",
    color: '#eee8dc',
    rendering: { shape: "schematic", position: "estimated", height: "estimated", note: 'Porta verso la città con facciata in marmo bianco di Carrara (scultori Simone Moschino e G. B. Carra, C05): posizione sulla cortina nord e misure stimate.' },
    phases: [{ type: "construction", from: 1594, a: 1596, precision: "estimated", entry: 'c-cittadella-1596', label: 'In costruzione', note: 'La porta è datata 1596; l’inizio dei lavori è stimato.' }, RESTORATION_C],
    labels: { not_yet_present: 'Non ancora costruita', present: 'Porta in marmo verso la città' },
    facade: { type: "wall", arches: 1, roof: "plane" },
    construction: { era: "earlyModern", era_by_phase: true, stoneMaterial: 'chiara', crane: false, workers: 3, note: 'Allestimento illustrativo, non documentato.' },
    geometry: [
      { shape: "polygon", points: portNorth, h: [0, 12] },
      // Centre the narrower attic above the gate arch.
      { shape: "polygon", points: port([36, -1109], [26.5, -1112], [45, -1106.5], 14, 3, 6), h: [12, 16] },
    ],
  },
  {
    id: 'cittadella-porta-sud',
    place_id: 'cittadella',
    name: 'Porta del Soccorso',
    mode: "growth",
    rendering: { shape: "schematic", position: "estimated", height: "estimated", note: 'Porta verso la campagna (C05), ricostruita in modo pesante nel dopoguerra: posizione sulla cortina sud e misure stimate.' },
    phases: [{ ...CONSTRUCTION_C }, { type: "construction", from: 1950, a: 1955, start_value: 1, end_value: 1, precision: "conventional", entry: 'c-cittadella-dopoguerra', label: 'Ricostruzione', note: 'Ricostruita nel dopoguerra; gli anni non sono documentati.' }, RESTORATION_C],
    labels: { not_yet_present: 'Non ancora costruita', present: 'Porta verso la campagna' },
    facade: { type: "wall", brick: true, arches: 1, roof: "plane" },
    construction: { era: "earlyModern", era_by_phase: true, stoneMaterial: "brick", crane: false, workers: 2, note: 'Allestimento illustrativo, non documentato.' },
    geometry: [{ shape: "polygon", points: portSouth, h: [0, 11] }],
  },
];

// Construct the stadium.
if (!city.scene_sources.some((f) => f.id === 'T-SAT'))
  city.scene_sources.push({ id: 'T-SAT', type: 'Immagine satellitare', represented_period: "Today", title: 'Immagine satellitare dello stadio Tardini, Mapbox Satellite (consultata il 20/11/2026)', area: 'Parma', content: 'Tribune laterali coperte su tutta la profondità (la est con struttura reticolare esterna); curve scoperte che avvolgono gli angoli.', access_and_reuse: 'Solo consultazione: l’immagine non è salvata nel progetto né ricalcata.', url: 'https://www.mapbox.com/maps/satellite' });
if (!city.scene_sources.some((f) => f.id === 'T-WIT'))
  city.scene_sources.push({ id: 'T-WIT', type: 'Enciclopedia', represented_period: "1922–Today", title: 'Stadio Ennio Tardini, Wikipedia (italiano)', area: 'Parma', content: 'Ovale con pista; tribuna Petitot ammodernata; curva Nord ricostruita dopo la Coppa Italia 1991–92, curva Sud l’anno dopo: la pianta passa da ovale a squadrata.', access_and_reuse: 'CC BY-SA: fonte secondaria.', url: 'https://it.wikipedia.org/wiki/Stadio_Ennio_Tardini' });
const VALIDATE_T = 'Riverificata il 18/11/2026 su fonti divulgative (Wikipedia, StadiumGuide): manca una fonte istituzionale.';
place(city.additional_entries, [
  entry('t-1954', 'stadio-tardini', 'Stadio Ennio Tardini', '1954', 1954, 1954, 'Impianto di illuminazione dell’Azienda Elettrica Comunale.', ['T-WEN'], "transformation", 'Data da Wikipedia', VALIDATE_T),
  entry('t-petitot', 'stadio-tardini', 'Stadio Ennio Tardini', '1985–1990', 1985, 1990, 'La tribuna principale (Petitot) viene ricostruita del tutto in cemento armato.', ['T-WEN', 'T-SGUIDE'], 'ricostruzione', 'Date da Wikipedia e StadiumGuide', VALIDATE_T),
  entry('t-curve', 'stadio-tardini', 'Stadio Ennio Tardini', '1992–1993', 1992, 1993, 'Dopo la Coppa Italia 1991–92 viene ricostruita la curva Nord, l’anno dopo la curva Sud, a ridosso del campo: la pista sparisce e la pianta passa da ovale a squadrata. Resta la tribuna est, la più vecchia.', ['T-WIT', 'T-SGUIDE'], 'ricostruzione', 'Sequenza da Wikipedia; anni dedotti', VALIDATE_T),
]);
// Derive the field centre and its long and short axes from the survey footprint.
const field = ring('way/124245411');
let long = { l: 0 };
for (let i = 0; i < field.length; i++) {
  const [a, b] = [field[i], field[(i + 1) % field.length]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l > long.l) long = { l, a, b };
}
const c0 = [field.reduce((s, q) => s + q[0], 0) / field.length, field.reduce((s, q) => s + q[1], 0) / field.length];
let e1 = [(long.b[0] - long.a[0]) / long.l, (long.b[1] - long.a[1]) / long.l];
if (e1[1] < 0) e1 = [-e1[0], -e1[1]]; // e1 verso nord: +a è la curva Nord
let e2 = [e1[1], -e1[0]]; // e2 verso est: +b è il lato est
const project = (q) => [(q[0] - c0[0]) * e1[0] + (q[1] - c0[1]) * e1[1], (q[0] - c0[0]) * e2[0] + (q[1] - c0[1]) * e2[1]];
const L = Math.max(...field.map((q) => project(q)[0])) - Math.min(...field.map((q) => project(q)[0]));
const W = Math.max(...field.map((q) => project(q)[1])) - Math.min(...field.map((q) => project(q)[1]));
const Q = (a, b) => pt([c0[0] + e1[0] * a + e2[0] * b, c0[1] + e1[1] * a + e2[1] * b]);
// Build an oval from two straights and two semicircles around the field.
const R0 = W / 2 + 6;
const S = Math.max(10, L - 2 * Math.sqrt(Math.max(0, R0 ** 2 - (W / 2) ** 2)) + 4) / 2; // metà rettilineo
const semicircle = (r, direction, n = 14) => Array.from({ length: n + 1 }, (_, k) => {
  const t = -Math.PI / 2 + (Math.PI * k) / n; // da -90° a +90°
  return direction > 0 ? Q(S + r * Math.cos(t), r * Math.sin(t)) : Q(-S - r * Math.cos(t), -r * Math.sin(t));
});
const oval = (r) => [...semicircle(r, 1), ...semicircle(r, -1)];
const straight = (r, side) => [Q(-S, side * r), Q(S, side * r)];
const curve = (r, direction) => semicircle(r, direction).map((q) => q);
const GRAD_1923 = { steps: 12, h: [0, 0.8, 7.5] };
const [rI, rE] = [R0 + 9, R0 + 27];
const CONSTRUCTION_1922 = { type: "construction", from: 1922, a: 1924, precision: "estimated", entry: 't-cantiere', label: 'In costruzione', note: 'Prima pietra a fine dicembre 1922; inaugurazione nel 1923 o nel 1924 (le fonti non concordano).' };
const CONSTRUCTION_T = { era_by_phase: true, crane: false, workers: 6, note: 'Ponteggi e operai illustrano un cantiere della propria epoca: non sono documentati per lo stadio.' };
const RENDERING_1923 = { shape: "schematic", position: "estimated", height: "estimated", note: 'Impianto ovale del 1923 ricostruito attorno al campo attuale: forma dalle fonti (ovale con pista), misure e altezze stimate.' };
// Use current OSM grandstand footprints as the reference for the modern stadium.
const OUTLINES_TODAY = {
  west: { inner: [[54, -40], [-54, -40]], external: [[54, -77], [-55, -77]] },
  east: { inner: [[-52, 42], [52, 42]], external: [[-52, 66], [52, 66]] },
  north: {
    inner: [[54, -62], [54, -43], [60, -38], [61, -31], [61, 28], [60, 35], [54, 40], [57, 56]],
    external: [[60, -63], [73, -55], [81, -42], [86, -31], [88, 0], [86, 25], [78, 38], [71, 49], [59, 56]],
  },
  south: {
    inner: [[-57, 56], [-54, 39], [-60, 35], [-61, 28], [-61, -31], [-60, -38], [-54, -43], [-54, -63]],
    external: [[-58, 56], [-70, 49], [-78, 38], [-86, 27], [-90, 0], [-88, -31], [-81, -41], [-74, -55], [-60, -63]],
  },
};
/** Resample each polyline at equal intervals. */
function resample(line, n) {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const out = [];
  for (let k = 0; k < n; k++) {
    const d = (cum.at(-1) * k) / (n - 1);
    let i = 1;
    while (i < line.length - 1 && cum[i] < d) i++;
    const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    out.push([line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]);
  }
  return out;
}
const nextValue = (side) => {
  const { inner, external } = OUTLINES_TODAY[side];
  const n = inner.length > 2 ? 28 : 2;
  return { inner: resample(inner, n).map(([a, b]) => Q(a, b)), external: resample(external, n).map(([a, b]) => Q(a, b)) };
};
const tower = (a, b) => {
  const [u, v] = Q(a, b);
  return [
    { shape: "column", center: [u, v], radius: 0.7, h: [0, 36] },
    { shape: "cuboid", u: [u - 3, u + 3], v: [v - 1, v + 1], h: [36, 39] },
  ];
};
const objectsT = [
  {
    id: 'tardini-campo',
    place_id: 'stadio-tardini',
    name: "Campo",
    mode: "presence",
    color: '#7fa35a',
    rendering: { shape: "measured", position: "current_outline", height: 'unrepresented', note: 'Campo di gioco dalla sagoma OSM.' },
    phases: [{ type: "appearance", year: 1924, precision: "estimated", entry: 't-1923' }],
    labels: { not_yet_present: 'Non ancora costruito', present: 'Campo di gioco' },
    geometry: [{ shape: "footprint_osm", osm: 'way/124245411', h: [0.15, 0.4] }],
  },
  {
    id: 'tardini-pista-ciclistica',
    place_id: 'stadio-tardini',
    name: 'Pista ciclistica',
    mode: "presence",
    color: '#bdb6a8',
    rendering: { ...RENDERING_1923, height: 'unrepresented' },
    phases: [{ type: "appearance", year: 1924, precision: "estimated", entry: 't-cantiere' }, { type: "demolition", year: 1935, precision: "documented", entry: 't-1935' }],
    labels: { not_yet_present: 'Non ancora costruita', present: 'Pista ciclistica attorno al campo', gone: 'Diventata pista di atletica' },
    geometry: [{ shape: "polygon", points: oval(R0 + 7), holes: [oval(R0)], h: [0.1, 0.3] }],
  },
  {
    id: 'tardini-pista-atletica',
    place_id: 'stadio-tardini',
    name: 'Pista di atletica',
    mode: "presence",
    color: '#b0603e',
    rendering: { ...RENDERING_1923, height: 'unrepresented' },
    phases: [{ type: "appearance", year: 1935, precision: "documented", entry: 't-1935' }, { type: "demolition", year: 1992, precision: "estimated", entry: 't-curve' }],
    labels: { not_yet_present: 'Pista ciclistica', present: 'Pista in terra battuta', gone: 'Eliminata con le nuove curve' },
    geometry: [{ shape: "polygon", points: oval(R0 + 7), holes: [oval(R0)], h: [0.1, 0.3] }],
  },
  ...[
    ["west", 'Gradinata ovest del 1923', straight(rI, -1).reverse(), straight(rE, -1).reverse(), 1985, 't-petitot'],
    ["east", 'Gradinata est del 1923', straight(rI, 1), straight(rE, 1), 1993, 't-curve'],
    ["north", 'Curva nord del 1923', curve(rI, 1), curve(rE, 1), 1992, 't-curve'],
    ["south", 'Curva sud del 1923', curve(rI, -1), curve(rE, -1), 1993, 't-curve'],
  ].map(([side, name, inner, external, end, entryEnd]) => ({
    id: `tardini-gradinata-${side}-1923`,
    place_id: 'stadio-tardini',
    name,
    mode: "growth",
    color: '#cfc8b8',
    rendering: RENDERING_1923,
    phases: [CONSTRUCTION_1922, ...(end ? [{ type: "demolition", year: end, precision: "estimated", entry: entryEnd, note: 'Demolita per far posto al nuovo settore.' }] : [])],
    labels: { not_yet_present: 'Non ancora costruita', present: 'Gradinate in cemento attorno alla pista', gone: 'Sostituita da un nuovo settore' },
    construction: { ...CONSTRUCTION_T, era: "earlyModern" },
    geometry: [{ shape: "grandstand", inner, external, ...GRAD_1923 }],
  })),
  {
    id: 'tardini-petitot',
    place_id: 'stadio-tardini',
    name: 'Tribuna Petitot',
    mode: "growth",
    color: '#d6d3cc',
    rendering: { shape: "schematic", position: "estimated", height: "estimated", note: 'Tribuna principale in cemento armato a ridosso del campo, lato ovest (verso il Casinetto Petitot): profondità e altezza stimate sulla sagoma OSM; la copertura non è documentata e non è disegnata.' },
    phases: [{ type: "construction", from: 1985, a: 1990, precision: "estimated", entry: 't-petitot', label: 'Ricostruzione' }],
    labels: { not_yet_present: 'Gradinata del 1923', present: 'Tribuna principale in cemento armato' },
    construction: CONSTRUCTION_T,
    geometry: [{ shape: "grandstand", ...nextValue("west"), steps: 22, h: [0, 2.5, 18] }],
  },
  ...[
    ["north", 'Curva Nord', 1991, 1992],
    ["south", 'Curva Sud', 1992, 1993],
  ].map(([side, name, from, a]) => ({
    id: `tardini-curva-${side}`,
    place_id: 'stadio-tardini',
    name,
    mode: "growth",
    color: '#e0d4a0', // seggiolini gialli, come nell'immagine satellitare (T-SAT)
    rendering: { shape: "schematic", position: "current_outline", height: "estimated", note: 'Curva a ridosso del campo dalla sagoma OSM: avvolge gli angoli con il fronte esterno arrotondato. Altezza stimata; l’anno di ciascuna curva è dedotto dalla sequenza delle fonti.' },
    phases: [{ type: "construction", from, a, precision: "estimated", entry: 't-curve', label: 'Ricostruzione' }],
    labels: { not_yet_present: 'Curva ovale del 1923', present: 'Curva a ridosso del campo' },
    construction: CONSTRUCTION_T,
    geometry: [{ shape: "grandstand", ...nextValue(side), steps: 18, h: [0, 2, 13] }],
  })),
  {
    id: 'tardini-tribuna-est',
    place_id: 'stadio-tardini',
    name: 'Tribuna est',
    mode: "presence",
    color: '#cfcabe',
    rendering: { shape: "schematic", position: "current_outline", height: "estimated", note: "La tribuna est è il settore più vecchio dello stadio di oggi: è l’unico non ricostruito fra il 1985 e il 1993 (T-WIT). La sua data non è documentata: qui compare convenzionalmente quando le curve chiudono la pianta squadrata; prima resta disegnata la gradinata ovale. Profondità e altezza stimate sulla sagoma OSM." },
    phases: [{ type: "appearance", year: 1993, precision: "conventional", entry: 't-curve', note: 'Data non documentata: anno convenzionale.' }],
    labels: { not_yet_present: 'Gradinata ovale del 1923', present: 'Tribuna est, il settore più vecchio' },
    geometry: [{ shape: "grandstand", ...nextValue("east"), steps: 16, h: [0, 1.5, 11] }],
  },
  // Use modern imagery as a reference for the two covered side stands.
  ...[
    ["west", 'Copertura della tribuna Petitot', 1990, [19.5, 20.3], 't-petitot', "conventional", 'Compare con la nuova tribuna Petitot: la data della copertura non è documentata.'],
    ["east", 'Copertura della tribuna est', 1993, [12.5, 13.3], 't-curve', "conventional", 'Data non documentata: compare con la tribuna est attuale.'],
  ].map(([side, name, year, h, entryC, precision, note]) => {
    const { inner, external } = nextValue(side);
    return {
      id: `tardini-copertura-${side}`,
      place_id: 'stadio-tardini',
      name,
      mode: "presence",
      color: '#e4e3de',
      rendering: { shape: "schematic", position: "current_outline", height: "estimated", note: 'Copertura su tutta la profondità della tribuna, vista nell’immagine satellitare attuale (T-SAT, solo consultazione). Pianta dalla sagoma OSM della tribuna; quota e spessore stimati.' },
      phases: [{ type: "appearance", year, precision, entry: entryC, note }],
      labels: { not_yet_present: 'Tribuna scoperta', present: 'Tribuna coperta' },
      geometry: [{ shape: "polygon", points: [...inner, ...[...external].reverse()], h }],
    };
  }),
  {
    id: 'tardini-torri-faro',
    place_id: 'stadio-tardini',
    name: 'Torri faro',
    mode: "presence",
    color: '#9aa3a8',
    rendering: { shape: "schematic", position: "estimated", height: "estimated", note: 'Illuminazione del 1954 (T-WEN): numero, posizione e altezza delle torri sono stime.' },
    phases: [{ type: "appearance", year: 1954, precision: "documented", entry: 't-1954' }],
    labels: { not_yet_present: 'Senza illuminazione', present: 'Illuminazione notturna' },
    geometry: [...tower(L / 2 + 30, -(W / 2 + 30)), ...tower(L / 2 + 30, W / 2 + 30), ...tower(-(L / 2 + 30), -(W / 2 + 30)), ...tower(-(L / 2 + 30), W / 2 + 30)],
  },
  {
    id: 'tardini-arco',
    place_id: 'stadio-tardini',
    name: 'Arco d’ingresso',
    mode: "growth",
    color: '#e6dcc6',
    construction: false,
    rendering: { shape: "measured", position: "current_outline", height: "estimated", note: 'Arco trionfale d’ingresso dalla sagoma OSM; la data non è verificata separatamente: compare con lo stadio.' },
    phases: [{ ...CONSTRUCTION_1922, precision: "estimated" }],
    labels: { not_yet_present: 'Non ancora costruito', present: 'Ingresso monumentale' },
    facade: { type: "wall", arches: 1, roof: "plane" },
    geometry: [{ shape: "footprint_osm", osm: 'way/652460601', h: [0, 10] }],
  },
];

// Replace the corresponding objects in the scene.
const old = new Set(['cittadella', 'tardini-campo', 'tardini-tribune']);
const all = [...objectsC, ...objectsT];
const newItemsId = new Set(all.map((o) => o.id));
const first = city.objects.findIndex((o) => old.has(o.id) || newItemsId.has(o.id));
city.objects = city.objects.filter((o) => !old.has(o.id) && !newItemsId.has(o.id));
city.objects.splice(first < 0 ? city.objects.length : first, 0, ...all);
const lc = city.places.find((l) => l.id === 'cittadella');
lc.objects = objectsC.map((o) => o.id);
lc.entries = ['c-cittadella-1589', 'c-cittadella-cantiere', 'c-cittadella-1596', 'c-cittadella-caserma', 'c-cittadella-dopoguerra', 'c-cittadella-restauro', 'c-cittadella-parco'];
lc.description = 'Fortezza pentagonale con cinque bastioni in mattoni (Santa Maria, San Giovanni Battista, San Francesco, San Pietro, Sant’Alessandro), voluta da Alessandro Farnese sull’esempio della cittadella di Anversa: progettata dal 1589, costruita dal 1591 abbattendo baluardi e interi isolati, conclusa nei primi anni del Seicento da Ranuccio I. Le cannoniere guardavano anche verso la città. Caserma nell’Ottocento, campo di prigionia tedesco dal 1943; nel dopoguerra fossato ridotto e caserme demolite; restaurata fra il 2008 e il 2010, è oggi un parco pubblico (C05, C06).';
lc.trivia = 'La porta nord, verso la città, ha la facciata in marmo di Carrara (1596); quella sud, del Soccorso, guardava la campagna.';
const lt = city.places.find((l) => l.id === 'stadio-tardini');
lt.objects = objectsT.map((o) => o.id);
lt.entries = ['t-cantiere', 't-1923', 't-1935', 't-1954', 't-petitot', 't-1990', 't-curve', 't-1997', 't-2019'];
lt.description = 'Lo stadio nasce come Stadio Municipale su iniziativa dell’avvocato Ennio Tardini, presidente del Parma, che muore nell’agosto 1923 prima della fine dei lavori: l’impianto prende il suo nome (T-CZ, T-WEN). Progettato da Ettore Leoni sull’esempio dello stadio di Gerland a Lione, era un ovale con pista ciclistica, poi di atletica (1935). Fra il 1985 e il 1993 vengono ricostruite la tribuna Petitot e le due curve: la pista sparisce e la pianta diventa squadrata (T-WEN, T-WIT). Dal 2021 è in corso un progetto di ricostruzione (T-TSB).';
lt.period = '1922–1924; ricostruito 1985–1993';
place(city.events, [
  { id: 'e-cittadella-1591', year: 1591, place_id: 'cittadella', entry: 'c-cittadella-cantiere', title: 'Inizia il cantiere della Cittadella', state: 'Demoliti baluardi e isolati, si scava il fossato' },
  { id: 'e-cittadella-2010', year: 2010, place_id: 'cittadella', entry: 'c-cittadella-restauro', title: 'La Cittadella diventa parco', state: 'Bastioni restaurati, parco pubblico' },
  { id: 'e-t-1954', year: 1954, place_id: 'stadio-tardini', entry: 't-1954', title: 'Illuminazione al Tardini', state: 'Torri faro dal 1954' },
  { id: 'e-t-1990', year: 1990, place_id: 'stadio-tardini', entry: 't-petitot', title: 'Nuova tribuna Petitot', state: 'Tribuna in cemento armato' },
  { id: 'e-t-1993', year: 1993, place_id: 'stadio-tardini', entry: 't-curve', title: 'Il Tardini diventa squadrato', state: 'Curve a ridosso del campo, senza pista' },
]);
city.events.sort((a, b) => a.year - b.year);
writeFileSync(path("scenes/parma-city.json"), JSON.stringify(city, null, 1) + '\n');
console.log({ cittadella: { external: external1.length, inner5: inner5.length, inner26: inner26.length, moat: moat.length }, field: { L: r1(L), W: r1(W), S: r1(S), R0: r1(R0) } });
