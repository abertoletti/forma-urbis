# Bologna · Piazza Maggiore

Formato del pacchetto: **2.4**. [Percorso del contributore](../../GET_STARTED.md). Stato: **bozza**. Tutte le decisioni sono `proposed`. Nessuna è accettata. [Architecture and review notes](architecture.md).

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
| Torresotti | Dal 1176. Varco di Castiglione su scheda propria e tre porte puntuali. Nessun circuito continuo. |
| Terza cerchia | Dal 1226 una fascia bassa (legno e terrapieno, altezza schematica). Dal 1327 tratti interrotti alle porte, con quota di confronto di 8 metri. Anello che unisce le dodici porte: circa 382 ettari di controllo, contro 420 in Galli e 400 nella pagina del Comune. |
| Porte | Dieci posizioni dal 1390. Porta Lame ha una scheda autonoma e un fornice dal 1677. San Mamolo e Sant'Isaia restano nel 1902. I voti sono del 15 aprile e del 15 giugno 1903; i lavori sono del maggio e dell'estate 1903. |
| Demolizione | Delibera riferita al 27 dicembre 1901. Il 20 gennaio 1902 l'anello schematico esce di scena. Restano due ways OSM: «Mura di Porta Lame» e un tratto senza nome a nord-est. Non sono l'elenco dei superstiti. |
| Portici | Un segnaposto, non un portico. Casa con portico citata nel 1041 fuori Porta Ravegnana. Nel 1250, secondo Bocchi, un'altezza minima non misurata in metri. Nel 1288 la rubrica obbliga a fare e mantenere il portico dove era già consueto. I portici di oggi restano senza data. |

## Che cosa si può esplorare

La pagina è `cities/bologna/`. La scena è `centro` e si apre nel 1663, con la cinta ancora in piedi e San Petronio disegnato. La telecamera inquadra tutta la cerchia.

