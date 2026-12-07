// Run node tools/documented-construction.mjs PROJECT_DIRECTORY to update the documented construction records.
import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2];
const f = `${root}/scenes/research/dated-structures.json`;
const rows = readFileSync(f, 'utf8').split('\n');
const ric = JSON.parse(rows.join('\n'));

const F = (id, title, url, reliability, content) => ({ id, type: reliability === 'W' ? 'Enciclopedia' : reliability === 'A' ? 'Catalogo' : 'Fonte secondaria', title, reliability, url, content });
const sources = [
  F('S-ICCD-ANNUNZIATA', 'Catalogo generale dei Beni Culturali, Chiesa della SS. Annunziata, Parma (ICCD10015603)', 'https://sigecweb.beniculturali.it/sigec/item/print/ICCD10015603', 'A', 'Chiesa ellittica di G. B. Fornovo, 1566–1626.'),
  F('S-W-ANNUNZIATA', 'Chiesa della Santissima Annunziata (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Chiesa_della_Santissima_Annunziata_(Parma)', 'W', 'Prima pietra 4 giugno 1566; completamento nel XVII secolo.'),
  F('S-W-QUARTIERE', 'Chiesa di Santa Maria del Quartiere, Wikipedia', 'https://it.wikipedia.org/wiki/Chiesa_di_Santa_Maria_del_Quartiere', 'W', 'Prima pietra 1604, completata nel 1619.'),
  F('S-W-SPIETRO', 'Chiesa di San Pietro (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Chiesa_di_San_Pietro_(Parma,_capoluogo)', 'W', 'Chiesa gotica 1418–1492; ricostruzione dal 1707, facciata di Petitot 1760–62.'),
  F('S-W-SCRISTINA', 'Chiesa di Santa Cristina (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Chiesa_di_Santa_Cristina_(Parma)', 'W', 'Ricostruzione dei Teatini 1649–1662; il Catalogo conferma l’avvio verso il 1649.'),
  F('S-W-GRAZIE', 'Chiesa di Santa Maria delle Grazie (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Chiesa_di_Santa_Maria_delle_Grazie_(Parma)', 'W', 'Prima pietra 1 giugno 1617; presa di possesso nel 1621.'),
  F('S-W-SGIUSEPPE', 'Chiesa di San Giuseppe (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Chiesa_di_San_Giuseppe_(Parma)', 'W', 'Ricostruzione 1626–1666 su progetto di Girolamo Rainaldi.'),
  F('S-W-SROCCO', 'Chiesa di San Rocco (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Chiesa_di_San_Rocco_(Parma)', 'W', 'Chiesa avviata nel 1528; ricostruzione 1737–1750.'),
  F('S-CAT-SVITALE', 'Catalogo generale dei Beni Culturali, Chiesa di S. Vitale, Parma (0800244264)', 'https://catalogo.beniculturali.it/detail/ArchitecturalOrLandscapeHeritage/0800244264', 'A', 'Chiesa barocca, circa 1651–1676.'),
  F('S-MIC-PILOTTA', 'Complesso monumentale della Pilotta, Ministero della Cultura', 'https://cultura.gov.it/luogo/complesso-monumentale-della-pilotta-1', 'A', 'Primo corpo (Corridore) con ogni probabilità intorno al 1583; il palazzo non fu mai completato.'),
  F('S-W-PODESTA', 'Palazzo del Podestà (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Palazzo_del_Podestà_(Parma)', 'W', 'Costruito 1221–1240 sotto il podestà Torello da Strada.'),
  F('S-PD-VESCOVILE', 'Palazzo vescovile, Piazza Duomo Parma', 'https://www.piazzaduomoparma.com/en/?p=24', 'B', 'Nucleo del vescovo Cadalo 1045–1055; facciata del vescovo Grazia 1232–1234.'),
  F('S-CAT-UNIVERSITA', 'Catalogo generale dei Beni Culturali, Palazzo dell’Università, Parma (0800243302)', 'https://catalogo.beniculturali.it/detail/ArchitecturalOrLandscapeHeritage/0800243302', 'A', 'Collegio dei Gesuiti, circa 1654.'),
  F('S-W-UNIVERSITA', 'Palazzo dell’Università (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Palazzo_dell%27Universit%C3%A0_(Parma)', 'W', 'Collegio dei Gesuiti portato a termine intorno al 1730.'),
  F('S-W-CASSA', 'Palazzo della Cassa di Risparmio (Parma), Wikipedia', 'https://it.wikipedia.org/wiki/Palazzo_della_Cassa_di_Risparmio_(Parma)', 'W', 'Sede di Luigi Broggi e Cesare Nava, 1913–1915 (1912–1915 nella voce Palazzi di Parma).'),
  F('S-ICCD-PALLAVICINO', 'Catalogo generale dei Beni Culturali, Palazzo Pallavicino, Parma (ICCD10017544)', 'https://sigecweb.beniculturali.it/sigec/item/print/ICCD10017544', 'A', 'Ristrutturazione barocca dal 1646, facciata 1705, completamento 1713.'),
  F('S-W-PALLAVICINO', 'Palazzo Pallavicino, Wikipedia', 'https://it.wikipedia.org/wiki/Palazzo_Pallavicino', 'W', 'Nucleo originario 1471–1476 (palazzo Sforza di Santa Fiora).'),
  F('S-RPBW-PAGANINI', 'Auditorium Niccolò Paganini, Fondazione Renzo Piano', 'https://www.fondazionerenzopiano.org/it/project/auditorium-niccolo-paganini/', 'A', 'Conversione dell’ex zuccherificio Eridania, 1999–2001.'),
  F('S-ER-VERDI', 'Monumento a Verdi, Catalogo del patrimonio culturale dell’Emilia-Romagna', 'https://bbcc.regione.emilia-romagna.it/samira/api/print/card/170098', 'A', 'Monumento di Lamberto Cusani ed Ettore Ximenes, 1913–1920; danneggiato nel 1944.'),
  F('S-PI-NAZIONI', 'Ponte Bottego, progetto di ampliamento (Parmaitaly)', 'http://www.parmaitaly.com/ponte-bottego.html', 'B', 'Allargamento con due ponti ad archi in acciaio, novembre 2005 – maggio 2007.'),
  F('S-TCI-OLTRETORRENTE', 'Parma: l’Oltretorrente, Touring Club Italiano / Emilia-Romagna Turismo', 'https://emiliaromagnaturismo.it/it/tci-itinerari/parma-l-oltretorrente', 'B', 'Ponte Bottego del 1890; Ponte Italia del 1901; i lungoparma.'),
  F('S-PI-NORD', 'Ponte Europa / Ponte Nord (Parmaitaly)', 'http://www.parmaitaly.com/ponte-nord.html', 'B', 'Lavori da febbraio 2010 a febbraio 2012.'),
];

