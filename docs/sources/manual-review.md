# Verifica manuale delle fonti (13 novembre 2026)

Questa verifica ricontrolla con ricerche indipendenti le date usate nella scena, dopo una fase di sviluppo rapida. Ogni affermazione è stata confrontata con almeno una fonte diversa da quelle già citate, preferendo cataloghi istituzionali (catalogo nazionale e SIGEC, catalogo del patrimonio dell'Emilia-Romagna, Ministero della Cultura, Archivio di Stato), enti dei luoghi (Fabbriceria, Teatro Regio) e pubblicazioni accademiche; Wikipedia è servita solo come riscontro.

La verifica automatica (riferimenti, coerenza fra fasi e fonti, duplicati, indirizzi) è in [automated-review.md](automated-review.md); il catalogo unico è `scenes/research/source-catalog.json` ([come è organizzato](README.md)).

## Riepilogo

| Gruppo | Controllate | Confermate | Corrette | Incerte |
|---|---|---|---|---|
| Piazza Duomo, Piazza Ghiaia, Teatro Regio | 39 | 34 | 3 | 2 |
| Monumenti della città, trasporti, carte | 41 | 28 | 8 | 5 |
| Popolazione e cinte murarie | 22 | 10 | 8 | 4 |
| Patrimonio datato solo da Wikidata (campione) | 39 | 10 | 26 | 3 |
| **Totale** | **141** | **82** | **45** | **14** |

Le scene principali reggono: delle 39 affermazioni su Duomo, Ghiaia e Regio, 34 sono confermate e spesso con date più precise (consacrazione del Duomo il 31 ottobre 1106, del Battistero il 25 maggio 1270, terremoto del 3 gennaio 1117). Gli errori più numerosi erano nel patrimonio generato da Wikidata, dove molte date erano segnaposto di secolo.

## Correzioni applicate

### Scene di dettaglio
| Voce | Prima | Dopo | Fonte |
|---|---|---|---|
| g-iconografia | dipinto di Drugman del 1839 | 1839 circa; l'esemplare di Palazzo Pitti è datato 1839–1846 | Scheda ICCD/SIGEC 14049828 |
| g-beccherie-1928 | «altre fonti indicano il 1930» | tolto: nessuna fonte per il 1930 | Scheda ICCD/SIGEC 14049828, E03 |
| g-box-1996 | fonte Wikipedia | catalogo regionale, inaugurazione 1° dicembre 1996 | Catalogo ER 151975 (C17) |
| r-1853 | restano sipario e soffitto di Borghesi | resta il sipario; al soffitto si aggiungono fascia purpurea e fregio dorato | Catalogo ER 26991 (C11) |
| Ponte romano | resti visibili dagli «anni Sessanta» (1965 convenzionale) | 1966; interramento citato dal catalogo, non da Meer | Wikipedia Pons Lapidis, Catalogo ER 261712 (C13) |

### Città
| Voce | Prima | Dopo | Fonte |
|---|---|---|---|
| t-1923 | inaugurazione del Tardini 16 settembre 1923 | 16 settembre 1924 (il campo compare nel 1924) | Parma Calcio 1913 |
| c-governatore-torre | «la torre civica crolla nel 1606 e viene ricostruita fino al 1762» | la torre crollata era quella civica del Palazzo del Comune; la torre del Governatore è del 1673 (Barattieri), ammodernata da Petitot nel 1760 | Wikipedia; SIGEC (C12) |
| c-ospedale-1471 | assetto attuale avviato nel 1471 | nel 1471 si riuniscono 59 ospedali minori; il complesso attuale si costruisce dal 1476 al 1517 | Wikipedia |
| c-pilotta-1583 | citava C02 | C02 è la scheda della sistemazione del piazzale, non della Pilotta: sostituita con Italia.it | MiC (C01), Italia.it |
| c-pilotta-cantiere | 1583–1611 | 1611 «circa»: compare solo in fonti turistiche | MiC, Italia.it |
| c-cittadella-cantiere | citava solo C05 | aggiunta C06 per «conclusa nei primi anni del Seicento» | Catalogo ER 197001 |
| t-1997 | «ulteriori lavori di ammodernamento» | installazione dei seggiolini individuali | StadiumDB |
| t-2019 | accordo 2019 dato per certo | solo un sito di tifosi lo riporta; incarico a Studio Zoppini nel febbraio 2021 | The Stadium Business |
| c-tram-2 | Traversetolo/Montecchio 1894–1940 | il ramo per Montecchio fu in servizio solo dal 1901 al 1934 (il tracciato OHM non lo separa) | Wikipedia |
| ci-colonia-romana | «nel VI secolo la città si restringe» | in età tardoantica, dopo un'alluvione del V secolo; le fonti divergono (Teodorico) | Treccani EAA, Marchi e Serchia 2021 |

### Popolazione e cinte
| Dato | Prima | Dopo | Fonte |
|---|---|---|---|
| 183 a.C. | 2.000 famiglie | 2.000 coloni con lotti di 8 iugeri | Livio XXXIX, 55 |
| 1545 | 19.532 | 19.592 (refuso) | Wikipedia (censimento farnesiano) |
| 1630 | da 30.000 a 13.000 (Wikipedia) | 1629: quasi 30.000; la peste ne uccide 16–18.000 | Manfredini e De Iasio 1998 |
| 1815, 1854 | circa 30.000; 45.673 | tolti: nessuna fonte li contiene | — |
| 1861 | 47.428, attribuito a Treccani | stesso valore (comune storico), fonte corretta; 68.284 ai confini attuali | Wikipedia; ISTAT |
| 1951 | 122.978 | stesso valore, con l'avviso che dal 1943 il comune include i comuni annessi | ISTAT |
| 2001 | 170.031 | 163.457 (censimento) | ISTAT, 14° censimento |
| Cinta del 1178 | «ampliamento del 1178» | «fossati del 1178»; le fonti la riferiscono a fronti diversi | Treccani 1935, Vescovi 2011 |
| Oltretorrente | 1212 | 1211 | Treccani 1935 |

### Patrimonio (date di Wikidata)
Corrette 25 delle 26 date sbagliate trovate, con la fonte in `scenes/research/dated-structures.json` (generatore `tools/verified-dates.mjs`). Esempi: San Benedetto da 1801 a 947 con la ricostruzione 1498–1501; Santa Maria degli Angeli da 1601 a 1562–1569; Santa Elisabetta da 1401 a 1662–1674; Sant'Andrea da 1201 a 1177; Torrione visconteo da 1301 a 1356 (catalogo). Non applicata: il Palazzo di Riserva (1687 contro il 1673 di un'altra voce di Wikipedia: le fonti divergono).

