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

---

# Re-run — 2026-12-05 (second pass)

GDDs Reviewed: 4 of 4 present · Not read: none · Focus: full · Phase agents: `game-designer` ×2 (read files themselves); Phase 4 in main session.

## Verdict at review time: FAIL (1 blocking) → blocking item fixed in the same session

### Blocking
🔴 **B1-R — "tra N loop" undefined when "subito" loops start inside the current loop.** The first fix counted now-loops, so the count could be reached while the current loop was still suspended. **Resolved (user decision):** only loops that start from the queue count (turns, planned events); now-loops and dropped loops do not; N = 1 is always "prossimo" and the timeline position at launch stays true. Updated director rule 6, D3, AC-07; event-triggers T4, AC-20; registry `scheduled_in_loops`.

### Warnings — resolved in the same session
- ✅ N1 Thresholds at an imprevisto's end-of-list evaluate all thresholds, so a bankruptcy caused by the tile's own effects can fire before `tile_landed` rules (user decision: intended). Director rule 8 steps 1–2, AC-23 and the event-triggers edge case now say so.
- ✅ N2 "Classifica" vs display: attributes uses "schermata dei risultati" for hidden-attribute display.
- ✅ N3 attributes Dependencies: row 11 Vittoria (`position` only).
- ✅ N4 Stale references: event-triggers Cross-References lists director rules 6, 8, 9, 13–14, 17; "va aggiunto" index notes updated; pack-format row 10 includes `min_lead_loops`.
- ✅ N5 Registry `referenced_by`: threshold_crossing + director, chain_depth + event-triggers, attribute_value_bound − pack-format.
- ✅ game-concept.md aligned with settled decisions (Submission, Competence, Achievers).

### Prior items
B2, W1, W2, G3, W7, W11 CLOSED. Still open: W3 (round head ordering), W4 (end check at every loop_end vs round_end rules; also `now` at final round_end), W5 (demoted "subito" vs min_lead_loops), W6 (`current` in pack-format rule 7), W8 (formula prefix clash), W9 (±9 999 and min > max not in pack-format inherited checks), W10 (pack-format AC-29 vs scope note), W12 (index 20→10, system 33).

### Game design (no blocking)
- ⚠️ D1 Event choices are decided by position at the board's ends (trailing player always spends, leader always saves). Resolve in GDD 9 content (position-vs-position or vita-vs-position trade-offs); data-only `cooldown_rounds` if deliberate bankruptcy appears.
- ⚠️ D2 Match length scales with players: ~20 rounds × 12 players ≈ 240 turns in 45 min (~11 s/turn). Resolve in GDD 11 (countdown), 31 (player cap) or 30 (pace).
- ℹ️ vita/fortuna still without consequence (GDD 9); flat surprise pacing; author-side complexity of triggers.

### Scenarios
1 bankruptcy mid-chain — consistent · 2 director surprise with two bankruptcies — consistent · 3 arrival + bankruptcy — resolved (ranking by position) · 4 `reroll` inside a list — open (GDD 8). B1-R came from combining 1 and 2.

### Status after fixes: CONCERNS (warnings W3–W6, W8–W10, W12, D1, D2 open; no blocking item open). A third run should confirm.

---

# Re-run — 2026-12-05 (third pass)

GDDs Reviewed: 4 of 4 present · Not read: none · Focus: full · Phase agents: `game-designer` ×2; Phase 4 in main session.

## Verdict at review time: FAIL (1 blocking) → fixed in the same session

🔴 **B1-R2 — "tra N loop" counter vs queue position.** Not counting dropped loops made the event play later than the timeline showed; later inserts and same-slot ties were undefined. **Resolved (user decision):** positional — the loop is inserted at queue position N after the current loop (projected into the next round if the queue is shorter); afterwards it is an ordinary queue loop (moves up when a loop ahead drops, back when one is inserted ahead; now-loops never enter the queue; a later insert at an occupied slot goes first). Director rule 6, D3, AC-07; event-triggers T4; registry `scheduled_in_loops`.

