# Timeline e card dei loop

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 2 "L'imprevisto fa la storia"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

La timeline è la striscia dei loop: i 3 appena giocati, quello in corso al
centro, i sospesi e fino a 8 in arrivo, compresi i turni del round dopo e la
fine se c'è un limite di round. Ogni loop è un'icona nel colore di chi lo gioca
(o nel grigio del regista). Un clic apre la **card del loop** con il dettaglio.
I turni che verranno saltati hanno un divieto sopra. La striscia scorre come un
rullo, così "ora" sta sempre al centro. Il regista fornisce le righe
(`timeline()`), l'HUD le disegna.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `1 Regista, 5 Localizzazione, 10 Regole di innesco, 30 Ritmo`

## Overview

Il regista a loop (GDD 1) può infilare eventi tra un turno e l'altro; la
timeline li rende visibili prima che accadano. È la risposta del gioco a "che
cosa succede adesso e dopo?". Un evento in arrivo si vede con l'icona e il
colore del suo **gruppo** (un "?" viola per gli imprevisti), ma il suo contenuto
resta segreto finché non inizia (Pilastro 2: la sorpresa resta sorpresa).

## Detailed Design

### Core Rules

**1. Le righe.** `director.timeline(past = 3, future = 8, view)` restituisce, in
ordine:
1. fino a 3 loop **passati**;
2. il loop **corrente**;
3. i loop **sospesi** (sotto il corrente nella pila, dal più recente);
4. i loop **futuri**: la coda del round, i loop già fissati all'inizio dei round
   fino al prossimo, i turni **previsti** del round dopo (in ordine di posto,
   solo chi è in gara, se la partita non è finita e `max_rounds` lo permette), i
   loop fissati per round più lontani;
5. i loop **proiettati** delle regole di innesco (GDD 10), fino a riempire gli 8;
6. la **fine**, se `max_rounds` è impostato.

I turni di chi non è più in gara non compaiono tra i futuri.

**2. Lo schermo è indietro.** La timeline si chiede con il loop che lo schermo
sta mostrando (`view`, GDD 30): ciò che il regista ha già risolto ma lo schermo
non ha ancora mostrato resta "futuro", senza evento rivelato.

**3. Evento nascosto.** Un loop evento mostra il suo evento solo dopo che è
iniziato (la pesca avviene all'inizio, GDD 9). Prima mostra il suo **gruppo**
(icona, colore e nome, regola 5) e per chi o per tutti; mai il titolo
dell'evento.

**4. Turni saltati.** Un turno ha `skipped` se il giocatore non lo giocherà: un
turno già iniziato quando il log ha `skipped` per quel loop; un turno non
iniziato finché il contatore `skip` del giocatore lo copre, nell'ordine in cui
i turni appaiono. Sopra l'icona c'è un divieto (`skip_color`, rosso `#c8372d`),
il titolo dice "— Turno saltato" (richiesta 17).

**5. Aspetto di una riga.**
- turno: la pedina del giocatore nel suo colore, il nome;
- evento: l'aspetto del suo **gruppo** (icona, colore, nome), mai l'evento
  prima che inizi. L'aspetto viene dal core (`config.json` `event_groups`:
  `default`, `events` "?" viola, `director` stella, `bankruptcy` moneta rotta
  rossa; colore mancante = grigio del regista del tema; nome dalle stringhe
  `group_<id>`, poi `group_default` "Evento"), e il tema del pack può
  sostituire o aggiungere ogni campo (GDD 32, regola 2b; decisione dell'utente
  2026-12-06, cross-review C-3). I default del core (`config.json`
  `event_groups`) sono di **questo GDD**; il GDD 32 possiede solo l'override del
  tema. Aperto, il dettaglio dice il nome del gruppo e
  "che cosa sarà si scopre quando arriva";
- comando del regista: una stella nel grigio del regista del tema, "Regista";
- fine: una bandiera (`end_color`), "Fine".
Etichette: "ora" sul corrente, "futuro" sul primo in arrivo. Passati attenuati,
corrente in evidenza (art bible §4f).

**6. Il rullo.** La timeline è una finestra fissa con una striscia dentro. La
striscia si sposta in modo che il loop corrente sia al centro: in orizzontale
sullo schermo largo (in basso), in verticale sul telefono (a sinistra). A ogni
aggiornamento le icone scivolano dalla vecchia posizione alla nuova in
`timeline_slide_seconds` (FLIP). Ai bordi una sfumatura. Un cambio di
dimensione ricentra senza scivolare. Con `prefers-reduced-motion` nessuno
scivolamento.

**7. La card del loop.** Un clic su un'icona apre il dettaglio (un altro clic lo
chiude):
- turno: "Turno di Bruna", round, stato (giocato, in corso, in attesa, turno
  saltato), casella e attributi visibili;
- evento iniziato: titolo e testo;
- evento non iniziato: il nome del gruppo (per esempio "Imprevisto") e "Per
  Bruna: che cosa sarà si scopre quando arriva" (o "per tutti");
- fine: "La partita termina dopo il round N. Round rimasti: M."
La card aperta si aggiorna con la timeline; se il suo loop sparisce, si chiude.

**8. Chiave stabile.** Ogni riga ha una `key` (`l<id>` per un loop, `r<round>:<id>`
per un turno previsto, `end`): serve allo scivolamento e alla card aperta.

### States and Transitions

