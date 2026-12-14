# Milestone: 1 — MVP

> **Stato**: **Chiusa il 2026-12-12** (gate Production → Polish, CONCERNS accettati; revisione in `milestone-1-mvp-review.md`). Senza date (decisione 2026-12-06); niente epic, storie né sprint ("build over ceremony", decisione 2026-12-07): i buchi si trovano confrontando il codice con gli AC dei GDD e si costruiscono

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Prototype → MVP (prima del Vertical Slice)
- **Lavoro**: un pezzo alla volta, dal confronto tra AC dei GDD e codice; ogni pezzo verificato e committato

## Milestone Goal

Verificare l'ipotesi centrale del concept: gli imprevisti con scelte e gli
attributi rendono una partita al gioco dell'oca divertente (5–10 minuti nella
modalità classica, decisione 2026-12-07: un tabellone classico da 63 caselle non arriva ai 30 minuti), sullo stesso dispositivo e contro le IA. Alla fine si può
far giocare persone vere da un link e chiedere loro se rigiocherebbero.

## Success Criteria

- [x] I 23 sistemi MVP di `design/gdd/systems-index.md` sono costruiti e giocabili in una partita intera (contro le IA e sullo stesso dispositivo); il criterio su epic e storie è tolto (decisione 2026-12-07)
- [x] Tutti i criteri di accettazione dei GDD MVP sono verificati (test automatico, screenshot o playtest), oppure tagliati con una decisione scritta: audit `production/qa/gdd-ac-audit-2026-12-12.md` (2026-12-12); rinviati dopo l'MVP il link (pack-loading AC-11), la validazione sul Nord 2 (pack-format AC-28) e il Retroid Pocket 6 (performance AC-06)
- [-] ~~Almeno 3 playtest con persone vere~~ — **rimandato a quando c'è il multiplayer** (decisione dell'utente 2026-12-12); nell'MVP conta il playtest dello sviluppatore (`production/qa/playtests/playtest-2026-12-07-dev.md`)
- [-] ~~Nei playtest, la maggioranza dei giocatori dice che rigiocherebbe e sa raccontare almeno un imprevisto (Pilastro 2)~~ — rimandato con i playtest (2026-12-12)
- [-] ~~La partita si apre da un link senza installazioni né account~~ — **rimandato all'implementazione dell'online** (decisione dell'utente 2026-12-12: lì il link serve davvero). Intanto (Pilastro 1), con la build in un file — la build a file unico c'è (`npm run build:single`, ≤ 15 MB gzip); la pipeline GitHub Pages c'è (`.github/workflows/build.yml`, commit 1d0f7f5): pubblica a ogni push su `master`, quindi il link arriva quando questo branch entra in `master`. **Fatto il 2026-12-13:** la 1.1.0 è su https://vfansss.github.io/open-oca/ (PR #1)
- [x] Nessun bug S1 o S2 aperto — la lista è `production/qa/bugs.md` (decisione 2026-12-12: nessuna riga S1/S2 = ok); verificato 2026-12-12: nessuna riga aperta
- [x] Budget di `design/gdd/performance.md` rispettati sul OnePlus Nord 2: frame rate confermato 2026-12-07; la misura della validazione del pack si sposta dopo l'MVP con la creazione dei pack (decisione 2026-12-12)
- [x] `/gate-check` Production → Polish con esito PASS o CONCERNS accettati: **CONCERNS accettati dall'utente il 2026-12-12** (`production/gate-checks/gate-production-polish-2026-12-12-b.md`); stage → Polish. **MVP chiuso il 2026-12-12.** (il gate che chiude l'MVP; il Vertical Slice è la milestone dopo)

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Sprint Target | Status (2026-12-07) |
|---------|-----------|-------|--------------|--------|
| Regista globale e loop a eventi | director.md | utente + Claude | — | costruito |
| Formato dei pack e validazione | pack-format.md | utente + Claude | — | costruito |
| Caricamento pack e override (solo pack locale) | pack-loading.md | utente + Claude | — | costruito; la scelta di un file dal menu è sospesa dal 2026-12-12 (AC-09, vedi "Schermata Carica un pack") |
| Attributi ed entità | attributes.md | utente + Claude | — | costruito |
| Localizzazione dei testi | localization.md | utente + Claude | — | costruito |
| Tabellone e caselle | board.md | utente + Claude | — | costruito |
| Dado e movimento | dice-movement.md | utente + Claude | — | costruito |
| Imprevisti e carte | events-cards.md | utente + Claude | — | costruito |
| Regole di innesco degli eventi | event-triggers.md | utente + Claude | — | costruito |
| Vittoria e fine partita | victory.md | utente + Claude | — | costruito |
| IA avversaria | ai.md | utente + Claude | — | costruito |
| Giocatori, posti e personaggi | players.md | utente + Claude | — | costruito |
| Rendering 3D e scenografia | rendering.md | utente + Claude | — | costruito |
| Telecamera | camera.md | utente + Claude | — | costruito |
| Timeline e card dei loop | timeline.md | utente + Claude | — | costruito |
| HUD di partita | hud.md | utente + Claude | — | costruito |
| Schermate e menu | screens.md | utente + Claude | — | costruito |
| Ritmo di presentazione | presentation-pacing.md | utente + Claude | — | costruito |
| Lobby e configurazione partita | lobby.md | utente + Claude | — | costruito |
| Temi e aspetto (pastello + variante scura) | themes.md | utente + Claude | — | costruito |

