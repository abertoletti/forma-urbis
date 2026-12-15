# Bologna · Piazza Maggiore

Formato del pacchetto: **2.1**. [Percorso del contributore](../../GET_STARTED.md). Stato: **bozza**. Tutte le decisioni sono `proposed`. Nessuna è accettata.

Primo pacchetto di città per Bologna. Non prosegue [trials/bologna](../../trials/bologna/README.md): quella cartella è un collaudo del protocollo sulla sola Garisenda, con origine sulla torre e con decisioni accettate dal contributore del collaudo. Questo pacchetto parte da Piazza Maggiore e non riusa quegli identificatori.

## Avvio della città

| Campo | Valore | Base |
| --- | --- | --- |
| ID | `bologna` | Nome del comune, come `parma` e `modena`. |
| ISTAT | `037006` | `src/landing/cities.json`. |
| Origine | `[11.34311, 44.49369]` (longitudine, latitudine) | Centroide shoelace dell'anello esterno della relation OSM [12719090](https://www.openstreetmap.org/relation/12719090) (Piazza Maggiore, `place=square`, v5), ways 25695243 e 943545461. Centroide non arrotondato 11.34311220, 44.49368725. Estrazione API del 15 dicembre 2026. |
| Anni | 1041–2026 | Dal contratto del 1041 che cita una casa con portico fino a oggi, così gli edifici ancora in piedi restano visibili. |
| Anno di apertura | 1663 | Primo anno in cui San Petronio è disegnato con la pianta di oggi. |

L'origine è una proposta per la revisione di avvio. I contributi successivi dovrebbero tenerla ferma.

## Base di tutta la città storica

L'estratto OpenStreetMap del 15 dicembre 2026 copre il centro dentro la terza cerchia (circa 44,482–44,508 nord, 11,324–11,363 est): 14335 edifici, 2792 strade, 88 superfici e i canali Reno, Savena, Moline, Navile e Cavaticcio. È la base contemporanea del protocollo. Dal riallineamento su `main` del 15 dicembre 2026 quella base è disegnata ad altezza piena in ogni anno e senza figure animate. Non è il tessuto medievale: si spegne dal menu dei livelli.

| Pezzo storico | In scena |
| --- | --- |
| Cerchia di selenite | Solo un'ipotesi riferita (metà del VII secolo). Nessuna pianta. |
| Torresotti | Dal 1176. Quattro porte con edificio mappato. Nessun circuito continuo. |
| Terza cerchia | Dal 1226 una fascia bassa (legno e terrapieno, altezza schematica). Dal 1327 la stessa fascia a 8 metri, quota di una sezione. Anello che unisce le dodici porte: circa 382 ettari di controllo, contro 420 in Galli e 400 nella pagina del Comune. |
| Porte | Dieci segnaposti dal 1390. San Mamolo e Sant'Isaia spariscono nel 1902. |
| Demolizione | Delibera riferita al 27 dicembre 1901. Il 20 gennaio 1902 l'anello schematico esce di scena. Restano due ways OSM: «Mura di Porta Lame» e un tratto senza nome a nord-est. Non sono l'elenco dei superstiti. |
| Portici | Un segnaposto, non un portico. Casa con portico citata nel 1041 fuori Porta Ravegnana. Nel 1250, secondo Bocchi, un'altezza minima non misurata in metri. Nel 1288 la rubrica obbliga a fare e mantenere il portico dove era già consueto. I portici di oggi restano senza data. |

## Che cosa si può esplorare

La pagina è `cities/bologna/`. La scena è `centro` e si apre nel 1663, con la cinta ancora in piedi e San Petronio disegnato. La telecamera inquadra tutta la cerchia.

