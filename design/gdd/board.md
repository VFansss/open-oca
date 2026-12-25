# Tabellone e caselle

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-07
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 2 "L'imprevisto fa la storia", 3 "Le regole vivono nei pack"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Il percorso numerato dalla partenza (0) all'arrivo (`length`) e il significato di
una casella: quando i suoi effetti scattano, come si legge prima di arrivarci
(rilievo e segnaposto), cosa fanno la **sosta** (`skip`) e la **trappola**
(`trap`), e cosa succede quando più pedine stanno sulla stessa casella. I tipi
di casella sono dati del pack; il motore conosce solo gli effetti.

> **Quick reference** — Layer: `Core` · Priority: `MVP` · Key deps: `2 Formato dei pack, 4 Attributi, 1 Regista`

## Overview

Il tabellone è il nastro che tutti percorrono: una sequenza di caselle, quasi
tutte semplici, alcune speciali. Una casella speciale ha un **tipo** del pack
(oca, ponte, pozzo, locanda…) con nome, testo, segnaposto, rilievo ed effetti.
Il giocatore deve poter capire **prima** di arrivarci se una casella è buona o
cattiva (il rilievo, art bible §3) e, quando ci arriva, **perché** la pedina si
muove (richiesta 11 dopo il prototipo). Il motore non sa che cos'è un'oca: sa
applicare una lista di effetti quando una pedina **si ferma** su una casella. Due
effetti appartengono a questo GDD perché cambiano i turni e non la posizione:
`skip` (salti N turni) e `trap` (resti fermo finché qualcuno o il dado non ti
libera).

## Detailed Design

### Core Rules

**1. Il percorso.** Le caselle vanno da 0 (partenza) a `length` (arrivo), con
`length` ≥ 2 (GDD 2, regola 6). Partenza e arrivo non hanno effetti. Ogni casella
da 1 a `length − 1` è **semplice** se non è elencata in `board.tiles`, altrimenti
ha il tipo indicato, con le eventuali sostituzioni di `name`, `text`, `look`,
`effects` della casella.

**2. Gli effetti scattano solo all'arrivo.** Una casella agisce quando una pedina
**si ferma** su di essa alla fine di un movimento (tiro, `move`, `move_to`,
`move_again`, rimbalzo). Le caselle **attraversate** non fanno nulla. L'ordine e
le catene sono del regista (GDD 1, regola 8): gli effetti della casella si
applicano in ordine, uno spostamento fa scattare la casella d'arrivo successiva,
oltre `max_chain` la catena si ferma.

**3. Il rilievo.** Ogni tipo dichiara `relief`: `bonus`, `neutral`, `malus`,
`blocking` o `by_destination` (solo con `move_to`). È un'informazione per il
giocatore, mostrata dal disegno della casella (art bible §3): non cambia le
regole. `by_destination` si risolve come nel Formulas.

**4. Il segnaposto e il testo.** `look` è l'id di un segnaposto del tema; `name`
e `text` sono quello che il gioco mostra quando una pedina ci arriva: "Gemma —
Oca: Avanzi di nuovo dello stesso numero." (`event_tile`), poi ogni spostamento
causato dice la casella ("Oca: Gemma avanza di 5, fino alla casella 10").

**5. Sosta (`skip`, `turns` ≥ 1).** Aggiunge `turns` ai turni da saltare del
giocatore. All'inizio di un suo turno con turni da saltare, il regista ne scala
uno e il turno finisce (`skipped`) senza tiro. Le soste si **sommano**: due
locande di fila fanno saltare 2 turni. La timeline mostra il divieto sui turni
che saranno saltati (richiesta 17).

