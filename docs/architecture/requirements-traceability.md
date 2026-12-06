# Architecture Traceability Index
Last Updated: 2026-12-05
Engine: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 (r186)

## Coverage Summary
- Total requirements: 28
- Covered: 16 (57%)
- Partial: 10
- Gaps: 2

I parziali sono quasi tutti regole di gioco specificate nei GDD 1, 4 e 10:
ADR-0001 dà la cornice (regista puro, tutto nel log), l'algoritmo sta nel GDD.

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
| TR-pack-format-001 | pack-format.md | Formato pack | Cartella o zip, allowlist, firme, SVG | ADR-0002 (zip: ADR-0005 da scrivere) | ⚠️ Partial |
| TR-pack-format-002 | pack-format.md | Formato pack | Lettore JSON rigoroso | ADR-0002 | ✅ |
| TR-pack-format-003 | pack-format.md | Formato pack | Semver e migrazioni | ADR-0002 | ✅ |
| TR-pack-format-004 | pack-format.md | Formato pack | Pack completi e derivati, fusione | — | ❌ Gap |
| TR-pack-format-005 | pack-format.md | Formato pack | Vocabolario chiuso di 9 effetti | ADR-0002 | ✅ |
| TR-pack-format-006 | pack-format.md | Formato pack | Lista completa dei problemi, messaggio da `code` | ADR-0002 | ✅ |
| TR-pack-format-007 | pack-format.md | Formato pack | Controlli colore D1–D6 | ADR-0002 | ✅ |
| TR-pack-format-008 | pack-format.md | Formato pack | Sola lettura, `id` e `version` registrati | ADR-0001, ADR-0002 | ✅ |
| TR-pack-format-009 | pack-format.md | Formato pack | Validazione < 100 ms (AC-28), zip escluso | ADR-0002 (Performance) | ✅ |
| TR-attributes-001 | attributes.md | Attributi | Attributi interi dichiarati | ADR-0002 | ✅ |
| TR-attributes-002 | attributes.md | Attributi | F1–F3, voce di cambio nel log | ADR-0001 | ✅ |
| TR-attributes-003 | attributes.md | Attributi | Soglie F4 ai confini di fine lista | GDD 4, GDD 1 regola 8 | ⚠️ Partial |
| TR-attributes-004 | attributes.md | Attributi | `position` del motore | GDD 4 regola 7 | ⚠️ Partial |
| TR-attributes-005 | attributes.md | Attributi | Pillole HUD, forma lunga e corta, "+N" | — (`/ux-design`) | ❌ Gap |
| TR-event-triggers-001 | event-triggers.md | Regole di innesco | Ordine delle regole, caso consumato in ordine | ADR-0001, ADR-0003 | ✅ |
| TR-event-triggers-002 | event-triggers.md | Regole di innesco | Soggetto, `for_each` | GDD 10 | ⚠️ Partial |
| TR-event-triggers-003 | event-triggers.md | Regole di innesco | Ricarica per soggetto | GDD 10 | ⚠️ Partial |
| TR-event-triggers-004 | event-triggers.md | Regole di innesco | `launch` e anticipo T4 | GDD 10, GDD 1 D3 | ⚠️ Partial |
| TR-event-triggers-005 | event-triggers.md | Regole di innesco | `triggerFired`, timeline col gruppo | GDD 10 (presentazione: ADR-0004 da scrivere) | ⚠️ Partial |
| TR-event-triggers-006 | event-triggers.md | Regole di innesco | Schema validato dal GDD 2 | ADR-0002 | ✅ |

## Known Gaps
- ❌ TR-pack-format-004 — fusione dei pack derivati → `/architecture-decision` ADR-0005 Caricamento dei pack e override (GDD 3)
- ❌ TR-attributes-005 — pillole dell'HUD → `/ux-design` (requisito di presentazione, non un ADR)

## Superseded Requirements
Nessuno.
