# ADR-0010: L'ora del giorno come comando nel log, l'orologio sigillato nella configurazione

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (scritto con il codice, su richiesta dell'utente del 2026-12-13 "ADR tutti, in autonomia")

## Decision Makers
Utente (ora fissa, da un'ora a un'altra, ciclo; il pack la fissa o sceglie la lobby), Claude (stesura)

## Summary
L'orologio di una partita (GDD 19) è un'impostazione (`ClockSetting`: `fixed`,
`span`, `cycle`) sigillata in `MatchConfig.clock`. Il regista non legge mai il
tempo: chi tiene l'orologio (ADR-0008 decisione 6) gli manda il comando
`{ kind: 'time', minute, period }`, che il log registra come ogni azione; le
condizioni `time_of_day` leggono il periodo dell'ultimo comando. La luce del
tavolo è presentazione, calcolata da ogni pagina con funzioni pure
(`src/play/clock.ts`).

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — TypeScript 7.0.2 |
| **Domain** | Core (regista) / Presentation |
| **Layer** | `src/game/director` (comando e voce), `src/game/pack` (forma), `src/play/clock.ts` (puro), `src/main.ts` (chi tiene l'orologio) |
| **Knowledge Risk** | LOW — solo TypeScript |
| **References Consulted** | `design/gdd/lighting-time-of-day.md`, ADR-0001, ADR-0006, ADR-0008, ADR-0009 |
| **Post-Cutoff APIs Used** | Nessuna |
| **Verification Required** | `tests/unit/game/director/time-of-day.test.ts` (log, rifiuti, trigger, record e replay), `tests/unit/play/clock.test.ts` (F1–F5, tick), `tests/integration/time-of-day.spec.ts` |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (log e hash), ADR-0008 (chi tiene l'orologio), ADR-0006 decisione 5 (la notte come parametri) |
| **Enables** | GDD 19; regole dei pack legate all'ora (`time_of_day`) |
| **Blocks** | Nessuno |
| **Ordering Note** | — |

## Context

### Problem Statement
L'utente vuole partite con un'ora: fissa, che scorre da un'ora a un'altra in un
tempo reale, o un ciclo continuo. Le regole del pack devono sapere se è notte;
replay e ospiti online devono vedere le stesse regole scattare.

### Constraints
- `src/game` non legge orologi (`Date`, tempo reale): ADR-0001, ADR-0003.
- Online decide solo chi ospita (ADR-0009).

## Decision

1. **Forma unica.** `ClockSetting` è uno schema zod in `src/game/pack/schema.ts`,
   usato dai Mode e dai Ruleset (`time`) e dalla lobby (`parseClock`).
2. **Sigillo.** `DirectorOptions.clock` va in `MatchConfig.clock` solo se
   presente: l'hash iniziale lo include, una partita senza orologio ha l'hash di
   prima. Il regista non lo legge.
3. **Comando.** `Command { kind: 'time', minute: 0…1439 intero, period }`,
   accettato anche in pausa, scrive `{ type: 'timeOfDay', minute, period }` e
   cambia il periodo che leggono le condizioni `time_of_day`. Il periodo
   iniziale arriva con l'opzione `timeOfDay`.
4. **Chi lo manda.** La pagina che esegue il regista che decide, a ogni cambio di
   periodo e ogni `sync_seconds` (dati), con il tempo reale della partita (non in
   pausa locale, non col turbo). Senza orologio, il pulsante sole/luna di chi
   ospita fa da ora (`day` / `night`).
5. **Gli ospiti** seguono: il loro orologio va avanti da solo e si rimette
   all'ora della voce `timeOfDay` mostrata (`MatchClock.sync`).
6. **Luce.** `BoardScene.setNight(0…1)`; nessuna luce in più (ADR-0006).

## Alternatives Considered
- **Il regista calcola l'ora dai round:** l'utente ha chiesto il tempo reale
  ("compreso il tempo reale che ci mette"); i round hanno durate diverse.
- **L'ora solo sullo schermo, fuori dal log:** le regole `time_of_day`
  scatterebbero in modo diverso su ospiti e replay.
- **Un comando per ogni minuto:** log lungo senza vantaggio; bastano i cambi di
  periodo e una sincronizzazione ogni tanto.

## Consequences

### Positive
- Replay, rete e hash vedono la stessa ora; le regole dei pack possono usarla.
- La presentazione resta libera (curva della notte, dissolvenze).

### Negative
- Il log cresce di qualche voce al minuto con un ciclo veloce.
- Il pulsante sole/luna in partita con orologio cambia solo l'interfaccia.

### Risks
- Un ospite vede l'ora sfasata fino alla voce successiva (al massimo `sync_seconds`).

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| lighting-time-of-day.md (GDD 19) | Regole 2–11 | Decisioni 1–6 |
| event-triggers.md (GDD 10) | `time_of_day` | Decisione 3 |

## Performance Implications
Un passo dell'orologio è costante; la scena ridisegna solo quando la luce cambia di un centesimo.

## Migration Plan
Nessuna: i pack senza `time` e i record senza `clock` restano validi e uguali.

## Validation Criteria
I test elencati sopra; AC-12 e AC-13 del GDD 19 a mano.

## Related Decisions
ADR-0001, ADR-0006, ADR-0008, ADR-0009.