**6. Trappola (`trap`, `escape?`).** La pedina resta sulla casella:
- **Liberazione da un altro giocatore:** quando un'altra pedina si ferma sulla
  stessa casella, chi era in trappola è liberato (`released`, con chi lo ha
  liberato) e il nuovo arrivato resta a sua volta in trappola. Al turno dopo il
  liberato gioca normalmente. **Eccezione, un evento `all`** (decisione
  dell'utente 2026-12-07, cross-review S2-1): se il liberato aveva ricevuto da
  quello stesso evento un movimento che la trappola aveva fermato, lo fa subito,
  appena liberato; così il risultato non dipende dall'ordine dei posti.
- **Con `escape: even` o `odd`:** al suo turno il giocatore tira; se il numero ha
  la parità indicata esce (`trapEscaped`) e si muove del tiro, altrimenti resta
  (`stuck`, con il tiro). Il pozzo del pack openoca ha `escape: even`
  (decisione 2026-12-06).
- **Senza `escape`:** al suo turno resta fermo (`stuck`); la trappola si apre da
  sola (`trapReleased`, motivo `unreachable`) se nessun altro giocatore libero e
  in gara è dietro di lui, così la partita non si blocca mai (GDD 1, regola 7).
- **Effetti di spostamento:** una pedina in trappola non viene mossa da `move`,
  `move_to`, `move_again` di caselle o eventi; il log ha `stuck` (decisione
  2026-12-06). Gli altri effetti (soldi, `skip`) valgono normalmente.
- **Uscire per effetto (`release`):** l'effetto `release` libera dalla trappola
  il soggetto (`trapReleased`, motivo `effect`); gli spostamenti che lo seguono
  nella stessa lista lo muovono. Su una pedina libera non fa nulla. È il pack a
  deciderlo: la bancarotta di openoca fa `release`, `move_to 0`, `set 100`, così
  chi fallisce nel pozzo esce e torna alla partenza (decisione dell'utente
  2026-12-06, cross-review S-1).
- Trappola e sosta insieme: la trappola viene prima; i turni da saltare restano
  e si scalano dopo l'uscita.

**7. Pedine sulla stessa casella.** Più pedine possono stare sulla stessa casella
senza conseguenze, tranne la trappola (regola 6). Non c'è "mangiare" né scambio
di posto nell'MVP. Il disegno le dispone in modo che si vedano tutte (GDD 17).

**8. L'arrivo.** Una pedina che raggiunge `length` ha finito (GDD 11); come ci
arriva (esatto o con rimbalzo) è del GDD 8 (`exact_finish`).

**9. Il tabellone openoca.** 63 caselle, con i tipi `goose`, `lucky_die`,
`chance`, `jump` (ponte 6→12, labirinto 42→39, scheletro 58→0), `windfall`,
`expense`, `push_forward`, `push_back`, `rest` (locanda 19, prigione 52) e `well`
(pozzo 31). Sono contenuto del pack, non regole del motore: un altro pack può
avere 30 caselle e nessuna oca.

**10. Tabellone che gira (`wrap`, GDD 34, 2026-12-19).** Un tabellone con
`"wrap": true` non ha arrivo: dopo `length` si va all'1, prima dell'1 si va a
`length`; la partenza (0) serve solo all'inizio. Le regole 1–7 valgono uguali.
Su un tabellone `wrap` una trappola **senza** `escape` è un errore del
validatore (`trap_needs_escape_on_wrap`): l'apertura "nessuno è dietro" della
regola 6 su un giro non ha senso. Dettagli: GDD 34, regole 1–6 e 18.

### States and Transitions

Lo stato di una pedina rispetto al tabellone:

| Stato | Entra | Esce |
|---|---|---|
| **Libera** | partenza; uscita dalla trappola | arriva su una `trap` → In trappola; ha turni da saltare → In sosta; arriva a `length` → Arrivata |
| **In sosta** (turni da saltare > 0) | effetto `skip` | ogni suo turno ne scala uno; a 0 → Libera |
| **In trappola** | effetto `trap` | un altro arriva sulla casella (`released`); tiro con la parità giusta (`trapEscaped`); nessuno può più liberarlo (`trapReleased`); un effetto `release` (`trapReleased`, `effect`) → Libera |
| **Arrivata** | raggiunge `length` | — (GDD 11) |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | il significato di `skip` e `trap`, la regola "solo all'arrivo" | l'ordine delle catene, `max_chain`, i log `skipped`, `stuck`, `trapped`, `released`, `trapEscaped`, `trapReleased` |
| 2 Formato dei pack | — | `tile_types`, `board`, rilievi |
| 4 Attributi | — | la posizione come attributo |
| 8 Dado e movimento | le caselle d'arrivo | il cammino, il rimbalzo |
| 10 Regole di innesco | l'arrivo su una casella (`tile_landed`) | — |
| 12 IA | il rilievo e gli effetti per valutare una scelta | — |
| 17 Rendering, 32 Temi | rilievo, `look`, posizione delle pedine | modelli dei segnaposto |
| 20 Timeline, 21 HUD | turni saltati, stato in trappola ("Fermo", "Bloccato") | — |

## Formulas

**Rilievo `by_destination`** di una casella `i` con effetto `move_to` verso `t`:

`rilievo(i) = bonus se t > i; malus se t < i; neutral se t = i`

Esempi: ponte 6→12 → bonus; scheletro 58→0 → malus.

**Turni da saltare** del giocatore `p`:

`skip(p) ← skip(p) + turns` a ogni effetto `skip`; `skip(p) ← skip(p) − 1` a ogni
suo turno con `skip(p) > 0`.

| Variabile | Significato | Valori |
|---|---|---|
| `turns` | parametro dell'effetto | 1–99 (GDD 2) |
| `skip(p)` | turni ancora da saltare | intero ≥ 0 |

Esempio: locanda (1) e poi un evento con `skip 2` → `skip = 3`; i prossimi tre
turni di `p` sono `skipped`.

**Trappola senza `escape` che si apre da sola**, all'inizio del turno di `p`
fermo sulla casella `c`:

`si apre ⇔ non esiste q ≠ p, in gara, libero, con pos(q) < c`

**Trappola con `escape`**: `esce ⇔ (tiro mod 2 = 0) se escape = even; (tiro mod 2 =
1) se escape = odd`. Con un dado a 6 facce la probabilità di uscire a ogni turno
è 1/2.

## Edge Cases

- **Se una pedina in trappola riceve un `move` da un evento "tutti indietro"**:
  resta ferma, `stuck` (era il bug corretto il 2026-12-06).
- **Se due pedine arrivano sulla stessa trappola nello stesso effetto `all`**: i
  bersagli si muovono uno alla volta nell'ordine dei posti (GDD 1): il secondo
  libera il primo e resta in trappola.
- **Se una pedina in trappola è liberata dentro un evento `all` che la muoveva**
  (S2-1): il movimento che la trappola aveva fermato si gioca appena è liberata,
  con lo stesso numero già estratto; se era il suo posto a venire dopo, si muove
  normalmente. In entrambi i casi si muove una volta sola.
- **Se chi libera arriva sulla trappola con un movimento che poi continua** (una
  catena): la liberazione avviene all'arrivo; se la catena lo porta via, la
  pedina non è in trappola (la trappola vale solo se ci si ferma).
- **Se un tipo `trap` è sulla casella 0 o `length`**: impossibile, partenza e
  arrivo non hanno effetti (regola 1; il validatore rifiuta indici fuori da 1…
  `length − 1`).
- **Se un `move_to` porta sulla casella stessa** (`t = i`): `moved` con
  `from = to`, la casella rifà scattare i suoi effetti (catena, fino a
  `max_chain`; GDD 8, Edge Cases); rilievo `neutral`; il validatore avvisa
  (`move_to_self`).
- **Se un `move_to` porta su un'altra `move_to` che riporta indietro** (ciclo
  6→12→6): la catena si ferma a `max_chain` con `chainStopped` (GDD 1, D4).
