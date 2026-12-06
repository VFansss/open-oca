# Epic: Formato dei pack e validazione

> **Layer**: Foundation
> **GDD**: design/gdd/pack-format.md
> **Architecture Module**: `game/pack`
> **Status**: Ready
> **Stories**: 7 stories — see the Stories table below

## Overview

Il validatore dei pack in `src/game/pack/`: riceve file già aperti, li legge con
un parser JSON rigoroso, controlla la forma con schemi `zod/mini`, poi i
riferimenti e il significato (effetti, regole di innesco, colori), con SVG su
allowlist e firme dei file controllate sui byte. Restituisce la lista completa
dei problemi con codici stabili oppure un pack tipizzato, congelato in profondità
e con il suo hash. Apertura degli zip e fusione dei pack derivati sono fuori da
questa epic (GDD 3, ADR-0005 da scrivere).

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0002: Validatore dei pack | parser rigoroso, `zod/mini` 4.6.7, controlli a stadi, problemi con `code` | MEDIUM |
| ADR-0001: Regista headless e log sigillato | `pack.hash` FNV-1a 64 sui byte dei file | LOW |
| ADR-0003: Struttura del codice | `game/pack/` headless, solo `TextDecoder`/`TextEncoder` di piattaforma | HIGH |

## GDD Requirements

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-pack-format-001 | Pack come cartella o zip, allowlist dei percorsi, firme dei file, SVG senza script | ADR-0002 ⚠️ (zip non coperto: ADR-0005) |
| TR-pack-format-002 | Lettore JSON rigoroso (chiavi doppie, `__proto__`, numeri) | ADR-0002 ✅ |
| TR-pack-format-003 | Versioni semver e migrazioni in catena | ADR-0002 ✅ |
| TR-pack-format-004 | Pack completi e derivati, fusione base e derivato | ❌ No ADR (ADR-0005 da scrivere) |
| TR-pack-format-005 | Vocabolario chiuso di 9 effetti (nel registro dice ancora 8) | ADR-0002 ✅ |
| TR-pack-format-006 | Lista completa dei problemi, messaggio da `code` e `params` | ADR-0002 ✅ |
| TR-pack-format-007 | Controlli colore D1–D6 | ADR-0002 ✅ |
| TR-pack-format-008 | Pack in sola lettura, `id` e `version` registrati | ADR-0001, ADR-0002 ✅ |
| TR-pack-format-009 | Validazione di un pack completo sotto i 100 ms (AC-28), zip escluso | ADR-0002 ✅ |

## Stories

Il validatore esiste già in `src/game/pack/` e i test coprono AC-01…AC-10, AC-12…AC-19, AC-21…AC-26, AC-29 e AC-30; AC-20 ha il test d'integrazione e lo screenshot (`pack-format-ac20-invalid-pack.png`); AC-27 la copre `tests/unit/game/director/record.test.ts`. Le storie sono i buchi rimasti rispetto a GDD e ADR-0002.

| # | Story | Type | Status | ADR |
|---|-------|------|--------|-----|
| 001 | [Test dei controlli sul contenitore, percorsi e firme](story-001-container-path-and-signature-guards.md) | Logic | Ready | ADR-0002 |
| 002 | [Tetto dei problemi, troncamento ed errore interno](story-002-problem-cap-truncation-internal-error.md) | Logic | Ready | ADR-0002 |
| 003 | [Catena di migrazioni provabile](story-003-migration-chain-injectable.md) | Logic | Ready | ADR-0002 |
| 004 | [Vocabolario chiuso degli effetti, nove](story-004-closed-effect-vocabulary.md) | Logic | Ready | ADR-0002 |
| 005 | [Esporta gli schemi dei pack per gli editor](story-005-editor-schema-export.md) | Config/Data | Ready | ADR-0002 |
| 006 | [Misura del tempo di validazione](story-006-validation-time-measure.md) | Integration | Ready | ADR-0002 |
| 007 | [I testi dei pack si vedono come testo](story-007-pack-texts-shown-literally.md) | UI | Blocked | ADR-0002 |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/pack-format.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
