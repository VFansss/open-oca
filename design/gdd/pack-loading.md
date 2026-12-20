# Caricamento pack e override

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-19
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita", 3 "Le regole vivono nei pack", 5 "Il motore serve ogni versione"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Da dove arriva un pack e come diventa l'elenco di file che il validatore del GDD 2
controlla: pack inclusi nella build, zip o cartelle aperti dal giocatore e, dalla
Vertical Slice, pack scaricati da un link. Fissa i limiti di dimensione contro
gli zip malevoli e le regole con cui un **pack derivato** si fonde con il suo
**base**: aggiunge, sovrascrive, traduce e, se lo dichiara, toglie.

> **Quick reference** — Layer: `Core` · Priority: `MVP` (URL: Vertical Slice) · Key deps: `2 Formato dei pack`

## Overview

Il GDD 2 definisce che cosa c'è dentro un pack e come si controlla; questo GDD
definisce come ci si arriva. Ogni sorgente produce la stessa cosa: una mappa
`percorso → byte`, che il validatore riceve senza sapere da dove venga. I pack
che non vengono dalla build sono **contenuto non fidato**: possono essere enormi,
malformati o scritti per far danni. Per questo l'apertura ha limiti precisi, il
contenuto resta solo dati (il validatore del GDD 2 vieta script e SVG attivi) e
nessun pack può chiedere al gioco di scaricare altro. Un pack derivato (una
traduzione, un tema nuovo, le regole dell'oca master) nomina il base e contiene
solo ciò che cambia: la fusione produce un pack completo, che si valida come
qualunque altro.

## Detailed Design

### Core Rules

**1. Sorgenti.**

| Sorgente | Fase | Come si sceglie |
|---|---|---|
| **Inclusa** nella build (`assets/openoca/packs/<id>/`) | MVP | menu principale, oppure `?pack=<id>` nel link |
| **File locale**: uno zip scelto dal giocatore (selettore o trascinamento); la cartella resta per dopo | Vertical Slice (decisione 2026-12-19) | colonna "Da un file" della schermata "Carica un pack" (GDD 22, regola 5b) |
| **URL**: uno zip scaricato da un indirizzo `https://` | Vertical Slice | `?pack=https://…` nel link; la colonna "Da un link" della schermata "Carica un pack" lo spiega, oggi "(in arrivo)" |

I pack inclusi sono fidati (passano dai test del repository); file e URL no.

**Decisione 2026-12-12.** Il caricamento di un pack da file o da link esce
dall'MVP finché il formato del pack non è definito sul serio (GDD 14, temi ed
eventi). La schermata "Carica un pack" c'è e mostra le due strade come "(in
arrivo)"; il codice che apre lo zip, lo fonde con il base e lo valida (regole
2–4, 12) resta, con i suoi test unitari, pronto per la colonna "Da un file".

**Decisione 2026-12-19.** Con le figure nei pack (GDD 2, regola 13) la colonna
"Da un file" diventa attiva: lo zip si apre, si fonde con il base e si valida
con il codice delle regole 2–4 e 12. Un pack valido si aggiunge ai pack del
menu principale e diventa quello scelto. "Da un link" resta "(in arrivo)".

**2. Dallo zip alla mappa dei file.** Lo zip si apre nel browser con una
libreria JavaScript scelta nell'ADR-0005 (candidata: `fflate`, piccola e senza
dipendenze). Prima di decomprimere un file si controllano le dimensioni
dichiarate; durante la decompressione si contano i byte reali e ci si ferma al
primo limite superato (regola 3). Le cartelle, i link simbolici e i file nascosti
dello zip si ignorano o danno l'errore di percorso del GDD 2. La radice è quella
del GDD 2 (una sola cartella di primo livello con `pack.json` è accettata).

**3. Limiti** (valgono per file locali e URL; i pack inclusi li rispettano per
test):

| Limite | Valore | Errore |
|---|---|---|
| Zip scaricato o aperto | 64 MB | `pack_too_big` |
| File nello zip | 500 | `too_many_files` |
| Un file decompresso | 8 MB | `file_too_big` |
| Un file JSON decompresso | 1 MB | `file_too_big` |
| Pack decompresso in tutto | 128 MB | `pack_too_big` |
| Rapporto di compressione di un file | 100:1 | `suspicious_compression` |
| `preview.png` | 512×512 px, 300 KB | `preview_too_big` (avviso: l'anteprima si ignora) |

Un limite superato ferma l'apertura con **un solo** problema (nessun altro
controllo), nel formato del GDD 2 (`code` e `params`).