Stato di una riga: **projected / future → current → past**, con **suspended**
quando un loop "ora" le passa sopra (GDD 1). Una riga può sparire (loop caduto).

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | `view` | le righe |
| 10 Regole di innesco | — | loop proiettati |
| 11 Vittoria | — | `max_rounds`, la fine |
| 13 Giocatori, 32 Temi | — | colori, pedine, grigio del regista |
| 30 Ritmo | — | il loop mostrato, l'aggiornamento |
| 21 HUD | — | posizione nello schermo |
| 5 Localizzazione | — | i testi |

## Formulas

**Centratura:** spostamento `= metà della finestra − (inizio del corrente + metà
della sua misura)`, su X o su Y secondo la direzione.

**Righe al massimo:** `3 + 1 + sospesi + 8 + 1`.

**Turni saltati previsti:** per il giocatore con `skip = s`, i primi `s` suoi
turni non iniziati, in ordine di timeline, hanno il divieto.

## Edge Cases

- **Se il giocatore ha `skip 2`**: i suoi prossimi due turni nella timeline hanno
  il divieto, anche quello del round dopo.
- **Se un turno saltato inizia**: il log ha `skipped` e la riga, ora corrente,
  tiene il divieto.
- **Se un giocatore arriva**: i suoi turni futuri spariscono.
- **Se `max_rounds` è `null`**: nessuna bandiera.
- **Se la partita è finita**: nessun turno previsto, nessuna bandiera.
- **Se si apre la card di un evento futuro**: il nome del gruppo e "che cosa
  sarà si scopre quando arriva", mai il contenuto.
- **Se il telefono ha poco spazio** e la card centrale copre la timeline: è un
  problema noto (domanda aperta).

## Dependencies

**A monte:** 1 Regista, 5 Localizzazione, 7 Tabellone (turni saltati, trappola),
9 Imprevisti (gruppi, pesca all'inizio del loop), 10 Regole di innesco, 11
Vittoria (`max_rounds`, la fine), 13 Giocatori, 30 Ritmo, 32 Temi.

**A valle:** 21 HUD, 16 Spettatore (Alpha).

## Visual/Audio Requirements

Art bible §4f (evidenziazione nella timeline) e §7 (icone). Il divieto è un
cerchio rosso barrato sopra l'icona, leggibile anche da daltonici per la forma.

## Game Feel

Guardare la timeline deve dare un piccolo brivido: "un punto interrogativo viola
tra me e Bruna: che imprevisto sarà?". Il rullo che scorre fa sentire il tempo che passa.

## UI Requirements

Icone cliccabili (pulsanti, raggiungibili con Tab), card del loop sopra la
timeline, titolo al passaggio del mouse.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regole 1, 3 | [director.md](director.md) | pila, coda, round, `timeline()` |
| Regola 1.5 | [event-triggers.md](event-triggers.md) | proiezioni |
| Regola 2 | [presentation-pacing.md](presentation-pacing.md), regola 8 | stato mostrato |
| Regola 4 | [board.md](board.md), salta turno | contatore `skip` |
| Regola 6 | `data/config_timing.json`, `timeline_slide_seconds` | scivolamento |
| Regola 7 | [victory.md](victory.md) | fine per round |

## Acceptance Criteria

- **AC-01** — **GIVEN** una partita al round 3, **WHEN** si guarda la timeline,
  **THEN** il loop corrente è al centro orizzontale (± 2 px) su desktop e al
  centro verticale su telefono.
- **AC-02** — **GIVEN** un giocatore con `skip 1`, **WHEN** si guarda la timeline,
  **THEN** il suo prossimo turno ha il divieto e il titolo "— Turno saltato".
- **AC-03** — **GIVEN** un evento in coda, **WHEN** si apre la sua card prima
  che inizi, **THEN** mostra il nome del gruppo e "che cosa sarà si scopre quando
  arriva", e non il titolo dell'evento.
- **AC-04** — **GIVEN** l'ultimo turno del round, **WHEN** si guarda la timeline,
  **THEN** compaiono i turni del round dopo in ordine di posto.
- **AC-05** — **GIVEN** `max_rounds 10`, **WHEN** si guarda la timeline, **THEN**
  l'ultima riga è la bandiera "Fine" con round 10.
- **AC-06** — **GIVEN** il loop successivo, **WHEN** la timeline si aggiorna,
  **THEN** le icone scivolano in `timeline_slide_seconds`; con
  `prefers-reduced-motion` saltano.
- **AC-07** — **GIVEN** lo schermo indietro rispetto al regista, **WHEN** si
  guarda la timeline, **THEN** il corrente è il loop mostrato, non quello del
  regista.
- **AC-08** — **GIVEN** un loop evento del gruppo `events` non ancora iniziato e
  un tema che non dichiara `event_groups`, **WHEN** si guarda la timeline,
  **THEN** il loop ha il "?" viola `#7a55c8` e il titolo "Imprevisto", e il
  dettaglio non mostra l'evento (e2e "an event loop shows its group…",
  `production/qa/evidence/timeline-event-group-2026-12-06.png`).
- **AC-09** — **GIVEN** un tema con `event_groups.events.color`, **WHEN** si
  risolve l'aspetto, **THEN** cambia solo il colore, icona e nome restano del
  core (`tests/unit/ui/group-look.test.ts`).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Sul telefono la card dell'evento copre la timeline | ux-designer | proposta aperta da questa sessione |
| Quanti passati e futuri su schermi piccoli (oggi 3 e 8 fissi nel codice) | ux-designer | con il GDD 21 |
