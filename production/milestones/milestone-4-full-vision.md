# Milestone: 4 — Full Vision

> **Stato**: BOZZA (2026-12-06) — da confermare con l'utente; il contenuto cambierà dopo l'Alpha

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Gold / Post-Launch
- **Sprint**: blocchi di lavoro pianificati con `/sprint-plan`, senza un numero fissato

## Milestone Goal

Il gioco completo come lo descrive il concept: pack base completo, temi
aggiuntivi, modalità endless, server dedicato, camere di intermezzo e un modo
per la community di creare e condividere pack. Alla fine si può pubblicare.

## Success Criteria

- [ ] Modalità endless (sistema 15) progettata, costruita e provata
- [ ] Pack base openoca completo (mappe, imprevisti e temi previsti dal concept), con asset a licenza libera verificata
- [ ] Almeno due temi oltre al pastello, ognuno valido per i controlli colore D1–D6
- [ ] Un pack della community si crea, si valida e si carica da link (con gli schemi per gli editor di pack-format storia 005)
- [ ] Server dedicato headless disponibile come opzione (logica di gioco senza DOM, già garantita da ADR-0003)
- [ ] `/release-checklist` completata
- [ ] Nessun bug S1 o S2 aperto

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Sprint Target | Status |
|---------|-----------|-------|--------------|--------|
| 15 Modalità endless | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| Pack base completo e temi aggiuntivi | pack-format.md, themes.md | utente | da pianificare | da fare |
| Pubblicazione (licenze, pagina, build) | — | utente | da pianificare | da fare |

### Should Ship (Planned but Cuttable)

| Feature | Design Doc | Owner | Sprint Target | Cut Impact | Status |
|---------|-----------|-------|--------------|-----------|--------|
| Server dedicato headless | GDD 6 | utente + Claude | da pianificare | si resta P2P | da progettare |
| Camere di intermezzo | camera.md | utente + Claude | da pianificare | meno spettacolo | da fare |

### Stretch Goals (Only if Ahead of Schedule)

| Feature | Design Doc | Owner | Value Add |
|---------|-----------|-------|----------|
| Editor di mappe | — | utente + Claude | la community crea senza scrivere JSON |

## Quality Gates

| Gate | Threshold | Measurement Method |
|------|-----------|-------------------|
| Frame rate | p95 < 16,7 ms sul OnePlus Nord 2 e sul Retroid Pocket 6 | misura sul dispositivo |
| Critical bugs | 0 open S1 | `production/qa/` |
| High-severity bugs | 0 open S2 | `production/qa/` |

## Risk Register

| Risk | Probability | Impact | Mitigation | Owner | Status |
|------|------------|--------|-----------|-------|--------|
| Due prodotti in uno (motore e gioco) | Alta | Alto | Pilastro 5: solo capacità generiche del motore | utente | aperto |
| Mercato affollato | — | — | non studiato | utente | aperto |

## Dependencies

### External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|-----------|---------|--------|----------------|
| Milestone 3 (Alpha) chiusa | — | futura | tutto slitta |
| Hosting per server dedicato e pagina | da scegliere | non scelto | si pubblica solo la build P2P |

## Review Schedule

| Quando | Review Type | Attendees |
|------|-----------|-----------|
| dopo l'Alpha | Ripianificazione della milestone | utente, Claude |
| alla chiusura | `/gate-check` e `/release-checklist` | utente, Claude |