**4. Compatibilità con il base.** Un pack con `base: { id, min_version }` richiede
un pack base con quell'`id`, disponibile tra gli inclusi o già caricato nella
stessa visita, tale che (Formulas):
- la sua `version` sia ≥ `min_version`;
- abbia la stessa major di `min_version` (`1.x` non soddisfa `2.0.0`).

Se il base manca o non è compatibile: errore `base_missing` o
`base_incompatible`, con le due versioni.

**5. Catene.** Un derivato può avere come base un altro derivato, fino a **3**
livelli sopra un pack completo. Un ciclo (A → B → A) o una catena più lunga è un
errore `base_chain`. La fusione va dal basso: base completo, poi ogni derivato in
ordine.

**6. Fusione** (derivato sopra base). Il risultato è un pack completo con il
manifest del derivato (`id`, `version`, `name`…), che si valida per intero.
Regole per file:

| File | Identità | Regola |
|---|---|---|
| `pack.json` | — | quello del derivato |
| `rules.json` | chiavi | fusione chiave per chiave negli oggetti; una lista si sostituisce intera, tranne `triggers`, fusa per `id` |
| `attributes.json` | `id` | stesso `id`: si fondono i campi; `id` nuovo: si aggiunge in fondo |
| `tile_types.json` | chiave del tipo | stessa chiave: si fondono i campi (`effects` si sostituisce intero); nuova: si aggiunge |
| `board.json` | `length`; `tiles` per indice | `length` si sostituisce; una casella con lo stesso indice si sostituisce intera |
| `events.json` | gruppo, poi `id` dell'evento | stesso gruppo e `id`: l'evento si sostituisce intero; nuovo: si aggiunge in fondo al gruppo |
| `figures.json` | `id` | stesso `id`: si fondono i campi; `id` nuovo: si aggiunge in fondo; i `.glb` seguono la riga degli altri asset |
| `themes/<tema>/…` | percorso | un file con lo stesso percorso si sostituisce; nuovi file e temi si aggiungono |
| altri asset | percorso | come i temi |

**7. Testi tradotti.** Quando un campo è un Testo (GDD 2, regola 3) e sia il base
sia il derivato lo hanno in forma oggetto, le lingue si **uniscono**: un pack che
porta solo `{ "en": "Storm" }` aggiunge l'inglese senza togliere l'italiano. Se il
derivato dà una stringa semplice, quella sostituisce il testo intero.

**8. Togliere.** Un elemento con identità (attributo non riservato, evento, regola
di innesco, casella del tabellone, tipo di casella non usato) si toglie con
`{ "id": "…", "remove": true }` (per le caselle: `"<indice>": { "remove": true }`).
`remove` è ammesso **solo** in un pack derivato; in un pack completo è un errore.
Togliere un elemento usato altrove (un tipo di casella ancora sul tabellone) dà
l'errore di riferimento del GDD 2 dopo la fusione. È la risposta alla domanda 4
del GDD 2.

**9. Identità della partita.** Il record della partita (ADR-0001) salva `id` e
`version` del pack giocato, gli `id` e le `version` della catena dei base e
l'hash del pack fuso (`Pack.hash`). Un replay o un giocatore in rete con un pack
diverso (hash diverso) è rifiutato con un messaggio che nomina le due versioni.
In rete il controllo si fa quando l'ospite entra nella stanza, prima della
partita (GDD 6, regola 3d).

**10. Nessuna richiesta di rete dal pack.** Nessun dato di un pack può far
scaricare qualcosa: gli asset sono solo percorsi interni (GDD 2), gli SVG non
hanno riferimenti esterni, e il base si cerca solo tra i pack già disponibili,
mai a un indirizzo scritto nel pack.

**11. URL** (Vertical Slice). Solo `https://`; il download si interrompe a 64 MB o
dopo 15 s; il tipo dichiarato dal server si ignora (conta la firma dello zip); il
server deve permettere CORS, altrimenti errore `url_blocked` con una frase che
spiega cosa fare. Prima di giocare un pack da URL il menu principale mostra il dominio
("Pack da esempio.it") e il giocatore conferma.

