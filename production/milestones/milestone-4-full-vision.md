# Milestone: 4 — Full Vision

> **Stato**: BOZZA (2026-12-06; criteri aggiornati come checklist il 2026-12-13) — da confermare con l'utente; il contenuto cambierà dopo l'Alpha

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Gold / Post-Launch
- **Sprint**: blocchi di lavoro pianificati con `/sprint-plan`, senza un numero fissato

## Milestone Goal

Il gioco completo come lo descrive il concept: pack base completo, temi
aggiuntivi, modalità endless, server dedicato, camere di intermezzo e un modo
per la community di creare e condividere pack. Alla fine si può pubblicare.

## Success Criteria

Checklist (decisione dell'utente 2026-12-13). `[x]` fatto · `[~]` in parte · `[ ]` da fare.

- [ ] Modalità endless (sistema 15) progettata, costruita e provata
- [ ] L'oca master (sistema 29): lancia eventi durante la partita e passa il ruolo a un altro giocatore *(spostata dall'Alpha il 2026-12-14: "sono in dubbio se vale la pena"; va con i pack della community)*
- [~] Pack base openoca completo, con asset a licenza libera verificata: due tabelloni, sei temi, colonna sonora accreditata (`CREDITS.md`); mancano le mappe e gli imprevisti previsti dal concept e gli asset 3D definitivi (Meshy, spostati qui dal Vertical Slice)
- [x] Almeno due temi oltre al pastello, ognuno valido per i controlli colore D1–D6 *(cinque: cyberpunk, fantasy, giappone, natale, spazio; e2e dei temi)*
- [~] Un pack della community si crea, si valida e si carica da file o da link: formato e schemi per gli editor ci sono (`npm run schema`); manca il caricamento (pack-loading AC-11, spostato qui dal Vertical Slice il 2026-12-14; screens AC-10)
- [~] Server dedicato: il server delle stanze c'è (Cloudflare e Bun, ADR-0013); manca un server che faccia da regista senza un giocatore (headless, ADR-0003)
- [ ] Prestazioni misurate sul Retroid Pocket 6 (performance AC-06) e validazione del pack sul Nord 2 (pack-format AC-28), rinviate qui dall'MVP
- [ ] `/release-checklist` completata
- [ ] Nessun bug S1 o S2 aperto

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Sprint Target | Status |
|---------|-----------|-------|--------------|--------|
| 15 Modalità endless | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 29 Lancio di eventi dell'oca master | — (da scrivere) | utente + Claude | da pianificare | Not Started; spostato dall'Alpha |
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