| Luogo | In scena |
| --- | --- |
| Piazza Maggiore | Solo un segnaposto, nel 1210, per l'apertura che Grandi colloca nei primi anni del Duecento. Non è la media di due date. Nel 1203 Bocchi legge una terminazione davanti al primo palazzo pubblico, non l'ultimazione scritta dalla pagina del Comune. |
| Torre degli Asinelli | Cantiere 1075–1100 riferito da Marchi, a 60 metri. Dal 1300, ultimo anno del periodo senza data, è alta 97,2 metri. Il 1200, che era una media, non si usa. Incendio nel 1398. Rocchetta in muratura nel 1488. |
| Torre Garisenda | Stesso intervallo 1075–1100: Marchi la vuole di pochi anni anteriore, senza un numero da sottrarre. La decisione di abbatterla nel 1293 è un evento: la torre resta. Dal 1353 l'altezza è 48 metri. Il fusto resta verticale. |
| Palazzo di Re Enzo | Presente dal 1249, pianta di oggi, altezza schematica 16 metri. È il palazzo «appena terminato» di Grandi, distinto dalla terminazione del 1203. |
| Palazzo del Podestà e Torre dell'Arengo | Presenti dal 1201, primo anno del XIII secolo delle schede. Il 1250, media del secolo, non si usa. I lavori di facciata sono eventi nel 1484 e nel 1494, senza una pianta nuova. |
| Torre dell'Orologio | Presente dall'anno convenzionale 1210, a 46 metri compresa la lanterna. Evento dell'orologio nel 1451. |
| Palazzo d'Accursio | Evento di acquisto nel 1286. Pianta di oggi dal 1425. Le ali successive non sono staccate. |
| Basilica di San Petronio | Eventi nel 1390, 1393, 1401 e 1530, e nessun volume fino al 1663. Il campanile del 1481–1492 (65 metri) è un'affermazione senza posizione. |
| Palazzo dei Notai | Pianta di oggi dal 1381. |
| Fontana del Nettuno | Vasca in cantiere nel 1563–1566. Il gruppo in bronzo non è modellato. |
| Loggia della Mercanzia | Un punto per l'incarico del 1384, non un edificio. |
| Basilica di San Francesco | Cantiere 1236–1263 sulla pianta di oggi, fuori dai torresotti. Consacrazione nel 1254, ancora in cantiere. Altezza 18 metri schematica. |
| Basilica di San Domenico | Presente dal 1221, anno della voce Treccani e della scheda che la fa iniziare subito dopo la morte di Reginaldo. Il cartiglio 1228–1240 resta la lettura alternativa e non è mescolato a questo avvio. Arca nel 1267. Altezza 18 metri schematica. |
| Santo Stefano | Presente dall'anno convenzionale 1100 (edifici in massima parte dei secoli XI-XII). Restauro di Faccioli nel 1876, senza una pianta nuova. |
| Archiginnasio | Cantiere 1562–1563 sul punto della biblioteca in Piazza Galvani. Manca la sagoma del palazzo in questo estratto. Teatro anatomico nel 1637, senza volume. |
| Portici | Segnaposto della norma, 40 metri a nord dell'origine. Non è la casa del 1041 e non data i portici di oggi. |
| Lacerti di mura | Dal 1327, e ancora nel 1903, due tratti OSM. L'anello schematico in quell'anno non c'è più. |

Si sposta la linea del tempo, oppure si apre un indirizzo come `#year=1114&scene=centro&place=torre-garisenda`. Per le chiese: `#year=1254&scene=centro&place=san-francesco`.

## Anni controllati con il comando di stato

La validazione in bozza passa. La validazione di pubblicazione fallisce, come deve, finché le decisioni sono `proposed`.

