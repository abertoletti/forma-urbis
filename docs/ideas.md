# Idee per i prossimi sviluppi

Raccolte il 16/11/2026, da riprendere. Lo scopo del sito è ormai didattico: la città fa da libro, la timeline da indice.

## Più dettaglio agli edifici di valore storico

Solo per edifici con schede del catalogo nazionale o regionale. Tre livelli, dal più rapido al più ricco:

1. **Volumi più fedeli da OpenStreetMap**: dove OSM descrive le parti degli edifici (navate, campanili, cupole, forme dei tetti, `building:part`, `roof:shape`), il volume diventa articolato. Verifica veloce di cosa c'è già mappato a Parma.
2. **Un «kit» di elementi architettonici parametrici**: porticati e arcate, lesene e cornici, finestre centinate, timpani, campanili, cupole con tamburo e lanterna, logge, merlature, absidi. Per ogni monumento si descrive nei dati com'è fatto, con le fonti (foto, rilievi, schede). Candidati: Pilotta, Teatro Farnese, Steccata, San Giovanni, Palazzo del Giardino, Cittadella, Palazzo del Governatore, Ospedale Vecchio, Annunziata, Palazzo del Comune, Teatro Regio. Circa 1–2 ore per edificio.
3. **Modelli 3D da rilievo** per uno o due edifici simbolo (es. HBIM del Duomo dell'Università di Parma, modelli fotogrammetrici con licenza aperta), da caricare solo da vicino e dopo aver verificato i diritti.

## Eventi storici in scena

Un livello «Eventi» con fatti datati e fonti, ciascuno con un effetto proporzionato a quanto è documentato. La riproduzione si ferma, la telecamera inquadra il luogo, una didascalia racconta (come già fa l'alluvione del 1177); gli eventi diventano anche una corsia della timeline.

| Evento | Effetto in scena |
|---|---|
| 183 a.C. Fondazione della colonia | Tracciamento del castrum e della via Emilia |
| 493 Teodorico ricostruisce il ponte | Il ponte passa da legno a pietra |
| 3 gennaio 1117 Terremoto | Scossa della camera; danni al Duomo incerti |
| 1177 Piena del torrente | Fatto (animazione con regia) |
| 1248 Assedio di Federico II e distruzione di Vittoria | Accampamento fuori le mura, poi in fiamme |
| 1630 Peste | Calo degli abitanti nel riquadro, senza effetti spettacolari |
| 1922 Barricate dell'Oltretorrente | Barricate sulle strade del quartiere |
| 13 maggio 1944 Bombardamenti | Crolli dei soli edifici colpiti documentati, rovine, ricostruzione |

Possibili miglioramenti ulteriori dell'alluvione: detriti che chiudono gli archi del ponte romano, terreno che si scurisce davanti al fronte d'acqua.

## Altre idee didattiche

- **Percorsi guidati**: «Parma romana», «Il Comune medievale», «I Farnese», «Maria Luigia», «Guerra e ricostruzione», con tappe che muovono anno e telecamera e brevi testi.
- **Confronto allora/oggi**: due anni affiancati con un cursore da trascinare.
- **Glossario** cliccabile nelle schede: cardo, decumano, protiro, tiburio, bastione, coppi…
- **Due livelli di lettura**: una riga essenziale per i più giovani, l'approfondimento con le fonti.
- **Modalità insegnante**: percorsi e link condivisibili con anno, luogo e inquadratura.

## Metodo e dati

- Un file di configurazione per città (`citta/<nome>/config.json`) letto da tutti gli strumenti, e `npm run dati` per rigenerare la pipeline (vedi `docs/method.md`, §9).
- Riverifica delle 68 voci del patrimonio ancora datate solo da Wikidata.
