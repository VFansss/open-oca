# Formato dei pack e validazione

> **Status**: Designed
> **Author**: utente + Claude
> **Last Updated**: 2026-12-19
> **Last Verified**: 2026-12-05
> **Implements Pillar**: 3 "Le regole vivono nei pack", 5 "Il motore serve ogni versione"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-05 — Lean mode

## Summary

Il formato dei pack definisce come si scrive, in soli dati, tutto ciò che fa una
partita di open-oca (regole, attributi, caselle, eventi, temi, testi) e come il
gioco lo controlla prima di usarlo. Per chi gioca significa mappe e temi nuovi,
anche da un link, senza rischi e senza partite che si rompono a metà; per chi
crea un pack, errori chiari con il punto esatto e il modo di correggerli. Esiste
perché le regole vivono nei pack, non nel codice (Pilastri 3 e 5).

> **Quick reference** — Layer: `Foundation` · Priority: `MVP` · Key deps: `None` (completato da 3, 5, 26; usato da 1, 3, 4, 7, 8, 9, 10, 11, 13, 32)

## Overview

Un **pack** è l'unità con cui open-oca riceve tutto ciò che rende una partita
quella partita: regole (dado, vittoria, bancarotta), attributi, tabellone e
caselle, mazzi di carte, temi visivi e testi. È fatto **solo di dati**, cioè
file JSON con chiavi snake_case più asset nei formati ammessi, e **mai di
codice**. Così un link malevolo non può far girare nulla nel browser di un
altro. Ogni pack dichiara chi è (id, nome), la propria versione e la versione
del gioco per cui è scritto, entrambe in semver. Può essere **completo** oppure **derivato**: in quel caso
nomina il pack base e contiene solo ciò che cambia. Come i due si fondono lo
decide il GDD 3. Questo sistema definisce lo **schema** di ogni parte del pack
e il **validatore**, che controlla il pack al caricamento senza DOM né
three.js. Il validatore restituisce **tutti** gli errori insieme, ognuno con il
punto esatto e una frase leggibile, e un pack non valido non avvia mai una
partita.

Per chi gioca, il sistema non si vede: si vedono le mappe, gli imprevisti e i
temi che rende possibili. Il gioco dell'oca "openoca" è a sua volta un pack,
caricato come qualunque altro. Per chi crea un pack (l'oca master o chi fa una
versione derivata), il formato è lo strumento di lavoro: si scrive un file, e
se qualcosa non va il gioco dice dove e perché invece di rompersi a metà
partita. Senza questo sistema le regole finirebbero nel codice (contro il
Pilastro 3) e ogni versione derivata richiederebbe di toccare il motore
(contro il Pilastro 5).

## Detailed Design

### Core Rules

**1. Contenitore**

1. Un pack è una **cartella** oppure uno **zip con la stessa struttura
   interna**. Il validatore lavora sul contenuto aperto (un elenco di percorsi e
   file), mai sul contenitore. La cartella serve a chi scrive un pack e ai pack
   inclusi nel gioco; lo zip a scaricare un pack da un link.
2. Struttura, con nomi di file fissi:

   ```text
   pack.json                  manifest (obbligatorio)
   rules.json                 regole di partita
   attributes.json            attributi
   tile_types.json            tipi di casella
   board.json                 tabellone
   events.json                gruppi di eventi (events, director, …)
   themes/<tema>/theme.json   un tema, con i suoi asset nelle sottocartelle
                              (`models/`, `textures/`, `music/`: GDD 32 regola 1, GDD 23)
   figures.json               figure delle pedine, facoltativo (regola 13)
   figures/<id>.glb           i modelli delle figure
   ```

