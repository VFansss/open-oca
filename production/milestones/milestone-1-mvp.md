# Milestone: 1 — MVP

> **Stato**: BOZZA (2026-12-06) — da confermare con l'utente: date, criteri, cosa si taglia

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Prototype → MVP (prima del Vertical Slice)
- **Sprint**: blocchi di lavoro pianificati con `/sprint-plan`, senza un numero fissato

## Milestone Goal

Verificare l'ipotesi centrale del concept: gli imprevisti con scelte e gli
attributi rendono una partita al gioco dell'oca divertente per circa 30 minuti
tra 2–4 giocatori, sullo stesso dispositivo e contro le IA. Alla fine si può
far giocare persone vere da un link e chiedere loro se rigiocherebbero.

## Success Criteria

- [ ] I 23 sistemi MVP di `design/gdd/systems-index.md` hanno un epic, e ogni storia di quegli epic è `Complete`
- [ ] Tutti i criteri di accettazione dei GDD MVP sono verificati (test automatico, screenshot o playtest), oppure tagliati con una decisione scritta
- [ ] Almeno 3 playtest con persone vere (2–4 giocatori, una partita intera ciascuno), raccolti con `/playtest-report`; la durata media sta tra 20 e 40 minuti
- [ ] Nei playtest, la maggioranza dei giocatori dice che rigiocherebbe e sa raccontare almeno un imprevisto (Pilastro 2)
- [ ] La partita si apre da un link senza installazioni né account (Pilastro 1), con la build in un file
- [ ] Nessun bug S1 o S2 aperto
- [ ] Budget di `design/gdd/performance.md` rispettati sul OnePlus Nord 2
- [ ] `/gate-check` Production → (Vertical Slice) con esito PASS o CONCERNS accettati

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Sprint Target | Status |
|---------|-----------|-------|--------------|--------|
| Regista globale e loop a eventi | director.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Formato dei pack e validazione | pack-format.md | utente + Claude | sprint 1 | 7 storie Ready |
| Caricamento pack e override (solo pack locale) | pack-loading.md | utente + Claude | da pianificare | epic da creare |
| Attributi ed entità | attributes.md | utente + Claude | sprint 1 | epic senza storie |
| Localizzazione dei testi | localization.md | utente + Claude | da pianificare | epic da creare |
| Tabellone e caselle | board.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Dado e movimento | dice-movement.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Imprevisti e carte | events-cards.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Regole di innesco degli eventi | event-triggers.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Vittoria e fine partita | victory.md | utente + Claude | da pianificare | prototipo, epic da creare |
| IA avversaria | ai.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Giocatori, posti e personaggi | players.md | utente + Claude | da pianificare | epic da creare |
| Rendering 3D e scenografia | rendering.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Telecamera | camera.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Timeline e card dei loop | timeline.md | utente + Claude | da pianificare | prototipo, epic da creare |
| HUD di partita | hud.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Schermate e menu | screens.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Ritmo di presentazione | presentation-pacing.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Lobby e configurazione partita | lobby.md | utente + Claude | da pianificare | prototipo, epic da creare |
| Temi e aspetto (pastello + variante scura) | themes.md | utente + Claude | da pianificare | epic da creare |

### Should Ship (Planned but Cuttable)

| Feature | Design Doc | Owner | Sprint Target | Cut Impact | Status |
|---------|-----------|-------|--------------|-----------|--------|
| Impostazioni e profilo locale | settings.md | utente + Claude | da pianificare | si gioca con i valori di default | epic da creare |
| Pipeline degli asset e licenze | asset-pipeline.md | utente + Claude | da pianificare | gli asset restano placeholder | epic da creare |
| Prestazioni e budget mobile (misure e modalità performance) | performance.md | utente + Claude | da pianificare | i 60 fps sul telefono non sono dimostrati | epic da creare |

### Stretch Goals (Only if Ahead of Schedule)

| Feature | Design Doc | Owner | Value Add |
|---------|-----------|-------|----------|
| Seconda mappa nel pack openoca | pack-format.md | utente | varietà nei playtest |
| Asset 3D definitivi per la prima mappa (Meshy) | asset-pipeline.md | utente | i playtest vedono il gioco "vero" |

## Quality Gates

| Gate | Threshold | Measurement Method |
|------|-----------|-------------------|
| Errori di pagina | 0 in 10 partite intere automatiche (seed diversi) | Playwright, test `nothing moves` e partite intere |
| Frame rate | p95 del frame < 16,7 ms (60 fps) sul OnePlus Nord 2 | misura sul dispositivo (GDD 27, regola 1) |
| Validazione del pack | < 100 ms sul OnePlus Nord 2 | pack-format storia 006 |
| Peso della build | ≤ 3 MB gzip | `npm run build:single` |
| Critical bugs | 0 open S1 | `production/qa/` |
| High-severity bugs | 0 open S2 | `production/qa/` |
| Test | `npm test` e `npm run smoke` verdi; determinismo del seed 7 fissato | Vitest, Playwright |

## Risk Register

| Risk | Probability | Impact | Mitigation | Owner | Status |
|------|------------|--------|-----------|-------|--------|
| Il dado resta noioso anche con gli imprevisti | Media | Alto | playtest appena una partita intera gira, tarare frequenza e varietà degli eventi nel pack | utente | aperto |
| 60 fps su mobile non raggiunti | Media | Alto | misura sul Nord 2 già nei primi sprint; modalità performance | Claude | aperto |
| Formalizzare il prototipo costa più del previsto (molto codice esiste già senza storie) | Alta | Medio | storie "colmare i buchi" come per pack-format, non riscritture | Claude | aperto |
| Primo gioco, scope ampio | Alta | Alto | tagli con `/cut` se il lavoro cresce oltre l'obiettivo | utente | aperto |

## Dependencies

### Internal Dependencies

| Feature | Depends On | Owner of Dependency | Status |
|---------|-----------|-------------------|--------|
| Tutti i sistemi | Formato dei pack (2), Regista (1) | Claude | in corso |
| Lobby, Temi | Caricamento pack (3), Impostazioni (25) | Claude | da fare |

### External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|-----------|---------|--------|----------------|
| Persone per i playtest | utente | da organizzare | l'ipotesi non si verifica |
| OnePlus Nord 2 per le misure | utente | disponibile | i budget restano stime |

## Review Schedule

| Quando | Review Type | Attendees |
|------|-----------|-----------|
| fine sprint 1 | Controllo iniziale | utente, Claude |
| quando una partita intera gira con i sistemi MVP | Primo playtest e revisione dei tagli | utente, Claude |
| prima del gate-check | Revisione pre-milestone | utente, Claude |
| alla chiusura | `/gate-check` e `/milestone-review` | utente, Claude |
