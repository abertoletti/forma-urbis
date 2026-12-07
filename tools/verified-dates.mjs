// Apply the heritage dates corrected during the historical review of 13 November 2026. Preserve the distinction between an institution and its surviving building.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolDirectory = dirname(fileURLToPath(import.meta.url));
const file = resolve(toolDirectory, "../scenes/research/dated-structures.json");
const rows = readFileSync(file, 'utf8').split('\n');
const ric = JSON.parse(rows.join('\n'));

const W = (id, page, content) => ({ id, type: 'Enciclopedia', title: `${decodeURIComponent(page).replace(/_/g, ' ')}, Wikipedia`, reliability: 'W', url: `https://it.wikipedia.org/wiki/${page}`, content });
const sources = [
  { id: 'S-CDS-PRATO', type: 'Articolo di giornale', title: 'Corriere della Sera, La Lettura, 7 aprile 2019 (rassegna di sanfrancescodelprato.it)', reliability: 'B', url: 'https://www.sanfrancescodelprato.it/wp-content/uploads/2019/09/Corriere-della-Sera-La-Lettura-Prato-7-aprile-2019.pdf', content: 'I francescani avviano la chiesa gotica sul prato fuori le mura verso il 1240.' },
  { id: 'S-CAT-TORRIONE', type: 'Catalogo', title: 'Catalogo generale dei Beni Culturali, Torrione del Giardino, Parma (0800486674)', reliability: 'A', url: 'https://catalogo.cultura.gov.it/detail/ArchitecturalOrLandscapeHeritage/0800486674', content: 'Torre viscontea presso il ponte della Galleria, 1356 (identificazione con il Torrione visconteo probabile).' },
  W('S-W-CARMINE', "Chiesa_di_Santa_Maria_del_Carmine_(Parma)", 'Chiesa e convento dei Carmelitani della fine del Duecento.'),
  W('S-W-SBENEDETTO', "Chiesa_di_San_Benedetto_(Parma)", 'Fondazione nel 947; ricostruzione di Bernardino Zaccagni 1498–1501.'),
  W('S-W-SMARCELLINO', "Chiesa_di_San_Marcellino_(Parma)", 'Prima menzione nel 1074; chiesa ricostruita e consacrata nel 1543.'),
  W('S-W-SMICHELE', "Chiesa_di_San_Michele_(Parma)", 'Ricostruita nel 1514 sul lato opposto della strada da Giorgio da Erba.'),
  W('S-W-SQUINTINO', "Chiesa_di_San_Quintino_(Parma)", 'Ricostruzione verso il 1560 su progetto di G. B. Fornovo.'),
  W('S-W-SGIACOMO', "Chiesa_di_San_Giacomo_(Parma)", 'Prima attestazione nel 1143.'),
  W('S-W-OGNISSANTI', "Chiesa_di_Ognissanti_(Parma)", 'Prima menzione nel 1230; ricostruzione nel 1485.'),
  W('S-W-ULDARICO', "Chiesa_di_Sant%27Uldarico_(Parma)", 'Attestata fra il 1005 e il 1015.'),
  W('S-W-SELISABETTA', "Chiesa_di_Santa_Elisabetta_(Parma)", 'Chiesa di Carlo Magnani, 1662–1674, al posto dell’oratorio delle monache.'),
  W('S-W-ANGELI', "Chiesa_di_Santa_Maria_degli_Angeli_(Parma)", 'Costruzione su progetto di G. F. Testa, 1562–1569.'),
  W('S-W-IMMACOLATA', "Oratorio_dell%27Immacolata_Concezione_(Parma)", 'Ricostruzione del 1521.'),
  W('S-W-STERESA', "Chiesa_di_Santa_Teresa_del_Bambin_Ges%C3%B9_(Parma)", 'Fondata nel 1617 dalla Confraternita dei Rossi.'),
  W('S-W-SANDREA', "Chiesa_di_Sant%27Andrea_(Parma,_capoluogo)", 'Prima menzione il 21 luglio 1177.'),
  W('S-W-SCATERINA', "Chiesa_di_Santa_Caterina_(Parma)", 'Prima attestazione nel 1313.'),
  W('S-W-SPAOLO', "Monastero_di_San_Paolo_(Parma)", 'Fondato verso il 1000 dal vescovo Sigefredo II.'),
  W('S-W-SEMINARIO', 'Seminario_maggiore_(Parma)', 'Loggia di Gianfranco Ferrari d’Agrate del 1514; seminario dal 1563.'),
  W('S-W-SLAZZARO', "Arco_di_San_Lazzaro_(Parma)", 'Arco del 1628.'),
  W('S-W-TRIBUNALE', "Palazzo_del_Tribunale_(Parma)", 'Avviato da Nicola Bettoli nel 1844.'),
  W('S-W-SANVITALE', "Palazzo_Sanvitale", 'Nucleo dei Lalatta della prima metà del Cinquecento; ristrutturazione di Angelo Rasori inaugurata nel 1787.'),
  W('S-W-SORAGNA', "Palazzo_Soragna", 'Costruito verso la metà del Cinquecento; neoclassico di Rasori nel 1795.'),
  W('S-W-DALLAROSA', "Palazzo_Dalla_Rosa_Prati", 'Palazzo medievale degli Adami attestato nel 1222.'),
  W('S-W-TARASCONI', "Palazzo_Tarasconi", 'Fine del Cinquecento – metà del Seicento.'),
  W('S-W-RANGONI', "Palazzo_Rangoni_Farnese", 'Facciata innalzata verso il 1610.'),
];
const c = (year, precision = "estimated") => ({ type: "appearance", year, precision });
const k = (from, a, label) => ({ type: "construction", from, a, start_value: 0, end_value: 1, precision: "documented", label });
const d = (label, year, end_year, text, f) => ({ label, year, ...(end_year ? { end_year } : {}), text, sources: f });

