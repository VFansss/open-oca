# Epic: Tabellone e caselle

> **Layer**: Core
> **GDD**: design/gdd/board.md
> **Architecture Module**: `game/board`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories board`

## Overview

Il nastro che tutti percorrono: una sequenza di caselle, quasi tutte semplici,
alcune speciali con un tipo del pack (nome, testo, segnaposto, rilievo, effetti).
Il motore non sa che cos'è un'oca: sa applicare una lista di effetti quando una
pedina si ferma. Due effetti appartengono a questo sistema perché cambiano i turni
e non la posizione: `skip` (salti N turni) e `trap` (resti fermo finché qualcuno o
il dado non ti libera). Il giocatore deve capire prima di arrivarci se una casella
è buona o cattiva (il rilievo) e, arrivandoci, perché la pedina si muove.

Il codice esiste già (`src/game/board/index.ts`, più la logica di `skip` e `trap`
dentro il regista) con test.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0002: Validatore dei pack | schema e controlli di `board.json` e `tile_types.json`, rilievo di una casella | MEDIUM |
| ADR-0001: Regista headless e log sigillato | gli effetti di una casella diventano voci del log | LOW |

## GDD Requirements

Nessun TR-ID per questo sistema nel registro: li assegna `/architecture-review`.
Il GDD ha 10 criteri di accettazione.

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-board-??? | Caselle e tipi dal pack, rilievo `bonus`/`malus` | ADR-0002 ✅ |
| TR-board-??? | `skip` e `trap`: turni saltati e pedina bloccata | ADR-0001 ✅ (voci del log) |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/board.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
