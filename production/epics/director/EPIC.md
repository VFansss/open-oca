# Epic: Regista globale e loop a eventi

> **Layer**: Core
> **GDD**: design/gdd/director.md
> **Architecture Module**: `game/director` (con `game/rng` e `game/hash`)
> **Status**: Ready
> **Stories**: 3 stories — see the table below

## Overview

Il motore che fa avanzare una partita: una sequenza di loop locali (il turno di un
giocatore, un evento lanciato da una regola del pack, un comando dell'oca master)
in una coda e una pila di sospesi. Il regista è passivo: applica le regole del pack,
valuta le regole di innesco nei punti definiti dal GDD e prende ogni valore casuale
da un generatore con seed. Ogni cambiamento è un evento numerato nel log, sigillato
da un hash a catena: stesso pack, stesso seed e stesse azioni danno sempre lo stesso
log, base di replay, rete, riconnessione e ghost.

Il codice esiste già (`src/game/director/index.ts`, 1 200 righe, e `rng`, `hash`) e
ha test; il GDD ha 33 criteri di accettazione e lo stato "Needs Revision" nell'indice.
Le storie colmano i buchi rispetto a GDD e ADR-0001, senza riscrivere.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0001: Regista headless e log sigillato | record di partita come fonte di verità, macchina pura e sincrona, `Rng` iniettato, hash a catena FNV-1a 64 | LOW |
| ADR-0002: Validatore dei pack | il regista riceve un `Pack` congelato e validato | MEDIUM |

ADR-0004 (log come bus e ritmo di presentazione) è da scrivere: riguarda la
presentazione, non il regista.

## GDD Requirements

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-director-001 | Macchina TS pura: niente orologio, DOM o rete | ADR-0001 ✅ |
| TR-director-002 | Determinismo, mulberry32 con seed e vettori di prova | ADR-0001 ✅ |
| TR-director-003 | Log solo in aggiunta, ricostruzione rigiocando le azioni | ADR-0001 ✅ |
| TR-director-004 | Coda, quattro momenti di inserimento, loop sospesi, proiezione D3 | ❌ solo GDD 1 (algoritmo specificato) |
| TR-director-005 | Azioni con autore, rifiuto senza traccia, timeout da fuori | ADR-0001 ✅ |
| TR-director-006 | `max_chain`, annidamenti, confini di fine lista, evento `all` | ❌ solo GDD 1, regola 8 |
| TR-director-007 | Sette punti di innesco e controllo della fine | ❌ solo GDD 1, regole 13–14 |
| TR-director-008 | Fasi del regista e stato `suspended` | ADR-0001 ✅ |

I tre requisiti coperti solo dal GDD sono informazione, non un avviso: il GDD li
specifica già in modo completo.

## Stories

| # | Story | Type | Status | ADR |
|---|-------|------|--------|-----|
| 001 | Più soglie insieme: l'ordine dei lanci (AC-33) | Logic | Complete | ADR-0001 |
| 002 | Determinismo nel browser: vettori dell'Rng e hash del log (AC-18, AC-22) | Integration | Complete | ADR-0001 |
| 003 | Chiudere «Needs Revision»: matrice AC → test e registro dei requisiti | Config/Data | Complete | N/A |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/director.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
