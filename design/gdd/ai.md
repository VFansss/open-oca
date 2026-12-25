# IA avversaria

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Le IA occupano i posti che non hanno una persona. In un turno normale l'unica
decisione è "tira il dado"; la scelta vera arriva con gli imprevisti a due
opzioni. L'IA dà un punteggio a ciascuna opzione sommando il valore dei suoi
effetti e sceglie la migliore. Ci sono tre livelli: facile (a caso), normale
(la migliore, con qualche errore), difficile (sempre la migliore). L'IA agisce
solo attraverso le stesse azioni di un umano.

> **Quick reference** — Layer: `Feature` · Priority: `MVP` · Key deps: `1 Regista, 4 Attributi, 9 Imprevisti`

## Overview

Il game brief chiede "N IA configurabili a livello normale" perché si possa
giocare subito anche da soli (Pilastro 1). L'IA non deve essere forte: il
gioco dell'oca è quasi tutto dado. Deve essere **credibile** (non sceglie cose
assurde a livello normale) e **leggibile** (la sua card resta a schermo il tempo
di vedere che cosa sceglie). Vive in `src/game/ai`, senza DOM né tempo: riceve
il regista e un generatore, restituisce un'azione.

## Detailed Design

### Core Rules

**1. Quando agisce.** Solo quando il regista aspetta un'azione da un posto `ai`
(`d.actor.controller === 'ai'`) e lo schermo ha mostrato tutto il log
(`caughtUp`, GDD 30). L'azione passa per `director.act`, firmata con l'id del
giocatore, come quella di un umano (GDD 1, regola 10).

**2. Che cosa fa.**
- Il regista aspetta `roll` → tira.
- Il regista aspetta `ack` → conferma.
- Il regista aspetta `choose` → sceglie un'opzione (regole 3–5).

**3. Punteggio di un'opzione.** La somma del valore dei suoi effetti, per il
giocatore alla sua posizione attuale (Formulas). Gli effetti non elencati nelle
Formulas (`trap`, `release`, `move_again`, `event`) valgono 0.

**3b. Soglie in vista** (solo `normal` e `hard`). Se un'opzione farebbe
scattare una regola a soglia (es. la bancarotta, GDD 10 — la stessa lettura che
mostra l'avviso sulla card, `optionThresholds`), al suo punteggio si somma il
valore del gruppo di eventi che la regola lancerebbe (Formulas, `W`). Così
"−40 soldi, avanti 4" con 30 soldi in tasca non vale più 0 ma molto meno.

**4. Livelli** (`aiLevel`, scelto in lobby per ogni posto, default `normal`):
- `easy`: un'opzione a caso, uniforme; non guarda le soglie (può mandarsi in
  bancarotta da sola).
- `normal`: con probabilità `normal_mistake` un'opzione a caso **tra quelle che
  non fanno scattare una soglia negativa** (`W < 0`), altrimenti la migliore.
  Se tutte la fanno scattare, sceglie a caso tra tutte.
- `hard`: sempre la migliore, soglie comprese.

**5. Pareggio.** A punteggio uguale vince la prima opzione (indice più basso).

**6. Tempi.** Prima di un tiro o di una conferma l'IA "pensa" per
`think_seconds` (0,45 s). Una scelta arriva subito, perché la card con le
opzioni è già rimasta a schermo `ai_choice_seconds` (GDD 9). In Turbo i tempi si
dividono per `turbo_speed`, in Turbo 2 per `hyper_speed` (GDD 30 regola 5).

**7. Generatore.** L'IA usa un generatore suo, con seed = seed della partita + 1,
separato da quello del regista. Le scelte casuali dell'IA non cambiano i dadi né
le pesche degli eventi. Il log registra la scelta (`chose`), quindi il replay
dal log non ha bisogno del generatore dell'IA.

**8. Niente informazioni nascoste.** L'IA vede solo ciò che vede ogni giocatore:
le opzioni della card, la sua posizione, la lunghezza del tabellone. Non conosce
il prossimo dado né il prossimo evento.

**9. Valori.** I pesi stanno in `data/config.json`, blocco `ai` (Formulas). Sono
del motore, non del pack: un pack non cambia il modo di giocare dell'IA.

