# Epic: Formato dei pack e validazione

> **Layer**: Foundation
> **GDD**: design/gdd/pack-format.md
> **Architecture Module**: `game/pack`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories pack-format`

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
| TR-pack-format-005 | Vocabolario chiuso di 8 effetti | ADR-0002 ✅ |
| TR-pack-format-006 | Lista completa dei problemi, messaggio da `code` e `params` | ADR-0002 ✅ |
| TR-pack-format-007 | Controlli colore D1–D6 | ADR-0002 ✅ |
| TR-pack-format-008 | Pack in sola lettura, `id` e `version` registrati | ADR-0001, ADR-0002 ✅ |
| TR-pack-format-009 | Validazione di un pack completo sotto i 100 ms (AC-28), zip escluso | ADR-0002 ✅ |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/pack-format.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
