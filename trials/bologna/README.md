# Bologna · Torre Garisenda

Current package format: **2.0**. [Contributor workflow](../../GET_STARTED.md).

Collaudo indipendente del protocollo 1.0 in Piazza di Porta Ravegnana, dal 1100 al 1360. Il [manifesto](city.json) e le cinque raccolte bastano per aprire il campione nel visualizzatore comune.

## Riscontri storici

- La scheda Art Bonus indica la costruzione della Garisenda negli stessi anni dell’Asinelli, tra 1109 e 1119, un’altezza iniziale di circa 60 m e l’abbassamento a 47 m nel 1355. [Scheda Art Bonus](https://artbonus.gov.it/190-restauro-due-torri-di-bologna.html)
- Marchi e coautori collocano la costruzione intorno al 1100 e riportano 48 m dopo l’abbassamento. Il testo cita sia il 1353 sia il 1350 per l’intervento. Queste divergenze sono registrate nei record come evidenze contrarie. [Atti ECSMGE 2019, § 2 e fig. 2](https://www.issmge.org/uploads/publications/51/75/0269-ecsmge-2019_Marchi.pdf)
- Il testo originale dell’*Inferno*, XXXI, 136–141, descrive la pendenza della Garisenda attraverso il confronto con Anteo. È un’attestazione qualitativa del profilo della torre e non data l’osservazione né quantifica l’inclinazione. [Princeton Dante Project](https://dante.princeton.edu/cgi-bin/dante/campuscgi/mpb/GetCantoSection.pl?INP_LEN=21&INP_POEM=Inf&INP_SECT=31&INP_START=125&LANG=2)
- L’origine WGS84 riprende le coordinate indicative del sito moderno. L’impronta di 8 × 8 m è convenzionale, centrata sull’origine e orientata Est/Nord, senza ricostruzione del poligono storico. [Mapcarta, da OpenStreetMap](https://mapcarta.com/W46965353)

Il cantiere adotta il 1109–1119 come intervallo stimato. La crescita intermedia e l’allestimento medievale sono illustrativi. Il passaggio da 60 a 47 m al 1355 è una convenzione per la navigazione che segue una delle fonti. Le revisioni sono state accettate dal contributore per esercitare il percorso tecnico di pubblicazione. Il collaudo non ha avuto una seconda revisione storiografica.

## Prova ripetibile

Dalla radice del repository, dopo l’installazione delle dipendenze indicata nel protocollo:

```sh
node tools/city.mjs validate trials/bologna/city.json
node tools/city.mjs validate trials/bologna/city.json --publication
node tools/city.mjs validate trials/bologna/previous-release-v1.json --publication
node tools/city.mjs history trials/bologna/city.json trials/bologna/previous-release-v1.json
node tools/city.mjs state trials/bologna/city.json 1114
node tools/city.mjs state trials/bologna/city.json 1354
node tools/city.mjs state trials/bologna/city.json 1355
node tools/city.mjs impact trials/bologna/city.json sources art-bonus
node tools/city.mjs preview trials/bologna/city.json
```

| Anno | Esito verificato tramite CLI |
| --- | --- |
| 1108 | Nessun volume visibile, presenza fisica non modellata. |
| 1109 | Inizio del cantiere, avanzamento 0 e volume ancora invisibile. |
| 1114 | Un solo volume visibile, avanzamento 0,5. |
| 1119 e 1354 | Un solo volume visibile, rappresentazione alta 60 m. |
| 1355 e 1360 | Un solo volume visibile, rappresentazione alta 47 m. |

## Correzione del pacchetto pubblicato

Lo [snapshot precedente](previous-release-v1.json), esportato prima della correzione, si riapre direttamente con la CLI e passa la verifica di pubblicazione. La sua impronta è `6f98b85105731c1cd3563c73d43200a03e2003d06cfa6e1d1dea349cdb59baf4`. Riproduce i due ID originali e il difetto di selezione segnalato nel primo collaudo.

Il pacchetto corrente usa un solo oggetto, «Torre Garisenda», e conserva l’ID pubblicato `garisenda-prima` per mantenere i collegamenti al cantiere, alla quota iniziale e alla testimonianza di Dante. L’assetto `abbassamento` vale dal 1355 incluso. La data convenzionale e la quota stimata di 47 m hanno affermazioni e revisioni distinte, con le rispettive evidenze contrarie. Tre nuove decisioni collegano le precedenti affermazioni sulla scomparsa, sulla comparsa e sulla quota del secondo volume alle loro sostitute. Le revisioni già pubblicate restano consultabili. La correzione usa soltanto i dati del pacchetto.

La verifica passa in bozza e pubblicazione. Il confronto restituisce `storico: conservato`. Il confronto degli stati nei sette anni della tabella conferma la stessa visibilità e lo stesso avanzamento, ora con un solo ID. `impatto` su Art Bonus trova quattro usi correnti per altezza iniziale, cantiere, data della trasformazione e altezza dell’assetto.

Nel primo collaudo in Chrome il cantiere del 1114 mostrava una torre parziale, ponteggi e gru a ruota. Al 1355 la selezione del volume alto mostrava «Non più presente» e occorreva scegliere il volume basso. Dopo la correzione, passando dalla tappa 1119 alla tappa 1355, Chrome mantiene selezionata «Torre Garisenda» con stato «Presente» e un solo prisma visibile. La scheda passa da 60 a 47 m e presenta separatamente la trasformazione datata 1355. Aprendo l’evidenza contraria si leggono gli anni 1350 e 1353 e la quota alternativa di 48 m. L’anteprima avviata nel sandbox stampava l’indirizzo, ma Chrome andava in timeout. Un avvio con accesso al socket di loopback ha consentito il controllo.

## Ambiguità incontrate da chi aggiorna il pacchetto

- La guida illustra gli assetti ma manca un esempio di migrazione da due ID già pubblicati. Il controllo `storia` conserva i record di ricerca. I riferimenti esterni a `garisenda-dopo` continuano a trovare quell’oggetto nello snapshot precedente. Per il pacchetto corrente devono usare `garisenda-prima` e l’assetto `abbassamento`. Nel contratto manca un campo per dichiarare questo rinvio.
- Entrambi i pacchetti dichiarano `1.0`. La verifica ha coperto gli strumenti correnti. Un altro consumatore deve supportare `assetti` per visualizzare la forma ribassata correttamente. La versione del manifesto da sola non esplicita tale requisito.
- Il comando `stato` espone l’ID dell’assetto attivo. Per controllarne i metri occorre leggere la geometria nel pacchetto o aprire la scheda nel visualizzatore.

## Limiti emersi

- Il volume estrude la pianta in verticale. Inclinazione e profilo storico rimangono fuori dalla resa. `impatto` trova la testimonianza di Dante e le sue revisioni nel catalogo, ma la scheda del volume mostra solo la nota sull’estrusione: manca un riferimento strutturato alla testimonianza che documenta una caratteristica omessa dalla geometria.
- Il protocollo riduce la cronologia incerta a un anno di navigazione. Le date alternative restano nella motivazione e nelle evidenze collegate.

Nel collaudo successivo il pacchetto ha aggiunto `garisenda-dopo` tra gli alias di `garisenda-prima`. Entrambi gli ID pubblicati individuano ora la stessa torre. Le affermazioni e le revisioni conservano il soggetto che avevano al momento della registrazione.

Nella versione corrente `noteStoriche` collega alla scheda del volume la testimonianza qualitativa di Dante. La decisione `data-abbassamento-r1` rende interrogabili i limiti 1350–1355 delle date proposte. La data di navigazione resta il 1355. La quota effettiva si legge con `node tools/city.mjs details trials/bologna/city.json 1355 garisenda-dopo`. Queste aggiunte conservano il primo snapshot per ripetere il confronto storico.