// Phase codes distinguish appearance, construction progress and restoration of a standing building.
const c = (year, precision = "estimated") => ({ type: "appearance", year, precision });
const k = (from, a, label, precision = "documented") => ({ type: "construction", from, a, start_value: 0, end_value: 1, precision, label });
const r = (from, a, label, precision = "documented") => ({ type: "construction", from, a, start_value: 1, end_value: 1, precision, label });
const d = (label, year, end_year, text, sourcesD) => ({ label, year, ...(end_year ? { end_year } : {}), text, sources: sourcesD });

const corrections = {
  Q3669176: { name: 'Chiesa della Santissima Annunziata', dome: { radius: 9, drum: 4, h: [17, 34] }, phases: [k(1566, 1626, 'Nuova chiesa di Fornovo')], date: [d('1566–1626', 1566, 1626, 'Nuova chiesa a pianta ellittica di Giovan Battista Fornovo (prima pietra 4 giugno 1566); finiture e affreschi delle cupole fino agli anni Trenta del Seicento.', ['S-ICCD-ANNUNZIATA', 'S-W-ANNUNZIATA'])] },
  Q3673015: { name: 'Chiesa di Santa Croce', phases: [c(1222), r(1635, 1666, 'Trasformazione seicentesca')], date: [d('1222', 1222, null, 'Chiesa romanica consacrata dal vescovo Grazia.', ['S-W-SANTACROCE']), d('1635–1666', 1635, 1666, 'Trasformazione seicentesca: navate sopraelevate, presbiterio e cupola.', ['S-W-SANTACROCE'])] },
  Q3673762: { name: 'Chiesa di Santa Maria del Quartiere', dome: { radius: 7.5, drum: 5, h: [17, 33] }, phases: [k(1604, 1619, 'Nuova chiesa a pianta centrale')], date: [d('1604–1619', 1604, 1619, 'Chiesa a pianta centrale: prima pietra 1604, completata nel 1619.', ['S-W-QUARTIERE'])] },
  Q3671665: { name: 'Chiesa di San Pietro', phases: [c(1492), k(1707, 1762, 'Ricostruzione settecentesca')], date: [d('1418–1492', 1418, 1492, 'Ricostruzione gotica di Cristoforo Zaneschi.', ['S-W-SPIETRO']), d('1707–1762', 1707, 1762, 'La chiesa gotica viene demolita e ricostruita; facciata neoclassica di Petitot (1760–62).', ['S-W-SPIETRO'])] },
  Q3672987: { name: 'Chiesa di Santa Cristina', phases: [k(1649, 1662, 'Ricostruzione dei Teatini')], date: [d('1649–1662', 1649, 1662, 'Ricostruzione integrale dei Teatini; facciata rimasta incompiuta.', ['S-W-SCRISTINA'])] },
  Q3673977: { name: 'Chiesa di Santa Maria delle Grazie', phases: [k(1617, 1621, 'Nuova chiesa delle Stimmate')], date: [d('1617–1621', 1617, 1621, 'Prima pietra 1 giugno 1617; nel 1621 la confraternita ne prende possesso (fine lavori non indicata esplicitamente).', ['S-W-GRAZIE'])] },
  Q3670636: { name: 'Chiesa di San Giuseppe', phases: [k(1626, 1666, 'Ricostruzione di Rainaldi')], date: [d('1626–1666', 1626, 1666, 'Ricostruzione e ampliamento su progetto di Girolamo Rainaldi, rallentati dalla peste (1662 nell’infobox di Wikipedia).', ['S-W-SGIUSEPPE'])] },
  Q3671909: { name: 'Chiesa di San Rocco', phases: [c(1528), k(1737, 1750, 'Ricostruzione settecentesca')], date: [d('1528', 1528, null, 'Chiesa avviata per voto contro la peste.', ['S-W-SROCCO']), d('1737–1750', 1737, 1750, 'Ricostruzione diretta da Edelberto dalla Nave; campanile del 1754.', ['S-W-SROCCO'])] },
  Q3672178: { name: 'Chiesa di San Vitale', phases: [k(1651, 1676, 'Nuova chiesa barocca')], date: [d('1651–1676', 1651, 1676, 'Chiesa barocca di Cristoforo Rangoni detto Ficarelli, consacrata nel 1658 prima della fine dei lavori.', ['S-CAT-SVITALE'])] },
  Q21194476: { name: 'Palazzo del Podestà', phases: [k(1221, 1240, 'Palazzo comunale gotico')], date: [d('1221–1240', 1221, 1240, 'Costruzione sotto il podestà Torello da Strada (1221–1223 nel Catalogo, scheda forse riferita a un altro palazzo).', ['S-W-PODESTA'])] },
  Q16268603: { name: 'Palazzo vescovile', phases: [k(1045, 1055, 'Nucleo del vescovo Cadalo', "estimated"), r(1232, 1234, 'Facciata del vescovo Grazia')], date: [d('1045–1055', 1045, 1055, 'Primo nucleo voluto dal vescovo Cadalo (date discordanti nelle fonti).', ['S-PD-VESCOVILE']), d('1232–1234', 1232, 1234, 'Facciata romanica su piazza Duomo e sopraelevazione del lato ovest.', ['S-PD-VESCOVILE'])] },
  Q20008381: { name: 'Palazzo dell’Università', phases: [k(1654, 1730, 'Collegio dei Gesuiti', "estimated")], date: [d('1654–1730', 1654, 1730, 'Collegio dei Gesuiti: avvio verso il 1654 (1659 per Wikipedia), compiuto intorno al 1730.', ['S-CAT-UNIVERSITA', 'S-W-UNIVERSITA'])] },
  Q22071373: { name: 'Palazzo della Cassa di Risparmio', phases: [k(1913, 1915, 'Nuova sede di Broggi e Nava')], date: [d('1913–1915', 1913, 1915, 'Nuova sede su progetto di Luigi Broggi e Cesare Nava.', ['S-W-CASSA'])] },
  Q16268601: { name: 'Palazzo Pallavicino', phases: [c(1476), r(1646, 1713, 'Ristrutturazione barocca')], date: [d('1471–1476', 1471, 1476, 'Nucleo originario, palazzo Sforza di Santa Fiora.', ['S-W-PALLAVICINO']), d('1646–1713', 1646, 1713, 'Ristrutturazione barocca del marchese Alfonso Pallavicino: facciata 1705, completamento 1713.', ['S-ICCD-PALLAVICINO'])] },
  Q3629506: { name: 'Auditorium Niccolò Paganini', phases: [c(1901), r(1999, 2001, 'Conversione di Renzo Piano')], date: [d('1999–2001', 1999, 2001, 'L’ex zuccherificio Eridania diventa auditorium su progetto di Renzo Piano; inaugurato il 15 novembre 2001.', ['S-RPBW-PAGANINI'])] },
  Q21076808: { name: 'Monumento a Giuseppe Verdi', phases: [k(1913, 1920, 'Monumento del centenario')], date: [d('1913–1920', 1913, 1920, 'Monumento di Lamberto Cusani con bronzi di Ettore Ximenes, inaugurato il 22 febbraio 1920; danneggiato nel 1944, ne resta l’ara.', ['S-ER-VERDI'])] },
};
const additions = {
  'ponte-nazioni': { phases: [c(1890), r(2005, 2007, 'Allargamento con due archi in acciaio')], date: [d('1890', 1890, null, 'Ponte Bottego.', ['S-TCI-OLTRETORRENTE']), d('2005–2007', 2005, 2007, 'Allargamento con due ponti ad archi in acciaio; dal 2007 Ponte delle Nazioni.', ['S-PI-NAZIONI'])] },
  'ponte-nord': { phases: [k(2010, 2012, 'Ponte abitabile di Vittorio Guasti')], date: [d('2010–2012', 2010, 2012, 'Ponte abitabile di Vittorio Guasti; tratto stradale inaugurato il 10 novembre 2012.', ['S-PI-NORD'])] },
};

