# Milestone: 3 — Alpha

> **Stato**: BOZZA (2026-12-06; criteri aggiornati come checklist il 2026-12-13 con ciò che il Vertical Slice ha già portato) — da confermare con l'utente

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Alpha
- **Sprint**: blocchi di lavoro pianificati con `/sprint-plan`, senza un numero fissato

## Milestone Goal

Tutte le funzioni della v1 presenti, anche in forma grezza: ruoli e
amministrazione della stanza, l'oca master che lancia eventi in diretta, la
modalità spettatore e le partite registrate da sfidare offline (ghost). Alla fine
non manca nessuna funzione: resta da lucidare.

## Success Criteria

Checklist (decisione dell'utente 2026-12-13). `[x]` fatto · `[~]` in parte · `[ ]` da fare.

- [ ] Ogni sistema Alpha (16, 28, 29, 33) ha il suo GDD ed è costruito *(niente epic né storie: "build over ceremony", decisione 2026-12-07)*
- [x] Uno spettatore entra in una partita in corso da un link e la segue senza poter agire *(fatto nel Vertical Slice: chi entra senza posto guarda, "Spettatori: N"; GDD 6 AC-24)*
- [~] L'oca master gestisce la stanza: espelle ✅ e fa giocare l'IA al posto di chi è uscito ✅ (GDD 6 regola 8d); **passa il ruolo** e **mette in pausa per tutti** da fare
- [ ] L'oca master lancia un evento durante la partita (sistema 29)
- [ ] Una partita registrata si rigioca come ghost e dà lo stesso log (sistema 33; il record e il replay ci sono già, ADR-0001)
- [ ] Nessun bug S1 aperto; i bug S2 hanno un piano
- [ ] `/gate-check` Alpha con esito PASS o CONCERNS accettati

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Sprint Target | Status |
|---------|-----------|-------|--------------|--------|
| 28 Ruoli e amministrazione della stanza | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 29 Lancio di eventi dell'oca master | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 16 Modalità spettatore | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 33 Ghost: partite registrate e sfide offline | — (da scrivere) | utente + Claude | da pianificare | Not Started; il registro di partita esiste già |

### Should Ship (Planned but Cuttable)

| Feature | Design Doc | Owner | Sprint Target | Cut Impact | Status |
|---------|-----------|-------|--------------|-----------|--------|
| Server dedicato headless (opzionale) | GDD 6 | utente + Claude | da pianificare | si resta P2P | da progettare nel GDD 6 |
| Temi aggiuntivi | themes.md | utente | da pianificare | meno varietà | da fare |

### Stretch Goals (Only if Ahead of Schedule)

| Feature | Design Doc | Owner | Value Add |
|---------|-----------|-------|----------|
| Camere di intermezzo (stacchi) | camera.md | utente + Claude | spettacolo |

## Quality Gates

| Gate | Threshold | Measurement Method |
|------|-----------|-------------------|
| Desincronizzazione | 0 in 20 partite con spettatori | hash finale del log |
| Frame rate | p95 < 16,7 ms sul OnePlus Nord 2 | misura sul dispositivo |
| Critical bugs | 0 open S1 | `production/qa/` |

## Risk Register

| Risk | Probability | Impact | Mitigation | Owner | Status |
|------|------------|--------|-----------|-------|--------|
| Ruoli e spettatore complicano la rete | Media | Alto | prevederli già nel GDD 6 (VS) | Claude | aperto |
| Eventi in diretta rompono il determinismo | Media | Alto | il lancio è un'azione del registro come le altre (ADR-0001) | Claude | aperto |

## Dependencies

### Internal Dependencies

| Feature | Depends On | Owner of Dependency | Status |
|---------|-----------|-------------------|--------|
| Spettatore (16) | Rete (6), Timeline (20), Ruoli (28) | Claude | VS |
| Eventi dell'oca master (29) | Regista (1), Innesco (10), Ruoli (28) | Claude | VS |
| Ghost (33) | Regista (1), Pack (2), Vittoria (11) | Claude | MVP |

### External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|-----------|---------|--------|----------------|
| Milestone 2 (Vertical Slice) chiusa | — | futura | tutto slitta |

## Review Schedule

| Quando | Review Type | Attendees |
|------|-----------|-----------|
| quando metà dei sistemi Alpha è completa | Revisione di avanzamento | utente, Claude |
| alla chiusura | `/gate-check` e `/milestone-review` | utente, Claude |
