# Regole di innesco degli eventi

> **Status**: Designed
> **Author**: user + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-05
> **Implements Pillar**: 2 L'imprevisto fa la storia · 3 Le regole vivono nei pack · 5 Il motore serve ogni versione

## Summary

Le regole di innesco dicono, con dati del pack, quando il regista lancia un
evento: in quale punto della partita, a quali condizioni (probabilità, round,
casella, soglia di un attributo, ricarica) e in quale momento della timeline.
Così un oca master fa bancarotta, sorprese rare del regista o eventi a orario
senza codice, in modo deterministico e visibile in anticipo.

> **Quick reference** — Layer: `Feature` · Priority: `MVP` · Key deps: `Regista globale, Formato dei pack, Attributi ed entità, Imprevisti`
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-05 — Lean mode

## Overview

Le regole di innesco sono il modo in cui un pack dice **quando** il regista
lancia un evento. Il regista non decide niente da solo: nel blocco
`rules.triggers` di `rules.json` l'oca master scrive una lista di regole, e
ogni regola ha quattro parti:

- **un punto della partita**: inizio partita, inizio round, inizio loop,
  arrivo su una casella, soglia di un attributo, fine loop, fine round;
- **delle condizioni**: una probabilità, un round, una casella, un attributo;
- **un gruppo di eventi** da cui estrarre;
- **un momento** in cui l'evento entra nella coda: subito, prossimo,
  all'inizio di un round, tra N loop.

Nei punti definiti dal GDD 1, il regista legge le regole nell'ordine in cui
sono scritte e lancia gli eventi di quelle che scattano. Così le bancarotte,
le sorprese del regista e gli eventi a orario diventano dati del pack, non
codice (Pilastri 3 e 5).

Per chi gioca l'effetto è **"la partita mi sorprende"**:

- un evento può arrivare in mezzo al turno;
- un evento futuro si vede già nella timeline;
- quando i soldi finiscono, la bancarotta scatta da sola.

Sono i momenti da raccontare tra amici del Pilastro 2.

## Detailed Design

### Core Rules

**Forma di una regola**

1. `rules.triggers` è una **lista ordinata** di regole: l'ordine è quello di
   valutazione (GDD 1, regola 13).
2. Una regola è:

   ```json
   { "id", "at", "group", "launch"?, "for_each"?, "chance"?, "round"?,
     "tiles"?, "tile_types"?, "loop"?, "time_of_day"?,
     "attribute"?, "at_most"? | "at_least"?, "cooldown_rounds"? }
   ```

   `id` è unico nella lista e finisce nel log; `at` è uno dei 7 punti di
   innesco; `group` è il gruppo di `events.json` da cui il regista estrarrà
   (GDD 9).

**Soggetto**

3. Il **soggetto** è il giocatore che l'evento lanciato riceve come `current`.
   Dipende dal punto:

   | `at` | Soggetto |
   |---|---|
   | `tile_landed` | chi è arrivato sulla casella |
   | `attribute_threshold` | l'entità che ha attraversato la soglia |
   | `loop_start`, `loop_end` | l'attore del loop (turno → il giocatore; evento → il suo `current`; comando → nessuno) |
   | `match_start`, `round_start`, `round_end` | dipende da `for_each` |

4. `for_each` (solo nei tre punti senza giocatore):
   - `none` (default): la regola si valuta **una volta**, senza soggetto;
   - `each`: **una volta per ogni giocatore in gara**, nell'ordine dei posti,
     e ognuno è il soggetto della sua valutazione;
   - `random`: una volta, con soggetto estratto a caso tra i giocatori in gara.

   Il motore offre tutte e tre (Pilastro 5); il pack openoca usa solo `none`
   con eventi `target: all`: non prende mai di mira un singolo giocatore,
   tranne la bancarotta, che riguarda per natura chi ci è finito.

**Condizioni** (tutte facoltative, devono valere tutte)

