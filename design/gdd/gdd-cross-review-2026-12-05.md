# Cross-GDD Review Report

Date: 2026-12-05
GDDs Reviewed: 4 of 4 present
Not read: none
Focus: full (consistency + design theory + scenarios)
Systems Covered: 2 Formato dei pack, 4 Attributi ed entità, 1 Regista globale, 10 Regole di innesco
Phase agents: Phase 2 and Phase 3 by `game-designer` sub-agents (they read the files themselves); Phase 4 in the main session.
Registry: populated; no value conflicts (referenced_by gaps listed under W-REG).

---

## Consistency Issues

### Blocking

🔴 **B1 — "Tra N loop": off-by-one between documents**
- director.md rule 6: "N = 1 equivale a 'prossimo'" (N−1 loops before the event).
- director.md D3 example and AC-07: "parte *dopo il terzo* loop" (N loops before); event-triggers.md T4 example: "entra dopo 3 loop" (N before).
- event-triggers.md AC-11 "parte al 3° loop dopo il corrente" and AC-20 "al 3° posto" (N−1 before).
- Options: (a) the event is the N-th loop to start (keeps N=1 ≡ prossimo; fix D3, AC-07, T4); (b) N loops start before it (fix rule 6, ET AC-11, AC-20). Add a worked queue example to D3 either way.

🔴 **B2 — Log entries after `matchOver`**
- director.md Edge Cases + AC-15: at `matchOver` planned/suspended loops drop, "registrati nel log come caduti".
- event-triggers.md AC-16: "nel log non c'è nulla dopo `matchOver`".
- Options: (a) log drops before `matchOver`; (b) drops inside the `matchOver` entry; (c) relax ET AC-16.

