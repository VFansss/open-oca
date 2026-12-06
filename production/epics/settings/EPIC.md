# Epic: Impostazioni e profilo locale

> **Layer**: Foundation
> **GDD**: design/gdd/settings.md
> **Architecture Module**: `utils/settings`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories settings`

## Overview

Un oggetto con versione salvato nel `localStorage` del browser: nome, volume e
compagni di lobby di chi torna (Pilastro 1: nessun account). È l'unico sistema
che scrive nel `localStorage`; gli altri lo leggono. Le impostazioni cambiano solo
lo schermo di chi le sceglie e non entrano mai nel log della partita, tranne la
configurazione della lobby, che diventa quella della partita solo quando si preme
"Gioca".

## Governing ADRs

Nessun ADR Accepted governa questo sistema: il salvataggio delle impostazioni è
tra gli ADR rimandabili di `architecture.md`. ADR-0001 stabilisce solo il confine
(le impostazioni restano fuori dal log).

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0001: Regista headless e log sigillato | le impostazioni non entrano nel record né nel log | LOW |

Engine Risk dell'epic: LOW (`localStorage` è un'API di piattaforma consolidata;
nessuna API post-cutoff).

## GDD Requirements

Nessun TR-ID per questo sistema nel registro: li assegna `/architecture-review`.
Il GDD ha 9 criteri di accettazione.

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-settings-??? | Oggetto con versione nel `localStorage`, unico scrittore | ❌ No ADR (rimandabile) |
| TR-settings-??? | Le impostazioni non entrano nel log né nel record | ADR-0001 ✅ |

⚠️ Il formato e le migrazioni delle impostazioni salvate non hanno un ADR
Accepted.

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/settings.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
