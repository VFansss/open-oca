# Epic: Dado e movimento

> **Layer**: Core
> **GDD**: design/gdd/dice-movement.md
> **Architecture Module**: `game/movement`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories dice-movement`

## Overview

Il dado è il gesto del giocatore: premere "Tira il dado" è l'unica azione di un
turno normale. Il numero lo decide il regista con il suo generatore seedato
(ADR-0001) e l'animazione arriva sempre su quella faccia. Poi la pedina cammina una
casella alla volta; il cammino è nel log (`moved.path`), così schermo, replay e rete
mostrano lo stesso percorso. Gli effetti di movimento di caselle ed eventi usano lo
stesso cammino, tranne `move_to`, che è un salto diretto.

Il GDD dice layer `Feature`; la mappa di `architecture.md` mette dado e movimento
nel Core perché il regista non risolve un turno senza di loro: qui vale la mappa
dell'architettura. Il codice esiste già, dentro il regista (cammino, rimbalzo,
`exact_finish`) e in `game/board`; il modulo `game/movement` non esiste ancora come
cartella, quindi le storie decidono se estrarlo.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0001: Regista headless e log sigillato | ogni numero casuale dall'`Rng` iniettato, l'ordine di consumo è un contratto; i valori nel log sono interi | LOW |

## GDD Requirements

Nessun TR-ID per questo sistema nel registro: li assegna `/architecture-review`.
Il GDD ha 10 criteri di accettazione.

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-dice-movement-??? | Dado dal generatore seedato, `rolled` e `moved.path` nel log | ADR-0001 ✅ |
| TR-dice-movement-??? | Cammino, rimbalzo e arrivo esatto (`exact_finish`) | ❌ solo GDD 8 |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/dice-movement.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