// Keep a record per line when writing sources, corrections and additions.
const idSources = new Set(ric.sources.map((x) => x.id));
const addedSources = sources.filter((x) => !idSources.has(x.id));
let i = rows.findIndex((x) => x.includes('"fonti": ['));
let j = i + 1;
while (!rows[j].trim().startsWith(']')) j++;
if (addedSources.length && !rows[j - 1].trimEnd().endsWith(',')) rows[j - 1] += ',';
rows.splice(j, 0, ...addedSources.map((x, n) => `    ${JSON.stringify(x)}${n < addedSources.length - 1 ? ',' : ''}`));

const ic = rows.findIndex((x) => x.includes('"correzioni": {'));
for (const [q, v] of Object.entries(corrections)) {
  const existing = rows.findIndex((x, n) => n > ic && x.trimStart().startsWith(`"${q}":`));
  const row = `    "${q}": ${JSON.stringify(v)},`;
  if (existing >= 0) rows[existing] = row.replace(/,$/, rows[existing].trimEnd().endsWith(',') ? ',' : '');
  else rows.splice(ic + 1, 0, row);
}
for (const [id, v] of Object.entries(additions)) {
  const n = rows.findIndex((x) => new RegExp(`"id":\s*"${id}"`).test(x));
  if (n < 0) throw new Error(id);
  const end = rows[n].trimEnd().endsWith(',') ? ',' : '';
  const a = JSON.parse(rows[n].trim().replace(/,$/, ''));
  Object.assign(a, v);
  rows[n] = `    ${JSON.stringify(a)}${end}`;
}
const text = rows.join('\n');
JSON.parse(text);
writeFileSync(f, text);

