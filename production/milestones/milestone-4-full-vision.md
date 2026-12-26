# Milestone: 4 — Full Vision

> **Stato**: BOZZA (2026-12-06; criteri aggiornati come checklist il 2026-12-13) — da confermare con l'utente; il contenuto cambierà dopo l'Alpha

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Gold / Post-Launch
- **Lavoro**: per caselle, senza sprint né storie ("build over ceremony", decisione dell'utente 2026-12-07)

## Milestone Goal

Il gioco completo come lo descrive il concept: pack base completo, modalità
endless, camere di intermezzo (gli stacchi, dall'Alpha il 2026-12-26) e un modo
per la community di creare e condividere pack. Alla fine si può pubblicare.

## Success Criteria

Checklist (decisione dell'utente 2026-12-13). `[x]` fatto · `[~]` in parte · `[ ]` da fare.

- [ ] Modalità endless (sistema 15) progettata, costruita e provata
- [ ] L'oca master (sistema 29): lancia eventi durante la partita e passa il ruolo a un altro giocatore *(spostata dall'Alpha il 2026-12-14: "sono in dubbio se vale la pena"; va con i pack della community)*
- [~] Pack base openoca completo, con asset a licenza libera verificata: due tabelloni, sei temi, colonna sonora accreditata (`CREDITS.md`); mancano le mappe e gli imprevisti previsti dal concept e gli asset 3D definitivi (Meshy, spostati qui dal Vertical Slice)
- [x] Almeno due temi oltre al pastello, ognuno valido per i controlli colore D1–D6 *(cinque: cyberpunk, fantasy, giappone, natale, spazio; e2e dei temi)*
- [~] Un pack della community si crea, si valida e si carica da file o da link: formato e schemi per gli editor ci sono (`npm run schema`); manca il caricamento (pack-loading AC-11, spostato qui dal Vertical Slice il 2026-12-14; screens AC-10)
- [ ] Camere di intermezzo: gli stacchi nei momenti forti (camera.md) *(dall'Alpha, decisione dell'utente 2026-12-26)*
- [-] Server dedicato che fa da regista senza un giocatore (headless, ADR-0003). *Annullato (decisione dell'utente 2026-12-26): sta nella visione a lungo termine, in fondo. Il server delle stanze c'è (Cloudflare e Bun, ADR-0013).*
- [ ] Prestazioni misurate sul Retroid Pocket 6 (performance AC-06) e validazione del pack sul Nord 2 (pack-format AC-28), rinviate qui dall'MVP; sul Nord 2 anche i fantasmi e il calcolo di idoneità delle sfide, senza scatti (ADR-0015)
- [ ] `/release-checklist` completata
- [ ] Nessun bug S1 o S2 aperto

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Sprint Target | Status |
|---------|-----------|-------|--------------|--------|
| 15 Modalità endless | — (da scrivere) | utente + Claude | da pianificare | Not Started |
| 29 Lancio di eventi dell'oca master | — (da scrivere) | utente + Claude | da pianificare | Not Started; spostato dall'Alpha |
| Pack base completo | pack-format.md | utente | da pianificare | da fare; i temi bastano così (utente, 2026-12-26) |
| Pubblicazione (licenze, pagina, build) | — | utente | da pianificare | da fare |

### Should Ship (Planned but Cuttable)

| Feature | Design Doc | Owner | Sprint Target | Cut Impact | Status |
|---------|-----------|-------|--------------|-----------|--------|
| Camere di intermezzo (stacchi) | camera.md | utente + Claude | da pianificare | meno spettacolo | da fare; dall'Alpha |

### Stretch Goals (Only if Ahead of Schedule)

| Feature | Design Doc | Owner | Value Add |
|---------|-----------|-------|----------|
| Editor di mappe | — | utente + Claude | la community crea senza scrivere JSON |

### Visione a lungo termine (non serve per dire "finito")

Idee che restano scritte e non bloccano nessuna milestone (decisione dell'utente 2026-12-26).

| Idea | Design Doc | Cosa darebbe |
|------|-----------|--------------|
| Server dedicato headless: un regista senza un giocatore | GDD 6, ADR-0003, ADR-0013 | una partita che non dipende dal browser di chi ospita |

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
| Il divertimento (Pilastro 2) non è ancora provato con gli amici | Media | Alto | le due domande alla prima serata con gli amici, quando l'utente può; meglio prima di costruire i sistemi 15 e 29 | utente | aperto (gate dell'Alpha) |
| Endless: chi entra a metà riceve tutta la partita in un messaggio, e oltre 256 kB il server chiude la stanza | Media | Alto | una ADR prima del sistema 15 (messaggio a pezzi, o partita riassunta) | Claude | aperto (gate dell'Alpha) |
| La CI prova solo test unitari, tipi e build: server e browser si provano a mano | Media | Medio | server e `@boot` nella CI come primo lavoro | Claude | aperto (gate dell'Alpha) |

## Dependencies

### External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|-----------|---------|--------|----------------|
| Milestone 3 (Alpha) chiusa | — | futura | tutto slitta |
| Hosting del server delle stanze e della pagina | Cloudflare e GitHub Pages | scelto e in uso (ADR-0013) | — |

## Review Schedule

| Quando | Review Type | Attendees |
|------|-----------|-----------|
| dopo l'Alpha | Ripianificazione della milestone | utente, Claude |
| alla chiusura | `/gate-check` e `/release-checklist` | utente, Claude |
