# Story 006: `render/` diventa `world/` e verifica della build

> **Epic**: Struttura del codice e migrazione del prototipo
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Visual/Feel
> **Estimate**: L
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: nessuno (epic di infrastruttura, ADR-0003)
**Requirement**: N/A — nessun TR-ID: l'epic non deriva da un GDD

**ADR Governing Implementation**: ADR-0003: Struttura del codice, confine headless e toolchain
**ADR Decision Summary**: il 3D segue la convenzione *Discover three.js*: `world/` con `components/` e `systems/`; `three` compare solo lì; `main.ts` è l'unico punto di composizione.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 | **Risk**: HIGH
**Engine Notes**: nessuna API nuova di three.js: il lavoro è spostare. Resta `Clock`/hook di tempo come oggi; passare a `THREE.Timer` (r179+, `Clock` deprecato da r183) con `timer.connect(document)` e delta limitato a 0,1 s è deciso in ADR-0004, non qui. La build non deve dare avvisi di opzioni deprecate di Vite 8.

**Control Manifest Rules (this layer)**:
- Required: `three` e `three/addons` solo in `world/` e nei suoi test; `world/` importa `game/`, `play/`, `utils/`, `three`, mai `ui/`
- Required: `world/` e `ui/` comunicano tramite `play/` (stato e voci del log in sola lettura); `main.ts` costruisce e collega tutto, nessun singleton globale
- Forbidden: `build.rollupOptions`, `esbuild: {}`, `output.manualChunks`, `splitVendorChunkPlugin` (Vite 8: `rolldownOptions`, `oxc`, `codeSplitting`)
- Guardrail: la build in un file funziona da link (Pilastro 4)

---

## Acceptance Criteria

- [ ] `render/board-scene.ts`, `figures.ts`, `layout.ts` stanno in `world/components/`; renderer, loop e resizer, oggi in `main.ts`, stanno in `world/systems/`; `world/world.ts` è il punto d'ingresso della scena; `main.ts` li collega
- [ ] `tests/unit/render/` diventa `tests/unit/world/` e passa; i test d'architettura (story 002–003) passano con `three` solo in `world/`
- [ ] `npm run build`, `npm run build:single`, `npm run smoke` (`@boot` di Playwright) e `npm run test:unit` passano, senza avvisi di opzioni deprecate di Vite 8
- [ ] La stessa partita (stesso seed) lanciata prima e dopo la migrazione appare identica: screenshot di entrambe conservati in `production/qa/evidence/` con il sign-off

---

## Implementation Notes

*Derived from ADR-0003 Migration Plan, passi 3–5, e Implementation Guidelines:*

Cattura lo screenshot "prima" **prima** di toccare `render/`, con la build in un file (`build:single`) e un seed fisso (il hook di pagina espone `seedFrom`/`params`). Poi sposta, poi rifai lo screenshot "dopo" alla stessa partita. `play/match-controller.ts` resta in `play/`; `ui/` resta com'è (si divide in sottocartelle quando nascono timeline e schermate). Non creare `utils/` ora: nasce con i sistemi che lo usano.

---

## Out of Scope

- ADR-0004: `THREE.Timer`, ritmo di presentazione, `play/pacing/`
- ADR-0006: budget mobile e rendering three.js r186
- Story 007: documenti

---

## Files

- `src/world/components/{board-scene,figures,layout}.ts` (spostati da `src/render/`)
- `src/world/systems/renderer.ts` (la creazione del `WebGLRenderer`, estratta dal costruttore di `BoardScene`)
- `src/world/systems/loop.ts` (`Loop`: `THREE.Timer`, passo fisso, fallback a 50 ms, da `main.ts`)
- `src/world/systems/resizer.ts` (`Resizer`, da `main.ts`)
- `src/world/world.ts` (la porta di `world/` per `main.ts` e `config.ts`)
- `src/main.ts`, `src/config.ts` (import e collegamento); `src/ui/icons.ts` (un commento con il percorso)
- `tests/unit/world/layout.test.ts` (spostato da `tests/unit/render/`)
- `tests/unit/architecture/{rules,imports}.ts` (tolto `LEGACY_AREAS`)
- `tools/qa/same-match-shot.cjs`, `production/qa/evidence/code-structure-world-*` (evidenza)

Il loop usava già `THREE.Timer`, non `Clock`: spostato così com'è. `Loop` riceve il clock come interfaccia (`LoopClock`) perché `world/` non può importare `hook.ts`. Il test di `layout` importa `components/layout` direttamente, per non caricare three.js. Screenshot prima/dopo identici pixel per pixel; build, `build:single`, smoke, 104 test unitari e 7 test Playwright verdi. Unico avviso della build: la dimensione del chunk (three.js), non un'opzione deprecata. **Sign-off del lead in attesa.**

## QA Test Cases

**Verifica manuale:**

- **AC-4**: la partita è identica prima e dopo
  - Setup: `npm run build:single`, aprire `dist-single/index.html` con un seed fisso e giocare gli stessi 5 turni; ripetere dopo la migrazione
  - Verify: tabellone, pedine, testi del HUD e timeline nei due screenshot
  - Pass condition: nessuna differenza visibile; il sign-off lo scrive il lead

---

## Test Evidence

**Story Type**: Visual/Feel
**Required evidence**: screenshot prima e dopo in `production/qa/evidence/` + sign-off in `production/qa/evidence/code-structure-world-evidence.md`

**Status**: [x] Created

---

## Dependencies

- Depends on: `production/epics/code-structure/story-005-migrate-director-and-ai.md`
- Unlocks: `production/epics/code-structure/story-007-align-docs-with-new-paths.md`

## Completion Notes
**Completed**: 2026-12-06
**Criteria**: 4/4 passing (screenshot prima/dopo identici pixel per pixel; `three` solo in `world/` e build senza avvisi di opzioni deprecate, riverificati il 2026-12-06)
**Deviations**: None
**Test Evidence**: `production/qa/evidence/code-structure-world-{before,after}.png`, sign-off in `production/qa/evidence/code-structure-world-evidence.md` (approvato 2026-12-06)
**Reviewed by**: self, no independent review (`/code-review` previsto prima della chiusura dello sprint)

## Calls beyond the design
- `Loop` riceve il clock come interfaccia `LoopClock`, perché `world/` non può importare `hook.ts` (`src/world/systems/loop.ts`) · kept 2026-12-06
- il test di `layout` importa `components/layout` direttamente, per non caricare three.js (`tests/unit/world/layout.test.ts`) · kept 2026-12-06
