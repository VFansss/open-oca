# Review log — pack-format

## Review — 2026-12-05 — Verdict: NEEDS REVISION
Review mode: lean · Workflow: standard
Scope signal: L
Specialists: none (lean)
Blocking items: 4 | Recommended: 5
Summary: Complete at standard (6/6). Blockers were cross-document contracts: option `default`, `min_lead_loops` in rules.json, undefined theme colour keys for D2-D6, and no range rule for `move_to`. All four were fixed in the same session (colour-key contract added in rule 9). Colour examples D1-D4, D6 recomputed and correct.
Prior verdict resolved: First review
Findings:
- [BLOCKING][Detailed Rules 7] event option `default` used by director but absent from schema — fixed
- [BLOCKING][Detailed Rules 9] `min_lead_loops` missing from rules.json blocks — fixed
- [BLOCKING][Formulas D2-D6] theme colour keys depend on unwritten GDD 32 — fixed (contract in rule 9)
- [BLOCKING][Edge Cases] AC-14 expects move_to range error with no rule — fixed
- [RECOMMENDED][Edge Cases] validator checks owned by other GDDs not listed here
- [RECOMMENDED][Detailed Rules 7] group convention omits `bankruptcy`
- [RECOMMENDED][Acceptance Criteria] AC-09 needs a duplicate-key-aware parser, say so
- [RECOMMENDED][Acceptance Criteria] AC-28 scope of the 100 ms measure undefined
- [RECOMMENDED][Detailed Rules 4] `move_again` vs `reroll` overlap; no AC for skip/trap/event
Follow-up (same session): the recommended items were applied too. Defaults chosen without a user decision: `event` effect plays as a "now" loop at end of list (director rule 7, provisional until GDD 9); `min_lead_loops` applies to pack rules only (event-triggers rule 9); nesting limit still reuses `max_chain` (documented only, Open Question 5).
Note: the target GDD is deliberately not stamped. It was revised after this review (blockers fixed in the same session), so the next /design-review must be a full re-review.
Reviewed-Content-Hash: design/registry/entities.yaml 67b1d85ef8a71740fc06be97a076e4fa62c2082c
Reviewed-Content-Hash: .claude/skills/design-review/SKILL.md 4dcc8b81162613c757144532f1b72708ab3ba27f
Reviewed-Content-Hash: design/gdd/game-concept.md b9e8060bf39db1618e195dfabed9ff0b55c5c5c0
Reviewed-Content-Hash: design/gdd/systems-index.md a22cdde0b5d758d4d5f9ddb1282c05554322c445
Reviewed-Content-Hash: design/art/art-bible.md 9bbad6d7d73230a4690d169223b930ca6ad08608
