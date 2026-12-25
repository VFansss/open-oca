# Vittoria e fine partita

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 3 "Le regole vivono nei pack"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Quando un giocatore arriva, quando finisce la partita e come si compila la
classifica. Il pack decide quanti devono arrivare (`win`: il primo, o una
percentuale) e se c'è un limite di round (`max_rounds`). La partita finisce
anche quando nessuno è più in gara. Il regista emette `matchOver` con il motivo
e la classifica; la schermata dei risultati la mostra.

> **Quick reference** — Layer: `Feature` · Priority: `MVP` · Key deps: `1 Regista, 2 Formato dei pack, 4 Attributi, 7 Tabellone`

## Overview

Nel gioco dell'oca classico vince chi arriva primo sulla 63. open-oca lo tiene
come default del pack openoca, ma lascia ai pack altre vittorie: "arrivano metà
dei giocatori", oppure "dopo 20 round vince chi è più avanti". La classifica è
sempre completa, così chi perde sa dov'è arrivato, e i pareggi si rompono in
modo prevedibile.

## Detailed Design

### Core Rules

**1. Arrivare.** Un giocatore **arriva** quando, alla fine di un loop, la sua
pedina è sulla casella `length`. Il controllo avviene alla chiusura di ogni
loop, per tutti i giocatori in gara in ordine di posto: un evento `all` può far
arrivare più giocatori insieme. Chi arriva prende il posto successivo
(`finishedRank` = 1, 2, …), esce da un'eventuale trappola, e il log ha
`finished`.

**2. Dopo l'arrivo.** Chi è arrivato non è più in gara (GDD 13): i suoi turni
cadono, gli eventi `all` non lo toccano, non libera né resta in trappola. La
sua pedina resta sull'arrivo.

**3. Un tiro in più sull'arrivo.** Un `reroll` non si usa se il giocatore è già
sull'arrivo: il turno si chiude (GDD 8).

**4. Condizione di vittoria** (`rules.win`):
- `{ "type": "first" }`: la partita finisce al primo arrivo (pack openoca).
- `{ "type": "percent", "value": v }` con `0 < v ≤ 1`: finisce quando sono
  arrivati `⌈v · N⌉` giocatori, almeno 1 (Formulas).

**5. Limite di round** (`rules.max_rounds`, `null` = nessun limite). Prima di
preparare un round nuovo, se il round corrente è `max_rounds`, la partita
finisce con motivo `rounds`. Il round in corso si gioca sempre fino in fondo.

**6. Nessuno in gara.** Se alla fine di un loop non resta nessuno in gara, la
partita finisce: `allFinished` se almeno uno è arrivato, `empty` se no (tutti
usciti).

**7. Ordine dei controlli.** Alla fine di ogni loop: prima la vittoria (regola
4), poi "nessuno in gara" (regola 6). Il limite di round (regola 5) solo prima di
un round nuovo. Il primo motivo vero chiude la partita.

**8. Che cosa si ferma.** Con `matchOver` il regista non accetta più azioni; i
loop rimasti (in pila, in coda, nei round futuri) sono elencati in `dropped` e la
timeline li mostra caduti (GDD 20).

**9. Classifica.** Tutti i giocatori, ordinati per:
1. chi è uscito va in fondo;
2. chi è arrivato, per ordine di arrivo;
3. poi per posizione, dalla più avanti;
4. poi per ordine di posto.

