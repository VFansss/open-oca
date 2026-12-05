# Epic: Attributi ed entità

> **Layer**: Foundation
> **GDD**: design/gdd/attributes.md
> **Architecture Module**: `game/attributes`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories attributes`

## Overview

Il modello degli attributi interi di ogni entità, posizione sul tabellone
inclusa, come funzioni pure in `src/game/attributes/`: cambio con limiti (F1),
cambio casuale (F2), impostazione (F3) e attraversamento di soglia (F4). Ogni
cambio diventa una voce del log del regista. Le soglie si valutano ai confini di
fine lista del GDD 1. Le pillole dell'HUD (TR-attributes-005) appartengono alla
presentazione e aspettano la specifica UX.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0001: Regista headless e log sigillato | ogni cambio di attributo è una voce del log; solo interi nel log | LOW |
| ADR-0002: Validatore dei pack | schema degli attributi, `position` riservato | MEDIUM |
| ADR-0003: Struttura del codice | `game/attributes/` con `index.ts`, nessuna dipendenza dal regista | HIGH |

## GDD Requirements

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-attributes-001 | Attributi interi dichiarati nel pack | ADR-0002 ✅ |
| TR-attributes-002 | F1–F3 e voce di cambio nel log | ADR-0001 ✅ |
| TR-attributes-003 | Soglie F4 valutate ai confini di fine lista | ❌ No ADR (regola completa nel GDD 4 e nel GDD 1, regola 8) |
| TR-attributes-004 | `position` riservato al motore | ❌ No ADR (regola completa nel GDD 4, regola 7) |
| TR-attributes-005 | Pillole HUD, forma lunga e corta, +N | ❌ No ADR (presentazione: `/ux-design`) |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/attributes.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