**12. Errori senza fermare il gioco.** Un pack caricato dal giocatore che non è
valido mostra i problemi nel menu principale (con lo stesso testo della
schermata d'errore del GDD 2) e il gioco resta con il pack precedente. **Il pack
si sceglie e si carica solo nel menu principale** (richiesta dell'utente
2026-12-07: il pack viene "prima" della partita); la lobby lo mostra senza
cambiarlo e sceglie solo tra i suoi temi. Solo il
pack incluso di default, se non è valido, ferma il gioco sulla schermata
d'errore (AC-20 del GDD 2, già in gioco).

**13. Memoria della visita.** I pack caricati da file o URL restano disponibili
fino alla chiusura della pagina; non si salvano sul dispositivo (decisione
dell'utente del 2026-12-19: più avanti, Open Questions). Chi ricarica la pagina,
o apre il link di una stanza in una pagina nuova, carica di nuovo lo zip.

### States and Transitions

Questi stati precedono quelli del GDD 2 ("Ricevuto" e successivi).

| Stato | Passa a | Quando |
|---|---|---|
| **Scelto** | In apertura | il giocatore sceglie un file, un URL o un pack incluso |
| **In apertura** | Ricevuto (GDD 2) / Rifiutato | zip letto entro i limiti (regola 3) |
| Strutturato (GDD 2) | **In fusione** / Valido… | il pack ha `base` |
| **In fusione** | Fuso (GDD 2) / Non valido | base trovato e compatibile (regole 4–5), fusione fatta (regole 6–8) |
| **Rifiutato** | Scelto | il giocatore sceglie un altro pack |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 2 Formato dei pack | la mappa dei file, il pack fuso, i limiti di dimensione, `remove` | validatore, schema, stati da "Ricevuto" in poi |
| 1 Regista / ADR-0001 | id, versioni e hash del pack (regola 9) | il record della partita |
| 5 Localizzazione | la fusione dei Testi per lingua (regola 7) | — |
| 6 Rete | id, versione, nome e hash del pack della stanza (GDD 6, regola 3d); il pack non viaggia in rete | — |
| 26 Pipeline asset | — | i pack inclusi, già controllati |
| 22 Schermate (menu principale) | l'elenco dei pack disponibili, i problemi di un pack | la scelta del giocatore, il pulsante "Carica un pack" |
| 31 Lobby | il pack scelto e i suoi temi | — |
| 27 Prestazioni | — | il peso massimo della pagina (il pack base) |

## Formulas

**Compatibilità del base.** Con `v` = versione del base disponibile e
`m` = `base.min_version`, entrambe semver `MAJOR.MINOR.PATCH`:

`compatibile(v, m) = (v.MAJOR = m.MAJOR) e (v ≥ m)`

dove `v ≥ m` confronta MAJOR, poi MINOR, poi PATCH.

| `v` | `m` | Risultato |
|---|---|---|
| 1.2.0 | 1.0.0 | compatibile |
| 1.0.3 | 1.1.0 | no: troppo vecchio |
| 2.0.0 | 1.0.0 | no: major diversa |

**Rapporto di compressione** di un file dello zip:

`rapporto = dimensione_decompressa / max(dimensione_compressa, 1)` — rifiutato
se > 100. Esempio: 1 KB che si espande a 200 KB → 200 → `suspicious_compression`.
Un JSON molto ripetitivo arriva di solito a 10–20:1.

## Edge Cases

- **Se lo zip dichiara 10 KB ma ne produce 50 MB** (zip bomb): ci si ferma a 8 MB
  per quel file, errore `file_too_big`; nessuna memoria in più viene usata.
- **Se due pack caricati hanno lo stesso `id`**: l'ultimo sostituisce il
  precedente nel menu; un pack incluso non si sostituisce mai (il caricato
  prende un errore `id_taken`).
- **Se un derivato nomina un base che è a sua volta non valido**: il primo errore
  riportato è quello del base, con il suo nome.
- **Se un derivato traduce un evento che il base ha tolto** (catena con
  `remove`): l'evento ricompare solo se il derivato porta l'evento intero; un
  solo testo senza il resto dà gli errori di chiave obbligatoria del GDD 2.
- **Se un derivato sovrascrive `length` del tabellone a un valore minore** e
  restano caselle oltre la fine: errore di riferimento del GDD 2 dopo la fusione.
- **Se il giocatore trascina una cartella su un browser che non la supporta**: si
  chiede lo zip, con una frase che lo spiega.
- **Se un URL risponde con una pagina HTML** (link sbagliato): la firma non è di
  uno zip → errore `not_a_zip`.
- **Se il pack di un replay non è disponibile**: il replay non parte e dice quale
  pack (id e versione) serve.
- **Se `remove` compare in un pack completo**: errore `remove_in_full_pack`.

## Dependencies

**A monte:** 2 Formato dei pack (forte).

**A valle:** 1 Regista (record), 6 Rete (Vertical Slice), 14 Oca master (le sue
regole sono un pack derivato), 31 Lobby, 33 Ghost.

**Interfacce previste**
- `openZip(bytes, limits): { files } | { problem }` in `src/play/` (usa la libreria
  dell'ADR-0005; non è in `game/` perché la libreria non è tra quelle ammesse lì).
- `mergePacks(base, derived): PackFiles` in `src/game/pack/` (puro, testabile).
- `bundledPackFiles(id)` (già in `src/play/bundled-pack.ts`).

## UI Requirements

Il menu principale (GDD 22) mostra l'elenco dei pack disponibili con nome, versione,
autori, licenza e `preview.png`; il pulsante "Carica un pack"; i problemi di un
pack non valido in un pannello leggibile. Per un pack da URL, il dominio e la
conferma prima di giocare.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 2 | [pack-format.md](pack-format.md), regola 1 | radice dello zip, percorsi |
| Regola 3 | [pack-format.md](pack-format.md), domanda 3 | risposta: limiti; libreria nell'ADR-0005 |
| Regola 8 | [pack-format.md](pack-format.md), domanda 4 | risposta: `remove` nei derivati |
| Regola 7 | [localization.md](localization.md), regola 6 | lingua di default e ricaduta |
| Regola 9 | ADR-0001 | record della partita, hash del pack |
| Regola 12 | [pack-format.md](pack-format.md), AC-20 | schermata d'errore |

## Acceptance Criteria

- **AC-01** — **GIVEN** il pack `openoca` come cartella inclusa e lo stesso come
  zip aperto dal giocatore, **WHEN** si validano, **THEN** hanno lo stesso
  `Pack.hash`.
- **AC-02** — **GIVEN** uno zip con un file che si espande oltre 8 MB, **WHEN** si
  apre, **THEN** c'è un solo problema `file_too_big` e la memoria usata non supera
  di molto gli 8 MB.
- **AC-03** — **GIVEN** uno zip da 17 MB, **WHEN** si apre, **THEN** c'è un solo
  problema `pack_too_big`.
- **AC-04** — **GIVEN** un derivato di `openoca` con solo `events.json` che porta
  `{ "id": "sudden-rain", "title": { "en": "Sudden rain" } }`, **WHEN** si fonde
  e la lingua è `en`, **THEN** il titolo è "Sudden rain"; con `it` resta quello
  italiano. Il resto dell'evento viene dal base.
- **AC-05** — **GIVEN** un derivato con `{ "id": "peddler", "remove": true }` nel
  gruppo `events`, **WHEN** si gioca, **THEN** l'evento "peddler" non esce mai e
  gli altri sì.
- **AC-06** — **GIVEN** un derivato con `base.min_version: "1.1.0"` e `openoca`
  1.0.0, **WHEN** si carica, **THEN** errore `base_incompatible` con "1.1.0" e
  "1.0.0".
- **AC-07** — **GIVEN** A derivato di B e B derivato di A, **WHEN** si carica A,
  **THEN** errore `base_chain`.
- **AC-08** — **GIVEN** un pack completo con un `remove`, **WHEN** si valida,
  **THEN** errore `remove_in_full_pack`.
- **AC-09** *(sospeso il 2026-12-12, ripreso il 2026-12-19 con la colonna "Da un file")* — **GIVEN** il menu principale con `openoca` scelto, **WHEN** il giocatore carica
  uno zip non valido, **THEN** il menu mostra i problemi e resta su `openoca`;
  "Gioca" avvia `openoca`.
- **AC-10** — **GIVEN** una partita registrata con un derivato, **WHEN** si fa il
  replay con il base soltanto, **THEN** il replay rifiuta e nomina il derivato
  con la sua versione.
- **AC-11** *(Full Vision: spostato dal Vertical Slice dall'utente il 2026-12-14, con i pack della community)* — **GIVEN** `?pack=https://esempio.it/p.zip`, **WHEN**
  si apre il link, **THEN** il menu principale mostra "Pack da esempio.it" e chiede conferma
  prima di giocare.
- **AC-12** *(2026-12-19)* — **GIVEN** la schermata "Carica un pack", **WHEN** si
  trascina sulla schermata lo zip di un derivato di `openoca` con delle figure,
  **THEN** si torna al menu principale con quel pack scelto, e il pack ha le
  figure del derivato; lo stesso zip scelto con "Scegli uno zip" dà lo stesso
  `Pack.hash`.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| ADR-0005: libreria zip (fflate o altra), versione esatta e licenza | technical-director | prima della prima storia del GDD 3 |
| Salvare i pack caricati sul dispositivo (IndexedDB) per ritrovarli alla visita dopo? | utente (2026-12-19: "più avanti") | dopo le figure nei pack |
| Elenco di pack consigliati da un indice online? | utente | Full Vision |