Also decided in session (user): `min_lead_loops` is **per player** — `N_eff = min(99, max(N, min_lead_loops × G))`, G = players in the match at launch; default 1 (≈ one round), range 0–5. Event-triggers rule 9, T4, AC-11, openoca pack; pack-format inherited checks and AC-29; registry `effective_lead`, `min_lead_loops_default`. Side effect: a surprise launched in the last round never starts, so T5's 4.75/match is a slight overestimate (AC-19 measures it).

## Warnings — fixed in the same session
- ✅ W-N1a attributes rule 9 now states the full order (imprevisti → `tile_landed` → thresholds) and cites director rule 8 steps 1–2.
- ✅ W-N1b every launched imprevisto has an end-of-list evaluation point, even text-only (director rule 8 step 1).
- ✅ W-T2 event-triggers `to` range is 1–9 999; `to < from` is a warning, exempt from the generic range error (AC-05 holds).
- ✅ W-STALE ET T4 "loop avviati" removed; pack-format "Non coperti qui" names GDD 1 and the AC-29 exception; systems-index Dependency Map row 20 lists 10.

## Status
N1–N5, game-concept MDA: CLOSED. Still open (warnings): W3 round-head ordering, W4 end check vs `round_end` (incl. `now` at final round_end), W5 demoted "subito" vs min_lead, W6 `current` in pack-format rule 7, W8 formula prefix clash, W9 ±9 999 / min > max in pack-format inherited checks, W10 (narrowed), W12 system 33. Design: D1 (GDD 9), D2 (GDD 11/30/31), vita/fortuna (GDD 9), Competence line depends on GDD 9.

### Status after fixes: CONCERNS expected — confirm with a fourth run in a clean context.

---

# Re-run — 2026-12-05 (fourth pass)

GDDs Reviewed: 4 of 4 present · Not read: none · Focus: full · Phase agents: `game-designer` ×2 (read the files themselves); Phase 4 in main session. B-N1 and N-W1 re-verified against the GDD text in the main session. Registry used as baseline.

## Verdict: FAIL (2 blocking)

### Blocking
🔴 **B-N1 — Same-slot tie order contradicts.** director.md D3: "un loop già a quel posto scala di uno (l'ultimo inserito va prima)" (registry `scheduled_in_loops` agrees) vs event-triggers.md rule 10 "due lanci nello stesso momento entrano in ordine di lancio" and AC-01 "i loop evento entrano in quell'ordine". Two `round_start` rules A, B with default `next` get the same N_eff: D3 plays B, A; ET plays A, B. Director rule 4 already uses launch order at round head. Options: (a) ties from one trigger point keep launch order, LIFO only for later inserts; (b) LIFO everywhere, rewrite ET rule 10 / AC-01; (c) batch insert per trigger point in written order.

🔴 **S-A (W3 escalated) — `next` / `in_loops` with no current loop.** openoca `director_surprise` is `round_start` + default `next` → N_eff = G. Undefined: `round_start` before or after rule 4 plans turns; where slot 1 is without a current loop; `now` vs events already at round head. The surprise may play before the last turn, after the round, or in the next round. Director AC-07 ("lanciato a fine round") tests this case. Options: (a) slot 1 = queue head, `round_start` after planning; (b) last ended loop counts as current; (c) at player-less points, append after the last planned loop.