| Luogo | In scena |
| --- | --- |
| Piazza Maggiore | Solo un segnaposto, nel 1210, per l'apertura che Grandi colloca nei primi anni del Duecento. Non è la media di due date. Nel 1203 Bocchi legge una terminazione davanti al primo palazzo pubblico, non l'ultimazione scritta dalla pagina del Comune. |
| Torre degli Asinelli | Presente dal 1100, senza un cantiere e senza percentuale: la datazione è incerta. Dal 1300 è alta 97,2 metri. Incendio nel 1398. Rocchetta in muratura nel 1488. |
| Torre Garisenda | Presente dallo stesso 1100, senza anticiparla di un numero. La decisione di abbatterla nel 1293 è un evento: la torre resta. Dal 1353 l'altezza è 48 metri. La fase ribassata riprende la pendenza moderna. |
| Palazzo di Re Enzo | Presente dal 1249, pianta di oggi, altezza schematica 16 metri. È il palazzo «appena terminato» di Grandi, distinto dalla terminazione del 1203. Restauro dal 1905 e confronto con la loggia e la testata dal 1913. |
| Palazzo del Podestà e Torre dell’Arengo | Corpo schematico dal 1201. Cella campanaria di confronto dal 1453. Portico ultimato nel 1489 secondo il Comune, nuovo fronte dal 1494 secondo Salaborsa. |
| Torre dell’Orologio | Dal 1210 convenzionale, con fusto schematico. Quadrante e lanterna dal 1451 per convenzione, secondo indice dal 1869. Il Comune cita anche il 1444. |
| Palazzo d'Accursio | Evento di acquisto nel 1286. Pianta di oggi dal 1425. Le ali successive non sono staccate. |
| Basilica di San Petronio | Cantiere aperto dal 1390, messa nel 1392, valico nel 1393, due campate nel 1401 e incoronazione nel 1530. Ingombro attuale dal 1663. Rimane da localizzare il campanile. |
| Palazzo dei Notai | Avvio della parte antica nel 1381, sagoma attuale dalle finiture del 1421. Dal 1908 confronto con i quattro archi sul lato di San Petronio e il registro intermedio. |
| Fontana del Nettuno | Cantiere nel 1563–1566. Vasca, piedistallo, figura e tridente fino a circa 9 m. Putti schematici, figure inferiori omesse. |
| Loggia della Mercanzia | Avvio nel 1384, uso documentato nel 1391. Loggia di confronto limitata al fronte. |
| Basilica di San Francesco | Cantiere 1236–1263 sulla pianta di oggi, fuori dai torresotti. Consacrazione nel 1254, ancora in cantiere. Altezza 18 metri schematica. |
| Basilica di San Domenico | Reginaldo morì a Parigi nel febbraio 1220. San Domenico morì il 6 agosto 1221. L'ingrandimento è il 1228–1240. Arca nel 1267. Altezza 18 metri schematica. |
| Santo Stefano | Crocifisso dal 1100, Santo Sepolcro e Santi Vitale e Agricola dal 1150, entrambi anni di riferimento convenzionali. Restauri dal 1876 al 1895 circa. |
| Archiginnasio | Cantiere 1562–1563. Trenta arcate e doppia loggia sulla corte con ali semplificate. Teatro anatomico nel 1637, senza volume. |
| Torre Prendiparte | Presente dal 1200, ultimo anno del XII secolo indicato dalle fonti. Circa 58,5 metri. Carcere dal 1751. |
| Torre Azzoguidi | Presente dal 1200, ultimo anno del periodo indicato. Circa 61 metri. Venduta ai Muzzarelli nel 1486. |
| Torre Galluzzi | Presente dal 1257, secondo Griffoni. Nominata come torre nuova nel 1268. 30 metri, la quota della torre già mozzata. |
| Torri Artenisi, Riccadonna e Guidozagni | Artenisi dal 1141, con il crollo del 1201; Riccadonna attestata nel 1268; Guidozagni attestata nel 1270, solo un punto. Isolate nel 1916. La Guidozagni esce nel 1917, le altre due nel 1919. |
| Domus Magna dei Bentivoglio | Contorno del Guasto dal 1460 al 1506. Nel 1475 il palazzo era incompiuto. Demolizione nel 1507. |
| Teatro Comunale | Cantiere 1756–1763 sul Guasto. Facciata completata nel 1935–1936. |
| Palazzo Pepoli Vecchio | Lavori dal 1344 (1345 per Gozzadini). Volume di riferimento dal 1400. I due archi del 6 e del 6 bis sono visibili nella foto successiva al 1891 e datata entro il 1910 circa. Il 1910 è un limite di confronto. Il 1922 data solo il cancello. Un unico perimetro di confronto segue la strada, verificato con i civici e il fabbricato comunale 26576. |
| Casa Isolani | Presente dal 1300, ultimo anno del XIII secolo indicato dalle fonti. Restauro nel 1877. |
| Palazzo Sanuti Bevilacqua | Lavori dal 1477, palazzo attestato alla donazione del 1484. Concilio nel 1547. |
| Palazzo Ghisilardi | Cantiere 1484–1491. Restauro della facciata nel 1915. |
| Palazzo Fantuzzi | Lavori al fronte dal 1521, facciata attestata nel 1533 secondo le iscrizioni riferite. Scalone nel 1680. |
| Palazzo Poggi | Lavori dal 1549, fabbrica ancora in corso nel 1560. Istituto delle Scienze nel 1711, con finestre di confronto tratte da un’incisione settecentesca. Torre dell’osservatorio omessa. |
| Palazzo dei Banchi | Evento del primo portico nel 1407. Cantiere della facciata del Vignola 1565–1568. |
| Palazzo Magnani | Cantiere 1577–1592. |
| Palazzo Davia Bargellini | Cantiere 1638–1658. Museo dal 1920. |
| Palazzo Hercolani | Lavori dal 1793. L’affresco del 1799 attesta lo scalone. Sculture finite nel 1802. |
| Portici | Segnaposto della norma, 40 metri a nord dell'origine. Non è la casa del 1041 e non data i portici di oggi. |
| Lacerti di mura | Dal 1327, e ancora nel 1903, due tratti OSM. L'anello schematico in quell'anno non c'è più. |

Si sposta la linea del tempo, oppure si apre un indirizzo come `#year=1114&scene=centro&place=torre-garisenda`. Per le chiese: `#year=1254&scene=centro&place=san-francesco`.

## Anni controllati con il comando di stato

La validazione in bozza passa con la piattaforma 2.4. La validazione di pubblicazione fallisce, come deve, finché le decisioni sono `proposed`.