3. **Percorsi ammessi:** solo minuscole, cifre, `_`, `-`, `.` e `/`. Vietati
   `..`, percorsi assoluti, `\` e file nascosti.
4. **Estensioni ammesse:** `.json`, `.glb`, `.png`, `.svg`, `.woff2`, `.mp3`,
   `.ogg` (le ultime due per la musica dei temi, GDD 23, 2026-12-07). L'elenco
   cresce solo quando un GDD aggiunge un formato.
   Qualunque altro file è un errore: niente `.js`, `.html`, `.wasm`.
5. **Il contenuto deve corrispondere all'estensione:** un `.glb` inizia con la
   firma glTF, un `.png` con la firma PNG, un `.ogg` con `OggS`, un `.mp3` con
   `ID3` o un sincronismo MPEG; un `.svg` è XML senza `<script>`,
   senza attributi `on*`, senza URL `javascript:`, senza `<foreignObject>` e
   senza riferimenti a risorse esterne.

**2. Manifest (`pack.json`)**

| Chiave | Obbligo | Valore |
|---|---|---|
| `game_version` | sì | semver: la versione del gioco per cui il pack è scritto, per esempio `"0.1.0"` |
| `id` | sì | `[a-z0-9_-]`, da 3 a 40 caratteri |
| `version` | sì | semver del pack, per esempio `"1.2.0"`; cresce a ogni rilascio |
| `name` | sì | Testo |
| `subtitle` | no | Testo localizzabile mostrato sotto il titolo nel menu principale dei pack custom. Se assente, il menu usa il sottotitolo del gioco |
| `description` | no | Testo: stringa nella lingua di default oppure `{ "it": "…", "en": "…" }`, traducibile anche da un pack derivato |
| `authors` | no | lista di stringhe |
| `license` | sì | identificativo della licenza oppure `proprietary` (GDD 26) |
| `default_language` | sì (no in un derivato) | codice di lingua, per esempio `it`. Un pack **derivato** è scritto nella lingua del suo pack master (decisione del 2026-12-20): può ometterla, e se la scrive diversa è l'errore `derived_language`; i testi in un'altra lingua vanno nei file di traduzione |
| `base` | no | `{ "id", "min_version" }` (`min_version` in semver): se presente il pack è **derivato** |

- **Anteprima:** un file facoltativo `preview.png` nella radice del pack, da
  mostrare in lobby o in un elenco di pack (dimensioni nel GDD 3).
- **Versione del gioco:** è quella di `package.json` (la prossima versione
  giocabile è `0.1.0`), stampata nella schermata del titolo e nei messaggi
  d'errore dei pack (GDD 22).
- **Compatibilità (semver):**
  - una **patch** del gioco non cambia mai il formato: un pack per `0.1.3` si
    carica su `0.1.0` e viceversa;
  - un pack scritto per una versione **più vecchia** si carica sempre: se il
    formato è cambiato, il motore lo converte con le migrazioni, legate alla
    versione del gioco che ha introdotto il cambio;
  - un pack per una versione **minor o major più nuova** è rifiutato: "Questo
    pack è per open-oca 0.3.0, tu hai la 0.2.1: aggiorna il gioco";
  - finché il gioco è in `0.x` una minor può cambiare il formato; da `1.0.0`
    una minor può solo aggiungere, e solo una major può rompere.
- Un pack **completo** (senza `base`) deve avere `rules`, `attributes`,
  `tile_types`, `board`, `events` e almeno un tema.
- Un pack **derivato** può contenere qualunque sottoinsieme, anche solo testi
  tradotti o solo un tema. Come si fonde con il base lo decide il GDD 3
  ([pack-loading.md](pack-loading.md)), compreso `"remove": true` per togliere un
  elemento del base: ammesso solo nei derivati.

**3. Regole comuni a ogni file JSON**

- Chiavi in snake_case. **Una chiave sconosciuta è un errore**, così gli errori
  di battitura emergono subito.
- Vietate le chiavi `__proto__`, `constructor` e `prototype`.
- **Chiavi duplicate:** `JSON.parse` le nasconde (tiene l'ultima), quindi il
  validatore legge i JSON con un lettore proprio che le segnala.
- **Testo:** una stringa (nella lingua di default del pack) oppure un oggetto
  `{ "it": "…", "en": "…" }` che contiene la lingua di default. Se manca la
  lingua corrente si usa quella di default. Una traduzione può arrivare anche
  come pack derivato che sovrascrive solo i testi.
- I testi sono **sempre testo semplice**: nessun motore li interpreta come
  HTML. I segnaposto (`{name}`…) ammessi sono quelli definiti dal GDD 5
  ([localization.md](localization.md)): nell'MVP nessuno, e un `{parola}` dà
  l'avviso `text_braces`.

**3b. File di traduzione** (decisione 2026-12-12). Accanto a un file del pack
con dei testi, `<file>.<lingua>.json` (per esempio `themes/japan/theme.it.json`,
`events/classic.it.json`, `pack.it.json`) porta gli stessi testi in un'altra
lingua. Ha la **stessa forma** del file base, ma solo i testi:
- oggetti per chiave; una chiave che il file base non ha è l'errore
  `translation_unknown_key`;
- liste per posizione: la traduzione può essere più corta, e `null` salta una
  voce; una voce con `id` deve avere lo stesso `id` della voce base
  (`translation_id_mismatch`): l'`id` fa da ancora e non si traduce;
- ogni stringa tradotta trasforma il testo base in `{ "<default>": "…",
  "<lingua>": "…" }` (regola 3); tradurre ciò che non è testo, o un testo che
  ha già quella lingua, è un errore (`translation_not_text`,
  `translation_twice`).

Il validatore unisce ogni traduzione al suo file base prima di controllarne la
forma, in ordine di percorso. Una traduzione nella lingua di default del pack
è l'errore `translation_default_language`; una traduzione di un file del pack
che non c'è è `translation_without_file`; un file che non traduce un file del
pack è un file inutilizzato (avviso). Un riferimento a cartella (GDD 14,
regola 19) prende le risorse, non le loro traduzioni. I file di traduzione
entrano nell'hash del pack e nell'impronta dei Setup che usano il loro file
(GDD 14, F2). openoca è scritto in inglese (`default_language: "en"`) con
l'italiano nei `.it.json`.

**4. Vocabolario degli effetti (chiuso, del motore)**

Caselle ed eventi parlano la stessa lingua. Un pack combina effetti, non ne
inventa: un effetto nuovo lo aggiunge il motore come capacità generica
(Pilastro 5).

| Effetto | Parametri | Significato definito da |
|---|---|---|
| `attribute` | `attribute` + `delta`, oppure `min` / `max`, oppure `set` | GDD 4 |
| `move` | `by`, oppure `min` / `max` | GDD 8 |
| `move_to` | `to` | GDD 8 |
| `move_again` | — (l'oca: avanza ancora dello stesso numero del tiro) | GDD 8 |
| `skip` | `turns` ≥ 1 | GDD 7 |
| `trap` | `escape?`: `even` o `odd` (fermo finché un altro non arriva e lo libera; con `escape` il giocatore tira al suo turno ed esce, muovendosi del tiro, se il numero è pari o dispari; senza `escape` si apre da sola se nessuno può più liberarlo, GDD 1 regola 7). Gli spostamenti degli effetti non muovono una pedina in trappola (decisione 2026-12-06) | GDD 7 |
| `release` | — (libera il soggetto dalla trappola; gli spostamenti dopo di lui lo muovono; su una pedina libera non fa nulla; cross-review S-1, 2026-12-06) | GDD 7 |
| `reroll` | — (un nuovo tiro di dado, nello stesso turno) | GDD 8 |
| `event` | `group`: estrae un evento da quel gruppo | GDD 9 |

I valori `min` / `max` si estraggono con il generatore casuale del regista
(GDD 1), mai con un caso non riproducibile.

**5. Tipi di casella (`tile_types.json`)**

- Un tipo è `{ name, text?, effects, look, relief }`: `effects` è una lista
  (anche vuota), `look` è l'id di un segnaposto del tema, `relief` è uno tra
  `bonus`, `neutral`, `malus`, `blocking`, `by_destination`.
- `by_destination` è ammesso solo con un effetto `move_to`: diventa `bonus` se
  la destinazione è più avanti, `malus` se è più indietro (art bible, Sezione 3:
  il salto).
- I classici (oca, ponte, pozzo, locanda…) **non sono nel motore**: sono tipi
  del pack openoca.

**6. Tabellone (`board.json`)**

- `length` intero ≥ 2; la casella 0 è la partenza, `length` l'arrivo.
- `tiles`: mappa indice → `{ "type": … }`, con indici da 1 a `length − 1`. Una
  casella non elencata è una casella semplice.
- Una casella può sovrascrivere `name`, `text`, `look` ed `effects` del suo
  tipo (per esempio il ponte dice a quale casella porta).

**7. Eventi (`events.json`)**

- Mappa id del gruppo → lista di eventi. Per convenzione il pack openoca ha i
  gruppi `events`, `director` e `bankruptcy` (id sempre in inglese, GDD 10).
- Un evento è `{ id, title, text, target, effects | options }`: `target` è
  `current` (il soggetto del loop, indicato da chi lo lancia: GDD 1, regola 9) o `all` (tutti i giocatori in gara); un evento ha **o**
  `effects` **o** `options`, cioè esattamente 2 scelte `{ label, effects }`,
  ammesse solo con `target: current`.
- `default` (facoltativo, solo con `options`): `0` o `1`, la scelta che il
  regista applica allo scadere del tempo (`timeout`, GDD 1 regola 11). Senza
  `default` vale la scelta `0`.
- "Card" è solo il nome del riquadro a schermo che mostra un evento (art bible,
  GDD 20): nel gioco non ci sono carte né mazzi.

**8. Attributi (`attributes.json`)**

- Un attributo è
  `{ id, label, initial, min?, max?, icon, model?, visible?, entities? }`:
  `icon` è il nome di un'icona del tema, `model` di un modellino del tema;
  `visible` (default `true`) e `entities` (default `["player"]`) sono definiti
  dal GDD 4.
- L'id `position` è **riservato**: la posizione è un attributo del motore
  (GDD 4). Il pack può darle solo `label` e `icon`.

**9. Regole e tema**

- `rules.json` è una cornice: ogni blocco ha un GDD proprietario: `dice` e
  `exact_finish` (booleano, obbligatorio: rimbalzo sull'arrivo; GDD 8), `win` e
  `max_rounds` (GDD 11), `max_chain` (GDD 1), `triggers`,
  `min_lead_loops` e `director` (facoltativo: la presenza del regista,
  `{ presence: { min, max }, every_loops, group }`) (GDD 10, regole 1–11;
  `triggers` sostituisce il `director_event_chance` del prototipo). La
  bancarotta non è un blocco a sé: è una regola di `triggers` su una soglia di
  attributo che lancia un evento (GDD 4, revisione 2026-12-05).
- `theme.json` può avere `event_groups` (facoltativo): l'aspetto dei gruppi di
  eventi in timeline, che sostituisce o estende quello del core campo per campo
  (GDD 32, regola 2b).
- Lo schema di `theme.json` è del GDD 32. I **controlli numerici** dell'art
  bible (fascia dei colori dei giocatori, grigio del regista, contrasti) li
  esegue questo validatore (Sezione Formulas).
- **Chiavi colore che il validatore legge** (decisione 2026-12-05, revisione
  del design). Stanno nell'oggetto `colors` di `theme.json`; il GDD 32
  **eredita** queste chiavi e può aggiungerne, non rinominarle. Ogni colore è
  `#rrggbb`. In un tema completo la mancanza di una chiave è un errore.

  | Chiave | Valore | Usata da | openoca (art bible, Sezione 4) |
  |---|---|---|---|
  | `players` | lista di esattamente 12 `{ color }` (senza `symbol` dal 2026-12-19) | D2, D3, D4, D5, regola dei 12 | Sezione 4, tabella dei 12 |
  | `variant_ink` | colore | D4 (inchiostro della variante scura) | `#2b2433` |
  | `table_frame` | colore | D2 (cornice-tavolo contro tabellone, sfondo e colori dei giocatori) | `#2d1c12` |
  | `tile_plain` | colore | D2 (superficie del tabellone e casella semplice); D3 (casella) | `#f3e7cf` |
  | `panel_light` | colore | D2 (pannello chiaro contro la variante scura) | da art bible |
  | `background` | colore | D2 (sfondo contro cornice-tavolo) | `#cfe6f2` |
  | `director` | colore | D3 (grigio del regista, C\* ≤ 8) | `#60636c` (il `#5c6070` precedente misurava C\* 9,8: corretto il 2026-12-06) |
  | `forced_dark_sky` | colore | D6 (cielo di giorno con lo scuro forzato) | da art bible 4d |
  | `dark` | `true` / `false` (default `false`) | D3 (soglia della casella: L\* ≥ 75, o ≤ 30 se `true`) | `false` |

  Il testo `ink` dell'interfaccia (`#3d3548`) **non** è `variant_ink`: sono due
  colori diversi dell'art bible. Le coppie di **testo e grafica
  dell'interfaccia** (soglie 4,5 e 3) restano del GDD 32 e il validatore non le
  controlla finché quel GDD non le definisce.

