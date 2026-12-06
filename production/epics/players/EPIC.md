# Epic: Giocatori, posti e personaggi

> **Layer**: Core
> **GDD**: design/gdd/players.md
> **Architecture Module**: `game/players`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories players`

## Overview

Una partita ha da 2 a 6 giocatori, persone e IA. Ognuno occupa un posto: il posto
decide l'ordine dei turni, il colore e il simbolo (dal tema) e, finché la lobby
non permette di sceglierlo, l'archetipo della pedina. Il regista conosce solo `id`,
nome e chi controlla il posto (umano o IA); colori, simboli e modelli sono della
presentazione. Due giocatori possono avere lo stesso archetipo, mai lo stesso colore
e simbolo.

Il codice esiste già, sparso: i posti nel regista, `play/match-setup.ts`, la lobby
in `ui/`. Il modulo `game/players` non esiste ancora come cartella, quindi le storie
decidono se estrarlo.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0001: Regista headless e log sigillato | il regista conosce solo `id`, nome e controllore del posto; l'IA agisce con le stesse azioni di un umano | LOW |
| ADR-0002: Validatore dei pack | i controlli colore D1–D6 (distanza tra i colori dei giocatori, D5) sono del validatore | MEDIUM |

## GDD Requirements

Nessun TR-ID per questo sistema nel registro: li assegna `/architecture-review`.
Il GDD ha 7 criteri di accettazione.

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-players-??? | Da 2 a 6 posti, ordine dei turni, umano o IA | ADR-0001 ✅ |
| TR-players-??? | Colore e simbolo distinti per posto, dal tema | ADR-0002 ✅ (D5) |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/players.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