| Anno | Esito |
| --- | --- |
| 1175 / 1176 | Torresotti assenti, poi presenti. |
| 1225 / 1226 | Palancato assente, poi presente per intero, senza percentuale. |
| 1326 / 1327 | Palancato ancora intero, poi assente. La muratura è presente dal 1327. |
| 1389 / 1390 | Porte assenti, poi presenti. San Petronio ha la prima pietra e ancora nessun volume. |
| 1901 / 1902 / 1903 | Cinta presente con la delibera, poi assente. San Mamolo e Sant'Isaia sono ancora presenti nel 1902 e assenti nel 1903. San Felice resta. I due lacerti OSM restano. |
| 1099 / 1100 | Torri assenti, poi presenti per intero, senza percentuale di cantiere. |
| 1300 | L'Asinelli passa all'assetto di 97,2 metri. La Garisenda resta a 60. |
| 1202 / 1203 / 1210 | La piazza non è selezionabile nel 1202. Lo è dal 1203. Nel 1210 ha l'evento di apertura. |
| 1041 / 1383 / 1384 | La Mercanzia non è selezionabile nel 1041 né nel 1383. Compare con l'incarico del 1384. |
| 1200 / 1201 | Podestà e Arengo assenti, poi presenti. |
| 1248 / 1249 | Re Enzo assente, poi presente. |
| 1286 | Evento di acquisto su Palazzo d'Accursio. La grande pianta è ancora assente. |
| 1293 | Solo l'evento sulla Garisenda. L'altezza resta 60 metri. |
| 1352 / 1353 | Garisenda a 60 metri, poi l'assetto abbassato a 48. |
| 1380 / 1381 / 1421 | Notai con presenza ignota, poi cantiere aperto, infine volume di riferimento. |
| 1384 | Incarico e avvio della Mercanzia, avanzamento ignoto. Prima udienza documentata nella bozza nel 1391. |
| 1389 / 1390 | Evento della prima pietra di San Petronio, ancora senza volume. |
| 1392, 1393, 1401, 1530 | Testimonianze puntuali di uso o presenza di San Petronio. Il cantiere rimane aperto, senza frazione nota. |
| 1424 / 1425 | Palazzo d'Accursio assente, poi presente. |
| 1450 / 1451 / 1868 / 1869 | Sul fusto dell’Orologio appaiono il quadrante e la lanterna convenzionale, poi il secondo indice. |
| 1487 / 1488 | Appare la rocchetta in muratura dell’Asinelli. |
| 1562 / 1563 / 1565 / 1566 | Fontana assente, poi avanzamento 0, poi circa 0,67, poi presente. |
| 1662 / 1663 | San Petronio assente, poi presente con la pianta di oggi. |
| 1099 / 1100 | Santo Stefano assente, poi presente con l'anno convenzionale. |
| 1220 / 1221 | Eventi: morte di Reginaldo a Parigi, poi morte di san Domenico. La basilica non ha ancora volume. |
| 1227 / 1228 / 1240 | San Domenico assente, poi in cantiere, poi presente. |
| 1235 / 1236 / 1254 / 1262 / 1263 | San Francesco assente, poi in cantiere. Nel 1254 è visibile e ha la consacrazione. Nel 1262 è ancora in cantiere. Nel 1263 è presente. |
| 1041, 1250, 1288 | Eventi del segnaposto dei portici. Nessun volume. |
| 1326 / 1327 | Lacerti assenti, poi presenti insieme alla muratura della circla. |
| 1561 / 1562 / 1563 | Archiginnasio assente, poi in cantiere con avanzamento 0, poi presente. |
| 1140 / 1141 / 1201 | Artenisi assente, poi presente a 23 metri. Nel 1201 ha l'evento del crollo e la quota non cambia. |
| 1199 / 1200 | Prendiparte e Azzoguidi assenti, poi presenti con l'anno convenzionale. |
| 1256 / 1257 / 1268 / 1270 | Galluzzi assente, poi presente. Riccadonna presente dal 1268, il punto della Guidozagni dal 1270. |
| 1916 / 1917 / 1918 / 1919 | Tre torri presenti, poi due, poi nessuna dal 1919. Prendiparte, Azzoguidi e Galluzzi restano. |
| 1299 / 1300, 1343 / 1344 / 1400 | Casa Isolani dal 1300. Pepoli in cantiere dal 1344, volume convenzionale dal 1400. |
| 1459 / 1460 / 1475 / 1506 / 1507 | Domus Magna con presenza ignota, poi solo contorno fino al 1506. Dal 1507 il contorno scompare. |
| 1477 / 1484, 1521 / 1533, 1793 / 1799 | Sanuti Bevilacqua, Fantuzzi ed Hercolani passano dal cantiere aperto alla presenza attestata. |
| 1484 / 1487 / 1491 | Ghisilardi in cantiere con avanzamento 0, poi 0,43, poi presente. |
| 1549 / 1560, 1577 / 1592, 1638 / 1658 | Poggi passa dal cantiere aperto alla presenza attestata. Per Magnani e Davia Bargellini resta la progressione lineare. |
| 1407 / 1564 / 1567 / 1568 | Banchi: solo l'evento nel 1407, nessun volume fino al 1564, avanzamento 0,67 nel 1567, presente dal 1568. |
| 1755 / 1756 / 1760 / 1763 | Teatro Comunale non modellato, poi avanzamento 0, poi 0,57, poi presente. |
| 1875 / 1876 | Santo Stefano già presente. Nel 1876 ha l'evento del restauro. |
| 1877 / 1915 / 1936 / 2026 | Si aggiungono i rinforzi e le finestre di Casa Isolani, le bifore di Ghisilardi e la terrazza del Comunale. Nel 2026 restano visibili. |

