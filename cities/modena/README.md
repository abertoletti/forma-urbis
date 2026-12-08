# Modena · Duomo

Package format: **2.1**. [Contributor workflow](../../GET_STARTED.md). Status: **draft**, all decisions `proposed`.

Prima bozza per Modena. Un solo caso circoscritto: l'avvio del cantiere del Duomo nel 1099, rappresentato come evento puntuale in Piazza Grande, intervallo 1098–1100. Nessuna affermazione su avanzamento, altezza o impronta della cattedrale negli anni successivi.

## Proposta di avvio della città

| Campo | Valore proposto | Base |
| --- | --- | --- |
| ID città | `modena` | Nome del comune, come per `parma` e `bologna`. |
| Codice ISTAT | `036023` | `src/landing/cities.json`. |
| Origine | `[10.92562, 44.64594]` (lon, lat) | Centroide dell'anello esterno della way OSM [998769542](https://www.openstreetmap.org/way/998769542) (Piazza Grande, `place=square`, v7), 10.925619, 44.645942, arrotondato a 5 decimali. Estrazione API 0.6 del 7 dicembre 2026. |

Origine e ID vanno concordati nella revisione di avvio prima di ulteriori contributi.

## Riscontri storici

- La scheda ICCD OA 08 00371157 (SIGECweb) trascrive la lapide sull'abside maggiore: «QUO FIERI CEPIT DEMONSTRAT LITTERA PRESENS / ANTE DIES QUINTUS IUNII TUNC FULSERAT IDUS / ANNI POST MILLE DOMINI NONAGINTA NOVEMQUE», cioè 9 giugno 1099. [Scheda ICCD](https://sigecweb.beniculturali.it/sigec/item/print/ICCD4087818)
- La pagina dell'Ufficio Unesco del Comune di Modena data al 9 giugno 1099 l'inizio della costruzione e cita la *Relatio*. [Comune di Modena](https://archiviopatrimoniomondiale.comune.modena.it/en/plan-your-visit/cathedral)
- Folia Magazine data al 23 maggio 1099 l'avvio ufficiale. L'anno coincide e il giorno diverge. [Folia Magazine](https://www.foliamagazine.it/en/the-cathedral-of-modena/)
- La posizione del segnaposto è il centroide della way OSM [548995705](https://www.openstreetmap.org/way/548995705) (edificio attuale), `[-7.0, 39.84]` m.

## Incertezze e verifiche aperte

- La lapide, nella forma attuale, è riferita dalla scheda ICCD agli interventi sull'abside dell'inizio del XIII secolo (ca. 1208–1210). I versi risalirebbero alle prime fasi del cantiere. Il supporto è più tardo dell'evento.
- La trascrizione è letta dalla scheda, non dalla pietra né da un'edizione epigrafica critica. Il v. 6 è lacunoso nella trascrizione.
- La *Relatio de innovatione ecclesie Sancti Geminiani* non è stata consultata. La collocazione ms. O.II.11 dell'Archivio Capitolare compare solo in fonti secondarie.
- Divergenza 23 maggio / 9 giugno non spiegata. Il protocollo registra l'anno, quindi non cambia l'evento.
- La pagina UNESCO (whc.unesco.org/en/list/827) ha rifiutato lo scaricamento automatico (HTTP 403) e non è citata.
- Il segnaposto usa l'edificio attuale. Non ricostruisce il cantiere del 1099.

## Dati storici e dati moderni

Il pacchetto contiene solo le cinque raccolte storiche. Il contesto contemporaneo OSM (strade ed edifici attuali) è il file separato `urban-context.json`, dichiarato in `manifest.context.urban` e generato con `npm run city -- context ... --snapshot` dall'estrazione salvata. Non è una raccolta storica: nel visualizzatore compare solo come **Base contemporanea**, che si può spegnere dal menu Livelli. La pagina pubblicata è `cities/modena/`.

## Prova ripetibile

```sh
node tools/city.mjs validate cities/modena/city.json
node tools/city.mjs state cities/modena/city.json 1098
node tools/city.mjs state cities/modena/city.json 1099
node tools/city.mjs state cities/modena/city.json 1100
node tools/city.mjs details cities/modena/city.json 1099 duomo
node tools/city.mjs validate cities/modena/city.json --publication   # expected to fail: decisions still proposed
npm run city -- preview cities/modena/city.json
```

| Anno | Esito verificato (CLI e browser) |
| --- | --- |
| 1098 | Nessun oggetto visibile, nessun evento. |
| 1099 | Evento `fondazione` sul Duomo, presenza fisica non modellata. |
| 1100 | Nessun oggetto visibile, nessun evento. |

## Decisioni in attesa di revisione

- `fondazione-r1` (claim `fondazione`, `work-start` 1099)
- `posizione-r1` (claim `posizione`, segnaposto)