5. Le condizioni:
   - `round`: `{ from?, to?, every? }`. Vale se `from ≤ round ≤ to` e
     `(round − from)` è multiplo di `every` (default: `from` 1, `to` nessuno,
     `every` 1).
   - `tiles` (indici) e `tile_types` (id di tipo): solo con `tile_landed`.
   - `loop`: `turn` | `event` | `command`, solo con `loop_start` e
     `loop_end`; default `turn`.
   - `time_of_day`: lista di periodi del giorno: `dawn`, `day`, `dusk`, `night`
     (GDD 19 regola 6, 2026-12-13; prima solo `day` e `night`). Il periodo è
     quello dell'ultimo comando di tempo. Un periodo diverso è l'errore
     `trigger_time_of_day`.
   - `attribute` + `at_most` **o** `at_least`: **obbligatori** con
     `attribute_threshold`, vietati altrove. Attraversamento e armatura sono
     del GDD 4 (F4).
   - `chance`: 0–1, default 1.
   - `cooldown_rounds`: 1–99. Dopo che la regola scatta, non riscatta **per
     lo stesso soggetto** finché non sono passati quei round (una regola senza
     soggetto ha un solo contatore). Nessun tetto al numero di volte: la durata
     della partita non è nota in anticipo.
6. **Ordine di controllo:** prima le condizioni fisse (punto, round, casella,
   loop, ora, soglia, ricarica), **poi** `chance`. Il generatore casuale si
   consuma solo per le regole arrivate fin lì, sempre nello stesso ordine: la
   partita resta deterministica (GDD 1, regola 17).

**Lancio**

7. Quando una regola scatta, il regista **lancia** un loop evento del suo
   `group` con il soggetto come `current`, e scrive nel log
   `triggerFired { rule, at, subject, group, launch, loopId }`. L'evento
   vero e proprio si estrae quando il loop parte (GDD 1, regola 9); la
   timeline mostra già il gruppo, con il suo colore e la sua icona.
8. `launch` è facoltativo, default `next`:

   | `launch` | Dove entra |
   |---|---|
   | `"now"` | subito, prima del loop corrente |
   | `"next"` | prossimo |
   | `{ "in_loops": N }` | tra N loop (N 1–99) |
   | `{ "in_rounds": K }` | all'inizio del round corrente + K (K 1–99) |
   | `{ "round": R }` | all'inizio del round R |

9. **Anticipo minimo:** `rules.min_lead_loops` (default 1, 0–5) è un numero
   **per giocatore**: porta `next` e `in_loops: N` almeno a
   `min_lead_loops × G` loop di distanza, dove G sono i giocatori **in gara**
   (T4). Con il default l'evento arriva circa un giro dopo, qualunque sia il
   numero di giocatori, anche quando alcuni sono già arrivati: si vede arrivare
   nella timeline e resta raro (decisione 2026-12-05). `now` e i lanci a round
   non sono toccati, e nemmeno un "subito" che il limite agli annidamenti
   trasforma in "prossimo" (GDD 1, Edge Cases). L'anticipo vale solo per le
   **regole del pack**: il lancio dell'oca master (GDD 29) non lo usa e il suo
   "prossimo" resta subito dopo il loop corrente (GDD 1, regola 6).
10. Se più regole scattano nello stesso punto, lanciano tutte, nell'ordine in
    cui sono scritte; due lanci nello stesso punto entrano e giocano in ordine
    di lancio, anche se puntano allo stesso posto (GDD 1, regola 6, parità).
    L'ordine di lancio vale tra lanci che vanno nello stesso posto: un `now` si
    gioca subito al confine, quindi viene prima di ogni `next` o `in_loops`
    dello stesso punto, anche se la sua regola è scritta dopo (decisione
    2026-12-06, come il codice; chiude W5-3).

**Pack openoca** (frequenza scelta in Formulas, T5; id di regole e gruppi
sempre in inglese):

```json
"min_lead_loops": 1,
"triggers": [
  { "id": "bankruptcy", "at": "attribute_threshold", "attribute": "money",
    "at_most": 0, "group": "bankruptcy", "launch": "now" }
],
"director": { "presence": { "min": 20, "max": 40 }, "every_loops": 4, "group": "director" }
```

Gli eventi del gruppo `director` sono tutti `target: all`: quando arrivano
toccano tutti.