**10. Risultato della validazione**

- Il validatore **non si ferma al primo errore**: restituisce la lista
  completa dei problemi.
- Ogni problema è `{ severity, file, path, code, params, message }`, per
  esempio `file: board.json`, `path: tiles.31.effects[0].to`; `code` è un
  codice stabile del gioco, `message` si costruisce da `code` e `params` nella
  lingua del giocatore (ADR-0002).
- `severity` è `error` o `warning`. Un **errore** blocca: il pack non avvia
  nessuna partita. Un **avviso** no (per esempio un tipo di casella mai usato o
  un gruppo di eventi che nessuno estrae).
- Se un file JSON non si legge, si saltano gli altri controlli su quel file;
  gli altri file vengono comunque controllati.

**11. Dopo la validazione** il pack è **di sola lettura** per tutta la partita.
La partita registra `id` e `version` del pack, così replay e rete usano lo
stesso pack.

**12. Il formato del prototipo non è supportato:** `pack_classic.json` va
riscritto nel formato nuovo con `game_version: "0.1.0"`.

**Aggiunte della modalità quiz (GDD 34, 2026-12-19).** Board: `wrap`
(booleano). Effetto: `{ "type": "question", "category" }`. Risorse:
`categories/<file>.json` (`{ id, name, color, attribute }`, 2–12),
`modes/<mode>/questions.json` e `modes/<mode>/<theme>/questions.json`
(`{ id, category, text, answers }`, 2–4 risposte, la prima giusta). Mode:
`categories`, `laps_attribute`. Regole: `win: { "type": "collect" }`,
`final_question`, `correct_answer_rolls_again`, `held_token_rerolls` (0–9),
`held_token_lost_on_wrong`, `skip_idle_questions` (2026-12-22), `answer_think_seconds`. Errori
nuovi: `trap_needs_escape_on_wrap`, `category_without_questions`,
`wrap_without_finish`, `duplicate_answers`. Eventi: `options` da 2 a 4.

**Aggiunta della sfida a distanza (GDD 33, 2026-12-26).** Ruleset: `ghost_challenge`.
Errori nuovi: `ghost_challenge_fixed_key`, `ghost_challenge_without_categories`,
`ghost_challenge_without_tile`, `ghost_challenge_few_questions`,
`playlist_ghost_challenge`. Avvisi, dati dal gioco dopo il caricamento e da `npm run
pack`: `ghost_challenge_unsuitable`, `ghost_challenge_questions_only`.

**20b. "Come si gioca" di un Mode** (richiesta del 2026-12-25). Il Mode ha il
campo facoltativo `how_to_play`: da 1 a 6 paragrafi `{ "title", "text" }`, due
Testi (il titolo obbligatorio, come i nomi). Spiegano i ruoli e le regole che
contano: chi gioca contro chi, gli attori (il regista, la piena, la volpe, il
contadino), le caselle speciali, come si vince e come si perde. Si traducono per
indice nel `<mode>.it.json` (regola 3b); un Mode che ne estende un altro prende i
suoi se non ne dà di propri, altrimenti li sostituisce tutti. Il pack openoca ne
dà uno a ogni Mode. **Anche un Ruleset può averne uno suo** (2026-12-26), con gli
stessi limiti: sostituisce tutto quello del Mode. Serve quando si gioca in un altro
modo: la sfida a distanza (GDD 33) non ha né piume da raccogliere né dado. Lo mostrano la lobby (GDD 31 regola 1c), la "i" in partita
(GDD 22 regola 10b) e la stanza dell'ospite online.