Il passaggio al fronte del Podestà del 1494 è una configurazione distinta. Per le prove dei prospetti e gli avvisi di audit si vedano le [note di revisione](architecture.md).

## Fonti lette

Claudio Galli, Matteo Grilli e Fabio Lugli, *Contributo per una conoscenza analitica delle mura bolognesi*, convegno di Ferrara, 2006. Comune di Bologna, pagina del nono centenario sulla terza cerchia, 13 gennaio 2016. Biblioteca Salaborsa, scheda del 20 gennaio 1902. R. Grandi, *Bologna*, Enciclopedia dell'Arte Medievale, 1992. Augusta Ghidiglia Quintavalle, *Antonio di Vincenzo*, Dizionario Biografico degli Italiani, vol. 3, 1961. Comune di Bologna, scheda Art Bonus delle Due Torri. Marchi, Bertolini, Gottardi, Amorosi e Bruno, ECSMGE 2019. Fondazione Bologna Welcome: scheda delle Due Torri, articolo del 4 maggio 2022, scheda della Fontana del Nettuno. Opificio delle Pietre Dure, nota storica sulla facciata di San Petronio. Comune di Bologna, pagina dei Portici su San Petronio. Biblioteca Salaborsa: schede di San Petronio, del Podestà, di Palazzo d'Accursio e pagina sulla storia di Sala Borsa. Origine di Bologna, trascrizione di Guidicini sulla prima pietra. Wikisource, *Inferno* XXXI, vv. 136–138. Estratto OpenStreetMap del 15 dicembre 2026.

Francesca Bocchi, *I portici di Bologna dall'origine degli studi a Patrimonio Unesco*, articolo letto in PDF. Comune di Bologna, pagina dei Portici su Biblioteca Salaborsa, 6 ottobre 2023. Sito della Biblioteca dell'Archiginnasio, pagina «Il palazzo» aggiornata il 1 dicembre 2026. Antonio Marson Franchini, pagina del nono centenario «Una nuova immagine per la città», 14 marzo 2016. Biblioteca Salaborsa: schede del convento e della basilica di San Francesco, della basilica di San Domenico, cartiglio di San Domenico, scheda dei restauri in Santo Stefano del 1876. Voce «Bologna» dell'Enciclopedia Treccani in linea. Wikipedia in italiano, voci della basilica di San Domenico e di Reginaldo d'Orléans. Convento di San Domenico, pagina «I nostri santi». Biblioteca Salaborsa, scheda del 15 aprile 1903 sulle due porte. Trascrizione di Vianelli su Storia e Memoria di Bologna per Porta San Mamolo. Scheda fotografica della Fondazione Carisbo per Porta Sant'Isaia.

Per le torri gentilizie, lette il 21 dicembre 2026: Giovanni Gozzadini, *Delle torri gentilizie di Bologna*, 1875, nella trascrizione di Origine di Bologna. Schede ICCD dei negativi della Soprintendenza su via Mercato di Mezzo. Biblioteca Salaborsa, scheda del marzo 1919. Ritaglio del Catasto Gregoriano del 1835 e cartolina delle tre torri, nella pagina di Origine di Bologna su via Zibonerie. Schede Bologna Welcome e voci di Wikipedia in italiano sulle singole torri. Non aperti: Roversi 1989, Rivani 1966, Masetti Zannini 1918, Tassinari 1966, *Norma e Arbitrio* 2001.

