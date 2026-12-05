# Story 006: `render/` diventa `world/` e verifica della build

> **Epic**: Struttura del codice e migrazione del prototipo
> **Status**: Ready
> **Layer**: Foundation
> **Type**: Visual/Feel
> **Estimate**: L
> **Manifest Version**: 2026-12-05
> **Last Updated**: [set by /dev-story when implementation begins]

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

- `src/world/world.ts`, `src/world/components/{board-scene,figures,layout}.ts`, `src/world/systems/*.ts` (nuovi o spostati)
- `src/main.ts`, `src/config.ts` (import)
- `tests/unit/world/layout.test.ts` (spostato da `tests/unit/render/`)

---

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

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: `production/epics/code-structure/story-005-migrate-director-and-ai.md`
- Unlocks: `production/epics/code-structure/story-007-align-docs-with-new-paths.md`