## Verifiche del 16/11/2026

Ricerche con verifica avversariale delle singole affermazioni (ogni affermazione riaperta sulla fonte).

| Tema | Esito | Cosa cambia in scena | Fonti |
|---|---|---|---|
| Cinta del 1169, lato verso il torrente | La città finiva sulla riva destra del vecchio corso: muri in ciottoli sulla sponda antica sotto il Palazzo dell’Agricoltura (1940), in piazzale Paër (1986), in strada al Ponte Caprazucca (1946–47). Riferirli al 1169 è una deduzione. | Il lato ovest corre 6 m a ovest di strada del Conservatorio e via Carducci, non più dentro il torrente | Gelichi, Storia di Parma (A); Treccani 1935 e EAM 1998 (A) |
| Oltretorrente (1211) | Il lato est tagliava il corso attuale | Segue la riva sinistra del corso di oggi | OpenStreetMap |
| Borgo di Capo di Ponte | Abitato prima delle mura, in continuità con l’età romana; forte espansione nella seconda metà del XII secolo; fosse 1178, mura 1211–12 | Case sparse lungo strada D’Azeglio e via Bixio dal 1100 al 1170 (date convenzionali) | Treccani EAM 1998 (A); Vescovi 2011 (A) |
| San Giacomo | Prima attestazione entro il 1143 (documento non indicato); priorato di San Giovanni Evangelista con ospizio; edificio attuale del 1732 circa | Scheda con contesto e ricostruzione | Wikipedia (W); ICCD 10015486 (A) |
| Ghiaia | Greto abbandonato dal 1177; fiera e mercato dal 1227 secondo la tradizione (1232 per Parma Welcome); nessuna fonte medievale | La piazza compare nel 1227; prima il luogo si chiama «Ghiaia, greto abbandonato» | Wikipedia (W); Parma Welcome (B); Meer (B) |
| Riempimento dei quartieri del 1169 e 1178 | Nessuna fonte data le singole case | Le case compaiono fra la cinta e il 1250 (convenzionale) | Moglia 2022 per la crescita del Duecento |