> **2026-12-22, GDD 35 regole 1–9:** il blocco `director` è diventato la lista
> `actors` di [coop-mode.md](coop-mode.md). Il regista di openoca è l'attore
> `director` "Il regista", con la stessa presenza; la voce del log è
> `actorPresence { actor, … }`. Un blocco `director` si carica ancora, con
> l'avviso `director_renamed`. La regola qui sotto resta come storia.

11. **Presenza del regista** (decisione dell'utente 2026-12-06, cross-review
D2-4; sostituisce la regola `director_surprise` a `round_start` con `chance
0.25`, che a 12 giocatori diventava un intervento ogni ~48 turni). Il blocco
facoltativo `director` di `rules.json` dice quanto il regista è presente,
**indipendentemente dal numero di giocatori**:

| Chiave | Valore | Significato |
|---|---|---|
| `presence` | `{ min, max }`, interi 0–100, `min ≤ max` | la **finestra** della probabilità di intervento, in percentuale: 0 mai, 100 sicuro |
| `every_loops` | intero 1–99 | ogni quanti **loop giocatore** (loop turno finiti, compresi i turni in più e quelli saltati) si estrae |
| `group` | id di un gruppo di `events.json` | il gruppo da cui si pesca l'intervento |

Ogni `every_loops` loop giocatore, alla fine del loop turno: (1) si estrae la
presenza `P`, un intero uniforme in `[min, max]`; (2) si estrae `r ∈ [0, 1)`:
se `100 · r < P` il regista interviene. L'intervento è un loop evento del
gruppo, senza soggetto, messo **dopo il prossimo loop**: i giocatori lo vedono
nella timeline un loop prima che arrivi. Se il round è finito (coda vuota), va
dopo il primo loop del round dopo. Il log ha `directorPresence { presence,
fired, launched }`; l'interfaccia, se interviene, dice "Il regista prepara
qualcosa…".

