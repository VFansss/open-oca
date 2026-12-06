# Epic: Localizzazione dei testi

> **Layer**: Foundation
> **GDD**: design/gdd/localization.md
> **Architecture Module**: `game/i18n`
> **Status**: Ready
> **Stories**: Not yet created — run `/create-stories localization`

## Overview

Due fonti di testo: le stringhe del gioco (pulsanti, messaggi, errori del pack)
stanno in tabelle JSON per lingua, con chiave stabile e segnaposto `{nome}`; i
testi del pack sono una stringa nella lingua di default o un oggetto per lingua.
Il sistema decide quale lingua mostrare, come cadere su un'altra quando manca una
traduzione e come trattare i valori inseriti nei testi (mai HTML). L'MVP esce in
italiano ma il sistema è pronto per una seconda lingua senza toccare il codice.

Il traduttore esiste già in `src/game/i18n/` (spostato dalla story 004 di
`code-structure`) con `data/ui_strings_it.json`; l'epic formalizza il resto del GDD.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0002: Validatore dei pack | il `message` di un problema si costruisce da `code` e `params` nella lingua del giocatore; nessun testo d'errore di Zod a schermo | MEDIUM |

ADR-0007 (formato delle tabelle di localizzazione) è da scrivere prima delle
storie sul formato delle tabelle.

## GDD Requirements

Nessun TR-ID per questo sistema nel registro: li assegna `/architecture-review`.
Il GDD ha 10 criteri di accettazione.

| TR-ID | Requirement | ADR Coverage |
|-------|-------------|--------------|
| TR-localization-??? | Tabelle per lingua, chiave stabile, segnaposto | ❌ No ADR (ADR-0007 da scrivere) |
| TR-localization-??? | Lingua di riserva e testi del pack mai interpretati come HTML | ADR-0002 ✅ (messaggi dei problemi) |

⚠️ Le tabelle di localizzazione non hanno un ADR Accepted.

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- Every acceptance criterion of design/gdd/localization.md verified
- Logic and Integration stories have passing tests in the test root
- Visual/Feel and UI stories have retained screenshots in `production/qa/evidence/`
  (a lead sign-off too for Visual/Feel)
