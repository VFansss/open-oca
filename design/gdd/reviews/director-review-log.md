# Review log — director

## Review — 2026-12-05 — Verdict: NEEDS REVISION
Review mode: lean · Workflow: standard
Scope signal: L
Specialists: none (lean)
Blocking items: 3 | Recommended: 4
Summary: Complete at standard (6/6). Blockers: two definitions of 'tra N loop', contradiction with GDD 10 on a past launch round, and undefined interleaving of 'now' loops inside an effect list. All fixed (started-loops count, next-round rule for pack rules, end-of-list boundary).
Prior verdict resolved: First review
Findings:
- [BLOCKING][Detailed Rules 6 / Formulas D3] 'tra N loop' positional vs started — fixed (started)
- [BLOCKING][Edge Cases] past-round launch contradicted GDD 10 — fixed (next round for pack rules)
- [BLOCKING][Detailed Rules 8] where a 'subito' loop may interrupt — fixed (end of effect list)
- [RECOMMENDED][Formulas D1] no known-answer vectors for mulberry32
- [RECOMMENDED][Edge Cases] nesting limit reuses max_chain
- [RECOMMENDED][States] dropped-actor wording differs between planned and suspended loops
- [RECOMMENDED][Detailed Rules 7] moment of the `event` effect not fixed
Follow-up (same session): the recommended items were applied too. Defaults chosen without a user decision: `event` effect plays as a "now" loop at end of list (director rule 7, provisional until GDD 9); `min_lead_loops` applies to pack rules only (event-triggers rule 9); nesting limit still reuses `max_chain` (documented only, Open Question 5).
Note: the target GDD is deliberately not stamped. It was revised after this review (blockers fixed in the same session), so the next /design-review must be a full re-review.
Reviewed-Content-Hash: design/registry/entities.yaml 67b1d85ef8a71740fc06be97a076e4fa62c2082c
Reviewed-Content-Hash: .claude/skills/design-review/SKILL.md 4dcc8b81162613c757144532f1b72708ab3ba27f
Reviewed-Content-Hash: design/gdd/game-concept.md b9e8060bf39db1618e195dfabed9ff0b55c5c5c0
Reviewed-Content-Hash: design/gdd/systems-index.md a22cdde0b5d758d4d5f9ddb1282c05554322c445
Reviewed-Content-Hash: design/art/art-bible.md 9bbad6d7d73230a4690d169223b930ca6ad08608

## Review — 2026-12-05 — Verdict: NEEDS REVISION
Review mode: lean · Workflow: standard
Scope signal: L
Specialists: none (lean)
Blocking items: 5 | Recommended: 4
Summary: Full re-review after the fourth cross-GDD pass. 6/6 required sections; registry values consistent. Blockers were all queue/end ordering gaps (tie order, count origin with no current loop, D3 off-by-one and single-round projection, end-check order). All fixed in the same session with user decisions.
Prior verdict resolved: Yes
Findings:
- [BLOCKING][Formulas D3 / Rule 6] same-slot tie order contradicted ET rule 10 — fixed: same trigger point keeps launch order, later insert goes first
- [BLOCKING][Rules 4, 6, 13] count origin with no current loop — fixed: round_start after planning, first queued loop acts as current (openoca surprise ends the round)
- [BLOCKING][Formulas D3] projection off by one — fixed: rest = N − pianificati, worked example
- [BLOCKING][Formulas D3] projection beyond one round — fixed: rest carries round to round; ET T4 G counts racing players only
- [BLOCKING][Rule 14] end-check order — fixed: rules → their now loops → check; max_rounds only before planning a round
- [RECOMMENDED][Edge Cases] demoted subito vs min lead — fixed: right after current, no min lead
- [RECOMMENDED][States] draw-before-drop for gone subjects — fixed: draw then drop if current (AC-29)
- [RECOMMENDED][Rule 7] event-effect subject inside an all event — provisional default, Open Question 6
- [RECOMMENDED][Interactions / Dependencies / Cross-References] stale notes — fixed; ACs reordered, AC-24–29 added
Note: the target GDD is deliberately not stamped (revised after this review); the next /design-review must be a full re-review.
Reviewed-Content-Hash: design/registry/entities.yaml 33037c8b7f799c594641211ccced1ad85ba324b9
Reviewed-Content-Hash: .claude/skills/design-review/SKILL.md 4dcc8b81162613c757144532f1b72708ab3ba27f
Reviewed-Content-Hash: design/gdd/event-triggers.md ce43bc4b435cacdd999efe4b52ba6c2f11c36e7b
Reviewed-Content-Hash: design/gdd/game-concept.md b8a5b666f042e6287a49e6b57d8956de7049c9e4
Reviewed-Content-Hash: design/gdd/systems-index.md 8e95e2d8d2dd00f769c20c879e2e638d57e75e85
Reviewed-Content-Hash: design/gdd/attributes.md f1486dd639659eea0fd9d926588bb93bef54c20e
Reviewed-Content-Hash: design/gdd/pack-format.md c061861fcf580832d34bf50e2f7d9d00c9b4e5c5