### Consistency warnings
- ⚠️ W4 OPEN — final `loop_end` check may end the match before `round_end`; order of `loop_end` rules vs end check undefined; ET "uno `now` sì" at final `round_end` not backed by director rule 14.
- ⚠️ W5 OPEN (half closed: registry now says "pack trigger rules only") — does a pack `now` demoted to "prossimo" by the nesting limit use N_eff? If so a bankrupt player plays ~a round with money ≤ 0.
- ⚠️ W6 OPEN — pack-format rule 7 `current` "(chi sta giocando il loop)" vs director rule 9; `all` "(tutti)" vs "in gara".
- ⚠️ W9 OPEN — `min > max`, ±9 999 not in pack-format inherited checks; `attribute` effect `min > max` unchecked; `at_most -10000` error (attributes) vs warning (pack-format); no AC tests the ±9 999 validator error.
- ⚠️ W12 OPEN, wider — system 33 missing in director/pack-format downstream, index Dependency Map, bottleneck list, Categories row; risk table says "32 sistemi".
- ⚠️ N-W1 — D3 projection "`N − pianificati − 1` dopo l'ultimo loop" is off by one under rule 6's meaning of "posto" (N = 3, p = 0 → slot 2; AC-07/T4 say 3). Becomes blocking if read literally.
- ⚠️ N-W2 — projection beyond one round undefined; G counts finished players but rounds plan only racers, so late-match `next` breaks "circa un giro dopo"; N_eff up to 60 spans several rounds.
- ⚠️ N-W3 — ET AC-20 "`in_loops 3` → 3° posto" ignores min lead (default + ≥4 players → 4th).
- ⚠️ N-W4 — `cooldown_rounds: 1` "non ha effetto" is false outside match/round points (T3 makes it once per round); validator warning discourages a real brake.
- ⚠️ N-W5 — director.md "tranne il 2 e il 4, nessuno di questi GDD esiste ancora" is stale; no Cross-References row for event-triggers.
- ⚠️ N-W6 — director.md "come dice l'indice" for 7, 13, 31 depending on 1; index does not list it.
- ⚠️ N-W7 — subject of an `event` effect inside an `all` event loop undefined (director rule 7).
- ⚠️ N-W8 — gone subject: ET draws the event (one RNG call) then drops; director states read as drop without draw → possible log divergence (rule 17).

### Info
W8 now cosmetic (labels clash, all citations carry the GDD) · W10 CLOSED · registry `attribute_change` range should be ±19 998 (`set`) · `launch.round` has no range · `matchOver.dropped` vs events still projected · T5 silent on min lead.

