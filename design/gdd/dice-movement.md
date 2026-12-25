# Dado e movimento

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 2 "L'imprevisto fa la storia", 3 "Le regole vivono nei pack"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Il tiro del dado e ogni spostamento di una pedina: quanti dadi e di quante facce
(dal pack), come si cammina casella per casella, il rimbalzo sull'arrivo, e il
significato degli effetti `move`, `move_to`, `move_again` e `reroll`. Ogni numero
casuale viene dal generatore del regista, quindi una partita si ripete identica
con lo stesso seed. Scrive la posizione, che è un attributo (GDD 4).

> **Quick reference** — Layer: `Feature` · Priority: `MVP` · Key deps: `1 Regista, 2 Formato dei pack, 4 Attributi, 7 Tabellone`

## Overview

Il dado è il gesto del giocatore: premere "Tira il dado" è l'unica azione di un
turno normale. Il numero lo decide il regista con il suo generatore seedato
(ADR-0001); l'animazione del dado arriva sempre su quella faccia (art bible §8,
Conflitto A). Poi la pedina cammina una casella alla volta: il cammino è parte del
log (`moved.path`), così lo schermo, il replay e la rete mostrano lo stesso
percorso. Gli effetti di movimento di caselle ed eventi usano lo stesso cammino,
tranne `move_to`, che è un salto diretto.

## Detailed Design

### Core Rules

**1. Il dado.** `rules.dice = { count, faces }` (count 1–6, faces 2–100; il pack
openoca usa 1 dado da 6). Un tiro estrae `count` numeri, ognuno da 1 a `faces`,
con il generatore del regista, e il totale è la somma. Il log ha `rolled` con i
singoli dadi e il totale.

**2. Quando si tira.** Al turno di un giocatore libero il regista aspetta
l'azione `roll` (GDD 1). In trappola con `escape` il tiro decide l'uscita (GDD 7).
Un `reroll` concede un altro tiro nello stesso turno.

**3. Il cammino.** Uno spostamento di `n` caselle (positivo avanti, negativo
indietro) procede una casella alla volta. Ogni casella toccata entra in `path`,
l'ultima compresa. Non si scende mai sotto la partenza (0): un cammino indietro
che la raggiunge si ferma lì.

**4. L'arrivo e il rimbalzo.** Con `rules.exact_finish: true` (openoca) un cammino
avanti che arriva su `length` con passi ancora da fare **rimbalza**: torna
indietro dei passi rimasti (`bounced: true`). Con `false` si ferma sull'arrivo.
Raggiungere `length` alla fine del cammino fa arrivare il giocatore (GDD 11).

**5. `move`** (`by`, oppure `min`/`max`). Cammina di `by` caselle; con `min`/`max`
estrae un intero uniforme tra i due, estremi compresi (Formulas). Il cammino è
quello delle regole 3–4, rimbalzo compreso.

**6. `move_to`** (`to`). Salta direttamente sulla casella `to`: `path` contiene
solo `to`, nessuna casella intermedia è toccata. Si usa per ponti, labirinti,
scheletri.