- **Se il giocatore ha turni da saltare e finisce in trappola**: al turno dopo vale
  la trappola; i turni da saltare si scalano dopo che è uscito (regola 6).
- **Se tutti i giocatori in gara sono in trappole senza `escape`**: al turno del
  più indietro la sua trappola si apre (nessuno dietro di lui).
- **Se un giocatore lascia la partita mentre è in trappola**: la casella resta
  libera, nessuno viene "liberato".

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** sopra il tipo, ogni casella ha uno stato (sana, a rischio, sparita); una casella sparita ha gli effetti di `rules.flood.gone_effects` invece di quelli del suo tipo. Via e arrivo non cambiano mai.

**A monte:** 2 Formato dei pack (schema di tipi e tabellone), 4 Attributi
(posizione), 1 Regista (catene, log).

**A valle:** 8 Dado e movimento, 10 Regole di innesco (`tile_landed`), 11
Vittoria, 12 IA, 17 Rendering, 20 Timeline, 21 HUD, 32 Temi.

## Visual/Audio Requirements

- Rilievo e segnaposto come da art bible §3 (tabella "Rilievo casella per
  casella"); colori per famiglia da §4.
- All'arrivo su una casella speciale: la casella fa un piccolo sobbalzo
  (`tile_pulse_seconds`, `data/config_timing.json`) e un suono breve.
- In trappola: la pedina resta visibile dentro la casella incassata; il suo
  stato nella lista giocatori dice "Bloccato".

## Game Feel

L'arrivo su una casella speciale deve "fermare lo sguardo" il tempo di leggerla
(GDD 30: `tile_words_per_second`, massimo `tile_max_seconds`), poi la catena
riparte: il giocatore deve vedere causa ed effetto, non un teletrasporto.

## UI Requirements

La casella toccata dal mouse o dal dito mostra nome e testo del suo tipo (dal
GDD 21). Il messaggio d'arrivo e i messaggi di movimento dicono sempre la causa.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 2 | [director.md](director.md), regola 8 | ordine degli effetti, catene, soglie |
| Regola 6 | [director.md](director.md), regola 7; [pack-format.md](pack-format.md), effetto `trap` | `escape`, `unreachable`, nessun movimento in trappola |
| Regola 3 | [pack-format.md](pack-format.md), regola 5; art bible §3 | rilievi |
| Regola 4 | systems-index, richiesta 11 | il "perché" di ogni movimento |
| Regola 5 | systems-index, richiesta 17 | divieto in timeline |

## Acceptance Criteria

- **AC-01** — **GIVEN** un tabellone con un `move by 3` sulla casella 4, **WHEN** una
  pedina passa sulla 4 senza fermarsi, **THEN** non succede nulla; **WHEN** si
  ferma sulla 4, **THEN** va alla 7.
- **AC-02** — **GIVEN** un giocatore che finisce sulla locanda (`skip 1`) e poi su
  un evento `skip 2`, **WHEN** passano i suoi tre turni successivi, **THEN** il log
  ha tre `skipped` e al quarto aspetta il tiro.
- **AC-03** — **GIVEN** A nel pozzo senza `escape` e B che si ferma sulla stessa
  casella, **WHEN** B arriva, **THEN** il log ha `released` (A, da B) e `trapped`
  (B); al turno dopo A tira.
- **AC-04** — **GIVEN** A nel pozzo con `escape: even`, **WHEN** al suo turno tira
  4, **THEN** il log ha `trapEscaped` e A si muove di 4; **WHEN** tira 3, **THEN**
  `stuck` con `total: 3` e A non si muove.
- **AC-05** — **GIVEN** A in trappola e un evento `all` con `move -2`, **WHEN**
  l'evento si applica, **THEN** A non si muove, il log ha `stuck`; gli altri
  tornano indietro di 2.
- **AC-06** — **GIVEN** il ponte (`move_to 12`, `by_destination`) sulla 6 e lo
  scheletro (`move_to 0`) sulla 58, **WHEN** si disegna il tabellone, **THEN** la 6
  è in rilievo (bonus) e la 58 incassata (malus).
- **AC-07** — **GIVEN** 2 giocatori, A in trappola senza `escape` sulla 20 e B
  libero sulla 25, **WHEN** tocca ad A, **THEN** `trapReleased` (`unreachable`) e
  A tira.
- **AC-08** — **GIVEN** tre pedine sulla casella 10, **WHEN** si guarda il
  tabellone, **THEN** si vedono tutte e tre, nessuna sovrapposta del tutto.
- **AC-09** — **GIVEN** la casella 6→12 e la 12→6, **WHEN** una pedina si ferma
  sulla 6, **THEN** la catena si ferma a `max_chain` con `chainStopped`.
- **AC-10** — **GIVEN** B nel pozzo e un evento `[release, move_to 0]`, **WHEN**
  l'evento si applica a B, **THEN** il log ha `trapReleased` (`effect`), B è sulla
  0 e non più in trappola; su una pedina libera `release` non scrive nulla.
- **AC-11** (S2-1) — **GIVEN** B nel pozzo sulla 10, C sulla 8 e un evento `all`
  `[move 2]`, **WHEN** l'evento si gioca (B prima di C o dopo), **THEN** C libera
  B e resta nel pozzo, B finisce sulla 12 e si è mosso una volta sola
  (`tests/unit/game/director/director.test.ts`, "S2-1").

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Regole classiche opzionali: due pedine sulla stessa casella si scambiano di posto, o una "manda indietro" l'altra? (sarebbe un effetto nuovo del motore) | utente | dopo un playtest a 4 |
| Caselle che agiscono anche al **passaggio** (per esempio un pedaggio)? Oggi no (regola 2) | game-designer | Vertical Slice |