## Verifiche del 18/11/2026: Cittadella e stadio Tardini

| Tema | Esito | Cosa cambia in scena | Fonti |
|---|---|---|---|
| Cittadella, fasi | Progetto 1589; cantiere dal 1591 (demoliti baluardi della Stradella e di Porta Nuova e interi isolati) fino ai primi anni del Seicento; porta nord in marmo 1596; caserma nell’Ottocento; nel dopoguerra fossato ridotto, caserme demolite, porta sud ricostruita (anni non documentati); restauro 2008–2010 e parco | Cortine, terrapieni, fossato, piazza d’armi, parco e due porte come parti datate, con cantiere 1591–1605 e restauro 2008–2010 | Samira 224887 e 197001 (A) |
| Cittadella, forma | Pentagono con cinque bastioni in mattoni alla quota delle cortine, terrapieni, fossato su tutto il perimetro; nessuna misura nelle fonti | Perimetro dalla sagoma OSM; altezze (10 m) e larghezze (muro 6 m, terrapieno 21 m, fossato 23 m) stimate | Samira 224887 (A) |
| Tardini, fasi | Cantiere da fine dicembre 1922, inaugurazione 1923 o 1924; ovale con pista ciclistica, di atletica dal 1935; illuminazione 1954; tribuna Petitot in cemento armato 1985–1990; curve Nord (1992) e Sud (1993) a ridosso del campo, pianta squadrata | Gradinate ovali del 1923, piste, torri faro, Petitot e curve squadrate con i loro cantieri; la tribuna est attuale ha data convenzionale | Wikipedia EN e IT, StadiumGuide (W, B): manca una fonte istituzionale |
| Tardini, forma | Nessuna misura né copertura documentata | Ovale e settori ricostruiti attorno al campo OSM, quote stimate; coperture non disegnate | — |

## Restano incerte

- **Tiburio del Duomo**: la sostituzione a fine Duecento è solo nella fonte della Fabbriceria; secondo Coïsson (2005) la cupola era coperta di coppi fino al rifacimento del 1524. Nota aggiunta alla voce.
- **Nome del Teatro Regio**: 1849 e 1860 secondo Wikipedia; il sito del teatro dice che nel 1853 era già Teatro Regio. La scheda riporta entrambe.
- **Tardini 1935** (pista di atletica) e **accordo 2019**: solo Wikipedia o siti non ufficiali.
- **Tranvie** (date delle linee per OpenHistoricalMap): nessuna conferma indipendente, salvo la Parma–Langhirano.
- **Popolazione 1400 e 1573**: solo Wikipedia; marcate «da verificare».
- **Patrimonio**: San Sepolcro e Santa Maria Maddalena (fonti in conflitto); 68 voci di Wikidata non ancora controllate.

## Indirizzi non più validi

- F006 (tesi di Massimo Cotti): l'indirizzo con «www» non risponde; corretto in `scenes/research/source-corrections.json` con il record del repository dell'Università di Parma.
- E02 (sfera.unipr.it) e CI-MARCHI-SERCHIA (openstarts.units.it) non rispondevano al controllo: da ricontrollare.
- Il catalogo nazionale (catalogo.beniculturali.it) e alcuni siti rispondono 401/403 ai controlli automatici ma sono raggiungibili da browser.

## Fonti nuove emerse

Coïsson, *La Fabbrica del Duomo di Parma* (tesi UniPR 2005); Archivio di Stato di Parma (inventario Fabbriche Ducali e Fortificazioni; *Carte bombardate*); INGV/ASMI sul terremoto del 1983; Farina et al. 2011 (misure del Regio); ISTAT 2001 e serie dei censimenti; Livio XXXIX, 55; Manfredini e De Iasio 1998.
