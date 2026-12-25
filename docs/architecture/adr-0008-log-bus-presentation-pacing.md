# ADR-0008: Il log come bus, il ritmo di presentazione e chi tiene l'orologio

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (scritto in autonomia su richiesta dell'utente del 2026-12-13: descrive il `MatchController` costruito nell'MVP e i suoi hook di rete)

## Decision Makers
Utente (ritmo, turbo e iperturbo del GDD 30; carte che fermano il gioco, 2026-12-06), Claude (stesura)

## Summary
Il regista (ADR-0001) produce un **log numerato** e non sa niente di tempo. Il
log è **l'unico bus** verso la presentazione: il `MatchController`
(`src/play/match-controller.ts`) lo legge voce per voce e dà a ognuna un tempo
sullo schermo (`Timing`, da `config_timing.json`); la scena 3D e l'HUD ricevono
le voci tramite `sink.show(e)` e non scrivono mai nel regista. Un umano può
agire solo quando lo schermo ha raggiunto il regista (`caughtUp`); un'IA agisce
dopo `thinkSeconds`. Turbo e iperturbo cambiano solo i tempi dello schermo.
**L'orologio è di chi ospita**: chi manda `timeout` e i comandi legati al tempo
(GDD 19) è la pagina che esegue il regista che decide, mai un ospite.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — TypeScript 7.0.2 |
| **Domain** | Core / Presentation |
| **Layer** | `src/play/match-controller.ts` (puro, senza DOM né three.js); `src/main.ts` collega il sink alla scena e all'HUD |
| **Knowledge Risk** | LOW — solo TypeScript |
| **References Consulted** | `design/gdd/presentation-pacing.md` (GDD 30), `director.md` (GDD 1, regole 10–11, 16), `src/play/match-controller.ts`, `src/main.ts` |
| **Post-Cutoff APIs Used** | Nessuna |
| **Verification Required** | `tests/unit/play/match-controller.test.ts` (ordine, attese, IA, turbo con stesso hash: GDD 25 AC-07, hook di rete) |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (log, `act`, nessun orologio nel regista); ADR-0003 (`play/` puro) |
| **Enables** | GDD 20 timeline, 21 HUD, 30 ritmo; ADR-0009 (rete: i `NetHooks` del controller); GDD 19 (l'ora del giorno come comando di chi tiene l'orologio) |
| **Blocks** | Nessuno |
| **Ordering Note** | Prenotato come ADR-0004, rinumerato ADR-0008 il 2026-12-12 |

## Context

### Problem Statement
Il regista calcola una mossa intera in un istante; il giocatore deve vederla
svolgersi (dado, cammino, carta, effetti) e agire solo dopo averla vista. I tempi
non devono mai entrare nella logica, altrimenti turbo, replay e rete cambierebbero
la partita.

## Decision

1. **Il log è il bus.** Ogni cambiamento è una voce con `seq`; la presentazione
   legge solo il log (e lo stato leggibile del regista), mai eventi paralleli.
2. **Un cursore e un tempo per voce.** `MatchController.step(dt)` mostra la voce
   successiva quando la precedente ha finito il suo tempo (`duration(e)`):
   cammino per salto, dado, carte per tempo di lettura (parole / velocità +
   margine), caselle speciali, fine. Una carta a cui deve rispondere un umano
   aspetta la risposta, non un conto alla rovescia.
3. **Stati:** `playing` (una voce occupa lo schermo), `caughtUp` (tutto mostrato,
   il regista aspetta qualcuno), `done`. `humanAct` funziona solo in `caughtUp`
   e per un posto umano di questo dispositivo.
4. **IA ritardata dalla presentazione:** l'azione dell'IA si sceglie e si manda
   dopo `thinkSeconds` (una scelta su una carta dopo `aiChoiceSeconds`); il
   ritardo è dello schermo, l'azione è la stessa.
5. **Turbo e iperturbo** moltiplicano i tempi (il dado no); l'iperturbo nasconde
   i turni che nessun umano qui gioca. Lo stesso seed dà lo stesso hash con
   turbo spento, acceso o iper (test).
6. **Chi tiene l'orologio:** la pagina col regista che decide (in locale l'unica;
   online chi ospita, ADR-0009). Solo lei può mandare `timeout` (oggi nessuna
   regola lo usa: nessun conto alla rovescia per i turni) e i comandi di tempo
   (l'ora del giorno, GDD 19). Le repliche degli ospiti li ricevono nel log.
   *Aggiornamento 2026-12-25 (architecture-review):* dal 2026-12-20 il timer
   delle domande del quiz (GDD 34 regola 14) è la prima regola che usa
   `timeout`: allo zero la pagina che tiene l'orologio manda `timeout`, che il
   regista conta come risposta sbagliata (`play/match-controller.ts`).
7. **Hook di rete opzionali** (`NetHooks`): `localSeats`, `ai: false`, `act`
   inoltrato; senza hook il comportamento locale è identico.

### Architecture Diagram
```
 Director.act ──▶ log[seq] ──▶ MatchController (cursore, durate) ──▶ sink.show(e) ──▶ BoardScene / Hud
      ▲                                  │
      └──── humanAct (caughtUp) ◀── input │  aiAction dopo thinkSeconds (se ai ≠ false)
```

## Alternatives Considered
- **Eventi separati per la vista (emitter):** due fonti di verità; il log basta e si rigioca.
- **Tempi nel regista (azioni a orario):** rompe il determinismo e il turbo.
- **Animazioni che bloccano il regista:** il regista resterebbe legato al frame; con il cursore è indipendente.

## Consequences

### Positive
- Replay, turbo, rete e test vedono la stessa logica.
- La presentazione può cambiare (nuove animazioni) senza toccare le regole.

### Negative
- Ogni nuovo tipo di voce va aggiunto a `duration` e a `show`.

### Risks
- Una durata sbagliata fa aspettare il giocatore; i test controllano i casi noti.

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| presentation-pacing.md (GDD 30) | Regole 1–5b | Decisioni 2, 4, 5 |
| director.md (GDD 1) | Regole 10–11, 16 | Decisioni 1, 6 |
| settings (GDD 25) | AC-07 turbo | Decisione 5 |

## Performance Implications
Un passo del controller è costante; il budget logico del frame (≤ 2 ms, GDD 27) è rispettato.

## Migration Plan
Nessuna: descrive il codice esistente.

## Validation Criteria
`tests/unit/play/match-controller.test.ts`; e2e di `boot.spec.ts` sulle carte e sulla zona azioni.

## Related Decisions
ADR-0001, ADR-0003, ADR-0009.