## Game design (no blocking)
- ⚠️ H1 (D1, sharper) — money is only a bankruptcy buffer; vita/fortuna costs are free, so options costing them are strictly dominant; no guideline that option 0 (timeout default) is the safe one.
- ⚠️ H2 (vita/fortuna, re-scoped) — only `attribute_threshold` rules can give them weight; openoca's written triggers (GDD 10) have none. Not only a GDD 9 gap.
- ⚠️ H3 (D2, wider) — ~20 rounds regardless of G: ~20 min at 2 players, 240 turns at 12; 45 min holds at 4–5.
- ⚠️ H4 (new) — `trap` can deadlock (single-player, other player past it, all racers trapped) unless `max_rounds` is set. Constraint for GDD 7 / 11.
- ⚠️ H7 (new) — no player-to-player effect; Fellowship (aesthetic #2) has no mechanical support.
- ℹ️ flat pacing (≈2.25 surprises on a 30-tile map) · surprises always at round boundary (depends on S-A) · author-side trigger complexity · ET Overview "in mezzo al turno" only true for bankruptcy · attention budget 3 (OK) · single progression loop (position) · no anti-pillar violations.

## Scenarios (5)
1. Round-start surprise with N_eff = G — **blocking** (S-A).
2. `now` at final `round_end` — warning (W4).
3. `all` surprise moving every player onto tiles — ⚠️ new: `reroll` / `move_again` for a target inside an event loop has no turn or roll (GDD 8 constraint); `event` subject undefined (N-W7).
4. Late match with finished players — warning (N-W2).
5. Bankruptcy inside an `all` event / multiple bankruptcies — consistent.

## GDDs flagged for revision
| GDD | Reason | Type | Priority |
|---|---|---|---|
| director.md | B-N1, S-A/W3, W4, W5, N-W1, N-W2, N-W5, N-W6, N-W8 | Consistency | Blocking |
| event-triggers.md | B-N1, S-A, N-W2, N-W3, N-W4, N-W8; H2 | Consistency | Blocking |
| pack-format.md | W6, W9, W12 | Consistency | Warning |
| systems-index.md | W12, N-W6 | Consistency | Warning |
| attributes.md | W9, H2 | Design Theory | Warning |

Systems index: all four GDDs already `Needs Revision`; unchanged.

### Required actions before re-running
1. B-N1: one tie rule for same-slot launches; align D3, registry, ET rule 10, AC-01.
2. S-A: define `round_start` vs turn planning and slot 1 with no current loop; fix AC-07.

## Fourth pass — fixes applied in the same session

- ✅ B-N1, S-A, N-W1, N-W2, W4, W5, N-W3, N-W5, N-W6, N-W8 — director.md / event-triggers.md / registry (commit 1ff113d). User decisions: same-trigger-point ties keep launch order, a later insert goes first; `round_start` runs after turn planning and the first queued loop acts as current; projection rest = N − planned, carried round to round; G counts racing players only; end check after `loop_end` rules and their `now` loops, `max_rounds` only before planning a round. Defaults: a demoted `now` skips the min lead; draw before drop; `event` effect inside an `all` event has no subject (director Open Question 6).
- ✅ W6 — pack-format rule 7: `current` is the loop's subject named by the launcher (GDD 1 rule 9); `all` is every player in the race.
- ✅ W9 — pack-format inherited checks: `min > max` (attribute or `attribute` effect), `initial` out of range and anything beyond ±9 999 are errors (the bound beats the threshold warning); AC-30; registry `attribute_value_bound` referenced by pack-format.
- ✅ N-W4 — `cooldown_rounds: 1` warns only at `match_start` / `round_start` / `round_end` (event-triggers, pack-format, AC-30).
- ✅ H4 — trap deadlock (user decision): at the start of a trapped player's turn, if no other free racer is behind them the trap opens (`trapReleased`, `unreachable`); director rule 7, AC-02, AC-30; constraint for GDD 7.
- ⏸ H2 — vita/fortuna consequences deferred by the user: they stay in the pack for future use (attributes Open Question 5). The concept's MVP hypothesis still names them.

Still open, non-blocking: W12, N-W6 (index), N-W7 content (GDD 8/9), H1, H3, H5–H8, I-1–I-5.

### Status after fixes: CONCERNS expected — confirm with a fifth run in a clean context.

---

# Re-run — 2026-12-05 (fifth pass)

GDDs Reviewed: 4 of 4 present · Not read: none · Focus: full · Phase agents: `game-designer` ×2 (read the files themselves, as in pass 4); Phase 4 in main session. B5-1 found independently by the Phase 2 agent and the main session. Registry used as baseline.

## Verdict: FAIL (2 blocking)

### Blocking
🔴 **B5-1 — Relative launch with an empty queue (`round_end`, `match_start`): rule 6 vs D3 disagree by one slot.** director.md rule 6 "Da dove si conta" (and ET Edge Cases, registry `scheduled_in_loops` note): with an empty queue "fa da corrente il primo loop del round successivo". D3: `pianificati = 0` → `resto = N` → slot `resto` of the new round. `round_end`, 4 racers, N_eff = 4: rule 6 → [T1, T2, T3, T4, E]; D3 → [T1, T2, T3, E, T4]. With N = 1, D3's `N ≤ pianificati + 1` branch says "entra subito al posto 1" of an empty queue (a third answer, before the next round is planned). AC-26 ("N = 7 lanciato a fine round") passes under D3, fails under rule 6. The queue is always empty at `round_end` and `match_start`, so every relative launch there is affected (openoca's two rules are not). Options: (a) keep rule 6, add the empty-queue case to D3 (`resto = N + 1`), reword AC-26 to `loop_end`, add a `round_end` AC; (b) keep D3 (last ended loop is current), rewrite rule 6, ET edge case, registry; (c) validator error for `next` / `in_loops` at `match_start` / `round_end`.

🔴 **S5-1 — `all` event that moves pawns (scenario).** attributes.md Edge Cases / director rule 8: in an `all` event thresholds are evaluated "una volta, dopo l'ultimo bersaglio"; director rule 8 also: "Se una lista ne fa scattare un'altra, si valuta alla fine di ciascuna, la più interna per prima"; ET Edge Cases: every arrival, "anche con i movimenti degli eventi `all`", is its own `tile_landed`. When P1's move lands on a tile with effects, the end of that inner list is an evaluation point: P2's bankruptcy (or a `tile_landed` `now`) can fire before P3 receives the effect — attributes AC-15 fails in that setup. Also undefined: effect-major vs target-major application in an `all` event. pack-format already allows `move` in `all` events. Options: (a) inner lists of an `all` event defer thresholds and `now` rules until after the last target; (b) declare target-major order with evaluation at each inner list, rewrite AC-15; (c) forbid movement effects in `all` events until GDD 8/9.