Chi fa il pack (e in futuro l'oca master, GDD 14, VS) governa così la
narrativa: una finestra stretta è un governo forte (50–60 → spesso, sempre
uguale), una larga è imprevedibile (20–80 → ora raro, ora fitto); `every_loops`
dice ogni quanto si rimescola, e tiene la stessa esperienza a 2 come a 12
giocatori. Il validatore: `min > max` errore `director_presence_range`, gruppo
sconosciuto errore `unknown_group`, `max 0` avviso `director_never`.

### States and Transitions

Per ogni coppia (regola, soggetto); una regola senza soggetto ha un solo stato:

| Stato | Passa a | Quando |
|---|---|---|
| Pronta | In ricarica | la regola scatta e ha `cooldown_rounds` |
| Pronta | Pronta | scatta senza `cooldown_rounds`, o non scatta |
| In ricarica | Pronta | inizia il round `scattata + cooldown_rounds` |

L'armatura delle soglie è uno stato del GDD 4, non di questo sistema.

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | i lanci (gruppo, soggetto, momento) | i 7 punti, round, loop corrente, generatore casuale, coda |
| 2 Formato pack | — | schema di `rules.triggers` e `min_lead_loops` (da questo GDD), validatore |
| 4 Attributi | — | attraversamenti di soglia (F4) |
| 7 Tabellone | — | indice e tipo della casella d'arrivo |
| 9 Imprevisti | gruppo e soggetto | contenuto degli eventi |
| 19 Luci / 14 Ora | — | ora del giorno corrente (*provvisorio*) |
| 20 Timeline | `triggerFired`, loop lanciati | (sola lettura) |
| 29 Lancio del master | — | usa gli stessi valori di `launch` (regola 8) |

## Formulas

### T1. Scatto di una regola

The rule_fires formula is defined as:

`rule_fires = fisse ∧ pronta ∧ (chance = 1 ∨ (chance > 0 ∧ r < chance))`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| fisse | bool | — | calculated | tutte le condizioni della regola 5 tranne `chance` sono vere |
| pronta | bool | — | calculated (T3) | la regola non è in ricarica per questo soggetto |
| chance | float | 0–1 | data file | probabilità; default 1 |
| r | float | [0, 1) | generatore (mulberry32, GDD 1 D1) | estratto **solo** se fisse ∧ pronta ∧ 0 < chance < 1 |

**Output Range:** vero o falso. Con `chance` 1 o 0 non si consuma nessun
numero casuale: il generatore avanza solo per regole incerte, quindi stesso
pack e stesse azioni danno lo stesso log.
**Example:** `chance 0.25`, condizioni fisse vere, pronta, r = 0.18 → scatta;
con r = 0.31 → non scatta.

### T2. Filtro sui round

The round_match formula is defined as:

`round_match = from ≤ round ≤ to ∧ (round − from) mod every = 0`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| round | int | 1–∞ | calculated (GDD 1) | round corrente |
| from | int | 1–9 999 | data file | default 1 |
| to | int | 1–9 999 | data file | default nessun limite; `to < from` è un avviso, non un errore |
| every | int | 1–99 | data file | default 1 |

**Output Range:** vero o falso. `every ≥ 1`: nessuna divisione per zero.
**Example:** `{ from: 2, every: 3 }` vale nei round 2, 5, 8, …

### T3. Ricarica

The cooldown_ready formula is defined as:

`pronta = (ultimo = nessuno) ∨ (round ≥ ultimo + cooldown_rounds)`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| ultimo | int o nessuno | 1–∞ | calculated | round dell'ultimo scatto per questo soggetto |
| cooldown_rounds | int | 1–99 | data file | senza il campo la regola è sempre pronta |

**Output Range:** vero o falso.
**Example:** scattata al round 4 con `cooldown_rounds 2` → bloccata al round
5, pronta dal 6.

### T4. Anticipo minimo

The effective_lead formula is defined as:

`N_eff = min(99, max(N, min_lead_loops × G))`, con `next` ≡ N = 1

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| N | int | 1–99 | data file (`launch`) | distanza scritta nella regola |
| min_lead_loops | int | 0–5 | data file (`rules`) | anticipo per giocatore; default 1 |
| G | int | 0–12 | calculated (GDD 13) | giocatori **in gara** al momento del lancio: esclusi chi ha già finito la gara, chi è uscito e chi è stato cacciato (decisione 2026-12-05). Con G = 0 vale N |

**Output Range:** 1–99 (con 12 giocatori e `min_lead_loops 5`, 60). Con
`min_lead_loops = 0` le distanze restano quelle scritte. La distanza è il posto in coda di `scheduled_in_loops` (GDD 1
D3: posto N dopo il corrente, anche nel round dopo). Non vale per `now` e per i lanci a round.
**Example:** 4 giocatori, `min_lead_loops 1` → `next` entra al 4° posto della
coda dopo il corrente (ne passano 3; i "subito" non lo spostano);
`in_loops: 6` → resta il 6°. Con 12 giocatori `next` entra al 12° posto.
Con 4 giocatori di cui 2 arrivati, G = 2: `next` entra al 2° posto, un giro
dei due rimasti. Se il posto supera la coda, il resto passa di round in round
(GDD 1, D3).

### T5. Frequenza attesa (strumento di taratura, non regola del motore)

The expected_fires formula is defined as:

`E ≈ (R − from + 1) × p / (1 + p × (c − 1))`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| R | int | ~20 | stima: 63 caselle, tiro medio 3,5, arrivo esatto e arretramenti; da misurare in playtest | round in una partita |
| from | int | 1–R | data file | primo round valido |
| p | float | 0–1 | data file (`chance`) | probabilità |
| c | int | 1–99 | data file (`cooldown_rounds`; 1 se assente) | ricarica |

**Output Range:** 0 – (R − from + 1); con p = 1 scatta regolarmente ogni c
round.
**Example:** una regola `round_start` da round 2, p = 0.25, c = 1, R = 20 → E ≈
19 × 0.25 ≈ 4,75 a partita (era la sorpresa del regista di openoca fino al
2026-12-06, ora regola 14 e T6).

### T6. Presenza del regista

`P ~ U{min … max}` (intero), `intervento ⇔ 100 · r < P`, ogni `k = every_loops`
loop giocatore.

**Interventi attesi:** `E ≈ (L / k) × (min + max) / 200`, con `L` i loop
giocatore della partita (≈ round × giocatori).

| Variabile | Tipo | Intervallo | Fonte | Descrizione |
|---|---|---|---|---|
| min, max | int | 0–100 | `rules.json` `director.presence` | finestra della presenza |
| k | int | 1–99 | `rules.json` `director.every_loops` | loop giocatore tra due estrazioni |
| L | int | ~80 a 4 giocatori | stima: ~20 round × 4 | loop giocatore in una partita |

**Example (openoca, 20–40, k = 4):** media 30% ogni 4 loop = 7,5% a loop
giocatore; a 4 giocatori ~80 loop → **≈ 6 interventi a partita**, uno ogni ~13
turni, **lo stesso ritmo a 2 o a 12 giocatori** (prima: uno ogni 16 turni a 4
giocatori, ogni 48 a 12).

### Valori estremi e cicli

- `chance 0`, oppure `to < from`: la regola non può mai scattare → **avviso**
  del validatore.
- `cooldown_rounds: 1` vale "al massimo una volta per round" (T3): utile a
  `tile_landed`, `loop_start` / `loop_end` e `attribute_threshold` (per
  esempio un freno alla bancarotta ripetuta). A `match_start`, `round_start` e
  `round_end` la regola scatta già al massimo una volta per round, quindi non
  ha effetto → **avviso** del validatore solo in quei tre punti.
- `at: loop_end` (o `loop_start`) con `loop: event`, senza `cooldown_rounds` e
  con `chance 1`: ogni evento lancia il successivo e i turni non tornano mai.
  `max_chain` non lo ferma (gli eventi non sono annidati) → **avviso** del
  validatore.
- Soglia → evento → cambio dello stesso attributo: già limitato dall'armatura
  (GDD 4, F4) e dal limite agli annidamenti dei "subito" (GDD 1, Edge Cases,
  che riusa `max_chain`).

## Edge Cases

**Lancio e momenti**

- **Se `launch: { round: R }` indica un round già iniziato o passato**:
  l'evento entra all'inizio del round successivo; nel log resta il valore
  scritto. Il validatore non può saperlo: dipende dalla partita.
- **Se `launch: "now"` scatta dove non c'è un loop corrente** (`match_start`,
  `round_start`, `round_end`), o a `loop_end`, dove il loop è già finito:
  equivale alla testa della coda, senza sospendere niente, prima anche degli
  eventi in testa al round. `next` e `in_loops` a `round_start` contano dal
  primo loop della coda; a `match_start` e `round_end`, con la coda vuota,
  contano come dal loop appena finito (il posto N è l'N-esimo loop del round
  dopo); a `loop_end` contano dal loop che sta finendo (GDD 1, regola 6, "Da
  dove si conta"; D3). (La presenza del regista non usa questo meccanismo: va
  sempre dopo il prossimo loop, regola 14.)