Per i palazzi, letti il 21 dicembre 2026: Giuseppe Guidicini, *Cose notabili della città di Bologna*, nella trascrizione di Origine di Bologna, con i cartigli del Comune. Biblioteca Salaborsa, undici schede. Comune di Bologna, sei schede dei Portici. Armando Antonelli, saggio sulle dimore dei Bentivoglio, *I quaderni del m.æ.s.* XVIII, 2020. Dizionario Biografico degli Italiani, voci Pagno di Lapo Portigiani e Domenico Tibaldi. Regione Emilia-Romagna, scheda 26940 sul Teatro Comunale. Gozzadini 1875, voce Pepoli. Sei voci di Wikipedia in italiano. Non aperti: Bettini 2004 e 2009, Beseghi 1956 e 1957, Ceccarelli e Pascale Guidotti Magnani 2021, il diario di Gaspare Nadi.

I libri nominati da queste pagine e non aperti sono nei record: Bergonzoni 1991, Roversi 1985 e 1989, Fanti 2005, Poli 2002, Conti 1756, Fasoli e Sella 1939, Frati 1869, Feo 2001, Bocchi 1997, Fini 2007, Ricci e Zucchini, Bernabei 1995, Bottino e Caliceti 2006, Guidicini 1869.

## Ancora aperto

- Le date in conflitto seguono la gerarchia del proprietario, perché il protocollo non ne ha una: non si mediano gli anni. Il valore scelto è in una affermazione nuova quando sostituisce il precedente; la decisione vecchia è `superseded`.
- Le torri non hanno un cantiere. Sono disegnate dal 1100, ultimo anno della datazione 1075–1100 riferita da Marchi. Art Bonus resta 1109–1119. Non c'è una percentuale.
- L'innalzamento dell'Asinelli non ha un anno. Il 1300 chiude il periodo «fra XII e XIII secolo» di Marchi.
- Il taglio della Garisenda resta il 1353 e 48 metri di Marchi et al. 2019. Lo stesso paper scrive anche il 1350. Art Bonus scrive 1355 e 47 metri.
- Il 1203 di Bocchi è una terminazione. Il 1249 di Grandi resta il palazzo di Re Enzo. La piazza è selezionabile dal 1203.
- Reginaldo morì a Parigi nel febbraio 1220. San Domenico morì il 6 agosto 1221. L'ingrandimento della basilica è il 1228–1240.
- Porta San Mamolo: voto il 15 aprile 1903, demolizione nel maggio. Porta Sant'Isaia: voto il 15 giugno 1903, atterramento nell'estate.
- La demolizione del 1902 resta parziale. L'anello schematico esce tutto di scena. Restano due tracciati OSM, non confrontati con le tavole del Conti.
- San Petronio nel 1401 ha due campate già costruite e nessuna pianta quotata. Non si taglia l'anello attuale.
- I versi di Dante descrivono la pendenza della Garisenda senza misurarla. L’asse moderno è una semplificazione per la fase ribassata.
- La pianta OSM dell’Asinelli comprende la rocchetta. La nuova sezione del fusto usa 8,7 m. Per la Garisenda si usano 7,4 m alla base, distinti dal blocco di fondazione.
- San Petronio conserva l’asse OSM di circa 136 m, contro i 130 m pubblicati. I 51 m del prospetto non misurano la volta.
- I 16 metri dei palazzi, il tag di 40 metri dell'Arengo, il tag di 14 metri di Accursio (con sei piani) e quello di 14 metri dei Notai sono scelte di resa. La Torre dell'Orologio usa 46 metri da una scheda turistica; OSM segna 20 metri.
- 1286 e 1287 non concordano sull'acquisto comunale. Il progetto di Fieravanti per il Podestà è affermato in una scheda e qualificato con «forse» nell'altra.
- Guidozagni: Salaborsa data la demolizione all'aprile 1917. La scheda ICCD la mette fra le tre torri scomparse nel 1919 e riserva il 1917 alla torre Tantidenari. In scena vale il 1917, con il limite 1917-1919 dichiarato. Che l'avanzo demolito sia una delle due torri attestate nel 1270 è solo possibile, per Gozzadini.
- Artenisi e Riccadonna: le posizioni vengono dal Catasto Gregoriano registrato su quattro spigoli di oggi, con scarti fino a 1,7 metri. La mappa non segna le torri: l'assegnazione ai mappali è una deduzione, con un errore di circa 5-10 metri.
- Le altezze di Prendiparte, Azzoguidi e Galluzzi sono calcoli di Gozzadini sul numero dei ponti. Tutte e tre sono dette mozzate o un tempo più alte, senza un anno per il taglio.
- Le presenze successive all’avvio possono attestare una sola parte. A Poggi la vendita dei marmi del 1560 indica lavori in corso. A Hercolani l’affresco del 1799 prova l’esistenza dello scalone. Il resto della sagoma è estrapolato.
- Domus Magna: Guidicini dà al Guasto 194 per 410 piedi, circa 74 per 156 metri. L'isolato di oggi è più stretto e il contorno in scena segue le strade di oggi. Sante Bentivoglio muore nel 1462 per Guidicini, nel 1463 per Antonelli. Una parte del palazzo sarebbe rimasta in piedi: non si sa quale.
- Date in conflitto fra le fonti sui palazzi, senza medie: Pepoli 1344 o 1345; Ghisilardi 1483 o 1484; Fantuzzi 1517, 1521 o 1535; Poggi finito nel 1556 o ancora in lavorazione nel 1560; Bargellini 1631 o 1638; Magnani 1576 o 1577; Teatro Comunale 1750 nel cartiglio, 1756 nelle altre fonti.
- Le schede di Salaborsa ripetono spesso i cartigli del Comune: non valgono come due conferme.
- I palazzi con cortile Bevilacqua, Fantuzzi, Hercolani, Magnani e Poggi sono relations OSM e mancavano nella base contemporanea. Prima dell'anno di avvio il loro posto resta vuoto.
- Letti e non ancora messi in fase: Androino nel 1360 e nel 1365, il lato nord intorno al 1245, il cortile del 1509, le ali di metà Cinquecento, il giardino di Aldrovandi nel 1568, Sala Borsa nel 1883–1886, il rivestimento marmoreo del 1556, e la vita successiva dell'orologio (1498, 1773, 1796, 1885–1887).