### Consistency warnings
- ⚠️ W5-1 (new) — attributes.md rule 9 says thresholds are evaluated "infine", after `tile_landed`; director rule 8 step 1 and AC-23 evaluate all thresholds already at each imprevisto's end of list. Implementing from attributes fails AC-23. Fix: one clause or drop the order sentence and point to GDD 1 rule 8.
- ⚠️ W5-2 (new) — multi-target threshold order (seat-then-rule vs rule-then-seat) unspecified (attributes Edge Cases, director rule 8 step 2, ET Edge Cases). Pick one in director rule 8, add an AC.
- ⚠️ W5-3 (new) — `now` vs `next` from the same trigger point: tie rule (launch order) vs "now goes to the queue head" + rule 14 give different orders; rule 6 says both "i subito non entrano mai nella coda" and "va in testa alla coda".
- ⚠️ W5-4 (new) — director AC-07 doesn't say whether N is effective: as a pack rule with default `min_lead_loops 1` and 4 racers it gives [T1, T2, T3, E, T4]. Pin the fixture (`min_lead_loops 0` or master launch).
- ⚠️ W12 STILL OPEN — system 33 missing from Categories row, Dependency Map, bottleneck list, director / pack-format downstream; "32 sistemi" in the risk table.

### Info
I-1 `attribute_change` applied range ±19 998 with `set` · I-2 `launch.round` has no range · I-3 T5 / AC-19 count "fires", not "plays" · I-4 "pila" vs "coda" wording · I-5 "subito" in/out of the queue wording · I-6 pack-format "Non coperti qui" lists GDD 4 as a `rules.json` owner · I-7 index item 4 "Include la regola di bancarotta" (now a GDD 10 rule) · I-8 index design-order row "33 | 33" · I-9 registry `effective_lead.referenced_by` lacks director.md · I-10 `round` of a `now` loop at `match_start` · I-11 `director_surprise` lands at round end only with no head-of-round events · I-12 AC order (director AC-30, attributes AC-15).

## Game design (no blocking)
- ⚠️ H1 STILL OPEN — vita/fortuna costs are free, so options paid with them dominate; no guideline that option 0 (timeout default) is the cautious one; GDD 12 "difficult" AI trivially picks the free option. Owner: GDD 9 content guidelines.
- ⚠️ H2 STILL OPEN (deferred) — concept MVP hypothesis, Required #3 and Key Dynamics still name vita/fortuna; the MVP playtest will only test money. Narrow the concept text or hide/omit them in the MVP pack.
- ⚠️ H3 STILL OPEN — ~20 rounds regardless of G: ~20 min at 2, ~2 h at 12; T5 assumes 63 tiles while the prototype map has ~30 (R ≈ 10, E ≈ 2.25). Owners: GDD 11, 30, 31.
- ⚠️ H7 STILL OPEN — no player-to-player effect; Fellowship rests on `all` events and trap release.
- ✅ H4 RESOLVED (director rule 7).
- ℹ️ New: N-H1 rational play makes bankruptcy hit mostly trailing players (intended, measure) · N-H2 trap wait uncapped, a bankruptcy behind stretches it (constraint GDD 7) · N-H3 `unreachable` release is engine logic, not pack data (document as invariant) · N-H4 ranking ties need a rule (constraint GDD 11) · N-H5 MVP says 2–4 players, art bible up to 12. Prior info (ET "in mezzo al turno", flat pacing, author-side complexity) unchanged; H5, H6, H8 were never defined in pass 4.
- Clean: single progression loop, attention budget 3, no anti-pillar violation, pillar mapping per GDD, fantasy coherence (apart from H1/H2/H7).

## Scenarios (6)
1. `all` director surprise with money loss and movement — **blocking** (S5-1); ℹ️ trapped player moved by an `all` event: still trapped? (constraint GDD 7).
2. Choice resolved by `timeout` near 0 money — mechanically consistent (rules 8, 11); design risk H1.
3. 2 players, A trapped, B bankrupt behind — consistent with rule 7; N-H2.
4. Late match, one racer left (G = 1) — consistent (surprise after the single turn; trap opens every turn).
5. Last round with `max_rounds` and `round_end` `now` — consistent (rule 14, AC-27); ranking tie N-H4.
6. Relative launch at `round_end` / `match_start` — **blocking** (B5-1).

