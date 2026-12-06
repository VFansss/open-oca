# Milestone: 2 — Vertical Slice

> **Stato**: BOZZA (2026-12-06) — da confermare con l'utente. Il concept chiama questo livello "v1" e ci mette anche spettatore e pack da URL; il `systems-index` mette lo spettatore in Alpha. Questa bozza segue il `systems-index`: va deciso quale vale.

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Vertical Slice
- **Sprint**: blocchi di lavoro pianificati con `/sprint-plan`, senza un numero fissato

## Milestone Goal

Una partita completa e bella giocata da amici su dispositivi diversi, ognuno dal
suo telefono, entrando da un link: rete P2P, oca master con la rotazione delle
mappe, luci e ciclo giorno/notte, audio, accessibilità di base. Alla fine si può
mostrare il gioco a chiunque come "è questo".

## Success Criteria

- [ ] 2–6 giocatori su dispositivi e reti diversi giocano una partita intera da un link; chi si disconnette rientra (Pilastro 1)
- [ ] Lo stesso registro di partita dà lo stesso log su ogni peer (determinismo, ADR-0001), verificato in Chromium, Firefox e WebKit
- [ ] L'oca master sceglie le regole di partita e una rotazione di almeno 2 mappe; la partita successiva parte senza ricaricare
- [ ] Luci e ciclo giorno/notte restano nei budget di `performance.md` sul OnePlus Nord 2 (o si spengono in modalità performance)
- [ ] Musica e effetti sonori con volume regolabile; il gioco resta giocabile senza audio
- [ ] Requisiti di accessibilità del livello scelto in `design/accessibility-requirements.md` verificati
- [ ] Almeno 3 playtest in rete con persone vere
- [ ] Nessun bug S1 o S2 aperto
- [ ] `/gate-check` del Vertical Slice con esito PASS o CONCERNS accettati

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Sprint Target | Status |
|---------|-----------|-------|--------------|--------|
| 6 Rete e regia (P2P, regista a interim) | — (da scrivere) | utente + Claude | da pianificare | Not Started; design da anticipare durante l'MVP |
| 14 Oca master: regole di partita e map rotation | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 3 Caricamento pack: pack da URL e derivati | pack-loading.md | utente + Claude | da pianificare | GDD pronto, ADR-0005 da scrivere |
| 19 Illuminazione e ciclo giorno/notte | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 23 Audio e musica | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 24 Accessibilità | — (da scrivere) | utente + Claude | da pianificare | Not Started |

### Should Ship (Planned but Cuttable)

| Feature | Design Doc | Owner | Sprint Target | Cut Impact | Status |
|---------|-----------|-------|--------------|-----------|--------|
| Seconda e terza mappa del pack openoca | pack-format.md | utente | da pianificare | la rotazione gira su 2 mappe | da fare |
| Asset 3D definitivi (Meshy) con licenza verificata | asset-pipeline.md | utente | da pianificare | si resta sui placeholder | licenza da verificare |
| Un secondo tema completo | themes.md | utente + Claude | da pianificare | solo pastello e variante scura | da fare |

### Stretch Goals (Only if Ahead of Schedule)

| Feature | Design Doc | Owner | Value Add |
|---------|-----------|-------|----------|
| 16 Modalità spettatore | — | utente + Claude | anticipa l'Alpha |

## Quality Gates

| Gate | Threshold | Measurement Method |
|------|-----------|-------------------|
| Connessione | ≥ 9 su 10 tentativi tra reti diverse riescono (con TURN se serve) | prove manuali documentate |
| Desincronizzazione | 0 log diversi tra i peer in 10 partite | hash finale del log confrontato |
| Frame rate | p95 < 16,7 ms sul OnePlus Nord 2, luci comprese | misura sul dispositivo |
| Peso della build | ≤ 3 MB gzip (asset esclusi) | `npm run build:single` |
| Critical bugs | 0 open S1 | `production/qa/` |
| High-severity bugs | 0 open S2 | `production/qa/` |

## Risk Register

| Risk | Probability | Impact | Mitigation | Owner | Status |
|------|------------|--------|-----------|-------|--------|
| P2P non si connette su alcune reti senza TURN | Alta | Alto | prototipo di rete durante l'MVP; decidere il relay TURN e il suo costo in un ADR | utente + Claude | aperto |
| La rete richiede modifiche al regista | Media | Alto | design della rete (GDD 6) prima della fine dell'MVP | Claude | aperto |
| Un server di segnalazione serve comunque (e costa) | Alta | Medio | scelta nel GDD 6; il Pilastro 1 vieta account, non server | utente | aperto |
| Luci giorno/notte oltre il budget mobile | Media | Medio | modalità performance; spegnere su mobile (Pilastro 4) | Claude | aperto |
| Licenza degli asset Meshy | Media | Alto | verificare prima di pubblicare asset | utente | aperto |

## Dependencies

### Internal Dependencies

| Feature | Depends On | Owner of Dependency | Status |
|---------|-----------|-------------------|--------|
| Rete (6) | Regista (1), Giocatori (13) | Claude | MVP |
| Oca master (14) | Regista (1), Caricamento (3), Vittoria (11) | Claude | MVP |
| Luci (19) | Oca master (14), Rendering (17), Impostazioni (25) | Claude | MVP + VS |
| Audio (23) | Regista (1), Oca master (14) | Claude | MVP + VS |

### External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|-----------|---------|--------|----------------|
| Server di segnalazione e relay TURN | da scegliere | non scelto | niente partite in rete |
| Musica ed effetti con licenza libera | da scegliere | non scelto | partita muta |
| Milestone 1 (MVP) chiusa | — | in corso | tutto slitta |

## Review Schedule

| Quando | Review Type | Attendees |
|------|-----------|-----------|
| fine del primo sprint del VS | Prima partita in rete tra due dispositivi | utente, Claude |
| quando la rete regge una partita intera | Playtest in rete | utente, Claude |
| alla chiusura | `/gate-check` e `/milestone-review` | utente, Claude |