**20c. Brevi e concisi** (richiesta del 2026-12-25: "senza spiegare cose
superflue"). Si legge di colpo d'occhio in una colonna della lobby, senza
scorrere. Le regole per scriverlo:
- **al massimo 6 paragrafi**, uno per ruolo o per regola che conta;
- **titolo di una o due parole** (al massimo 24 caratteri): il ruolo o la cosa,
  "La volpe", "Le monete";
- **testo di una o due frasi** (al massimo 140 caratteri, in ogni lingua);
- si dice **cosa fa il giocatore** e **come si vince o si perde**. Una cosa che
  la partita mostra da sé (il testo di una carta, le opzioni di un aiuto, una
  casella che dice cosa fa) non si ripete: si rimanda a lei ("la carta dice come");
- **solo i numeri che cambiano una scelta**: la soglia della sconfitta, le
  caselle del contadino, il costo di attraversare. Niente probabilità né tabelle;
- la descrizione del Mode dice **di cosa parla** in una frase, il "Come si
  gioca" **come si gioca**: non si ripetono.

Il validatore controlla i due limiti di lunghezza e dà l'avviso
`how_to_play_long` con la lingua, la lunghezza e il massimo. È un avviso e non un
errore: il pack si carica lo stesso. I limiti stanno in `schema.ts`
(`HOW_TO_PLAY_MAX`, `HOW_TO_PLAY_TITLE_CHARS`, `HOW_TO_PLAY_TEXT_CHARS`), perché
fanno parte del formato e non sono una taratura del gioco.

**13. Figure (`figures.json`)** *(decisione dell'utente del 2026-12-19)*. Un
pack può portare le **figure** delle pedine: modelli 3D che il gioco appoggia
sulla pedana di ogni giocatore (GDD 13, regola 7). Il file è facoltativo, e un
pack derivato può contenere soltanto `pack.json`, `figures.json` e i modelli.

- `figures.json` è una lista di `{ id, name, model }`. `id` segue le regole degli
  id (`[a-z0-9_-]`, unico nella lista). `name` è un Testo, traducibile con
  `figures.<lingua>.json` (regola 3b). `model` è il percorso di un `.glb` sotto
  `figures/`. L'ordine della lista è quello in cui le figure vanno ai posti.
- **Controlli su ogni `.glb` di una figura** (chiudono la domanda 5):

  | Controllo | Limite | Errore |
  |---|---|---|
  | Il file si legge | glTF 2.0 binario: intestazione, versione 2, blocco JSON | `figure_unreadable` |
  | Triangoli, sommati su tutte le primitive | ≤ 3.000 (GDD 27, regola 4) | `figure_too_many_triangles` |
  | Immagini incorporate | al massimo 1 | `figure_too_many_images` |
  | Formato dell'immagine | PNG o JPEG, letto dai byte | `figure_image_format` |
  | Lato dell'immagine | ≤ 1024 px | `figure_image_too_big` |
  | Estensioni richieste (`extensionsRequired`) | nessuna: niente Draco, meshopt o KTX2, che chiedono un decodificatore | `figure_extension` |
  | Risorse esterne (`uri` di buffer o immagini) | nessuna: tutto sta nel `.glb` (GDD 3, regola 10) | `glb_external_uri` (controllo del contenitore, per ogni `.glb`) |

  Il percorso di `model` fuori da `figures/` è `figure_model_path`, un modello
  che manca `figure_model_missing`. In un pack derivato due voci con lo stesso
  `id` si fondono (GDD 3, regola 6). Scheletri e animazioni sono ammessi; per
  ora il gioco li ignora. Un `.glb` in
  `figures/` che nessuna figura usa è un file inutilizzato (avviso).
- **Una parte nel colore del giocatore** *(decisione dell'utente del
  2026-12-20)*. Una figura può dire quale sua parte (per esempio una maglia)
  prende il colore del giocatore. Tre campi facoltativi:
  - `tint`: il colore che quella parte ha nella texture, `#rrggbb`;
  - `tint_mask`: il percorso di un PNG sotto `figures/`, la **maschera**,
    bianca dove va il colore del giocatore e nera altrove, sugli stessi UV
    della texture; la fa `npm run pack` (GDD 26, regola 11), o la ritocca a
    mano chi fa il pack;
  - `tint_tolerance`: quanto un pixel può scostarsi da `tint` ed entrare
    nella maschera quando la fa `npm run pack` (1–100, default 30).

  Il gioco dipinge il colore del giocatore dove la maschera è bianca e tiene
  luci e ombre della texture: la luminosità di ogni pixel rispetto a quella di
  `tint`, addolcita (radice quadrata) e tenuta tra 0,55 e 1,35, così su un
  vestito scuro una piega più chiara non brucia il colore e una più scura non lo
  fa nero (2026-12-20). Controlli: `tint` senza `tint_mask` è un avviso
  (`figure_tint_no_mask`) e la figura tiene i suoi colori; `tint_mask` senza
  `tint` è `figure_mask_no_tint`; una maschera fuori da `figures/`, mancante,
  non PNG o con un lato oltre 1024 px è `figure_mask_path`,
  `figure_mask_missing`, `figure_mask_format`, `figure_mask_too_big`. La
  maschera conta come file usato. Anche la foto della figura (GDD 13,
  regola 7) porta il colore del giocatore.
- Le figure non dipendono dal tema: un tema cambia tutto tranne i personaggi
  (GDD 32, regola 6).

### States and Transitions

| Stato | Passa a | Quando |
|---|---|---|
| Ricevuto | Contenitore ok / Non valido | percorsi, estensioni e firme a posto (regole 1.3–1.5) e limiti di dimensione del GDD 3 rispettati |
| Contenitore ok | Letto / Non valido | ogni JSON si legge |
| Letto | Migrato / Non valido | `game_version` compatibile (regole di compatibilità, punto 2): le versioni vecchie si convertono con le migrazioni del motore; una minor o major più nuova dà "aggiorna il gioco" |
| Migrato | Strutturato / Non valido | tipi, chiavi obbligatorie, nessuna chiave sconosciuta (un pack derivato qui può essere parziale) |
| Strutturato | Fuso | solo pack derivati: fusione con il base (GDD 3) |
| Strutturato o Fuso | Valido / Non valido | riferimenti (attributi, gruppi, tipi, asset, temi), regole di significato, colori |
| Valido | — | sola lettura fino alla fine della partita |

### Interactions with Other Systems

| Sistema | Riceve da questo sistema | Gli fornisce |
|---|---|---|
| 3 Caricamento e override | validatore e schema | file aperti, fusione, limiti di dimensione |
| 1 Regista | pack valido in sola lettura, vocabolario degli effetti | generatore casuale per `min` / `max`; `max_chain` |
| 4 Attributi | schema degli attributi, id `position` riservato | significato di `attribute` (con `set`), `visible`, `entities`, soglie |
| 5 Localizzazione | tipo Testo, regola della lingua di default | segnaposto ammessi |
| 7 Tabellone | `tile_types`, `board` | significato di `skip`, `trap` e dei rilievi |
| 8 Dado e movimento | `dice`, effetti di movimento | il loro significato |
| 9 Imprevisti | `events` | significato di eventi e scelte |
| 10 Regole di innesco | blocchi `triggers` e `min_lead_loops` | il loro schema |
| 11 Vittoria | `win`, `max_rounds` | il loro significato |
| 22 Schermate | lista dei problemi | schermata d'errore leggibile |
| 26 Pipeline asset | controlli su percorsi, formati, licenza | elenco dei formati e delle licenze |
| 31 Lobby | elenco dei temi del pack | scelta del tema |
| 32 Temi | controlli numerici sui colori | schema di `theme.json` |

I GDD dell'MVP in questa tabella esistono tutti (indice dei sistemi, 23/23); i
sistemi del Vertical Slice (rete, map rotation, luci, ruoli) non sono ancora
scritti e per loro la colonna "Gli fornisce" resta un'ipotesi.

## Formulas

Il validatore non bilancia il gioco: misura i colori dei temi. Le soglie vengono
dall'art bible (`design/art/art-bible.md`, Sezione 4); queste formule le rendono
verificabili. Ogni colore in un tema si scrive `#rrggbb` (6 cifre, nessuna
trasparenza); un altro formato è un errore. Nessuna formula crea cicli di
retroazione: il validatore misura, non cambia nulla nel gioco.

### D1. Luminanza relativa

The relative_luminance formula is defined as:

`Y = 0.2126·lin(R) + 0.7152·lin(G) + 0.0722·lin(B)`, con
`lin(c) = c / 12.92` se `c ≤ 0.04045`, altrimenti `((c + 0.055) / 1.055)^2.4`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| R, G, B | float | 0–1 | data file (hex ÷ 255) | i canali del colore |

**Output Range:** da 0 (nero) a 1 (bianco).
**Example:** crema `#f3e7cf` → Y = 0,807.

### D2. Contrasto

The contrast formula is defined as:

`contrast = (Y_chiaro + 0.05) / (Y_scuro + 0.05)`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| Y_chiaro | float | 0–1 | calculated (D1) | luminanza del colore più chiaro della coppia |
| Y_scuro | float | 0–1 | calculated (D1) | luminanza del colore più scuro della coppia |

**Output Range:** da 1 (colori uguali) a 21 (bianco su nero); il +0,05 esclude
la divisione per zero.
**Example:** tavolo `#2d1c12` contro crema `#f3e7cf` → 13,3:1.

**Soglie (art bible, Sezione 4):**
- testo dell'interfaccia ≥ 4,5; grafica dell'interfaccia ≥ 3 (le coppie da
  controllare le definisce lo schema del GDD 32);
- variante scura di ogni giocatore (D4) ≥ 3 contro il pannello chiaro del tema,
  e in un tema chiaro anche contro la casella semplice;
- ogni colore pieno di giocatore ≥ 3 contro la cornice-tavolo in un tema chiaro,
  contro la casella semplice in un tema scuro (`dark: true`: la pedina sta sulle
  caselle scure e la cornice chiara non le è mai dietro; GDD 32 regola 4b);
- cornice-tavolo ≥ 3 contro il tabellone e contro lo sfondo.

### D3. L\* e C\* (CIELAB, D65)

The lab_lightness_chroma formula is defined as:

`L* = 116·f(Y) − 16`; `a* = 500·(f(X / 0.9505) − f(Y))`;
`b* = 200·(f(Y) − f(Z / 1.0890))`; `C* = √(a*² + b*²)`,
con `f(t) = t^(1/3)` se `t > 0.008856`, altrimenti `7.787·t + 16/116`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| X, Y, Z | float | 0–1,09 | calculated (canali di D1, matrice sRGB→XYZ standard) | il colore nello spazio XYZ |

**Output Range:** L\* da 0 a 100; C\* da 0 a circa 134 nello sRGB.
**Example:** senape `#b0a010` → L\* 65,3, C\* 66,6: dentro la fascia.

**Soglie:** colore di giocatore L\* 45–70 e C\* ≥ 35; grigio del regista
C\* ≤ 8; casella L\* ≥ 75 (oppure ≤ 30 nei temi scuri).

### D4. Variante scura

The dark_variant formula is defined as:

`scuro = round(colore·(1 − k) + inchiostro·k)`, canale per canale in sRGB

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| colore | hex | — | data file (tema) | colore pieno del giocatore |
| inchiostro | hex | — | data file (tema) | inchiostro del tema (openoca `#2b2433`) |
| k | float | 0,35 | constant (art bible 4c) | quota d'inchiostro |

**Output Range:** un colore tra il colore pieno e l'inchiostro. `k` è costante:
a 0 la variante sarebbe uguale al colore pieno, a 1 all'inchiostro.
**Example:** corallo `#e06070` → `#a14b5b`.

La variante non si scrive nel tema: la calcola il motore, e il validatore ne
verifica la soglia di D2.

### D5. Distanza tra i colori dei giocatori

The player_color_distance formula is defined as:

`ΔE = √((L1 − L2)² + (a1 − a2)² + (b1 − b2)²)` (ΔE76), su tutte le 66 coppie
dei 12 colori; ogni coppia deve avere `ΔE ≥ ΔE_min`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| L, a, b | float | da D3 | calculated (D3) | i due colori in CIELAB |
| ΔE_min | float | 20 | constant | distanza minima ammessa (decisione 2026-12-05) |

**Output Range:** da 0 (colori identici) a circa 150.
**Example:** nella palette openoca la coppia più vicina ha ΔE 20,9: passa.

*Perché 20:* due colori devono distinguersi a colpo d'occhio anche piccoli su
un telefono; la palette openoca passa. Dal 2026-12-19 il colore è l'unico segno del
giocatore (i simboli sono stati tolti): l'aiuto per i daltonici è la tavolozza
dell'accessibilità.

### D6. Cielo nello scuro forzato

The forced_dark_sky formula is defined as:

`Y(cielo_scuro_forzato) ≤ 0.35`, con Y da D1

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| cielo_scuro_forzato | hex | — | data file (tema, art bible 4d) | il cielo di giorno con lo scuro forzato |

**Output Range:** da 0 a 1; sopra 0,35 è un errore.
**Example:** `#90a0a9` → 0,339: passa.

### Valori estremi verificati

- D2 con due colori uguali dà 1 e fallisce correttamente; nessuna divisione per
  zero.
- D3 sul nero dà L\* 0, sul bianco L\* 100; un grigio puro ha C\* 0: valido per
  il regista, rifiutato per un giocatore.
- D5 con due colori identici dà 0 e fallisce; un tema con meno di 12 colori
  fallisce prima, sulla regola dei 12.

## Edge Cases

**Contenitore e file**

- **Se lo zip ha una cartella in più** (`mio_pack/pack.json` invece di
  `pack.json`): se la radice non contiene `pack.json` e c'è **una sola** cartella
  di primo livello che lo contiene, la radice è quella cartella. In ogni altro
  caso: errore "pack.json non trovato".
- **Se manca `pack.json`**: un solo errore, nessun altro controllo.
- **Se un nome di file ha maiuscole o spazi** (`Pozzo.glb`): errore sul
  percorso, con il nome corretto suggerito (`pozzo.glb`).
- **Se un asset citato nei dati non esiste**: errore. **Se un asset esiste ma
  nessuno lo usa**: avviso `unused_asset` (`preview.png` escluso). Oggi i dati
  citano solo le tracce dei temi (GDD 23): `icon` e `model` sono nomi che il
  motore disegna, non file (`tests/unit/game/pack/asset-refs.test.ts`).
- **Se lo stesso JSON contiene due volte la stessa chiave**: errore (un parser
  normale terrebbe l'ultima in silenzio).

**Versioni e identità**

- **Se `game_version` è una minor o major più nuova del gioco**: un solo
  errore, con le due versioni a confronto, e nessun altro controllo.
- **Se `game_version`, `version` o `base.min_version` non sono semver validi**
  (`"1.0"`, `"v1"`): errore, con un esempio del formato giusto.
- **Se `base.id` è uguale a `id`**: errore. Catene e cicli tra pack diversi li
  gestisce il GDD 3.

**Testi**

- **Se un Testo in forma `{ it, en }` non contiene la lingua di default**:
  errore.
- **Se un testo obbligatorio è vuoto o fatto solo di spazi** (`name`, `title`,
  `label` di una scelta): errore.

**Effetti, caselle e tabellone**

- **Se un effetto ha un tipo sconosciuto**: errore, con l'elenco degli effetti
  che il motore conosce.
- **Se `move` ha `by: 0`**: errore. **Se `min` > `max`**: errore. **Se
  `min` = `max`**: avviso ("usa `by`").
- **Se `move_to.to` non è un intero tra 0 e `length`** (negativo, decimale o
  oltre l'arrivo): errore. Lo stesso vale per `move.by`, `min` e `max`
  non interi e per `skip.turns` non intero o < 1. `move_to: length` è lecito
  (porta all'arrivo).
- **Se un effetto `attribute` punta a `position`**: errore; la posizione si
  cambia con gli effetti di movimento.
- **Se una casella è definita all'indice 0 o a `length`**: errore; partenza e
  arrivo sono fissi.
- **Se un `move_to` porta alla casella da cui parte**: avviso `move_to_self`;
  in partita la pedina "arriva" di nuovo sulla stessa casella e i suoi effetti
  rifanno scattare la catena, fino a `max_chain` (GDD 8, Edge Cases;
  cross-review 2026-12-06 C-4).
- **Se dei `move_to` formano un giro** (6 → 12 e 12 → 6): avviso; in partita il
  giro lo interrompe `max_chain` (GDD 1).
- **Se un tipo di casella ha `by_destination` senza un `move_to`**: errore.

**Eventi e attributi**

- **Se un evento con `options` ha `target: all`**: errore.
- **Se un evento ha sia `effects` sia `options`, o nessuno dei due**: errore.
- **Se `default` è presente senza `options`, o vale altro che 0 o 1**: errore.
- **Se due eventi dello stesso gruppo, o due attributi, hanno lo stesso `id`**:
  errore.
- **Se un gruppo di eventi citato è vuoto**: errore. **Se un gruppo non lo cita
  nessuno** (né una casella né una regola di innesco): avviso.
- **Se `initial` di un attributo è fuori da `min` / `max`**: errore. I valori
  degli attributi sono **interi**: un decimale è un errore.

**Temi**

- **Se un tema non ha esattamente 12 colori di giocatori**: errore.
- **Se un tema non supera una soglia della Sezione Formulas**: errore, con la
  coppia di colori, il valore misurato e la soglia ("giallo contro tavolo:
  2,4:1, serve 3:1").

**Risultato**

- **Se i problemi sono centinaia**: il validatore li restituisce tutti; quanti
  mostrarne a schermo lo decide il GDD 22.

**Controlli ereditati da altri GDD** (li esegue questo validatore; il
significato è del GDD indicato)

- *Attributi (GDD 4):* effetto o regola che cita un attributo non dichiarato →
  errore; `min` > `max` (di un attributo o di un effetto `attribute` con
  `min` / `max`) → errore; `initial` fuori da `min`–`max` → errore; un
  `initial`, `min`, `max`, `delta`, `set` o una soglia fuori da ±9 999 →
  errore, che prevale sull'avviso per la soglia; `min` = `max` → avviso;
  soglia fuori da `min`–`max` (ma dentro ±9 999) → avviso; effetto
  su un attributo il cui `entities` non comprende chi lo riceve → errore se
  l'entità è nota, avviso se non lo è (soggetto non giocatore).
- *Regista (GDD 1):* `rules.max_chain` fuori da 1–20 → errore, sotto 3 → avviso.
- *Regole di innesco (GDD 10):* i controlli elencati in quel GDD
  (Validazione); `rules.min_lead_loops` fuori da 0–5 → errore;
  `cooldown_rounds: 1` su `match_start`, `round_start` o `round_end` →
  avviso (negli altri punti vale "una volta per round" ed è lecito).

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** lo schema ha `rules.actors` (al posto del blocco `director`, che si legge ancora con l'avviso `director_renamed`), `rules.flood`, `win.type: "team"`, il `kind` della Modalità (`pvp`/`coop`), `who`/`among` sugli effetti per i giocatori, gli effetti `flood` e `drain`, `subject` negli inneschi; i codici nuovi del validatore sono negli Edge Cases del GDD 35.

**A monte: nessuna dipendenza forte.** Il formato definisce i contenitori; il
significato di ogni blocco lo danno i GDD proprietari. Tre sistemi
**completano** il formato senza bloccarlo:

| Sistema | Cosa completa | Dove è deciso |
|---|---|---|
| 5 Localizzazione | segnaposto ammessi nei testi | deciso in [localization.md](localization.md): nessuno nell'MVP, avviso `text_braces` |
| 26 Pipeline asset | elenco dei formati e delle licenze | deciso in [asset-pipeline.md](asset-pipeline.md): glb, png, svg, woff2; in `openoca/` CC0-1.0, CC-BY-4.0, CC-BY-SA-4.0 |
| 3 Caricamento e override | limiti di dimensione, fusione dei derivati | deciso in [pack-loading.md](pack-loading.md) |

**A valle:**

| Sistema | Tipo | Cosa usa |
|---|---|---|
| 1 Regista | forte | pack valido in sola lettura, vocabolario degli effetti, `max_chain` |
| 3 Caricamento e override | forte | validatore, stati, manifest (`base`, versioni) |
| 4 Attributi | forte | `attributes.json`, id `position` riservato |
| 7 Tabellone | forte | `tile_types.json`, `board.json`, rilievi |
| 8 Dado e movimento | forte | `rules.dice`, effetti di movimento |
| 9 Imprevisti | forte | `events.json`, effetto `event` |
| 10 Regole di innesco | forte | `rules.triggers`, `rules.min_lead_loops` |
| 11 Vittoria | forte | `rules.win`, `rules.max_rounds` |
| 13 Giocatori | forte | i 12 colori del tema; le figure (regola 13) |
| 32 Temi | forte | `themes/<tema>/theme.json`, controlli sui colori (Formulas) |
| 14 Mode e Ruleset | forte | la libreria (`boards/`, `events/`, `modes/`, `rulesets/`, `themes/<id>/events.json`) e le sue regole di validazione: [modes-rulesets.md](modes-rulesets.md), ADR-0004 |
| 22 Schermate | debole | lista dei problemi, versione del gioco nel titolo |
| 31 Lobby | debole | elenco dei temi, `preview.png` |
| 33 Ghost | forte | id, versione e hash del pack nel record della partita |

**Bidirezionalità:** 1, 4 e 10 (`director.md`, `attributes.md`,
`event-triggers.md`) citano già questo documento, e dal 2026-12-06 anche 3,
5, 7, 8, 9, 11, 13, 26, 32 (i GDD dell'MVP). Nell'indice dei sistemi il 2 è
tra le dipendenze di 4, 8, 9 e 11 (decisione 2026-12-05, già registrata).

## Visual/Audio Requirements

*`art-director` non consultato — modalità Lean (sistema Core, non visivo).
Rivedere a mano prima della produzione.*

- Il sistema non ha grafica nel mondo 3D. Ha due uscite visive:
  - **la schermata d'errore**, con il mood delle schermate d'errore dell'art
    bible (Sezione 2): scena ferma, −30% di luce e −50% di saturazione dietro
    una card calma; nessun rosso d'allarme, solo un accento salmone sull'icona;
    un'icona illustrata (pedina rovesciata, oca assonnata);
  - **`preview.png`** nelle schermate di scelta del pack (lobby).
- **Audio:** nessun suono d'allarme; al massimo l'effetto neutro di "card che
  compare", deciso dal GDD 23.

## Game Feel

- **Per chi crea un pack:** risposta immediata (< 100 ms, AC-28); ogni messaggio
  dice **dove** è il problema e **come** si sistema. "Correggo, ricarico,
  funziona" in un solo giro.
- **Per chi gioca:** un pack rotto **non rompe mai una partita in corso**: è
  fermato prima, con chiarezza e con una via d'uscita.

## UI Requirements

La schermata la disegna il GDD 22; qui sta cosa deve contenere.

1. Un titolo che dice chiaramente che c'è **un errore grave**: "Questo pack non
   si può usare". Poi nome e versione del pack e versione del gioco.
2. Il numero di errori e i problemi **raggruppati per file**; ogni problema
   mostra il punto (`board.tiles.31`), la frase e, se c'è, la correzione
   suggerita.
3. I primi 20 problemi, poi "e altri N".
4. Due azioni:
   - **"Gioca con il pack openoca"**: un ripiego offerto comunque, così chi è
     arrivato da un link può giocare (Pilastro 1). Il pulsante dice in modo
     esplicito che **non** è il pack del link: per esempio "Il pack del link non
     funziona. Vuoi giocare con il pack openoca?". Anche in partita resta
     visibile quale pack è in uso;
   - **"Copia i problemi"**: copia l'elenco completo negli appunti, da mandare
     a chi ha creato il pack.
5. Gli **avvisi** non si mostrano a chi gioca: compaiono nei dettagli del pack
   in lobby (GDD 31) e nella console.
6. Testo di almeno 16 px, con i contrasti dell'art bible (Sezione 7).

> **📌 UX Flag — Formato dei pack e validazione**: questo sistema ha requisiti
> di interfaccia (la schermata d'errore). Prima delle epiche, `/ux-design`
> deve produrre la specifica della schermata (`design/ux/`), insieme al GDD 22.

## Cross-References

| Documento | Cosa si usa |
|---|---|
| `design/gdd/game-concept.md` | Pilastri 3 e 5, anti-pilastro "niente script nei pack", Pilastro 1 (AC-28, ripiego su openoca) |
| `design/gdd/systems-index.md` | definizione del sistema 2, rischio "pack da URL" |
| `design/art/art-bible.md` Sezione 2 | mood della schermata d'errore |
| `design/art/art-bible.md` Sezione 3 | rilievo delle caselle, `by_destination` |
| `design/art/art-bible.md` Sezione 4 | soglie di colore e contrasto (Formulas D1–D6), variante scura |
| `design/art/art-bible.md` Sezioni 7–8 | 16 px, formati e nomi degli asset, cartelle dei temi |
| `design/gdd/director.md`, `attributes.md`, `event-triggers.md` | GDD 1, 4, 10: vedi Interactions e Dependencies |
| `pack-loading.md`, `localization.md`, `board.md`, `dice-movement.md`, `events-cards.md`, `victory.md`, `players.md`, `screens.md`, `asset-pipeline.md`, `lobby.md`, `themes.md` | GDD 3, 5, 7, 8, 9, 11, 13, 22, 26, 31, 32 (scritti il 2026-12-06): vedi Dependencies |

## Acceptance Criteria

Tutti i criteri sono **test automatici** (Vitest, `tests/unit/game/pack/`) tranne
AC-20 (screenshot) e AC-28 (misura sul dispositivo). I test partono da una
**fixture**: un pack minimo valido, a cui ogni test cambia una cosa sola.

**Contenitore (regola 1)**

- **AC-01** — **GIVEN** la fixture come cartella e la stessa come zip, **WHEN**
  si validano, **THEN** la lista dei problemi è identica (vuota).
- **AC-02** — **GIVEN** la fixture con un file `x.js`, oppure un percorso
  `../a.json`, oppure `Pozzo.glb`, **WHEN** si valida, **THEN** c'è un errore
  con quel `file` e la partita non parte.
- **AC-03** — **GIVEN** un `.png` che è testo, oppure un `.svg` con `<script>`
  o `onload=`, **WHEN** si valida, **THEN** c'è un errore per ognuno.
- **AC-04** — **GIVEN** uno zip con tutto dentro `mio_pack/`, **WHEN** si
  valida, **THEN** è valido; **GIVEN** uno zip con due cartelle di primo
  livello e nessun `pack.json` in radice, **THEN** c'è un solo errore
  "pack.json non trovato".

**Manifest e versioni (regola 2)**

- **AC-05** — **GIVEN** il gioco a 0.2.1, **WHEN** si validano pack con
  `game_version` 0.2.5, 0.1.0, 0.3.0 e 1.0.0, **THEN** i primi due sono
  accettati (il secondo dopo le migrazioni) e gli ultimi due rifiutati con un
  solo errore che contiene "0.2.1" e la versione del pack.
- **AC-06** — **GIVEN** `version: "1.0"` o `game_version: "v1"`, **WHEN** si
  valida, **THEN** c'è un errore con un esempio di semver.
- **AC-07** — **GIVEN** un pack completo senza `events.json`, **WHEN** si
  valida, **THEN** c'è un errore; **GIVEN** un pack derivato con solo
  `pack.json` e un tema, **THEN** la validazione strutturale passa.
- **AC-08** — **GIVEN** `base.id` uguale a `id`, **WHEN** si valida, **THEN**
  c'è un errore.

**JSON e testi (regola 3)**

- **AC-09** — **GIVEN** una chiave `nmae`, una chiave duplicata o una chiave
  `__proto__`, **WHEN** si valida, **THEN** c'è un errore per ognuna con il
  `path` esatto.
- **AC-10** — **GIVEN** `default_language: "it"` e un titolo
  `{ "en": "Storm" }`, **WHEN** si valida, **THEN** c'è un errore; **GIVEN**
  `{ "it": "Temporale", "en": "Storm" }` e lingua corrente `de`, **WHEN** si
  chiede il testo, **THEN** si ottiene "Temporale".
- **AC-11** — **GIVEN** un testo `<b>ciao</b>`, **WHEN** è mostrato, **THEN**
  si vedono i caratteri `<b>` letterali: non è interpretato come HTML.
- **AC-31** (regola 3b) — **GIVEN** `events.json` in italiano e un
  `events.en.json` con il titolo inglese dello stesso evento, **WHEN** si
  valida e si chiede il testo in `en`, **THEN** si ottiene il titolo inglese, e
  in `de` quello italiano; **GIVEN** una chiave in più, un `id` diverso o una
  traduzione nella lingua di default, **THEN** c'è l'errore corrispondente con
  file e percorso.

**Effetti, caselle, tabellone, eventi, attributi (regole 4–8)**

- **AC-12** — **GIVEN** un effetto `{ "type": "teleport" }`, **WHEN** si
  valida, **THEN** c'è un errore il cui messaggio elenca i 9 effetti noti.
- **AC-13** — **GIVEN** `move` con `by: 0`, con `min: 3, max: 1` e con
  `min: 2, max: 2`, **WHEN** si valida, **THEN** ci sono due errori e un
  avviso.
- **AC-14** — **GIVEN** una casella all'indice 0, una a `length` e un
  `move_to` oltre `length`, **WHEN** si valida, **THEN** ci sono tre errori.
- **AC-15** — **GIVEN** un tipo `by_destination` con `move_to: 12` posato
  sulla casella 6 e sulla 20, **WHEN** si chiede il rilievo, **THEN** è
  `bonus` sulla 6 e `malus` sulla 20; **GIVEN** `by_destination` senza
  `move_to`, **THEN** c'è un errore.
- **AC-16** — **GIVEN** un evento con `options` e `target: all`, uno senza
  `effects` né `options`, due con lo stesso `id` e uno con `options` e
  `default: 2`, **WHEN** si valida, **THEN** ci sono quattro errori; con
  `default: 1` e `timeout` il regista applica la scelta 1.
- **AC-17** — **GIVEN** un effetto `attribute` su `position`, un
  `initial: 150` con `max: 100` e un `delta: 2.5`, **WHEN** si valida,
  **THEN** ci sono tre errori.

**Risultato e sola lettura (regole 10–12)**

- **AC-18** — **GIVEN** la fixture con 5 errori in 3 file, uno dei quali è un
  JSON illeggibile, **WHEN** si valida, **THEN** tornano tutti gli errori degli
  altri due file più un errore di lettura per il terzo.
- **AC-19** — **GIVEN** un pack valido caricato in partita, **WHEN** il codice
  prova a modificarne un valore, **THEN** il valore non cambia e la partita
  registra `id` e `version` del pack.
- **AC-20** *(screenshot in `production/qa/evidence/`)* — **GIVEN** un pack non
  valido, **WHEN** si avvia il gioco, **THEN** compare la schermata d'errore con
  i problemi leggibili e la versione del gioco, e la partita non parte.

**Formule (D1–D6)**

- **AC-21** — **GIVEN** `#ffffff` e `#000000`, **WHEN** si calcola il
  contrasto, **THEN** è 21,0 ± 0,01; con due colori uguali è 1,0; `#2d1c12`
  contro `#f3e7cf` è 13,3 ± 0,1.
- **AC-22** — **GIVEN** `#b0a010`, **WHEN** si calcolano L\* e C\*, **THEN**
  sono 65,3 ± 0,2 e 66,6 ± 0,2; `#808080` ha C\* < 0,5.
- **AC-23** — **GIVEN** corallo `#e06070` e inchiostro `#2b2433`, **WHEN** si
  calcola la variante scura, **THEN** è `#a14b5b`.
- **AC-24** — **GIVEN** la palette openoca, **WHEN** si calcola il ΔE minimo,
  **THEN** è 20,9 ± 0,1 e il tema è valido; **GIVEN** il blu sostituito da un
  colore a ΔE 10 dal viola, **THEN** c'è un errore che nomina la coppia.
- **AC-25** — **GIVEN** un tema con un giocatore a L\* 40, il regista a C\* 12
  e il cielo scuro forzato a Y 0,40, **WHEN** si valida, **THEN** ci sono tre
  errori, ognuno con valore misurato e soglia; **GIVEN** un tema senza
  `colors.table_frame`, **THEN** c'è un errore che nomina la chiave.
- **AC-26** — **GIVEN** un tema con 11 colori, o un colore `#abc`, **WHEN** si valida, **THEN** c'è un errore per
  ognuno.

**Tra sistemi e prestazioni**

- **AC-27** — **GIVEN** `pack_classic` riscritto nel formato nuovo, **WHEN** il
  regista (GDD 1) gioca una partita con seed 7, **THEN** finisce senza errori,
  e lo stesso seed produce lo stesso log due volte di fila.
- **AC-28** *(misura sul dispositivo)* — **GIVEN** il pack openoca completo,
  **WHEN** si valida sul OnePlus Nord 2, **THEN** la validazione dura meno di
  100 ms (Pilastro 1: l'ingresso da link non rallenta). La misura va dai
  file già aperti alla lista dei problemi, controlli sui colori e firme degli
  asset compresi; la decompressione dello zip è esclusa (GDD 3).

- **AC-29** — **GIVEN** `max_chain: 25`, `min_lead_loops: 6`, `skip` con
  `turns: 0` e un effetto `event` verso un gruppo inesistente, **WHEN** si
  valida, **THEN** ci sono quattro errori; con `max_chain: 2` c'è un avviso.
- **AC-30** (controlli ereditati dal GDD 4, decisione 2026-12-05) — **GIVEN**
  un attributo con `min: 10, max: 5`, un effetto `attribute` con
  `min: 8, max: 3`, un `delta: 12000` e una regola `at_most: -10000` su un
  attributo senza `min`, **WHEN** si valida, **THEN** ci sono quattro errori e
  nessun avviso sulla soglia; con `cooldown_rounds: 1` su `round_start` c'è un
  avviso, su `tile_landed` nessuno.
- **AC-31** (figure, regola 13) — **GIVEN** un derivato di `openoca` con solo
  `pack.json`, `figures.json` e due `.glb` validi, **WHEN** si valida, **THEN**
  è valido e ha due figure nell'ordine della lista.
- **AC-32** (figure, regola 13) — **GIVEN** una figura da 3.001 triangoli, una
  con due immagini, una con un'immagine da 2048 px, una che richiede
  `KHR_draco_mesh_compression` e una con un `uri` esterno, **WHEN** si valida,
  **THEN** ci sono i cinque errori della tabella, ciascuno con il percorso del
  suo `.glb`; un `.glb` in `figures/` che nessuna figura usa dà un avviso.
- **AC-33** (colore della figura, regola 13, 2026-12-20) — **GIVEN** una figura
  con `tint` e la sua `tint_mask`, **WHEN** si valida, **THEN** è valida senza
  avvisi e porta colore e maschera; con `tint` e senza maschera c'è
  l'avviso `figure_tint_no_mask`; una maschera senza `tint`, fuori da
  `figures/`, mancante o da 2048 px dà il suo errore. **GIVEN** due posti con
  due figure così, **WHEN** comincia la partita, **THEN** ogni figura porta il
  colore del suo posto dove la maschera è bianca.

**Non coperti qui:** i blocchi di `rules.json` e lo schema di `theme.json`
(regola 9) li coprono i GDD proprietari (1, 8, 10, 11, 32), tranne i range di
`max_chain` e `min_lead_loops`, che questo validatore controlla (AC-29); i limiti di
dimensione si testano quando il GDD 3 li fissa.

## Open Questions

| # | Domanda | Chi | Entro |
|---|---|---|---|
| 1 | Tag dei pack: id da un elenco fisso del motore, tradotti dal gioco (né testo libero né inglese obbligatorio)? | utente + GDD 31 | dopo l'MVP |
| 2 | Eventi con più di 2 scelte? | GDD 9 | GDD 9 |
| 3 | ~~Quale libreria apre gli zip nel browser; limiti contro le zip bomb~~ Limiti decisi in [pack-loading.md](pack-loading.md), regola 3; libreria nell'ADR-0005 | GDD 3 + ADR | GDD 3 |
| 4 | ~~Un pack derivato può **togliere** qualcosa?~~ Sì, con `"remove": true` ([pack-loading.md](pack-loading.md), regola 8) | GDD 3 | GDD 3 |
| 5 | ~~Controlli sui `.glb` oltre la firma (triangoli, materiali)?~~ Per le figure decisi nella regola 13 (2026-12-19); i modelli dei temi restano al test dei triangoli del GDD 27 | GDD 26 / 27 | GDD 27 |
| 6 | Formati audio ammessi | GDD 23 | GDD 23 |
| 7 | Dove vivono e come si testano le migrazioni tra versioni del gioco | ADR | prima della 0.2.0 |
| 8 | ~~I pack dentro `assets/openoca/` devono avere una licenza libera: controllo del validatore o della pipeline?~~ Risolta: un test della pipeline ([asset-pipeline.md](asset-pipeline.md), regola 8) | GDD 26 | GDD 26 |