- **Se l'anticipo minimo o `in_loops` portano l'evento oltre la fine del
  round**: il resto passa di round in round finché trova posto (GDD 1, D3).
- **Se la partita finisce prima che un evento lanciato arrivi**: non parte
  mai; con `matchOver` la coda si chiude (GDD 1, regola 14).
- **Se una regola scatta dentro un loop ripreso dopo un "subito"**:
  `loop_start` non si ripete alla ripresa (ogni loop ha un solo inizio), e
  neppure con un `reroll`.

**Soggetto**

- **Se il soggetto esce, viene cacciato o finisce la gara prima che il suo
  evento parta**: all'avvio del loop l'evento si estrae; se è `current` il
  loop **cade** (`loopDropped`), se è `all` vale per chi è in gara.
- **Se una regola senza soggetto estrae un evento `current`**: il loop cade
  (`loopDropped`, nessun soggetto). Il validatore dà un **avviso** quando una
  regola che può non avere soggetto (`for_each: none`, `loop_start` /
  `loop_end` su un comando) punta a un gruppo con eventi `current`.
- **Se nessuno è in gara** con `for_each: each` o `random`: nessuna
  valutazione, nessun numero casuale consumato.
- **Se `for_each: random`**: la ricarica ha un solo contatore per la regola,
  perché il soggetto cambia ogni volta.