### Warnings
- ⚠️ W1 Order at the same end-of-list boundary: `event`-effect "now" (director rule 7) vs threshold "now" (rule 8).
- ⚠️ W2 When a `tile_landed` `now` fires (before/after the tile's effects); same for `now` at `loop_end` (ET rule 8).
- ⚠️ W3 Round head: `now` at `round_start` vs events scheduled "all'inizio del round R" (director rule 4); `next` at `round_end` with `min_lead_loops 0` has no current loop (rule 6).
- ⚠️ W4 Director rule 14 checks end at every `loop_end`: if GDD 11 ends at the last loop, `round_end` rules never run (contradicts ET). Constraint for GDD 11.
- ⚠️ W5 A "subito" demoted to "prossimo" past the nesting limit: does `min_lead_loops` apply? Registry `effective_lead` lacks "pack rules only".
- ⚠️ W6 `current` defined two ways: pack-format rule 7 "chi sta giocando il loop" vs director rule 9 / ET rule 3 "soggetto indicato da chi lancia".
- ⚠️ W7 "Pausa" = cooldown in ET (rule 6, T3, states) and = command pause in director/ET edge case. Rename the cooldown (e.g. "ricarica").
- ⚠️ W8 Formula prefix clash: pack-format D1–D6 vs director D1–D4; ET cites "GDD 1, D4" as the nesting limit, but D4 counts tiles in a chain.
- ⚠️ W9 Validator ownership: `min > max` and the ±9 999 bound (initial/min/max/delta/set/N) are not in pack-format's inherited checks; out-of-range threshold is warning in attributes/pack-format but generic "fuori intervallo" error in ET.
- ⚠️ W10 pack-format AC-29 tests rules.json ranges while its "Non coperti qui" note says rules.json blocks belong to the owning GDDs.
- ⚠️ W11 Stale text in pack-format: three places still say GDD 1, 4, 10 do not exist; interactions row 10 omits `min_lead_loops`.
- ⚠️ W12 Systems index: 20 Timeline does not list 10; system 33 Ghost has no reciprocal link in 1 and 2.
- ⚠️ W-REG Registry `referenced_by` incomplete: `max_chain_default`, `min_lead_loops_default`, `attribute_value_bound` (pack-format), `attribute_change`/`random_delta` (director); `effective_lead` notes scope.

---

## Game Design Issues

### Blocking
None.

### Warnings
- ⚠️ G1 Bankruptcy cost depends on distance from start: `move_to 0` + `set 100` (= initial money) is nearly free near the start and match-losing for the leader; the F1 clamp makes poverty a discount; no cooldown. Options: (A) move back a fixed number of tiles; (B) reset to 0 money; (C) cooldown or ranking penalty; (D) accept as Pillar 2 scene and document.
- ⚠️ G2 attributes.md "Valori estremi e cicli" calls bankruptcy "un ciclo che riequilibra … smorzato dal ritorno alla partenza": the return is the cost, not the damper. Rewrite or change the rule (G1).
- ✅ G1–G2 resolved 2026-12-05 (user decision): bankruptcy's position-dependent cost is an intended catch-up mechanic (Pillar 2), not a defect. attributes.md "Valori estremi e cicli" rewritten to say so; abuse by repeated bankruptcy is handled in data via `cooldown_rounds` if playtests show it.
- ✅ W1, W2, G3 resolved 2026-12-05 (user decisions): at an end-of-list boundary the list's `event` loops play first, then `tile_landed` rules, then thresholds (director rule 8, AC-23); a `tile_landed` `now` starts after the tile's effects, a `now` at `loop_end` goes to the queue head; attributes (money included) play no role in victory or ranking — position only (attributes, systems-index). Scenario 3's ranking question is closed by the same decision.
- (resolved above) G3 Money's role in winning undefined (tie-break / win condition / pack choice) — decide in GDD 11.
- ℹ️ G4 vita / fortuna have no consequence in any written GDD (GDD 9).
- ℹ️ G5 Flat pacing of `director_surprise` (25% from round 2); a pack can add a late-game rule with existing data.
- ℹ️ G6 "NOT simulazione complessa": light for players; heavy for pack authors (14 optional fields per trigger) — provide templates.
- ℹ️ G7 Overview intents coherent; Player Fantasy sections absent (advisory at standard).
- No anti-pillar violations; Pillars 3 and 5 strongly served.

---

## Cross-System Scenario Issues

Scenarios walked: 4
1. Bankruptcy mid-chain (tile `money −50, move_to 12`)
2. Director surprise `all` causing two bankruptcies
3. Arrival and bankruptcy in the same effect list
4. `reroll` / `move_again` inside an effect list

### Blockers
None beyond B1/B2.

### Warnings
- ⚠️ Scenario 3 — attributes, director, event-triggers, GDD 11: bankruptcy loop drops (`loopDropped`) because the subject finished; the winner arrives with money ≤ 0. Unspecified whether thresholds are evaluated for finished players and how negative money ranks. Fix in GDD 11 / attributes.
- ⚠️ Scenario 4 — director, GDD 8: undefined whether `await_roll` from `reroll` interrupts a list (splitting the threshold evaluation point) or starts after it. Fix in GDD 8 or as a director constraint now.
- ⚠️ Scenario 2 — W1 ordering applies when an `all` event also contains an `event` effect.

### Info
- ℹ️ Scenario 1 — consistent (attributes AC-15, director AC-21, ET AC-07). By decision, an intermediate 0 compensated within the list does not trigger bankruptcy; the pills will still show it.
- ℹ️ Scenario 2 — multiple bankruptcies run sequentially, seat order then rule order.

---

## GDDs Flagged for Revision

| GDD | Reason | Type | Priority |
|-----|--------|------|----------|
| director.md | B1, B2; W1, W3, W4, W5 | Consistency | Blocking |
| event-triggers.md | B1, B2; W2, W7, W8 | Consistency | Blocking |
| pack-format.md | W6, W9, W10, W11 | Consistency | Warning |
| attributes.md | G1, G2; Scenario 3 | Design Theory | Warning |

---

## Verdict: FAIL

### Required actions before re-running
1. director.md + event-triggers.md: pick one meaning of "tra N loop" (B1) and align rule 6, D3, AC-07, T4, ET AC-11, AC-20; add a worked example to D3.
2. director.md + event-triggers.md: decide how dropped loops at `matchOver` are logged (B2) and align director Edge Cases/AC-15 with ET AC-16.