## GDDs flagged for revision
| GDD | Reason | Type | Priority |
|---|---|---|---|
| director.md | B5-1, S5-1, W5-2, W5-3, W5-4, W12 | Consistency | Blocking |
| event-triggers.md | B5-1 (Edge Cases), I-2, I-3, I-11 | Consistency | Blocking |
| attributes.md | S5-1, W5-1, W5-2; H1, H2 | Consistency | Blocking |
| pack-format.md | W12, I-6 | Consistency | Warning |
| systems-index.md | W12, I-7, I-8 | Consistency | Warning |

### Required actions before re-running
1. B5-1: one rule for relative launches with an empty queue; align rule 6, D3, ET Edge Cases, registry and AC-26.
2. S5-1: define effect order in an `all` event and when thresholds / `now` rules are evaluated when it moves pawns; align director rule 8, attributes Edge Cases and AC-15, ET Edge Cases.

## Fifth pass — fixes applied in the same session

- ✅ W5-1, W12 (index part), I-6, I-7, I-9 — quick fixes (commit 37690fc). I-8 was a false positive (design-order table: order column + system number).
- ✅ B5-1 (user decision): at `match_start` and `round_end` the queue is empty and there is no current loop; relative launches count as from the loop that just ended — always projected with `resto = N`, N = 1 is the first loop of the next round. `round_start` keeps "first queued loop acts as current". director rule 6 and D3, ET Edge Cases, registry `scheduled_in_loops`; AC-26 now says `round_end`; new director AC-31.
- ✅ S5-1 (user decision): in an `all` event each target, in seat order, receives the whole list and completes its moves and tile chains before the next; `tile_landed` rules are evaluated on arrival (non-`now` launches enter there); `event`-effect imprevisti of reached tiles and `now` launches are set aside, and thresholds are not evaluated at inner list ends. After the last target one end-of-list boundary runs (step 1 set-aside imprevisti, step 2 set-aside `now` launches then thresholds). director rule 8 ("Evento `all`"), attributes rule 9 and Edge Cases, ET Edge Cases; new director AC-32; attributes AC-15 unchanged.

Still open, non-blocking: W5-2, W5-3, W5-4, W12 (director / pack-format downstream rows for 33), I-1–I-5, I-10–I-12, H1, H2, H3, H7, N-H1–N-H5.

### Status after fixes: CONCERNS expected — confirm with a sixth run in a clean context.

---

# Re-run — 2026-12-05 (sixth pass)

GDDs Reviewed: 4 of 4 present · Not read: none · Focus: full · Phase agents: `game-designer` ×2 (read the files themselves, as in passes 4–5); Phase 4 in main session. Registry used as baseline; no value conflicts.

## Verdict: CONCERNS (no blocking)

### Fix verification
- ✅ B5-1 consistent: director rule 6 "Da dove si conta", D3 Output Range, ET Edge Cases, registry `scheduled_in_loops`. AC-31 (N = 4 → [T1, T2, T3, E, T4]) and AC-26 (7 → 5 → 3 = k + 1) walked.
- ✅ S5-1 consistent: director rule 8 "Evento `all`" and "Soglie" exception, attributes rule 9 and Edge Cases, ET "Punti e catene". AC-32 and attributes AC-15 walked.

### Consistency warnings
- ⚠️ W6-1 (new) — director rule 6 "Lanciare a `round_end` dà quindi lo stesso posto che lanciare al `loop_end` dell'ultimo loop" holds only for N_eff ≥ 2. With N_eff = 1 at the last `loop_end`, D3 (`N ≤ pianificati + 1`) inserts the event in round R, before the `round_end` rules; at `round_end` it is projected into round R+1 (dropped if `max_rounds` ends the match). Reachable with a master "prossimo", `min_lead_loops 0`, or G = 1. Fix: restrict the sentence or state the exception.
- ⚠️ W6-2 / H9 (new, opened by S5-1) — director rule 8 sets aside the imprevisti of `event` effects on tiles reached in an `all` event; rule 7 says "in un evento `all` non c'è soggetto, e un evento `current` estratto così cade". A surprise that moves a pawn onto "?" silently drops a `current` card (Pillar 2), while a `tile_landed` rule on the same tile has the arriving player as subject (ET rule 3). Fix: the set-aside imprevisto keeps the arriving player as `current` (closes Open Question 6 for this case); add a variant to AC-32.
- ⚠️ W5-4 STILL OPEN, wider — AC-07 and now AC-31 ("con N = 1 è [evento, T1, T2, T3, T4]") don't pin `min_lead_loops`; a `round_end` / `match_start` launch is always a pack rule, so with the default and 4 racers N_eff = 4 → [T1, T2, T3, E, T4]. Fix: `min_lead_loops 0` in both fixtures.
- ⚠️ W5-3 STILL OPEN — `now` + `next` from the same point: ET rule 10 (launch order) vs "now in testa alla coda" + rule 14.
- ⚠️ W5-2 STILL OPEN (narrowed) — multi-target threshold order seat-then-rule vs rule-then-seat; no AC.
- ⚠️ W12 STILL OPEN — no row for system 33 in director.md and pack-format.md "A valle" tables.