- **Se la soglia scatta su un'entità che non è un giocatore**: il soggetto è
  quell'entità; cosa significa `current` per lei lo decide il GDD 9
  (*provvisorio*).

**Punti e catene**

- **Se una catena di movimenti tocca più caselle**: ogni arrivo è un
  `tile_landed` a sé, anche con i movimenti degli eventi `all`; la catena
  resta limitata da `max_chain`. Dentro un evento `all` la regola si valuta
  all'arrivo, ma un suo lancio `now` si gioca dopo l'ultimo bersaglio (GDD 1,
  regola 8, "Evento `all`").
- **Se più soglie o regole scattano nello stesso punto**: lanciano
  nell'ordine di `rules.triggers` (regola 10; GDD 4).
- **Se `round_end` e la fine della partita coincidono** (ultimo round): le
  regole `round_end` si valutano prima del controllo della fine (GDD 1,
  regola 14); un evento `next` o `in_loops` lanciato lì non parte mai, uno
  `now` sì.
- **Se una regola `tile_landed` ha `launch: now`**: entra a fine lista della
  casella, **dopo** gli effetti e gli imprevisti che la casella lancia, e prima
  delle soglie ancora da valutare; una soglia può però essere già scattata
  alla fine di uno di quegli imprevisti (GDD 1, regola 8).
- **Se un punto è `attribute_threshold`**: si valuta a fine di ogni lista di
  effetti, non dopo ogni singolo cambio (GDD 4 regola 9, GDD 1 regola 8); un
  evento `now` entra a quel confine.
- **Se la partita è in pausa**: nessun punto si valuta, tranne `loop_start` e
  `loop_end` dei comandi con `loop: command`.
- **Se `round` è usato con `match_start`**: **errore** del validatore; la
  partita parte prima del round 1.

**Validazione** (eseguita dal GDD 2, schema definito qui)

- **Errori**: `id` duplicato; `at` sconosciuto; `group` assente da
  `events.json`; `attribute` sconosciuto; `at_most` e `at_least` entrambi, o
  nessuno con `attribute_threshold`; condizione usata con un punto che non la
  ammette; valore fuori dall'intervallo del suo campo (`to < from` è solo un
  avviso, vedi Formulas); `time_of_day` sconosciuto.
- **Avvisi**: i casi di *Valori estremi e cicli* (Formulas) e quello "senza
  soggetto" qui sopra.
- **Se un giocatore viene cacciato**: il suo stato di ricarica si scarta.

## Dependencies

**A monte (forti):**

| Sistema | Cosa fornisce |
|---|---|
| 1 Regista (`design/gdd/director.md`) | i 7 punti di innesco, i 4 momenti di inserimento, generatore casuale, D3 `scheduled_in_loops`, `max_chain` |
| 2 Formato pack (`design/gdd/pack-format.md`) | il blocco `rules.triggers` (schema definito qui), `events.json`, il validatore |
| 4 Attributi (`design/gdd/attributes.md`) | attraversamenti di soglia e armatura (F4) |
| 9 Imprevisti | gruppi di eventi, significato di `current` / `all` ([events-cards.md](events-cards.md)) |

1, 2 e 4 citano già il 10 tra i sistemi a valle: il legame è bidirezionale.

**Contratti deboli** (dati letti): 7 Tabellone (indice e tipo della casella,
[board.md](board.md)), 13 (posti e chi è in gara, [players.md](players.md)),
19 / 14 (ora del giorno: GDD non ancora scritti, Vertical Slice).

**A valle:**

| Sistema | Tipo | Cosa usa |
|---|---|---|
| 20 Timeline | forte | `triggerFired`, loop futuri con il loro gruppo |
| 29 Lancio del master | forte | gli stessi valori di `launch` |
| 12 IA | debole | nessuno: le regole non sono scelte |
| 14 Oca master | debole | le regole scritte nel pack della mappa |

## Visual/Audio Requirements

Nessuna grafica né suono propri. `triggerFired` porta regola, gruppo e
momento, perché la timeline (GDD 20) e l'audio (GDD 23) possano presentare un
evento "in arrivo".

## Game Feel