| Anno | Esito |
| --- | --- |
| 1175 / 1176 | Torresotti assenti, poi presenti. |
| 1225 / 1226 | Circla assente, poi in cantiere con avanzamento 0. |
| 1326 / 1327 | Fascia bassa quasi completa, poi assetto murario alto 8 metri. |
| 1389 / 1390 | Porte assenti, poi presenti. San Petronio ha la prima pietra e ancora nessun volume. |
| 1901 / 1902 / 1903 | Cinta presente con la delibera, poi assente. San Mamolo assente dal 1902. San Felice resta. I due lacerti OSM restano. |
| 1074 | Nessun volume delle torri. |
| 1075 | Entrambe in cantiere, avanzamento 0, non ancora visibili. |
| 1087 | Entrambe visibili, avanzamento circa 0,5, ancora all'altezza iniziale. |
| 1100 e 1299 | Entrambe presenti a 60 metri. |
| 1300 | L'Asinelli passa all'assetto di 97,2 metri. La Garisenda resta a 60. |
| 1210 | Compare la Torre dell'Orologio. Il segnaposto della piazza ha l'evento di apertura e nessun volume. |
| 1200 / 1201 | Podestà e Arengo assenti, poi presenti. |
| 1248 / 1249 | Re Enzo assente, poi presente. |
| 1286 | Evento di acquisto su Palazzo d'Accursio. La grande pianta è ancora assente. |
| 1293 | Solo l'evento sulla Garisenda. L'altezza resta 60 metri. |
| 1352 / 1353 | Garisenda a 60 metri, poi l'assetto abbassato a 48. |
| 1380 / 1381 | Notai assente, poi presente. |
| 1384 | Evento della Mercanzia, senza volume. |
| 1389 / 1390 | Evento della prima pietra di San Petronio, ancora senza volume. |
| 1393, 1401, 1530 | Altri eventi su San Petronio, ancora senza volume. |
| 1424 / 1425 | Palazzo d'Accursio assente, poi presente. |
| 1451 | Evento dell'orologio. La torre era già disegnata a 46 metri. |
| 1488 | Evento della rocchetta. La geometria dell'Asinelli non cambia. |
| 1562 / 1563 / 1565 / 1566 | Fontana assente, poi avanzamento 0, poi circa 0,67, poi presente. |
| 1662 / 1663 | San Petronio assente, poi presente con la pianta di oggi. |
| 1099 / 1100 | Santo Stefano assente, poi presente con l'anno convenzionale. |
| 1220 / 1221 | San Domenico assente, poi presente con la pianta di oggi. Il cartiglio 1228–1240 non è una fase. |
| 1235 / 1236 / 1254 / 1262 / 1263 | San Francesco assente, poi in cantiere. Nel 1254 è visibile e ha la consacrazione. Nel 1262 è ancora in cantiere. Nel 1263 è presente. |
| 1041, 1250, 1288 | Eventi del segnaposto dei portici. Nessun volume. |
| 1326 / 1327 | Lacerti assenti, poi presenti insieme alla muratura della circla. |
| 1561 / 1562 / 1563 | Archiginnasio assente, poi in cantiere con avanzamento 0, poi presente. |
| 1875 / 1876 | Santo Stefano già presente. Nel 1876 ha l'evento del restauro. |
| 2026 | Gli stessi volumi del 1663, più le chiese, l'Archiginnasio e i due lacerti. I restauri successivi non sono fasi. |

Le date di facciata 1484 e 1494 sono eventi della scena. Non cambiano il solido del Podestà.

## Fonti lette

Claudio Galli, Matteo Grilli e Fabio Lugli, *Contributo per una conoscenza analitica delle mura bolognesi*, convegno di Ferrara, 2006. Comune di Bologna, pagina del nono centenario sulla terza cerchia, 13 gennaio 2016. Biblioteca Salaborsa, scheda del 20 gennaio 1902. R. Grandi, *Bologna*, Enciclopedia dell'Arte Medievale, 1992. Augusta Ghidiglia Quintavalle, *Antonio di Vincenzo*, Dizionario Biografico degli Italiani, vol. 3, 1961. Comune di Bologna, scheda Art Bonus delle Due Torri. Marchi, Bertolini, Gottardi, Amorosi e Bruno, ECSMGE 2019. Fondazione Bologna Welcome: scheda delle Due Torri, articolo del 4 maggio 2022, scheda della Fontana del Nettuno. Opificio delle Pietre Dure, nota storica sulla facciata di San Petronio. Comune di Bologna, pagina dei Portici su San Petronio. Biblioteca Salaborsa: schede di San Petronio, del Podestà, di Palazzo d'Accursio e pagina sulla storia di Sala Borsa. Origine di Bologna, trascrizione di Guidicini sulla prima pietra. Wikisource, *Inferno* XXXI, vv. 136–138. Estratto OpenStreetMap del 15 dicembre 2026.

Francesca Bocchi, *I portici di Bologna dall'origine degli studi a Patrimonio Unesco*, articolo letto in PDF. Comune di Bologna, pagina dei Portici su Biblioteca Salaborsa, 6 ottobre 2023. Sito della Biblioteca dell'Archiginnasio, pagina «Il palazzo» aggiornata il 1 dicembre 2026. Antonio Marson Franchini, pagina del nono centenario «Una nuova immagine per la città», 14 marzo 2016. Biblioteca Salaborsa: schede del convento e della basilica di San Francesco, della basilica di San Domenico, cartiglio di San Domenico, scheda dei restauri in Santo Stefano del 1876. Voce «Bologna» dell'Enciclopedia Treccani in linea.

