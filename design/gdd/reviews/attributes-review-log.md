# Review log — attributes

## Review — 2026-12-05 — Verdict: NEEDS REVISION
Review mode: lean · Workflow: standard
Scope signal: M
Specialists: none (lean)
Blocking items: 1 | Recommended: 4
Summary: Complete at standard (6/6). One blocker: threshold evaluation timing was undefined and made P2P logs ambiguous. Decision: evaluate at the end of each effect list; F4 and the state table were rewritten, registry entry threshold_crossing updated.
Prior verdict resolved: First review
Findings:
- [BLOCKING][Detailed Rules 9 / Formulas F4] when thresholds are evaluated — fixed (end of effect list)
- [RECOMMENDED][Detailed Rules 9] threshold identity key not stated (entity, rule id)
- [RECOMMENDED][Edge Cases] director-vs-player attribute check not statically decidable for non-player subjects
- [RECOMMENDED][Detailed Rules 7] clamp of position left to GDD 8, add a contract line
- [RECOMMENDED][Tuning Knobs] absent (advisory)
Follow-up (same session): the recommended items were applied too. Defaults chosen without a user decision: `event` effect plays as a "now" loop at end of list (director rule 7, provisional until GDD 9); `min_lead_loops` applies to pack rules only (event-triggers rule 9); nesting limit still reuses `max_chain` (documented only, Open Question 5).
Note: the target GDD is deliberately not stamped. It was revised after this review (blockers fixed in the same session), so the next /design-review must be a full re-review.
Reviewed-Content-Hash: design/registry/entities.yaml 67b1d85ef8a71740fc06be97a076e4fa62c2082c
Reviewed-Content-Hash: .claude/skills/design-review/SKILL.md 4dcc8b81162613c757144532f1b72708ab3ba27f
Reviewed-Content-Hash: design/gdd/game-concept.md b9e8060bf39db1618e195dfabed9ff0b55c5c5c0
Reviewed-Content-Hash: design/gdd/systems-index.md a22cdde0b5d758d4d5f9ddb1282c05554322c445
Reviewed-Content-Hash: design/art/art-bible.md 9bbad6d7d73230a4690d169223b930ca6ad08608