Gli attributi, soldi compresi, **non contano mai** per la classifica: vince chi
arriva prima, i soldi sono solo un mezzo (decisione 2026-12-05, confermata
dall'utente il 2026-12-06, cross-review C-1).

**10. Schermata dei risultati.** Mostra la classifica con posto, pedina, nome,
il primo attributo **visibile** e la casella; un pulsante "Nuova partita"
(anche con Invio) torna alla lobby (GDD 22). La vittoria ha una piccola fanfara.

**11. Raccogliere (`win: collect`, GDD 34, 2026-12-19).** Un giocatore ha
completato quando tutti gli attributi spicchio delle categorie del Mode valgono
1; il controllo è quello della regola 1, alla fine di ogni loop, in ordine di
posto. Con `rules.final_question: true` serve poi una domanda giusta. In
questa modalità la classifica della regola 9 è per spicchi, poi giri, poi
casella, poi posto, e gli attributi **contano**. Su un tabellone `wrap`
`win: first` e `percent` sono un errore (`wrap_without_finish`). Dettagli: GDD
34, regole 21–24.

### States and Transitions

| Stato della partita | Entra | Esce |
|---|---|---|
| In corso | inizio | uno dei motivi delle regole 4–6 → Finita |
| Finita | `matchOver` | "Nuova partita" → lobby |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | i controlli a fine loop e a inizio round | `finished`, `matchOver` |
| 2 Formato | — | `win`, `max_rounds` |
| 4 Attributi | — | il primo attributo visibile, solo da mostrare nei risultati |
| 7 Tabellone, 8 Movimento | — | `length`, la posizione |
| 13 Giocatori | "in gara", uscito | — |
| 20 Timeline | i loop caduti | il round finale, "Fine" |
| 22 Schermate | la classifica | la schermata dei risultati |
| 14 Oca master (VS), 33 Ghost (Alpha) | la classifica, il motivo | — |

## Formulas

**Arrivi necessari:**

`necessari = 1` se `win.type = first`; altrimenti `necessari = max(1, ⌈v · N⌉)`

| Variabile | Significato | Valori |
|---|---|---|
| `v` | `win.value` | (0, 1] |
| `N` | giocatori a inizio partita (anche quelli usciti dopo) | 1–6 |

Esempi: `v = 0,5`, `N = 5` → `⌈2,5⌉ = 3`; `v = 0,1`, `N = 4` → `max(1, 1) = 1`;
`v = 1`, `N = 4` → 4 (tutti devono arrivare; se uno esce prima, la partita
finisce con `allFinished` quando arrivano gli altri).

**Fine per round:** la partita finisce prima del round `max_rounds + 1`. Con
`max_rounds = 20` si giocano esattamente 20 round, salvo arrivi.

## Edge Cases

- **Se due giocatori arrivano nello stesso loop** (un evento `all` che porta
  avanti): prende il posto migliore chi viene prima nell'ordine dei posti. Con
  `win: first` la partita finisce e il secondo è 2°.
- **Se `N` conta giocatori usciti** e `percent` non è più raggiungibile: la
  partita non si blocca, finisce con `allFinished` quando nessuno è in gara.
- **Se tutti escono** (in rete, VS): `empty`; la classifica ha tutti in fondo,
  nell'ordine di posto.
- **Se arriva il limite di round mentre un loop evento è in timeline nel round
  successivo**: il loop cade (`dropped`) con la fine.
- **Se due giocatori finiscono sulla stessa casella con soldi diversi**: conta
  l'ordine di posto, non i soldi.
- **Se il pack non ha attributi visibili per i giocatori**: la schermata dei
  risultati mostra solo la casella.
- **Se un giocatore arriva con un `move_to` sulla casella `length`**: arriva
  (anche con `exact_finish`, GDD 8).
- **Se un giocatore passa per l'arrivo e rimbalza**: non arriva; conta solo la
  posizione a fine loop.
- **Se un giocatore è sull'arrivo a metà loop e un effetto lo riporta indietro
  prima della fine del loop**: non arriva.
- **Se la stessa lista porta un giocatore sull'arrivo e gli fa attraversare una
  soglia** (per esempio "−10 soldi, avanti di 2" sulla 61 con 10 soldi):
  **l'arrivo vale più della bancarotta**. Una pedina sulla casella `length` non
  fa scattare regole a soglia: arriva a fine loop (decisione dell'utente
  2026-12-06, cross-review S2-3; GDD 4 regola 9).

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** `win.type: "team"` (`need: all | one`, `lose`): la squadra vince o perde insieme, il log ha `teamResult`, i risultati non hanno posti.

**A monte:** 1 Regista, 2 Formato dei pack, 4 Attributi, 7 Tabellone, 8
Movimento, 13 Giocatori.

**A valle:** 20 Timeline, 21 HUD, 22 Schermate, 14 Oca master (VS), 15 Endless
(FV), 33 Ghost (Alpha).

## Visual/Audio Requirements

- All'arrivo: la pedina fa un salto più alto, un breve messaggio "Bruna arriva
  al traguardo! (1°)" e un suono.
- Fine partita: tre note ascendenti; la schermata dei risultati appare sopra il
  tabellone sfocato.

## Game Feel

L'arrivo è il momento più atteso: deve essere chiaro e un po' festoso, ma breve
(`end_seconds` 1,5 s prima della classifica). Chi perde vede subito la sua
posizione e i soldi, così ha una storia da raccontare anche lui.

## UI Requirements

Schermata dei risultati: titolo "Classifica", lista numerata, "Nuova partita"
con Invio. Nella lista giocatori durante la partita, chi è arrivato mostra "1°
arrivato" (GDD 21).

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regole 1, 7 | [director.md](director.md), regola 14 | fine loop, fine partita |
| Regola 2 | [players.md](players.md), regola 9 | "in gara" |
| Regole 4, 5 | [pack-format.md](pack-format.md), `rules.json` | `win`, `max_rounds` |
| Regola 9 | [attributes.md](attributes.md), Open Question 3 | gli attributi non contano per la classifica |
| Edge Cases | [dice-movement.md](dice-movement.md), regola 4 | rimbalzo |

## Acceptance Criteria

- **AC-01** — **GIVEN** `win: first`, **WHEN** un giocatore chiude un loop sulla
  casella `length`, **THEN** il log ha `finished` con `rank 1` e `matchOver` con
  motivo `win`.
- **AC-02** — **GIVEN** `win: percent 0,5` e 5 giocatori, **WHEN** arrivano in 2,
  **THEN** la partita continua; al terzo finisce con `win`.
- **AC-03** — **GIVEN** `max_rounds 3`, **WHEN** finisce il round 3 senza arrivi,
  **THEN** `matchOver` con `rounds` e il round 4 non inizia.
- **AC-04** — **GIVEN** un evento `all` che porta `p1` e `p3` sull'arrivo, **WHEN**
  il loop finisce, **THEN** `p1` è 1° e `p3` è 2°.
- **AC-05** — **GIVEN** la fine con `p0` sulla 40 con 50 soldi, `p1` sulla 40 con
  80, `p2` uscito, **WHEN** si compila la classifica, **THEN** è `p0`, `p1`, `p2`
  (i soldi non contano).
- **AC-06** — **GIVEN** un giocatore che passa per la 63 e rimbalza alla 61,
  **WHEN** il loop finisce, **THEN** non è arrivato.
- **AC-07** — **GIVEN** la schermata dei risultati, **WHEN** si preme Invio,
  **THEN** si torna alla lobby.
- **AC-08** — **GIVEN** `matchOver`, **WHEN** arriva un'azione `roll`, **THEN** il
  regista la rifiuta.
- **AC-09** — **GIVEN** 10 soldi, una soglia `at_most 0` e una casella
  `[soldi −10, move_to length]`, **WHEN** un giocatore ci si ferma, **THEN**
  nessuna regola a soglia scatta e il giocatore arriva primo.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| `percent` su `N` iniziale o sui giocatori ancora presenti? | game-designer | Vertical Slice (rete) |
| Rivincita con gli stessi posti, oltre a "Nuova partita" | ux-designer, utente | Vertical Slice |