## Fuori da questa bozza

Le altre torri medievali ancora in piedi (fra cui Scappi, Uguzzoni, Oseletti, Alberici, Lambertini, Catalani, Toschi e la Guidozagni di via Albiroli) e la torre Tantidenari, atterrata nel 1917, non sono in scena. Fra i palazzi mancano ancora, per esempio, Bentivoglio di via delle Belle Arti, Malvezzi Campeggi, Bolognini, Fava e Pepoli Campogrande. Il castello di Galliera del 1327–1334 non è modellato, perché l'edificio OSM ancora in piedi non è quel castello distrutto. I portici di oggi, i canali e la cerchia di selenite restano senza fase geometrica. La basilica romana sotto Sala Borsa è descritta dalla biblioteca (circa 20–22 per 70 metri) e non è disegnata, perché questa bozza non ne fissa l'orientamento.

## Riscontri cartografici e visivi

Il [registro dei civici](https://opendata.comune.bologna.it/explore/dataset/rifter_civici_pt/) e gli [edifici particellari](https://opendata.comune.bologna.it/explore/dataset/rifter_edif_pl/) del Comune di Bologna sono utilizzati secondo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Estrazione, proiezione e semplificazione locale del 21 dicembre 2026. Per le geometrie derivate da OpenStreetMap restano i crediti ai [contributori OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0.

Le [note di verifica](architecture.md) distinguono i conflitti con la base, le misure estrapolate, i punti privi di pianta e i riferimenti per ripetere le viste.

## Controllo

Per le verifiche del protocollo 2.4 su Palazzo Pepoli, Mercanzia e Torresotto di Castiglione, vedi le [note di revisione](architecture.md#protocol-24-changes-and-test-cases).

```sh
node tools/city.mjs validate cities/bologna/city.json
node tools/city.mjs state cities/bologna/city.json 1114
node tools/city.mjs state cities/bologna/city.json 1352
node tools/city.mjs state cities/bologna/city.json 1353
node tools/city.mjs details cities/bologna/city.json 1353 garisenda
node tools/city.mjs validate cities/bologna/city.json --publication   # fallisce: decisioni proposed
npm run city -- preview cities/bologna/city.json
```