Gli eventi lanciati con anticipo si **vedono arrivare** (`min_lead_loops`);
la sorpresa è *quale* evento esce, estratto solo quando il loop parte. Solo
`now` interrompe davvero: va usato per ciò che deve colpire subito, come la
bancarotta.

## UI Requirements

Nessuna interfaccia propria. Espone per ogni loop lanciato il gruppo (colore e
icona), la regola che l'ha lanciato e la distanza in loop; le schermate sono
dei GDD 20 e 21.

## Cross-References

| Documento | Cosa si usa |
|---|---|
| `design/gdd/director.md` | regole 6 (momenti di inserimento), 8 (ordine a fine lista), 9 (bersagli), 13–14 (punti di innesco, fine), 17 (determinismo); D1, D3; limite agli annidamenti (Edge Cases) |
| `design/gdd/attributes.md` | F4, soglie e bancarotta come evento |
| `design/gdd/pack-format.md` | blocco `rules.triggers`, gruppi `events` / `director` |
| `design/gdd/game-concept.md` | Pilastri 2, 3, 5 |

## Acceptance Criteria

*Logica — test automatici (`tests/unit/game/`)*

- **AC-01 Ordine** — **GIVEN** due regole `round_start` con `chance 1`, in
  ordine A, B, **WHEN** inizia il round 2, **THEN** il log ha `triggerFired`
  A poi B, e i loop evento giocano in quell'ordine (GDD 1, AC-24).
- **AC-02 Schema** — **GIVEN** un pack con `id` duplicato, `at: "dawn"`, un
  `group` assente da `events.json`, `at_most` + `at_least` nella stessa
  regola, `tiles` con `round_start`, `round` con `match_start`, **WHEN** si
  valida, **THEN** escono 6 errori, ognuno con il suo `path`.
- **AC-03 Soggetto su casella** — **GIVEN** una regola `tile_landed` con
  `tiles: [6]` e un evento `current` "+10 soldi", **WHEN** P2 arriva sulla 6,
  **THEN** `triggerFired.subject` è P2 e solo P2 riceve +10.
- **AC-04 `for_each`** — **GIVEN** 3 giocatori in gara e una regola
  `round_start` con `chance 1`, **WHEN** inizia il round, **THEN** con `each`
  ci sono 3 lanci (P1, P2, P3 in ordine dei posti); con `none` 1 lancio senza
  soggetto; con `random` 1 lancio, con soggetto identico a parità di seed.
- **AC-05 T2 round** — **GIVEN** `round: { from: 2, every: 3 }`, **WHEN** si
  giocano i round 1–9, **THEN** scatta solo ai round 2, 5, 8. **GIVEN**
  `{ from: 5, to: 3 }`, **THEN** avviso del validatore e nessuno scatto.
- **AC-06 Filtro loop** — **GIVEN** una regola `loop_start` senza `loop`,
  **WHEN** parte un loop evento, **THEN** non scatta; **WHEN** parte un turno,
  **THEN** scatta.
- **AC-07 Bancarotta (con GDD 1 e 4)** — **GIVEN** P1 con 20 soldi e la
  regola `bankruptcy` (`at_most 0`, `now`), **WHEN** una casella dà −50,
  **THEN** il loop `bankruptcy` entra prima del turno di P1 (sospeso), P1 va
  alla casella 0 con 100 soldi, il turno riprende e la soglia è riarmata.