**7. `move_again`** (l'oca). Cammina ancora del **totale dell'ultimo tiro di questo
turno**. Fuori dal turno del giocatore (una mossa del regista lo porta sull'oca)
ripete **il cammino che ce l'ha portato**, con lo stesso segno: la carrozza +2
sull'oca → altri +2; il vento −2 → altri −2. Dopo un salto (`move_to`) o se nel
turno non si è ancora tirato, non fa nulla (decisione dell'utente 2026-12-06,
cross-review S2-2).

**8. `reroll`.** Nel turno del giocatore aggiunge un tiro: dopo la lista di
effetti il regista aspetta di nuovo `roll`. **Fuori dal suo turno** (una mossa
del regista lo porta su "Tira ancora", o un imprevisto messo da parte) gli dà un
**turno in più subito dopo il loop corrente**: la timeline lo mostra, e se più
giocatori lo ricevono nello stesso loop giocano nell'ordine in cui l'hanno
ricevuto. Il turno in più non consuma i turni da saltare (`skip`); trappola e
arrivo valgono come in un turno normale (decisione dell'utente 2026-12-06,
cross-review S2-2). Il log ha `reroll` in entrambi i casi.

**9. Arrivo su una casella.** Ogni spostamento termina con l'arrivo sulla casella
finale, che applica i propri effetti (GDD 7, regola 2) con la profondità di catena
aumentata di 1 (GDD 1, D4).

**10. Pedina in trappola.** `move`, `move_to` e `move_again` non la muovono (GDD
7, regola 6): il log ha `stuck`. Un `move` con `min`/`max` estrae comunque il suo
numero, così la sequenza casuale non cambia (determinismo).

**11. La causa.** Ogni `moved` ha `cause`: `roll` per il tiro, `tile:<indice>` o
`event:<id>` per un effetto. La presentazione la usa per dire **perché** la
pedina si muove (richiesta 11).

**12. Presentazione.** La pedina salta una casella per `hop_seconds`; un `move_to`
o un cammino di una sola casella più lontana di 1 è un arco alto che dura tre salti
(`hopCount`). Il dado rotola per `roll_seconds`, anche in turbo (richiesta 15). I
tempi sono in `data/config_timing.json`.

**13. Cammino che gira (GDD 34, 2026-12-19).** Su un tabellone `wrap` la
regola 3 ("non si scende sotto la partenza") e la regola 4 (arrivo e rimbalzo)
non valgono: avanti da `length` si va all'1, indietro dall'1 si va a `length`.
Ogni passaggio in avanti da `length` all'1 scrive `lapped` nel log e dà `+1`
all'attributo dei giri del Mode (`laps_attribute`), se c'è. La presentazione
del passaggio è un arco sopra la casella-freccia (GDD 34, regola 5).

### States and Transitions

Il movimento non ha stati propri: è un passo dentro il turno del regista (GDD 1):
**aspetta il tiro → tirato → cammino → arrivo → effetti della casella** (che
possono riportare a "cammino" o, con `reroll`, ad "aspetta il tiro").

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | `rolled`, `moved` (con `path`, `bounced`, `cause`), l'arrivo | generatore casuale, catene, il turno |
| 4 Attributi | la posizione nuova | la posizione come attributo |
| 7 Tabellone | la casella d'arrivo | `length`, caselle, trappole |
| 11 Vittoria | l'arrivo su `length` | — |
| 12 IA | — | la scelta di tirare (sempre) |
| 17 Rendering, 30 Ritmo | `path`, `hopCount`, il dado | tempi dei salti e del dado |

## Formulas

**Tiro.** Con `r₁ … r_count` numeri del generatore in [0, 1):

`dadoⱼ = 1 + ⌊rⱼ · faces⌋`, `totale = Σ dadoⱼ`

| Variabile | Significato | Valori |
|---|---|---|
| `count` | dadi | 1–6 |
| `faces` | facce | 2–100 |
| `rⱼ` | numero del generatore (mulberry32, GDD 1 D1) | [0, 1) |

Esempio: `faces = 6`, `r = 0,52` → `1 + ⌊3,12⌋ = 4`. Totale tra `count` e
`count · faces`; con 1d6 ogni faccia ha probabilità 1/6.

**Movimento casuale** (`move` con `min`/`max`):

`by = min + ⌊r · (max − min + 1)⌋`

Esempio: frana `min −4, max −1`, `r = 0,6` → `−4 + ⌊2,4⌋ = −2`.

**Cammino con rimbalzo** da `da`, di `n > 0` passi, con arrivo `L`:

`arrivo = da + n` se `da + n ≤ L`; altrimenti `L − (da + n − L)` con
`exact_finish`, `L` senza. Il risultato non scende mai sotto 0.

Esempio: `L = 63`, da 60 con 5 → `63 − (65 − 63) = 61`. Il `path` elenca ogni
casella toccata dopo la partenza: 61, 62, 63, poi il rimbalzo 62, 61 → `path =
[61, 62, 63, 62, 61]`, `to = 61`, `bounced = true`.

Il rimbalzo avviene una volta sola: se i passi rimasti superano `L`, il cammino
si ferma a 0 (`walk` in `src/game/board/index.ts`).

**Cammino indietro** da `da` di `n < 0`: `arrivo = max(0, da + n)`.

## Edge Cases

- **Se un cammino indietro supera la partenza**: si ferma a 0; `path` finisce con 0.
- **Se il rimbalzo è più lungo del tabellone** (tabellone corto, tiro alto: `L = 4`,
  da 3 con 12): il cammino va avanti e indietro una volta sola e poi si ferma a 0,
  senza rimbalzare sulla partenza.
- **Se `move_again` scatta su una casella raggiunta da un altro `move_again`**
  (oca dopo oca): ogni volta cammina del totale del tiro, non del cammino
  precedente; la catena si ferma a `max_chain`.
- **Se `move_to` porta sull'arrivo**: il giocatore arriva (anche con
  `exact_finish`: il salto non ha passi in più).
- **Se `move_to` porta sulla casella dove si trova già**: `moved` con `from = to`;
  l'arrivo rifà scattare la casella (catena, fino a `max_chain`). Il validatore
  avvisa con `move_to_self`; un `to` oltre `length` è un errore
  (`move_to_out_of_board`).
- **Se un giocatore arrivato riceve un `move`** da un evento `all`: non è più in
  gara, gli eventi `all` colpiscono solo chi è in gara (GDD 1), quindi non si muove.
- **Se un `reroll` arriva su un giocatore che ha già finito**: il turno finisce
  con l'arrivo; il tiro in più non si usa.
- **Se `count · faces` supera la lunghezza del tabellone**: ammesso; il rimbalzo o
  l'arresto sull'arrivo lo gestiscono.

## Dependencies

**A monte:** 1 Regista (generatore, turni, catene), 2 Formato dei pack (`dice`,
`exact_finish`, effetti), 4 Attributi (posizione), 7 Tabellone.

**A valle:** 11 Vittoria, 12 IA, 17 Rendering, 30 Ritmo, 21 HUD (messaggi).

## Visual/Audio Requirements

- Dado: rotolamento procedurale che si ferma sempre sulla faccia del regista (art
  bible §8, Conflitto A); nell'MVP un dado 2D nell'interfaccia con facce che
  cambiano, sostituito dal dado 3D del tema (GDD 32).
- Pedina: saltello con schiacciamento all'atterraggio (art bible §5); arco alto
  per i salti diretti.
- Suono breve al tiro; il rimbalzo sull'arrivo ha un suono suo.

## Game Feel

Il tiro deve dare un piccolo momento di attesa (il dado rotola 0,7 s) e poi una
risposta chiara: la pedina parte subito, casella per casella, così si contano i
passi con gli occhi. In turbo accelerano i salti degli altri, il dado mai.

## UI Requirements

Il pulsante "Tira il dado" nella zona azioni (GDD 21), con il tasto Spazio. Il
messaggio "Bruna tira 4" e, per un effetto, "Oca: Bruna avanza di 4, fino alla
casella 13".

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 1, Formulas | [director.md](director.md), D1 | generatore mulberry32 |
| Regola 9 | [director.md](director.md), D4, regola 8 | catene e `max_chain` |
| Regola 10 | [board.md](board.md), regola 6 | nessun movimento in trappola |
| Regola 4 | [pack-format.md](pack-format.md), `exact_finish` | rimbalzo |
| Regola 12 | `data/config_timing.json` | `hop_seconds`, `roll_seconds`, `turbo_speed` |

## Acceptance Criteria

- **AC-01** — **GIVEN** `dice: {count: 2, faces: 6}`, **WHEN** si tira con il seed
  fisso, **THEN** `rolled` ha due dadi tra 1 e 6 e `total` è la loro somma; lo
  stesso seed dà lo stesso tiro.
- **AC-02** — **GIVEN** `exact_finish: true`, `length 63`, pedina sulla 60, **WHEN**
  tira 5, **THEN** `moved` ha `path [61, 62, 63, 62, 61]`, `to 61`, `bounced
  true`; con `exact_finish: false` `to 63` e il giocatore arriva.
- **AC-03** — **GIVEN** una pedina sulla 2, **WHEN** un effetto `move by -5`,
  **THEN** `to 0`, `path [1, 0]`.
- **AC-04** — **GIVEN** il ponte `move_to 12` sulla 6, **WHEN** una pedina ci si
  ferma, **THEN** `moved` ha `path [12]` e `cause tile:6`.
- **AC-05** — **GIVEN** un tiro di 4 che porta su un'oca, **WHEN** si applica
  `move_again`, **THEN** la pedina cammina ancora di 4 con `cause tile:<oca>`.
- **AC-06** — **GIVEN** un evento `all` "+2" che porta B (fuori dal suo turno)
  su un'oca, **WHEN** si applica, **THEN** B avanza di altri 2; **GIVEN** la
  stessa mossa su "Tira ancora" con B che ha 1 turno da saltare, **THEN** il
  prossimo loop è un turno in più di B, in cui B tira, e B ha ancora 1 turno da
  saltare.
- **AC-07** — **GIVEN** una casella con `reroll`, **WHEN** una pedina ci si ferma,
  **THEN** il log ha `reroll` e il regista aspetta un altro `roll` dallo stesso
  giocatore.
- **AC-08** — **GIVEN** la frana `min -4, max -1` e il generatore che dà 0, 0,6 e
  0,999, **WHEN** si applica tre volte, **THEN** i movimenti sono −4, −2, −1.
- **AC-09** — **GIVEN** una pedina in trappola e un `move` con `min`/`max`, **WHEN**
  si applica, **THEN** la pedina non si muove e il numero casuale successivo è lo
  stesso che ci sarebbe stato se si fosse mossa.
- **AC-10** — **GIVEN** il Turbo acceso, **WHEN** tira un'IA, **THEN** il dado rotola
  per `roll_seconds` (0,7 s) e i salti durano `hop_seconds / turbo_speed`; nel proprio
  turno il ritmo resta quello normale (GDD 30 regola 5).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Tiri doppi con regole proprie (per esempio "doppio 6 ritira")? Servirebbe un effetto o una regola di innesco sul tiro | game-designer | dopo l'MVP |
| Il dado 3D con il rotolamento procedurale: in questo GDD o nel 17? | technical-artist | con il GDD 17 |
