# Architecture Traceability Index
Last Updated: 2026-12-25
Engine: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 (r186)

## Coverage Summary
- Total requirements: 54
- Covered: 39 (72%)
- Partial: 15
- Gaps: 0

I parziali sono regole di gioco specificate nei GDD 1, 4, 10, 34 e 35: gli ADR
danno la cornice (regista puro, tutto nel log, attori), l'algoritmo sta nel GDD.
Uno solo è tecnico: il caricamento delle figure GLB (TR-pack-format-010), oggi
descritto in un aggiornamento di ADR-0006.

## Full Matrix

| Requirement ID | GDD | System | Requirement | ADR Coverage | Status |
|---|---|---|---|---|---|
| TR-director-001 | director.md | Regista | Macchina TS pura: niente orologio, DOM o rete | ADR-0001, ADR-0003 | ✅ |
| TR-director-002 | director.md | Regista | Determinismo, mulberry32 con seed | ADR-0001 | ✅ |
| TR-director-003 | director.md | Regista | Log solo in aggiunta, ricostruzione rigiocando | ADR-0001 | ✅ |
| TR-director-004 | director.md | Regista | Coda, 4 momenti, sospesi, proiezione D3 | ADR-0001 (cornice); algoritmo GDD 1 | ⚠️ Partial |
| TR-director-005 | director.md | Regista | Azioni con autore, rifiuto senza traccia, `timeout` da fuori | ADR-0001 | ✅ |
| TR-director-006 | director.md | Regista | `max_chain`, confini di fine lista, evento `all` | GDD 1 regola 8 | ⚠️ Partial |
| TR-director-007 | director.md | Regista | 7 punti di innesco, controllo della fine | GDD 1 regole 13–14 | ⚠️ Partial |
| TR-director-008 | director.md | Regista | Fasi e stato `suspended` | ADR-0001 (`expecting`) | ✅ |
| TR-director-009 | director.md | Regista | Ingresso in corsa come comando `join` | ADR-0012 | ✅ |
| TR-pack-format-001 | pack-format.md | Formato pack | Cartella o zip, allowlist, firme, SVG | ADR-0002, ADR-0005 | ✅ |
| TR-pack-format-002 | pack-format.md | Formato pack | Lettore JSON rigoroso | ADR-0002 | ✅ |
| TR-pack-format-003 | pack-format.md | Formato pack | Semver e migrazioni | ADR-0002 | ✅ |
| TR-pack-format-004 | pack-format.md | Formato pack | Pack completi e derivati, fusione | ADR-0005 | ✅ |
| TR-pack-format-005 | pack-format.md | Formato pack | Vocabolario chiuso degli effetti (12 tipi) | ADR-0002 | ✅ |
| TR-pack-format-006 | pack-format.md | Formato pack | Lista completa dei problemi, messaggio da `code` | ADR-0002 | ✅ |
| TR-pack-format-007 | pack-format.md | Formato pack | Controlli colore D1–D6 | ADR-0002 | ✅ |
| TR-pack-format-008 | pack-format.md | Formato pack | Sola lettura, `id` e `version` registrati | ADR-0001, ADR-0002 | ✅ |
| TR-pack-format-009 | pack-format.md | Formato pack | Validazione < 100 ms (AC-28), zip escluso | ADR-0002 (Performance) | ✅ |
| TR-pack-format-010 | pack-format.md | Formato pack | Figure delle pedine (`figures.json`, `.glb` entro i limiti) | ADR-0002 (validatore), ADR-0006 aggiornato 2026-12-25; caricamento senza ADR proprio | ⚠️ Partial |
| TR-attributes-001 | attributes.md | Attributi | Attributi interi dichiarati | ADR-0002 | ✅ |
| TR-attributes-002 | attributes.md | Attributi | F1–F3, voce di cambio nel log | ADR-0001 | ✅ |
| TR-attributes-003 | attributes.md | Attributi | Soglie F4 ai confini di fine lista | GDD 4, GDD 1 regola 8 | ⚠️ Partial |
| TR-attributes-004 | attributes.md | Attributi | `position` del motore | GDD 4 regola 7 | ⚠️ Partial |
| TR-attributes-005 | attributes.md | Attributi | Pillole HUD, forma lunga e corta, "+N" | GDD 21 hud.md (presentazione, non un ADR); costruite | ⚠️ Partial |
| TR-event-triggers-001 | event-triggers.md | Regole di innesco | Ordine delle regole, caso consumato in ordine | ADR-0001, ADR-0003 | ✅ |
| TR-event-triggers-002 | event-triggers.md | Regole di innesco | Soggetto, `for_each` | GDD 10 | ⚠️ Partial |
| TR-event-triggers-003 | event-triggers.md | Regole di innesco | Ricarica per soggetto | GDD 10 | ⚠️ Partial |
| TR-event-triggers-004 | event-triggers.md | Regole di innesco | `launch` e anticipo T4 | GDD 10, GDD 1 D3 | ⚠️ Partial |
| TR-event-triggers-005 | event-triggers.md | Regole di innesco | `triggerFired`, timeline col gruppo | ADR-0008 | ✅ |
| TR-event-triggers-006 | event-triggers.md | Regole di innesco | Schema validato dal GDD 2 | ADR-0002 | ✅ |
| TR-modes-rulesets-001 | modes-rulesets.md | Mode e Ruleset | Libreria di risorse, riferimenti a file o cartella | ADR-0004 | ✅ |
| TR-modes-rulesets-002 | modes-rulesets.md | Mode e Ruleset | `extends`, lista chiusa delle chiavi | ADR-0004 | ✅ |
| TR-modes-rulesets-003 | modes-rulesets.md | Mode e Ruleset | Il tema dichiara i suoi eventi | ADR-0004 | ✅ |
| TR-modes-rulesets-004 | modes-rulesets.md | Mode e Ruleset | Setup puro dalla lobby, giocato dal regista | ADR-0004 | ✅ |
| TR-modes-rulesets-005 | modes-rulesets.md | Mode e Ruleset | Codice setup reversibile nel record | ADR-0004 | ✅ |
| TR-modes-rulesets-006 | modes-rulesets.md | Mode e Ruleset | Pack senza `modes/` valido | ADR-0004 | ✅ |
| TR-modes-rulesets-007 | modes-rulesets.md | Mode e Ruleset | Playlist fuori dal regista; seconda mappa come Mode | ADR-0011 | ✅ |
| TR-pack-loading-001 | pack-loading.md | Caricamento pack | Cartella, zip o URL con limiti; derivati fusi | ADR-0005 | ✅ |
| TR-localization-001 | localization.md | Localizzazione | Tabelle piatte per lingua, inglese base, file affiancati | ADR-0007 | ✅ |
| TR-network-001 | network.md | Rete | Lockstep, autorità di chi ospita, hash di catena, benvenuto | ADR-0009 | ✅ |
| TR-network-002 | network.md | Rete | Relay WebSocket, poi diretto; limiti e monitoraggio | ADR-0013 | ✅ |
| TR-lighting-time-of-day-001 | lighting-time-of-day.md | Ora del giorno | Comando nel log, orologio sigillato | ADR-0010 | ✅ |
| TR-performance-001 | performance.md | Prestazioni | 60 fps su mobile: un renderer, batch, tetti, modalità performance | ADR-0006 | ✅ |
| TR-presentation-pacing-001 | presentation-pacing.md | Ritmo | Log come bus, tempi per voce, orologio e `timeout` | ADR-0008 | ✅ |
| TR-quiz-mode-001 | quiz-mode.md | Quiz | `question` come ciclo, risposte e mazzi col generatore del regista | ADR-0001 (cornice); algoritmo GDD 34 | ⚠️ Partial |
| TR-quiz-mode-002 | quiz-mode.md | Quiz | Tabellone ad anello e giri | GDD 34, GDD 7 | ⚠️ Partial |
| TR-quiz-mode-003 | quiz-mode.md | Quiz | Vittoria `collect`, domanda finale, classifica | GDD 34, GDD 11 | ⚠️ Partial |
| TR-quiz-mode-004 | quiz-mode.md | Quiz | Timer da chi tiene l'orologio, `timeout` = sbagliata | ADR-0008 (aggiornato 2026-12-25) | ✅ |
| TR-quiz-mode-005 | quiz-mode.md | Quiz | Piume già prese come chiavi del Regolamento | ADR-0004 (lista chiusa) | ✅ |
| TR-quiz-mode-006 | quiz-mode.md | Quiz | Precisione dell'IA dalla configurazione | GDD 34 Q3, GDD 12 | ⚠️ Partial |
| TR-coop-mode-001 | coop-mode.md | Coop | Attori al posto del blocco `director` | ADR-0014 | ✅ |
| TR-coop-mode-002 | coop-mode.md | Coop | `flood`, `drain`, livello dell'acqua, vittoria di squadra | ADR-0014 (cornice); regole GDD 35 C1–C3 | ⚠️ Partial |
| TR-coop-mode-003 | coop-mode.md | Coop | Online e deterministica: bersaglio, protocollo 6, stesso hash | ADR-0014, ADR-0009, ADR-0013 | ✅ |
| TR-coop-mode-004 | coop-mode.md | Coop | Modalità esistenti identiche mossa per mossa | ADR-0014 | ✅ |

## Known Gaps
Nessuna lacuna senza copertura. Da tenere d'occhio:
- ⚠️ TR-pack-format-010 — caricamento delle figure GLB: se arriveranno Draco o
  meshopt, o modelli dei temi oltre le figure, serve un ADR proprio (come
  previsto dalla decisione 6 di ADR-0006).

## Superseded Requirements
Nessuno. TR-pack-format-005 riformulato il 2026-12-25 (da 9 a 12 effetti).