**10. Domande (GDD 34, 2026-12-19).** Su una domanda `easy` risponde a caso;
`normal` e `hard` tirano una precisione `p` nella finestra `quiz_normal` (40–75)
o `quiz_hard` (70–95) di `config.json` con il generatore dell'IA, e con
probabilità `p` rispondono giusto, altrimenti scelgono una sbagliata a caso.
Prima di rispondere aspettano `ai_answer_seconds`. Formule: GDD 34, Q3. Con
eventi a `k` opzioni (GDD 9, regola 11) la scelta a caso è tra `k`.

### States and Transitions

L'IA non ha stati: a ogni passo legge la fase del regista (`await_roll`,
`await_ack`, `await_choice`) e risponde, oppure non fa nulla.

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | l'azione | fase, attore, evento in attesa |
| 9 Imprevisti | — | le opzioni da valutare |
| 4 Attributi, 8 Movimento | — | il significato degli effetti |
| 13 Giocatori | — | `controller`, `aiLevel` |
| 30 Ritmo | — | `caughtUp`, `think_seconds`, `ai_choice_seconds` |
| 31 Lobby | — | il livello di ogni posto |

## Formulas

**Punteggio** di una lista di effetti per un giocatore alla posizione `pos`, con
arrivo `L`:

`S = Σ valore(e)`

| Effetto | `valore(e)` |
|---|---|
| `attribute` con `delta` | `delta` |
| `attribute` con `min`/`max` | `(min + max) / 2` |
| `attribute` con `set` | 0 |
| `move` con `by` | `by · tile_worth` |
| `move` con `min`/`max` | `(min + max) / 2 · tile_worth` |
| `move_to` | `(min(to, L) − pos) · tile_worth` |
| `skip` | `− turns · skip_cost` |
| `reroll` | `reroll_worth` (nel turno un tiro in più; fuori dal turno un turno in più, GDD 8 regola 8) |
| `release`, `trap`, `move_again`, `event` | 0 |

| Variabile (`config.json`, `ai`) | Valore | Intervallo | Significato |
|---|---|---|---|
| `tile_worth` | 10 | 0–50 | quanto vale una casella, nelle unità degli attributi |
| `skip_cost` | 30 | 0–100 | quanto costa un turno saltato |
| `reroll_worth` | 25 | 0–100 | quanto vale un tiro in più |
| `normal_mistake` | 0,2 | 0–1 | probabilità di errore del livello normale |

Esempio, "Il mercante ambulante" (`money −40`, `move +4`) contro "No, grazie":
`S₀ = −40 + 4 · 10 = 0`, `S₁ = 0` → pareggio, sceglie la prima (compra).
"Il pozzo dei desideri" (`−10`, `+2`): `S₀ = −10 + 20 = 10 > 0` → lancia la moneta.
La scommessa dell'oste (`−20`, `reroll`): `S₀ = −20 + 25 = 5 > 0` → accetta.

**Valore di una soglia in vista** (regola 3b): per ogni gruppo `g` che
un'opzione farebbe lanciare, `W(g) = media sugli eventi e di g di S(e)`, dove
`S(e)` è il punteggio dei suoi effetti (o della sua opzione migliore, se ne ha).
Il punteggio dell'opzione diventa `S + Σ W(g)`.
Esempio, bancarotta (`release`, `move_to 0`, `money set 100`) alla casella 2:
`W = (0 − 2) · 10 = −20`. "Mercante" con 30 soldi: `S₀ = 0 − 20 = −20 < S₁ = 0`
→ rifiuta.

**Probabilità di scegliere la migliore** con 2 opzioni:
`normal = (1 − m) + m / 2`, con `m = normal_mistake`. Con 0,2 → 0,9.
`easy = 0,5`, `hard = 1`.

## Edge Cases

- **Se le due opzioni hanno lo stesso punteggio**: la prima (regola 5); ma il
  livello normale può ancora sbagliare, quindi "sbagliare" può dare la stessa
  opzione.
- **Se l'IA ha 5 soldi e l'opzione costa 40**: `normal` e `hard` vedono la
  bancarotta (regola 3b) e non la scelgono, nemmeno quando `normal` sbaglia;
  `easy` può sceglierla (dramma sopra equilibrio). Decisione utente 2026-12-06.
