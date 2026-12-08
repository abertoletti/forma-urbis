# Parma · Teatro Regio

Current package format: **2.0**. [Contributor workflow](../../GET_STARTED.md).

Collaudo del protocollo 1.0 da contributore esterno, il 26 novembre 2026. Il manifesto [`city.json`](city.json) contiene una scena e un volume. La finestra 1820–1830 permette di osservare l’avvio del cantiere nel 1821, l’ultimazione adottata per la scena nel 1828 e l’inaugurazione del 16 maggio 1829 con *Zaira*. Le decisioni sono state registrate dallo stesso autore durante il collaudo.

## Ricerca e rappresentazione

Il sito del teatro documenta l’avvio e l’inaugurazione. Ho usato inizialmente il 1829 come termine provvisorio del cantiere. La scheda del Ministero della Cultura distingue l’ultimazione nel 1828 dall’inaugurazione nel 1829. La relazione tecnica del Comune di Parma, invece, data l’ultimazione al 1829 nella premessa (p. 1) e assegna lo stesso anno all’ultimazione della facciata (p. 16). Ho mantenuto il 1828 in scena come lettura della scheda ministeriale e registrato la contestazione comunale. Servono documenti coevi per chiarire se le fonti parlano della stessa tappa dei lavori. [Fondazione Teatro Regio, Storia](https://teatroregioparma.it/il-teatro/storia/), [Ministero della Cultura, Teatro regio](https://cultura.gov.it/luogo/teatro-regio), [Comune di Parma, relazione tecnica del 2015](https://atti.comune.parma.it/AttiVisualizzatore/download/allegato/772993?fId=772994)

La sagoma usa l’elemento `way/186277406` nell’estrazione contemporanea già disponibile nel repository. Il riferimento della copia coincide con il manifesto. Ho ripreso le coppie Est/Nord e omesso la ripetizione finale del primo vertice. La quota di 25 m, l’estrusione a corpo unico e la crescita lineare sono scelte illustrative. L’impronta moderna localizza il teatro. La fedeltà della forma al 1828 richiederebbe una pianta storica. [Estrazione locale](../../cities/parma/context/parma-city-osm.json), [OpenStreetMap](https://www.openstreetmap.org/way/186277406)

## Verifica e correzione

Ho seguito il README dalla radice, usato l’esempio del Battistero per costruire i cinque array e verificato la prima proposta con i comandi documentati. La bozza superava `verifica`, falliva `verifica --publication` con le tre basi in stato `proposta` e dava `in_costruzione` con avanzamento grafico dell’88% nel 1828.

Ho aggiunto l’evidenza ministeriale e sostituito `cantiere-provvisorio` con `cantiere-documentato`. Tenendo apposta i riferimenti vecchi in scena, `verifica` segnalava `revisione superata`, mentre `impatto … evidenze mic-ultimazione` restituiva le fasi del cantiere e dell’apertura ancora collegate alle decisioni da riesaminare. Ho riallineato le basi e salvato uno snapshot accolto. Dopo aver registrato la fonte comunale e aggiunto `ultimazione-r3` in stato `contestata`, `storia` ha confermato la conservazione dello snapshot precedente. `impatto … fonti comune` individua `fasi/cantiere` e `ultimazione-r3`.

Da eseguire dalla radice del repository:

```sh
npm ci
npm run city -- validate trials/parma/city.json
npm run city -- validate trials/parma/city.json --publication
npm run city -- impact trials/parma/city.json evidence mic-ultimazione
npm run city -- impact trials/parma/city.json sources comune
npm run city -- state trials/parma/city.json 1828
npm run city -- state trials/parma/city.json 1829
npm run city -- preview trials/parma/city.json
```

Per ripetere il confronto con una versione precedente, nella copia di collaudo salva il pacchetto accolto prima della contestazione con `node tools/city.mjs export trials/parma/city.json --output base-regio.json`. Dopo aver aggiornato il pacchetto, esegui `node tools/city.mjs history trials/parma/city.json base-regio.json`. La prova ha usato uno snapshot temporaneo.

| Anno | Stato finale dalla CLI | Avanzamento | Evento |
|---|---|---:|---|
| 1820 | `presenza_ignota` | 0% | |
| 1821 | `in_costruzione` | 0% | |
| 1825 | `in_costruzione` | 57% | |
| 1828 | `presente` | 100% | |
| 1829 | `presente` | 100% | `apertura` |
| 1830 | `presente` | 100% | |

In Chrome, «Tappa successiva» passa per 1821, 1828 e 1829. Il cantiere ha stato narrativo già nel 1821, quando la geometria parte da zero. Nel 1828 il volume è visibile. Nel 1829 compare il rombo dell’evento e la scheda dà accesso alla relazione del Comune, con pagina, osservazione e limiti. La motivazione della contestazione resta visibile durante il cantiere e a edificio ultimato.

## Attriti e confronto con la scena precedente

- Nella sandbox Windows `npm ci` ha restituito `ENOTFOUND` per `registry.npmjs.org`; la modalità offline ha restituito `ENOTCACHED` per Vite. L’installazione delle dipendenze fissate è riuscita con accesso alla rete. Il primo server locale ha stampato il proprio indirizzo ma Chrome ha ricevuto un timeout. Un secondo avvio sul solo indirizzo di loopback, fuori dalla sandbox, è risultato raggiungibile.
- Il riferimento PatER del prototipo era indicizzato con l’ultimazione nel 1828, ma il tentativo di aprire direttamente la scheda ha ricevuto HTTP 403. La descrizione ministeriale è consultabile e contiene la distinzione fra le due date. Anche l’apertura della singola pagina OSM tramite il servizio di ricerca è fallita. La copia dell’estrazione nel repository contiene l’anello usato in scena.
- Il manuale introduce lo stato iniziale con «Ogni oggetto parte assente». Nel 1820 la CLI ha restituito `presenza_ignota` e l’anteprima ha spiegato «Presenza fisica non modellata per questo anno». La differenza è rilevante in un caso con un predecessore edilizio sullo stesso sito.
- Il pannello elenca la relazione comunale come «Discussa in revisione», la stessa etichetta usata per un riscontro aggiuntivo nella revisione di apertura. Il motivo della contestazione chiarisce la posizione della fonte. Un’etichetta con il ruolo dell’evidenza renderebbe leggibile il dissenso anche a pannello chiuso.
- La [scena del Teatro Regio nel pacchetto di Parma](../../cities/parma/scenes.json) distingue già il cantiere 1821–1828 (`c-regio-cantiere`) dall’inaugurazione del 1829 (`er-1829`). Modella anche il convento, il portico, i tetti, la torre scenica e lo spaccato della sala. L’anteprima comune collauda un sottoinsieme con una sola estrusione, l’evento di apertura e la storia verificabile della contestazione. La scena del prototipo resta il riferimento per il confronto architettonico.

## Dopo il collaudo

Il manuale ora descrive lo stato iniziale come presenza ignota. La decisione successiva `ultimazione-r4` assegna esplicitamente il ruolo contrario alla relazione comunale e favorevole alla scheda ministeriale. È una precisazione del formato delle evidenze già esaminate; la decisione precedente rimane nel registro. Il comando di impatto sulla fonte `comune` ora conduce alla fase `cantiere` tramite `ultimazione-r4`.
