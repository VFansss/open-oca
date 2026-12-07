# Gate Check: Production → Polish

**Date**: 2026-12-07
**Checked by**: gate-check skill (workflow `standard`, review `lean`, qa.level `standard`, performance.enforce `warn`)

### Required Artifacts: 3/5 present
- [x] Core mechanics from the GDDs implemented: all 23 MVP systems built (`production/milestones/milestone-1-mvp.md`)
- [x] Main gameplay path playable end-to-end: e2e "a full match against one AI ends on the results screen"
- [ ] Smoke check PASS for the current build: last PASS `production/qa/smoke-2026-12-05.md`; `smoke-2026-12-06-pack-schema.md` has no verdict line; 145 commits since
- [ ] At least 1 documented playtest: none (`production/qa/playtests/` absent)
- [x] No open S1 bugs: none known (no bug tracker)

Recommended at `standard`, absent: QA sign-off (`/team-qa`), QA plan (`/qa-plan`).

### Quality Checks
- [x] Tests: `npm test` 437/437, `npx playwright test` 70/70; same match hash in Node, Chromium, Firefox, WebKit
- [~] Performance: replay of the longest match 11–18 ms (ADR-0001), build ≤ 10 MB gzip; GDD 27 device budgets (Nord 2: 60 fps p95, pack validation < 100 ms) not measured (CONCERNS at `warn`)

### Director Panel Assessment (2 of 4, `workflow: standard`)

Producer: NOT READY
  No smoke report for the current build; no playtest, and the milestone's main risk ("il dado resta noioso") is open; the milestone names Vertical Slice, not Polish, as the next phase (user decision); "no S1" is unverified without a tracker or playtests.

Technical Director: CONCERNS
  Architecture holds (ADR-0001 cross-browser hash, replay budget; ADR-0003 boundary). Concerns: stale smoke check; device budgets unmeasured (story-006 In Progress); ADR-0002 "never innerHTML" vs `src/ui/hud.ts` (21 uses, with `esc()`), deviation unrecorded; ADR-0004…0007 asked by `architecture-review-2026-12-05.md` not written.

Creative and Art perspectives not consulted. Raise `modes.rigor` to `full` for the complete panel.

### Blockers
1. **No smoke check for the current build**: run `/smoke-check`.
2. **No playtest**: at least one full match with real people, recorded with `/playtest-report`.
3. **Producer NOT READY** (follows from 1 and 2).

### Recommendations
- Nord 2 measurements (fps, pack validation time; closes story-006).
- Decide ADR-0002 vs `innerHTML` in the HUD: amend the ADR or move the HUD to `textContent`.
- Decide whether ADR-0004…0007 are needed at `workflow: standard`.
- Decide the next phase: Polish, or Vertical Slice as the milestone says.

### Verdict: FAIL

Stage not changed (a FAIL is never overridden).

Chain-of-Verification: 5 questions checked (2 by tool: no playtest file anywhere under `production/` or `design/`; `innerHTML` counted in `src/ui/hud.ts`) — verdict unchanged.
