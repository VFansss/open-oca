# Regista — criteri di accettazione e test

Storia: `production/epics/director/story-003-close-needs-revision.md`. GDD: `design/gdd/director.md`, Acceptance Criteria.
Ogni AC-01…AC-33 con il test che lo verifica (file e titolo). AC-20 è verificato dai test d'architettura: il regista gira in Node
senza DOM, e `src/game` non usa three.js né API del browser. AC-22 e AC-18 girano sia in Node sia nel browser (storie 001 e 002); AC-33 è della storia 001.

| AC | File | Test |
|---|---|---|
| AC-01 | `tests/unit/game/director/director.test.ts` | AC-01: the log opens with matchStarted (seed), roundStarted and three turns in seat order |
| AC-02 | `tests/unit/game/director/director.test.ts` | AC-02: a trapped player is stuck, a skipping one skips, nobody else waits |
| AC-03 | `tests/unit/game/director/director.test.ts` | AC-03: a reroll tile waits for a second roll in the same loop |
| AC-04 | `tests/unit/game/director/director.test.ts` | AC-04: a "now" event during a choice plays, then the same choice comes back |
| AC-05 | `tests/unit/game/director/director.test.ts` | AC-05: a "next" event enters right after the current loop |
| AC-06 | `tests/unit/game/director/director.test.ts` | AC-06: "at the start of round 4" is round 4's first loop; round 2 or 1 is refused |
| AC-07 | `tests/unit/game/director/director.test.ts` | AC-07: "in 3 loops" from the last loop lands third in the next round; drops and "next" move it |
| AC-08 | `tests/unit/game/director/director.test.ts` | AC-08: nested "now" loops resume in reverse order; past max_chain the last becomes "next" |
| AC-09 | `tests/unit/game/director/director.test.ts` | AC-09: a kicked current player's turn falls on return, and so do their planned turns |
| AC-10 | `tests/unit/game/director/director.test.ts` | AC-10: when everybody has left the match is over with reason empty |
| AC-11 | `tests/unit/game/director/director.test.ts` | AC-11: a roll from the wrong player or a choice while rolling is refused, nothing changes |
| AC-12 | `tests/unit/game/director/director.test.ts` | AC-12: timeout applies the default option (1), else option 0; while rolling it rolls |
| AC-13 | `tests/unit/game/director/director.test.ts` | AC-13: in pause a roll is refused; resume brings back await_roll |
| AC-14 | `tests/unit/game/director/director.test.ts` | AC-14: one rule per trigger point fires at its point, in order |
| AC-15 | `tests/unit/game/director/director.test.ts` | AC-15: with max_rounds 3 the match closes before round 4 and planned loops fall |
| AC-16 | `tests/unit/game/director/director.test.ts` | AC-16: with max_chain 6 a chain of 8 linked tiles fires 6 and stops |
| AC-17 | `tests/unit/game/director/director.test.ts` | AC-17: from a group of 12 with r = 0.5 the event at index 6 comes out |
| AC-18 | `tests/unit/game/director/director.test.ts` | AC-18 (and GDD 2 AC-27): the openoca pack with seed 7 ends, and the same seed gives the same log twice |
| AC-18 | `tests/integration/determinism.spec.ts` | AC-18: the openoca match with seed 7 ends on the hash pinned in Node |
| AC-19 | `tests/unit/game/director/director.test.ts` | AC-19: replaying a half match's actions from zero gives the same state at the same seq |
| AC-19 | `tests/unit/game/director/record.test.ts` | the sealed log (ADR-0001): replay and verify |
| AC-20 | `tests/unit/architecture/forbidden-apis.test.ts` | uses no forbidden API |
| AC-20 | `tests/unit/architecture/import-rules.test.ts` | follows the import rules |
| AC-21 | `tests/unit/game/director/director.test.ts` | AC-21: [money −50, move_to 12] fires tile 12 entirely; bankruptcy enters only at the end of the list |
| AC-22 | `tests/unit/game/director/director.test.ts` | AC-22: mulberry32 matches the test vectors of D1 |
| AC-22 | `tests/integration/determinism.spec.ts` | AC-22: mulberry32 gives the D1 test vectors in the browser |
| AC-23 | `tests/unit/game/director/director.test.ts` | AC-23: the tile's event plays before bankruptcy, which plays before a tile_landed "now" rule |
| AC-24 | `tests/unit/game/director/director.test.ts` | AC-24: launches of one point keep their order; a later "next" goes before |
| AC-25 | `tests/unit/game/director/director.test.ts` | AC-25: a round_start "next" with lead 4 enters after the 4 turns; a "now" plays before T1 |
| AC-26 | `tests/unit/game/director/director.test.ts` | AC-26: N = 7 launched at round_end with 2-turn rounds is the last loop of the third round after |
| AC-27 | `tests/unit/game/director/director.test.ts` | AC-27: the end comes after the round_end rules and their "now" loop |
| AC-28 | `tests/unit/game/director/director.test.ts` | AC-28: a demoted "now" from a pack rule enters right after the current loop, not at the lead |
| AC-29 | `tests/unit/game/director/director.test.ts` | AC-29: an event whose subject has finished is drawn, then dropped |
| AC-30 | `tests/unit/game/director/director.test.ts` | AC-30: a trap opens when nobody free is behind; it holds when someone is |
| AC-31 | `tests/unit/game/director/director.test.ts` | AC-31: a launch at round_end or match_start with N = 4 or 1, never before roundStarted |
| AC-32 | `tests/unit/game/director/director.test.ts` | AC-32: an `all` event with movement: everyone first, then the tile rule's loop, then bankruptcy |
| AC-33 | `tests/unit/game/director/director.test.ts` | AC-33: two threshold rules crossed by two players in one `all` event launch R1·P1, R1·P2, R2·P1, R2·P2, in pack order |

Senza test: nessuno.