- **Se la soglia lancia un gruppo positivo** (es. un premio a 100 soldi): `W > 0`,
  l'IA è attratta da quell'opzione; l'errore di `normal` può ancora sceglierla.
- **Se `move_to` porta indietro** (labirinto): `to < pos` dà un punteggio
  negativo, l'IA lo evita.
- **Se l'IA è in trappola**: tira comunque quando tocca a lei (il tiro decide
  l'uscita, GDD 7).
- **Se la partita è in pausa**: il regista non accetta azioni e lo schermo non
  avanza; l'IA aspetta.
- **Se più IA giocano di fila**: ognuna aspetta che lo schermo sia in pari prima
  di agire, quindi i loro turni non si sovrappongono.
- **Se un'opzione usa un attributo diverso dai soldi**: il delta si somma lo
  stesso, come se fossero soldi. Va bene finché il pack ha un solo attributo
  "di valore"; altrimenti serve un peso per attributo (domanda aperta).

## Dependencies

**A monte:** 1 Regista, 4 Attributi, 8 Movimento, 9 Imprevisti, 13 Giocatori.

**A valle:** 30 Ritmo (quando l'IA può agire), 31 Lobby (livelli), 6 Rete (VS:
le IA girano sull'host).

## Visual/Audio Requirements

Nessuno proprio: l'IA si vede attraverso la card con le opzioni non premibili e
l'opzione scelta evidenziata (GDD 9, 20).

## Game Feel

L'IA deve sembrare un giocatore al tavolo: un attimo di pausa prima del tiro,
una scelta che si vede arrivare. Non deve mai far aspettare più di una persona.

## UI Requirements

In lobby, per ogni posto IA, un menu con "Facile", "Normale", "Difficile" (GDD
31).

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 1 | [director.md](director.md), regola 10 | azioni firmate |
| Regola 3 | [events-cards.md](events-cards.md), regola 6 | opzioni |
| Regola 6 | `data/config_timing.json` | `think_seconds`, `ai_choice_seconds` |
| Regola 9 | `data/config.json`, `ai` | pesi |
| Edge Cases | [event-triggers.md](event-triggers.md) | bancarotta |

## Acceptance Criteria

- **AC-01** — **GIVEN** un posto IA e il regista in `await_roll`, **WHEN** lo
  schermo è in pari e passano `think_seconds`, **THEN** il regista riceve `roll`
  firmato con l'id dell'IA.
- **AC-02** — **GIVEN** il pozzo dei desideri e un'IA `hard`, **WHEN** sceglie,
  **THEN** sceglie l'opzione 0.
- **AC-03** — **GIVEN** un'opzione con `skip 1` contro una vuota e un'IA `hard`,
  **WHEN** sceglie, **THEN** sceglie quella vuota.
- **AC-04** — **GIVEN** un'IA `normal` con `normal_mistake 0`, **WHEN** sceglie
  1000 volte, **THEN** sceglie sempre la migliore; con `normal_mistake 1`
  sceglie a caso.
- **AC-05** — **GIVEN** due partite con lo stesso seed, una con IA `easy` e una
  `hard`, **WHEN** si confrontano i dadi del primo round, **THEN** sono uguali
  (il generatore dell'IA è separato).
- **AC-06** — **GIVEN** un posto umano, **WHEN** il regista aspetta lui, **THEN**
  `aiAction` restituisce `null`.
- **AC-07** — **GIVEN** 30 soldi, la bancarotta a `money ≤ 0` e la card
  "−40 soldi, avanti 4" contro "niente", **WHEN** sceglie un'IA `hard` o
  `normal` (anche nel suo errore), **THEN** sceglie "niente"; un'IA `easy` può
  scegliere la prima.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| ~~Il livello difficile considera i soldi disponibili?~~ Chiusa 2026-12-06: sì, anche il normale (regola 3b) | utente | — |
| Un peso per attributo, dichiarato dal pack (`ai_worth` in `attributes.json`)? | game-designer | quando un pack ha due attributi di valore |
| Personalità per archetipo (prudente, avventuroso) invece dei soli livelli? | utente | dopo l'MVP |