// Apply the Pilotta changes to the city scene.
const fc = `${root}/scenes/parma-city.json`;
const city = JSON.parse(readFileSync(fc, 'utf8'));
const p = city.objects.find((o) => o.id === 'pilotta');
p.mode = "growth";
p.phases = [{ type: "construction", from: 1583, a: 1611, precision: "estimated", entry: 'c-pilotta-cantiere', label: 'Cantiere farnesiano, mai completato', note: 'Avvio «con ogni probabilità intorno al 1583» (MiC); i lavori si fermano nel 1611 (Wikipedia). La campagna principale di Ranuccio I è del 1602–1611.' }];
p.construction = { era: "earlyModern", workers: 8, crane: false, note: 'Ponteggi in legno e operai illustrano un cantiere di fine Cinquecento: non sono documentati per questo edificio.' };
p.labels = { ...p.labels, under_construction: 'In costruzione' };
const l = city.places.find((x) => x.id === 'pilotta');
if (!l.entries.includes('c-pilotta-cantiere')) l.entries.push('c-pilotta-cantiere');
city.additional_entries = city.additional_entries.filter((v) => v.id !== 'c-pilotta-cantiere');
city.additional_entries.push({ id: 'c-pilotta-cantiere', place_id: 'pilotta', category: "history", type: "constructionPeriod", time: { label: '1583 circa – 1611', precision: "interval", year_from: 1583, end_year: 1611 }, subject: 'Palazzo della Pilotta', evidence_or_hypothesis: 'Il Corridore è avviato con ogni probabilità intorno al 1583; Ranuccio I fa costruire su progetto di Simone Moschino i corpi attorno ai tre cortili (1602–1611). Il palazzo non fu mai completato.', described_precision: 'Intervallo con avvio probabile', reference: 'Ministero della Cultura, Complesso monumentale della Pilotta; Wikipedia', sources: ['C-MIC-PILOTTA'], url_main: 'https://cultura.gov.it/luogo/complesso-monumentale-della-pilotta-1', origin: { sheet: 'ricerca di sviluppo 12/11/2026', row: null }, validate: 'Raccolta il 12/11/2026; da verificare in redazione.' });
city.scene_sources = city.scene_sources.filter((x) => x.id !== 'C-MIC-PILOTTA');
city.scene_sources.push({ id: 'C-MIC-PILOTTA', type: 'Scheda istituzionale', represented_period: '1583–1611', title: 'Complesso monumentale della Pilotta, Ministero della Cultura', area: 'Parma', content: 'Primo corpo (Corridore) con ogni probabilità intorno al 1583; il palazzo non fu mai completato. Wikipedia: lavori sospesi nel 1611.', access_and_reuse: 'Pagina istituzionale consultabile.', url: 'https://cultura.gov.it/luogo/complesso-monumentale-della-pilotta-1' });
writeFileSync(fc, JSON.stringify(city, null, 1) + '\n');
console.log("sources", addedSources.length, "corrections", Object.keys(corrections).length, "additions", Object.keys(additions).length);
