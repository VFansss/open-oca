# Milestone Review: 1 — MVP

**Data**: 2026-12-12 · PR-MILESTONE saltato (modalità lean)

## Overview
- **Target date**: nessuna (decisione 2026-12-06); chiusa sui criteri il 2026-12-12, gate Production → Polish con CONCERNS accettati (`production/gate-checks/gate-production-polish-2026-12-12-b.md`)
- **Sprint**: nessuno ("build over ceremony", 2026-12-07): velocità e burndown **NOT ASSESSED — NO DATA**
- **Lavoro**: 201 commit dal 2026-12-05; `src/` 57 file (~9.800 righe), 72 file di test

## Completezza delle feature
| Gruppo | Stato |
|---|---|
| Must Ship (20) | 20/20 costruiti; sospeso per decisione il caricamento di un pack da file (screens AC-10) |
| Should Ship (3) | 3/3 costruiti; misure sui dispositivi mancanti rinviate |
| Stretch (2) | non iniziati (seconda mappa, asset 3D Meshy): tagliabili senza danni |
| Backlog pre-chiusura (5) | 5/5 fatti |
| Bloccati | 0 storie bloccate |

Criteri di accettazione dei GDD: tutti verificati o rinviati per iscritto (`production/qa/gdd-ac-audit-2026-12-12.md`).

## Qualità
- **Bug aperti**: S1 0 · S2 0 · S3 0 (`production/qa/bugs.md`); 4 chiusi con test di regressione (BUG-002 era S2, BUG-004 trovato dall'audit)
- **Test**: 615/615; hash di partita identico in Node, Chromium, Firefox, WebKit
- **Prestazioni**: 60 fps sul Nord 2 confermati; build, draw call, heap e replay nei budget dei test
- **Code health**: 0 TODO/FIXME/HACK in `src/`; debito noto nella sezione "Spostato al Vertical Slice" della milestone

## Rischi
| Rischio | Stato | Nota |
|---|---|---|
| Il dado resta noioso anche con gli imprevisti | aperto → Vertical Slice | Il playtest che conta è quello in multiplayer, che è nel Vertical Slice (decisione dell'utente 2026-12-12); nell'MVP il gioco "si gioca molto bene" (playtest dello sviluppatore) |
| 60 fps su mobile | chiuso | confermato 2026-12-07; "il gioco su mobile va bene" (utente, 2026-12-12) |
| Primo gioco, scope ampio | aperto | lo scope dell'MVP ha retto; torna con multiplayer e online |
| Costo di formalizzare il prototipo | chiuso (2026-12-07) | |

## Cosa è andato bene
- Decisioni rapide e scritte: niente date e niente ceremony, ogni rinvio ha la sua riga.
- Determinismo verificato: stesso hash su quattro motori, replay nel budget.
- L'audit degli AC ha trovato un bug vero (BUG-004) che nessun test prendeva.

## Cosa migliorare
- Il playtest esterno arriva solo con il multiplayer: nel Vertical Slice va messo presto.
- L'indice degli epic (`production/epics/index.md`) è fermo al 2026-12-06: da quel giorno il lavoro non passa più dalle storie.

## Go/No-Go
**GO — MVP chiuso.** Per la milestone Vertical Slice:
1. Il playtest con persone vere si fa sul multiplayer, appena gioca.
2. Le voci "Spostato al Vertical Slice" diventano suoi criteri.

## Azioni
| # | Azione | Chi |
|---|---|---|
| 1 | Milestone Vertical Slice con i criteri spostati e il playtest multiplayer | utente + Claude |
| 2 | Segnare l'indice degli epic come storico | Claude |
