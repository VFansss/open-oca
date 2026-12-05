# Review log — event-triggers

## Review — 2026-12-05 — Verdict: NEEDS REVISION
Review mode: lean · Workflow: standard
Scope signal: M
Specialists: none (lean)
Blocking items: 2 | Recommended: 4
Summary: Complete at standard (6/6). Blockers: AC-08 contradicted D2 (an extra chance-1 rule launches an event that draws from the RNG) and the past-round rule disagreed with the director. Both fixed (spy-generator AC; next-round rule).
Prior verdict resolved: First review
Findings:
- [BLOCKING][Acceptance Criteria AC-08] 'other draws identical' impossible with an extra launching rule — fixed
- [BLOCKING][Edge Cases] past launch round vs director — fixed (director aligned)
- [RECOMMENDED][Detailed Rules 9] min_lead_loops scope vs master launches (GDD 29)
- [RECOMMENDED][Acceptance Criteria] AC-19/AC-20 depend on unwritten GDDs, mark deferred
- [RECOMMENDED][Edge Cases] order of round_end vs end-of-game check
- [RECOMMENDED][Detailed Rules 5] cooldown_rounds 1 has no effect, warn
Follow-up (same session): the recommended items were applied too. Defaults chosen without a user decision: `event` effect plays as a "now" loop at end of list (director rule 7, provisional until GDD 9); `min_lead_loops` applies to pack rules only (event-triggers rule 9); nesting limit still reuses `max_chain` (documented only, Open Question 5).
Note: the target GDD is deliberately not stamped. It was revised after this review (blockers fixed in the same session), so the next /design-review must be a full re-review.
Reviewed-Content-Hash: design/registry/entities.yaml 67b1d85ef8a71740fc06be97a076e4fa62c2082c
Reviewed-Content-Hash: .claude/skills/design-review/SKILL.md 4dcc8b81162613c757144532f1b72708ab3ba27f
Reviewed-Content-Hash: design/gdd/game-concept.md b9e8060bf39db1618e195dfabed9ff0b55c5c5c0
Reviewed-Content-Hash: design/gdd/systems-index.md a22cdde0b5d758d4d5f9ddb1282c05554322c445
Reviewed-Content-Hash: design/art/art-bible.md 9bbad6d7d73230a4690d169223b930ca6ad08608
