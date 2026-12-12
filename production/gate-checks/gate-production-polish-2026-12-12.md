# Gate Check: Production → Polish

**Date**: 2026-12-12
**Checked by**: gate-check skill (workflow `standard`, review `lean`, qa.level `standard`, performance.enforce `warn`)

### Required Artifacts: 4/5 present
- [x] Core mechanics from the GDDs implemented: every MVP GDD acceptance criterion verified or deferred in writing (`production/qa/gdd-ac-audit-2026-12-12.md`)
- [x] Main gameplay path playable end-to-end: e2e "a full match against one AI ends on the results screen with a ranking"
- [ ] Smoke check PASS for the current build: last PASS `production/qa/smoke-2026-12-07.md` at commit e0bc475; 11 commits touched `src/` since (pack library, English base language, two fixes)
- [x] At least 1 documented playtest: `production/qa/playtests/playtest-2026-12-07-dev.md`
- [x] No open S1 bugs: `production/qa/bugs.md` lists none open

Recommended at `standard`, absent: QA plan (`/qa-plan`), QA sign-off (`/team-qa`).

### Quality Checks
- [x] Tests: `npm test` 2026-12-12 after the latest code change: 532 unit passed; e2e 83 passed, 1 skipped (screens AC-10, suspended); exit 0
- [x] Performance: GDD 27 budgets pass in tests (build size, draw calls, idle frames, heap over three matches, replay budget); Nord 2 frame rate confirmed 2026-12-07; Nord 2 pack validation and Retroid Pocket 6 deferred past the MVP (user decisions 2026-12-12). No budgets in `project.yaml`.
- [–] UX specs per screen, interaction pattern library, accessibility requirements: `full`-tier artifacts, not required at `standard`

### Director Panel Assessment (2 of 4, `workflow: standard`)

Technical Director: NOT READY
  Only blocker: no smoke check for the current build. Architecture holds (ADR-0001 determinism and replay, ADR-0003 boundary enforced by `tests/unit/architecture/`, ADR-0002 innerHTML resolved through `src/ui/safe-html.ts`). Concerns: ADRs for log bus, mobile rendering and localization format asked by `architecture-review-2026-12-05.md` are missing (and that review's proposed "ADR-0004" number collides with the real ADR-0004); no performance budgets in `project.yaml`.

Producer: NOT READY
  Only blocker: no smoke check PASS for the current build (one of the two blockers of 2026-12-07, still open). Notes: the milestone's gate line says "Production → (Vertical Slice)", this run is Production → Polish; the 3 playtests with real people the milestone asks are still to do; QA plan and sign-off absent.

Creative and Art perspectives not consulted. Raise `modes.rigor` to `full` for the complete panel.

### Blockers
1. **No smoke check for the current build**: run `/smoke-check`, then re-run `/gate-check`.

### Recommendations
- Align the milestone's gate line with the gate actually run.
- Playtests with real people (milestone: 3).
- Decide whether the localization ADR (and log bus, mobile rendering) is needed at `workflow: standard`.
- Optional: `/qa-plan`, `/team-qa`.

### Verdict: FAIL

Stage not changed (a FAIL is never overridden).

Chain-of-Verification: 5 questions checked (2 by tool: `git log` counts 11 `src/` commits after the 2026-12-07 smoke; no newer smoke report in `production/qa/`) — verdict unchanged.