const corrections = {
  Q3670156: { name: 'Chiesa di San Francesco del Prato', phases: [c(1240)], date: [d('verso il 1240', 1240, null, 'I francescani avviano la chiesa gotica sul prato fuori le mura; i lavori proseguono fino al Quattrocento.', ['S-CDS-PRATO'])] },
  Q3673711: { name: 'Chiesa di Santa Maria del Carmine', phases: [c(1290)], date: [d('fine del Duecento', 1290, null, 'Fondazione di chiesa e convento dei Carmelitani (anno approssimato).', ['S-W-CARMINE'])] },
  Q3669603: { name: 'Chiesa di San Benedetto', phases: [c(947), k(1498, 1501, 'Ricostruzione di Zaccagni')], date: [d('947', 947, null, 'Fondazione della chiesa.', ['S-W-SBENEDETTO']), d('1498–1501', 1498, 1501, 'Ricostruzione su progetto di Bernardino Zaccagni.', ['S-W-SBENEDETTO'])] },
  Q3670985: { name: 'Chiesa di San Marcellino', phases: [c(1074)], date: [d('1074', 1074, null, 'Prima menzione della chiesa.', ['S-W-SMARCELLINO']), d('1543', 1543, null, 'Consacrazione della chiesa ricostruita quasi per intero.', ['S-W-SMARCELLINO'])] },
  Q3671237: { name: 'Chiesa di San Michele', phases: [c(1514)], date: [d('1514 circa', 1514, null, 'Ricostruita sul lato opposto della strada da Giorgio da Erba (la chiesa precedente è attestata dal 1136).', ['S-W-SMICHELE'])] },
  Q3671834: { name: 'Chiesa di San Quintino', phases: [c(1560)], date: [d('verso il 1560', 1560, null, 'Ricostruzione su progetto di Giovanni Battista Fornovo.', ['S-W-SQUINTINO'])] },
  Q3670244: { name: 'Chiesa di San Giacomo', phases: [c(1143)], date: [d('1143', 1143, null, 'Prima attestazione, priorato di San Giovanni Evangelista.', ['S-W-SGIACOMO'])] },
  Q3669444: { name: 'Chiesa di Ognissanti', phases: [c(1230)], date: [d('1230', 1230, null, 'Prima menzione della chiesa.', ['S-W-OGNISSANTI']), d('1485', 1485, null, 'Ricostruzione.', ['S-W-OGNISSANTI'])] },
  Q3672879: { name: 'Chiesa di Sant’Uldarico', phases: [c(1005)], date: [d('1005–1015', 1005, null, 'Prima attestazione con il monastero benedettino femminile.', ['S-W-ULDARICO'])] },
  Q3673041: { name: 'Chiesa di Santa Elisabetta', phases: [k(1662, 1674, 'Chiesa di Carlo Magnani')], date: [d('1662–1674', 1662, 1674, 'Carlo Magnani costruisce la chiesa al posto dell’oratorio delle monache (monastero dal 1487).', ['S-W-SELISABETTA'])] },
  Q3673661: { name: 'Chiesa di Santa Maria degli Angeli', phases: [k(1562, 1569, 'Chiesa di G. F. Testa')], date: [d('1562–1569', 1562, 1569, 'Costruzione su progetto di Giovanni Francesco Testa, inaugurata il 5 agosto 1569.', ['S-W-ANGELI'])] },
  Q3884489: { name: 'Oratorio dell’Immacolata Concezione', phases: [c(1521)], date: [d('1521', 1521, null, 'Ricostruzione dell’oratorio (prima cappella del 1472).', ['S-W-IMMACOLATA'])] },
  Q3674238: { name: 'Chiesa di Santa Teresa del Bambin Gesù', phases: [c(1617)], date: [d('1617', 1617, null, 'La Confraternita dei Rossi fonda la chiesa della Trinità Nuova; ampliamenti nel 1636, 1685 e 1693.', ['S-W-STERESA'])] },
  Q3672414: { name: 'Chiesa di Sant’Andrea', phases: [c(1177)], date: [d('21 luglio 1177', 1177, null, 'Prima menzione documentaria della chiesa.', ['S-W-SANDREA'])] },
  Q7419291: { name: 'Chiesa di Santa Caterina d’Alessandria', phases: [c(1313)], date: [d('1313', 1313, null, 'Prima attestazione di chiesa e monastero delle agostiniane.', ['S-W-SCATERINA'])] },
  Q3860500: { name: 'Monastero di San Paolo', phases: [c(1000)], date: [d('verso il 1000', 1000, null, 'Il vescovo Sigefredo II fonda il monastero benedettino.', ['S-W-SPAOLO'])] },
  Q27913277: { name: 'Seminario maggiore', phases: [c(1514)], date: [d('1514', 1514, null, 'I canonici fanno costruire la loggia a due ordini di Gianfranco Ferrari d’Agrate; seminario dal 1563.', ['S-W-SEMINARIO'])] },
  Q21208466: { name: 'Arco di San Lazzaro', phases: [c(1628)], date: [d('1628', 1628, null, 'Costruzione dell’arco.', ['S-W-SLAZZARO'])] },
  Q21194508: { name: 'Palazzo del Tribunale', phases: [c(1844)], date: [d('1844', 1844, null, 'Demolito il Collegio dei Nobili, Nicola Bettoli avvia il palazzo (fine dei lavori non indicata).', ['S-W-TRIBUNALE'])] },
  Q3890843: { name: 'Palazzo Sanvitale', phases: [c(1520)], date: [d('prima metà del Cinquecento', 1520, null, 'Nucleo dei Lalatta (anno approssimato).', ['S-W-SANVITALE']), d('8 luglio 1787', 1787, null, 'Inaugurazione della ristrutturazione di Angelo Rasori.', ['S-W-SANVITALE'])] },
  Q21194498: { name: 'Palazzo Soragna', phases: [c(1550)], date: [d('metà del Cinquecento', 1550, null, 'I Dalla Rosa costruiscono il palazzo originario.', ['S-W-SORAGNA']), d('1795', 1795, null, 'Ristrutturazione neoclassica di Angelo Rasori.', ['S-W-SORAGNA'])] },
  Q3889976: { name: 'Palazzo Dalla Rosa Prati', phases: [c(1222)], date: [d('1222', 1222, null, 'Il palazzo medievale degli Adami è già attestato; facciata neoclassica della seconda metà del Settecento.', ['S-W-DALLAROSA'])] },
  Q21194503: { name: 'Palazzo Tarasconi', phases: [c(1590)], date: [d('fine del Cinquecento', 1590, null, 'Scipione e Alessandro Tarasconi fanno costruire il palazzo, ampliato dopo il 1604.', ['S-W-TARASCONI'])] },
  Q21194486: { name: 'Palazzo Rangoni Farnese', phases: [c(1610)], date: [d('verso il 1610', 1610, null, 'I Rangoni ricostruiscono il palazzo e ne innalzano la facciata.', ['S-W-RANGONI'])] },
  Q56508047: { name: 'Torrione visconteo', phases: [c(1356)], date: [d('1356', 1356, null, 'Torre viscontea a difesa della testa del ponte (catalogo: «Torrione del Giardino»).', ['S-CAT-TORRIONE'])] },
};

// Write one record per line to match the surrounding data.
const ids = new Set(ric.sources.map((x) => x.id));
const newEntries = sources.filter((x) => !ids.has(x.id));
let i = rows.findIndex((x) => x.includes('"fonti": ['));
let j = i + 1;
while (!rows[j].trim().startsWith(']')) j++;
if (newEntries.length && !rows[j - 1].trimEnd().endsWith(',')) rows[j - 1] += ',';
rows.splice(j, 0, ...newEntries.map((x, n) => `    ${JSON.stringify(x)}${n < newEntries.length - 1 ? ',' : ''}`));
const ic = rows.findIndex((x) => x.includes('"correzioni": {'));
let additions = 0;
for (const [q, v] of Object.entries(corrections)) {
  // Existing research corrections take precedence.
  if (ric.corrections[q]) continue;
  rows.splice(ic + 1, 0, `    "${q}": ${JSON.stringify({ ...v, validate: 'verifica del 13/11/2026' })},`);
  additions++;
}
const text = rows.join('\n');
JSON.parse(text);
writeFileSync(file, text);
console.log(`fonti nuove ${newEntries.length}, correzioni nuove ${additions}`);