### Should Ship (Planned but Cuttable)

| Feature | Design Doc | Owner | Sprint Target | Cut Impact | Status (2026-12-07) |
|---------|-----------|-------|--------------|-----------|--------|
| Impostazioni e profilo locale | settings.md | utente + Claude | — | si gioca con i valori di default | costruito |
| Pipeline degli asset e licenze | asset-pipeline.md | utente + Claude | — | gli asset restano placeholder | costruito |
| Prestazioni e budget mobile (misure e modalità performance) | performance.md | utente + Claude | — | i 60 fps sul telefono non sono dimostrati | costruito; misure sul Nord 2 da fare (utente) |

### Stretch Goals (Only if Ahead of Schedule)

| Feature | Design Doc | Owner | Value Add |
|---------|-----------|-------|----------|
| Seconda mappa nel pack openoca | pack-format.md | utente | varietà nei playtest |
| Asset 3D definitivi per la prima mappa (Meshy) | asset-pipeline.md | utente | i playtest vedono il gioco "vero" |

### Backlog prima di chiudere l'MVP (decisioni dell'utente, da costruire)

| Voce | Cosa | Da aggiornare | Decisa |
|---|---|---|---|
| **Vista cramped dei giocatori** | Telefono 3 righe, desktop 8: tu, il primo in classifica, "⋮ +K", poi chi gioca e i successivi | hud.md regola 2b | 2026-12-07 — **fatto** (2026-12-12) |
| **Tema di Natale** | "Natale sulla neve": abeti con le lucine, regali, pupazzi di neve, Deck the Halls (CC BY 4.0) | themes.md, audio.md | 2026-12-12 — **fatto** (2026-12-12) |
| **Schermata "Carica un pack"** | Due colonne, file dal disco e link nell'URL, tutte e due "(in arrivo)"; il selettore di file esce dal menu finché il formato del pack non è definito (decisione 2026-12-12, opzione A) | screens.md 5b, pack-loading.md | 2026-12-12 — fatto |
| **Mode e Ruleset (GDD 14)** | Libreria del pack, Setup risolto, codice setup | modes-rulesets.md | 2026-12-12 — fatto: GDD 14 e ADR-0004 Accepted; libreria, Setup, codice setup e impronta, record `format: 2`, openoca con Mode `classica` e Regolamenti `regista`/`originale`, lobby con Regolamento e "· N eventi" (AC-03, screenshot `lobby-ruleset-2026-12-12.png`) |
| **Hyperturbo** | Il pill "Turbo" diventa a tre stati: OFF → TURBO → HYPERTURBO → OFF, su desktop e telefono. Spento mostra "Turbo"; turbo "Turbo ⚡"; hyperturbo "Turbo ⚡⚡". In hyperturbo, solo in partita locale (non online), non si vedono scelte, popup né conferme delle partite degli altri: solo le azioni, e i tag sopra i giocatori dicono che cosa è successo | presentation-pacing.md (turbo), hud.md (pill), settings.md | 2026-12-07 — **fatto** (2026-12-07) |