I libri nominati da queste pagine e non aperti sono nei record: Bergonzoni 1991, Roversi 1985 e 1989, Fanti 2005, Poli 2002, Conti 1756, Fasoli e Sella 1939, Frati 1869, Feo 2001, Bocchi 1997, Fini 2007, Ricci e Zucchini, Bernabei 1995, Bottino e Caliceti 2006, Guidicini 1869.

## Ancora aperto

- Le date in conflitto seguono la gerarchia del proprietario, perché il protocollo non ne ha una: non si mediano gli anni. Il valore scelto è in una affermazione nuova quando sostituisce il precedente; la decisione vecchia è `superseded`.
- Il cantiere delle torri in scena è 1075–1100, intervallo di termoluminescenza riferito da Marchi et al. 2019. Bergonzoni 1991 non è stato aperto. Art Bonus resta a 1109–1119, come lettura istituzionale.
- L'innalzamento dell'Asinelli non ha un anno. Il 1300 chiude il periodo «fra XII e XIII secolo» di Marchi. Il 1200 non si usa.
- Il taglio della Garisenda resta il 1353 e 48 metri di Marchi et al. 2019. Lo stesso paper scrive anche 1350. Art Bonus scrive 1355 e 47 metri. Bologna Welcome scrive anche 47,50 metri.
- Il 1203 di Bocchi è una terminazione davanti a un palazzo già esistente. Il 1249 di Grandi resta il completamento del palazzo di Re Enzo. La pagina del Comune, che dice ultimato nel 1203, non è la lettura navigata.
- San Domenico compare nel 1221. Il cartiglio 1228–1240 non è fuso con quell'avvio.
- La demolizione del 1902 resta parziale. L'anello schematico esce tutto di scena. Restano due tracciati OSM, non confrontati con le tavole del Conti.
- San Petronio nel 1401 ha due campate già costruite e nessuna pianta quotata. Non si taglia l'anello attuale.
- I versi di Dante, nella trascrizione Wikisource con la grafia *Carisenda*, mostrano la pendenza e non la misurano. Il modello è verticale perché il kit di forme condiviso non ha un prisma inclinato.
- Il poligono dell'Asinelli è di circa 15 metri di lato e probabilmente include la base: il fusto è troppo largo. La pianta della Garisenda è l'ingombro di oggi, circa 8,1 per 7,5 metri, non il blocco di fondazione di 8,75 metri.
- San Petronio non ha una pianta intermedia. I 130 metri pubblicati e l'asse OSM di circa 136 metri sono registrati entrambi e non sono stati forzati a coincidere. L'altezza della navata qui è ignota: 24 metri sono schematici.
- I 16 metri dei palazzi, il tag di 40 metri dell'Arengo, il tag di 14 metri di Accursio (con sei piani) e quello di 14 metri dei Notai sono scelte di resa. La Torre dell'Orologio usa 46 metri da una scheda turistica; OSM segna 20 metri.
- 1286 e 1287 non concordano sull'acquisto comunale. Il progetto di Fieravanti per il Podestà è affermato in una scheda e qualificato con «forse» nell'altra.
- Letti e non ancora messi in fase: Androino nel 1360 e nel 1365, il lato nord intorno al 1245, il cortile del 1509, le ali di metà Cinquecento, il giardino di Aldrovandi nel 1568, Sala Borsa nel 1883–1886, il rivestimento marmoreo del 1556, e la vita successiva dell'orologio (1498, 1773, 1796, 1885–1887).

## Fuori da questa bozza

Le torri Galluzzi, Prendiparte e Azzoguidi hanno un tag di altezza in OSM e non una data di cantiere letta: non sono volumi. Il castello di Galliera del 1327–1334 non è modellato, perché l'edificio OSM ancora in piedi non è quel castello distrutto. I portici di oggi, i canali e la cerchia di selenite restano senza fase geometrica. La basilica romana sotto Sala Borsa è descritta dalla biblioteca (circa 20–22 per 70 metri) e non è disegnata, perché questa bozza non ne fissa l'orientamento.

## Controllo

```sh
node tools/city.mjs validate cities/bologna/city.json
node tools/city.mjs state cities/bologna/city.json 1114
node tools/city.mjs state cities/bologna/city.json 1352
node tools/city.mjs state cities/bologna/city.json 1353
node tools/city.mjs details cities/bologna/city.json 1353 garisenda
node tools/city.mjs validate cities/bologna/city.json --publication   # fallisce: decisioni proposed
npm run city -- preview cities/bologna/city.json
```
