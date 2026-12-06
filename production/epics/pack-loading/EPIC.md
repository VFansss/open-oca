# Epic: Caricamento dei pack e override

> **Layer**: Foundation
> **GDD**: design/gdd/pack-loading.md
> **Architecture Module**: `game/pack` (`loadPack`, fusione base e derivato), `play/bundled-pack.ts`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories pack-loading`

## Overview

Come un pack arriva al validatore: ogni sorgente (build, cartella locale, zip, poi
URL) produce una `ReadonlyMap<percorso, byte>`, che il validatore del GDD 2
riceve senza sapere da dove venga. I pack che non vengono dalla build sono
contenuto non fidato, quindi l'apertura ha limiti precisi (dimensioni, numero di
file, nessun download a catena). Un pack derivato nomina il base e contiene solo
ciò che cambia (anche con `"remove": true`): la fusione produce un pack completo
che si valida come gli altri.

**Perimetro per livello** (GDD, priorità): nell'MVP il pack incorporato nella
build (già funzionante in `play/bundled-pack.ts`); i pack da URL, gli zip e la
fusione dei derivati sono del Vertical Slice e aspettano ADR-0005. Il GDD dice
layer `Core`; la mappa dei livelli di `architecture.md` e `systems-index.md` lo
mettono in Foundation: qui vale la mappa dell'architettura.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0002: Validatore dei pack | il validatore riceve `ReadonlyMap<percorso, Uint8Array>`; aprire zip e fondere derivati non è suo compito | MEDIUM |
| ADR-0003: Struttura del codice | `game/pack/` headless, apertura degli zip fuori da `game/` se serve DOM o libreria | HIGH |

ADR-0005 (libreria zip, pack da URL, fusione) è da scrivere: **bloccherà** le
storie sullo zip, sull'URL e sulla fusione, non quelle sul pack incorporato.

## GDD Requirements

Nessun TR-ID per questo sistema nel registro (`docs/architecture/tr-registry.yaml`
ha voci solo per regista, formato dei pack, attributi e regole di innesco): li
assegna `/architecture-review`. Il GDD ha 11 criteri di accettazione. Il requisito
"fusione base e derivato" è `TR-pack-format-004`, già senza ADR.

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-pack-format-004 | Pack completi e derivati, fusione base e derivato | ❌ No ADR (ADR-0005 da scrivere) |
| TR-pack-loading-??? | Limiti di apertura e di dimensione dei pack non fidati | ❌ No ADR (ADR-0005 da scrivere) |

⚠️ I requisiti di caricamento oltre il pack incorporato non hanno un ADR
Accepted: le storie relative sono scritte senza ADR governante, o Blocked.

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/pack-loading.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