### Info
I-new-1 attributes Cross-References table lacks director.md / event-triggers.md · I-new-2 index rows 12 and 14 don't list 10 (ET lists them downstream) · I-new-3 D4 chain depth per target or per loop in an `all` event · I-1, I-2, I-3, I-4, I-5, I-10, I-11, I-12 unchanged.

## Game design (no blocking)
- ⚠️ H1, H2, H7 STILL OPEN (unchanged).
- ⚠️ H3 changed: duration part lowered to Info (game-brief: "la durata … è indicativa"); T5 "63 caselle" vs prototype ~30 still a Warning for GDD 11/30/31.
- ℹ️ H10 (new) — seat order decides who reaches a tile first in a moving `all` event; constraint for GDD 7 or randomize seats (director OQ 3, GDD 31).
- ℹ️ H11 (new) — set-aside imprevisti play in a burst after a 4-target `all` event; GDD 20 timeline should tie each card to its tile and pawn.
- N-H1–N-H5 unchanged. Clean: single progression loop (position), attention budget 4, no anti-pillar violation, fantasy coherent apart from H1/H2/H7/H9.

## Scenarios (6)
1. `all` surprise moves a pawn onto an imprevisto tile — W6-2 / H9.
2. N = 1 at the last `loop_end` vs at `round_end` — W6-1.
3. `director_surprise` with head-of-round events — I-11.
4. `now` + `next` from the same point — W5-3.
5. G = 1, surprise at `round_start` — consistent ([T1, E]).
6. AC-32 / attributes AC-15 walked — consistent.

## GDDs flagged for revision (Warning; systems index not changed — user decision)
| GDD | Reason | Type | Priority |
|---|---|---|---|
| director.md | W6-1, W6-2/H9, W5-2, W5-3, W5-4, W12, I-new-3 | Consistency | Warning |
| event-triggers.md | I-2, I-3, I-11 | Consistency | Warning |
| attributes.md | W5-2, I-new-1; H1, H2 | Consistency / Design | Warning |
| pack-format.md | W12 | Consistency | Warning |
| systems-index.md | I-4, I-new-2 | Consistency | Warning |

## Sixth pass — fixes applied 2026-12-06 (after the MVP GDDs were written)

- ✅ W6-1 — director rule 6: the `round_end` = last `loop_end` sentence holds for N effettivo ≥ 2; the N = 1 exception is stated.
- ✅ W6-2 / H9 — director rule 7: in an `all` event the set-aside imprevisto keeps the target as `current` (as the code does: `deferredEvents` carry `subject`); Open Question 6 closed with GDD 8 rules 7–8 and GDD 9 rule 7.
- ✅ W5-2 — director rule 8: thresholds rule by rule, then players in seat order, then the director (as `thresholds()` does); AC-33.
- ✅ W5-4 — AC-07 and AC-31 pin `min_lead_loops 0`.
- ✅ W12 — system 33 in the downstream tables of director.md and pack-format.md.
- Director Open Question 1 closed by GDD 9 (uniform draw; weights deferred).

- ✅ W5-3 — event-triggers rule 10: a `now` plays at the boundary, before every `next` / `in_loops` of the same point; launch order holds among launches going to the same place.

Still open: I-items, H1, H2, H7, H10, H11.