### Spostato al Vertical Slice (decisione dell'utente 2026-12-12: "la roba non-funzionale spostiamola al vertical slice")

Non blocca la chiusura dell'MVP; entra nei criteri della milestone successiva.

- Controllo manuale delle prestazioni e delle impostazioni salvate dopo un ricaricamento (smoke 2026-12-12, avviso)
- QA plan (`/qa-plan`) e QA sign-off (`/team-qa`)
- ADR mancanti chieste da `docs/architecture/architecture-review-2026-12-05.md`: log bus, rendering mobile, formato della localizzazione
- Budget di prestazione in `project.yaml` (oggi solo nel GDD 27)
- Già rinviati: i 3 playtest con persone vere (al multiplayer), il link (all'online), la validazione sul Nord 2 e il Retroid Pocket 6 (dopo l'MVP)

## Quality Gates

| Gate | Threshold | Measurement Method |
|------|-----------|-------------------|
| Errori di pagina | 0 in 10 partite intere automatiche (seed diversi) | Playwright, test `nothing moves` e partite intere |
| Frame rate | p95 del frame < 16,7 ms (60 fps) sul OnePlus Nord 2 | misura sul dispositivo (GDD 27, regola 1): **confermato 2026-12-07**, Chrome a 90 Hz, mai sotto 60 fps (`production/qa/playtests/playtest-2026-12-07-dev.md`) |
| Validazione del pack | < 100 ms sul OnePlus Nord 2 | dopo l'MVP, con la creazione dei pack (decisione 2026-12-12) |
| Replay di una partita lunga | < 100 ms con CPU ×4 (ADR-0001) | `performance.spec.ts`: 11–18 ms × 4 su desktop (2026-12-07) |
| Peso della build | ≤ 15 MB gzip (le tracce della colonna sonora nel file: 10 MB decisi il 2026-12-07, 15 MB il 2026-12-12; multipack dopo l'MVP) | `npm run build:single`, `performance.spec.ts` AC-01 |
| Critical bugs | 0 open S1 | `production/qa/` |
| High-severity bugs | 0 open S2 | `production/qa/` |
| Test | `npm test` e `npx playwright test` verdi; hash del seed 7 uguale in Node, Chromium, Firefox e WebKit | Vitest, Playwright |

## Risk Register

| Risk | Probability | Impact | Mitigation | Owner | Status |
|------|------------|--------|-----------|-------|--------|
| Il dado resta noioso anche con gli imprevisti | Media | Alto | playtest appena una partita intera gira, tarare frequenza e varietà degli eventi nel pack | utente | passa al Vertical Slice: il playtest che conta è in multiplayer (decisione 2026-12-12) |
| 60 fps su mobile non raggiunti | Media | Alto | misura sul Nord 2 già nei primi sprint; modalità performance | Claude | chiuso (confermato 2026-12-07; "il gioco su mobile va bene", utente 2026-12-12) |
| Formalizzare il prototipo costa più del previsto (molto codice esiste già senza storie) | Alta | Medio | niente storie: i buchi rispetto agli AC si costruiscono direttamente | Claude | chiuso (2026-12-07) |
| Primo gioco, scope ampio | Alta | Alto | tagli con `/cut` se il lavoro cresce oltre l'obiettivo | utente | aperto |

## Dependencies

### Internal Dependencies

| Feature | Depends On | Owner of Dependency | Status |
|---------|-----------|-------------------|--------|
| Tutti i sistemi | Formato dei pack (2), Regista (1) | Claude | fatto |
| Lobby, Temi | Caricamento pack (3), Impostazioni (25) | Claude | fatto |

### External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|-----------|---------|--------|----------------|
| Persone per i playtest | utente | da organizzare | l'ipotesi non si verifica |
| OnePlus Nord 2 per le misure | utente | disponibile | i budget restano stime |

## Review Schedule

| Quando | Review Type | Attendees |
|------|-----------|-----------|
| quando una partita intera gira con i sistemi MVP | Primo playtest e revisione dei tagli | utente, Claude |
| prima del gate-check | Revisione pre-milestone | utente, Claude |
| alla chiusura | `/gate-check` e `/milestone-review` | utente, Claude |