- **AC-08 T1 e caso** — **GIVEN** un generatore spia che conta le chiamate,
  **WHEN** si valutano una regola con `chance 1` e una con `chance 0`,
  **THEN** la valutazione non chiama il generatore (zero chiamate); con
  `chance 0.25` ne chiama una. (L'evento lanciato da una regola `chance 1`
  estrae poi dal suo gruppo con D2: quella è un'altra estrazione.)
  **GIVEN** `chance 0.25` e un generatore che dà r = 0.18 poi r = 0.31,
  **THEN** scatta la prima volta e non la seconda.
- **AC-09 Ordine di controllo** — **GIVEN** una regola con `chance 0.5` e
  `round` falso, **WHEN** si valuta, **THEN** il generatore non avanza.
- **AC-10 T3 ricarica** — **GIVEN** `cooldown_rounds 2` e uno scatto al round 4,
  **THEN** non scatta al round 5, può dal 6; con `for_each: each` i contatori
  sono per giocatore, con `random` uno solo.
- **AC-11 T4 anticipo** — **GIVEN** `min_lead_loops 1` e 4 giocatori,
  **THEN** `next` entra al 4° posto dopo il corrente e `in_loops 6` al 6°;
  con 12 giocatori `next` entra al 12°; con `min_lead_loops 0` `next` è il
  loop successivo; `now` non cambia mai. **GIVEN** 4 giocatori di cui 2
  arrivati, **THEN** `next` entra al 2° posto.
- **AC-12 Lanci a round** — **GIVEN** il round 3, **THEN** `in_rounds: 2`
  mette l'evento in testa al round 5 e `round: 2` (passato) in testa al
  round 4.
- **AC-13 Determinismo** — **GIVEN** stesso pack, seed e azioni, **WHEN** si
  gioca due volte, **THEN** i log, `triggerFired` compresi, sono uguali voce
  per voce.
- **AC-14 Soggetto sparito** — **GIVEN** un evento `current` lanciato su P2
  con `in_loops 3`, **WHEN** P2 finisce la gara prima, **THEN**
  `loopDropped`; con un evento `all`, vale per chi è in gara.
- **AC-15 Senza soggetto** — **GIVEN** `for_each: none` e un gruppo con un
  evento `current`, **THEN** avviso del validatore e, se estratto,
  `loopDropped`.
- **AC-16 Fine partita** — **GIVEN** un evento lanciato con `in_rounds 5`,
  **WHEN** la partita finisce prima, **THEN** non parte e nel log non c'è
  nulla dopo `matchOver`.
- **AC-17 Avvisi di ciclo** — **GIVEN** una regola `loop_end` con
  `loop: event`, `chance 1` e senza ricarica, **THEN** avviso del validatore;
  idem per `chance 0`.
- **AC-18 Pausa** — **GIVEN** la partita in pausa, **WHEN** arriva un
  comando, **THEN** si valutano solo le regole con `loop: command`.

*Integrazione — simulazione headless*

- **AC-19 T6** — **GIVEN** il pack openoca, 4 IA, 1 000 partite con seed
  1–1 000, **THEN** il regista interviene in media 1 volta ogni 10–17 loop
  giocatore (obiettivo 7,5%), e lo stesso con 12 IA.
- **AC-21 Presenza** — **GIVEN** `presence 100–100`, `every_loops 1` e 3
  giocatori, **WHEN** finisce il turno di A, **THEN** il log ha
  `directorPresence { presence: 100, fired: true }` e la coda è [B, evento, C];
  **GIVEN** `presence 0–0`, **THEN** non interviene mai; **GIVEN** `every_loops
  2`, **THEN** si estrae solo alla fine del 2°, 4°, … loop giocatore; **GIVEN**
  l'estrazione alla fine del round, **THEN** la timeline mostra l'evento dopo il
  primo turno del round dopo.

*UI — screenshot in `production/qa/evidence/`*

- **AC-20 Timeline** — **GIVEN** `min_lead_loops 0` e un evento lanciato con `in_loops 3`,
  **THEN** la timeline lo mostra al 3° posto dopo il corrente, con il colore e l'icona del
  gruppo: quello del core, sostituito o esteso dal tema (GDD 20 regola 5, GDD 32
  regola 2b).

*Lacune note:* `current` su un'entità non giocatore dipende dal GDD 9.

## Open Questions

| # | Domanda | Chi | Entro |
|---|---|---|---|
| 1 | ~~Id di `time_of_day`~~ Risolta: `dawn`, `day`, `dusk`, `night` (GDD 19, 2026-12-13) | GDD 19 | GDD 19 |
| 2 | Cosa significa `current` per un'entità non giocatore | GDD 9 | GDD 9 |
| 3 | La stima R ≈ 20 round regge? | playtest, AC-19 | 0.1.0 |
| 4 | Serve una condizione su un attributo senza soglia ("chi ha più di 200 soldi")? | playtest | dopo la 0.1.0 |
