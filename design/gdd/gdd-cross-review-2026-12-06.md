# Cross-GDD Review Report

Date: 2026-12-06
GDDs Reviewed: 23 of 23 present (coverage partial, see below)
Not read: none refused. Partly covered: camera.md and asset-pipeline.md (consistency pass read only their Dependencies); design pass did not read asset-pipeline, camera, localization, pack-loading, performance, screens, settings, themes beyond grep.
Focus: full (consistency + design theory + scenarios)
Systems Covered: 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 17, 18, 20, 21, 22, 25, 26, 27, 30, 31, 32

Method note: the 23 GDDs were too large to paste into the phase agents, so both
`game-designer` agents read the files themselves (as in passes 4–6 of the
2026-12-05 review). Both agents hit their turn limit once and were resumed;
the consistency agent wrote its report from what it had read. Main session
verified C-1, C-2, C-3, C-4 and D-6/H2 against the files and the code.
Registry used as baseline.

---

## Consistency Issues

### Blocking

🔴 **C-1 — Ranking breaks ties by money, against the 2026-12-05 decision.**
victory.md rule 9.4 ("poi per il primo attributo del pack … `money`") and AC-05
vs attributes.md Interactions row 11, Edge Cases and resolved Open Question 3
("Gli attributi, soldi compresi, non contano per vittoria e classifica … Vincolo
per il GDD 11"). The code (`endMatch`) also uses the attribute. Options: (a) drop
rule 9.4, ties by seat order (or shared rank), fix AC-05 and the code; (b) the
user reverses the decision and attributes.md changes in three places.

🔴 **C-2 — `rules.exact_finish` missing from the pack format.** dice-movement
rule 4 / AC-02, board rule 8, victory Edge Cases use it; pack-format rule 9 lists
the `rules.json` blocks without it, and rule 3 says an unknown key is an error.
The code schema has it. Fix: add `exact_finish` (bool, owner GDD 8) to
pack-format rule 9.

🔴 **C-3 — Timeline shows no event group, GDD 10 requires it.** event-triggers
rule 7, UI Requirements and AC-20 ("colore e icona del gruppo") vs timeline
rules 3 and 5 (one grey star, "Regista", "Sorpresa") and themes rule 9 (grey is
the only neutral of the timeline). AC-20 cannot pass. Options: (a) a look per
group in `events.json` (colour/icon) defined by GDD 2/32; (b) rewrite GDD 10
rule 7, UI and AC-20 (and events-cards rule 2) to the single grey star.

🔴 **C-4 — `move_to` onto its own tile: two opposite rules.** board Edge Cases
("nessuno spostamento, nessuna catena") and pack-format Edge Cases ("non fa
nulla") vs dice-movement Edge Cases and the code (`moved` with `from = to`, the
landing fires again up to `max_chain`; validator warns `move_to_self`). Replays
depend on it. Fix: pick one; the code matches GDD 8, so the cheapest fix is
board and pack-format.

### Warnings

- ⚠️ **C-5** — Pack loading from a file is MVP in GDD 3 (rule 1, rule 12, AC-09; pack-format UI 5) but lobby.md and screens rule 10 have no picker ("dopo l'MVP"). Move to VS in GDD 3, or add it to GDD 31.
- ⚠️ **C-6** — Pack error screen specified twice: pack-format UI 1–4 (title, 20 problems, "Gioca con il pack openoca", "Copia i problemi") vs screens rule 3 (other title, no buttons).
- ⚠️ **C-7** — director rule 1 expects time of day, seed, `matchId` from the lobby; `MatchSetup` has `{ seats, turbo, theme }`, the seed is the fixed `config.json` one; director Open Question 3 (random seats, owner GDD 31) unanswered.
- ⚠️ **C-8** — "Performance mode" defined three ways: rendering rule 10 (= `?cheap=1`: half resolution, no shadows), performance rule 5 and settings rule 2 (sun shadow + fake contact shadow).
- ⚠️ **C-9** — When a player arrives: victory rule 1 (at loop end) vs events-cards Edge Cases, dice-movement rule 4, board rule 8 (immediately).
- ⚠️ **C-10** — Which events wait for `ack`: director rule 7 (text-only events) vs events-cards rule 5 and HUD rule 5 (every `current` event without options).
- ⚠️ **C-11** — Settings screen: screens rule 10 says after MVP, its own Open Question says MVP; settings, themes, performance assume it exists.
- ⚠️ **C-12** — `wait_for_me` (settings rule 2, owner 30) is never mentioned by presentation-pacing.
- ⚠️ **C-13** — Theme asset folders: pack-format rule 2 (pawns, markers, props, dice, ui) vs themes rule 1 (`models/`, `textures/`).
- ⚠️ **C-14** — UI text contrast: pack-format defers the pairs to GDD 32, themes.md does not define them but AC-05 requires 4.5:1; registry `ui_text_contrast_min` source is pack-format.
- ⚠️ **C-15** — Dependency directions inverted: ai.md "A valle 30, 31" (they feed the AI); rendering.md "A valle 27" (27 constrains 17); rendering misses 25 upstream.
- ⚠️ **C-16** — One-way links: players ↔ 11, 20; pack-loading ↔ 32, 22, 26, 27; board ↔ 12, 20, 21, 32 and 1; dice-movement ↔ 17, 21, 30; events-cards ↔ 20, 30; victory ↔ 20, 21; themes ↔ 22, 27; lobby ↔ 12.
- ⚠️ **C-17** — systems-index "Depends On" out of date: 9 (+8), 11 (+8, 13), 12 (+8, 13), 20 (+13, 32), 21 (+9, 18), 22 (+2, 3, 21, 25, 30), 31 (+32).
- ⚠️ **C-18** — event-triggers still marks GDD 9 *provvisorio*, 7 and 13 as "non ancora scritti", AC-19/AC-20 "differiti"; Open Question 2 (owner GDD 9) unanswered.
- ⚠️ **C-19** — director line 277 "nessuno di questi GDD esiste ancora"; Cross-References table lacks the 12 new GDDs.
- ⚠️ **C-20** — pack-format lines 278–280 same stale note; AC note about size limits (now in pack-loading AC-02/03); Open Questions 2 and 5 answered elsewhere.
- ⚠️ **C-21** — localization: "Finché il suo GDD manca" (25), "GDD 30 (non ancora scritto)", "pack-format regola 10, 80 caratteri, `blank_text`" not in pack-format (probably ADR-0002).
- ⚠️ **C-22** — Open questions parked on GDD 21/22 not answered there (attributes OQ 2, victory OQ 1, performance OQ 3, timeline OQ 2).

### Info

C-23 trapped label "Bloccato/Fermo" (board) vs "in trappola" (HUD) · C-24 HUD OQ 1 already decided by pacing rule 8 · C-25 dice OQ 2 answered by rendering rule 11; rendering OQ 2 covered by themes · C-26 "movimento ridotto" is a media query, not a setting · C-27 local pause (controller) vs director `pause` command: say they differ · C-28 victory N 1–6 vs players N ≤ 12 · C-29 "Sorpresa, per chi o per tutti" unknowable before the draw in a mixed group · C-30 AI scores hidden attributes; ai Edge Case "scende sotto zero" vs `money` min 0 (it is clamped at 0) · C-31 "`deferredEvents`" is a code name, director says "mette da parte" · C-32 registry has none of the new GDDs' constants.

---

## Game Design Issues

### Blocking

🔴 **D-2 — Every match is the same (blocks playtesting).** lobby rule 10: the seed
is `config.json` (1), AI seed + 1; seat order fixed with "Tu" at seat 0. Same
line-up → same dice, same draws; seat 0 always moves first and wins every
seat-order tie (H10, S-4). A second playtest match replays the first. Fix: random
seed per match, shown for replay; shuffle seats (closes director OQ 3, H10).

### Warnings

- ⚠️ **D-1 — Option 0 wins every two-option event.** Hard AI scores (tile_worth 10, skip_cost 30, reroll_worth 25): wishing-well +10/0, peddler 0/0, innkeeper +5/0, forest +25/0, guard-dog −20/−20, fortune-teller +15/0, cart +20/0 → option 0 in 7 of 7. A human who always pays loses ≈ 3.4 money and gains ≈ 1.2 tiles per draw; money buys only bankruptcy safety. No event has a cautious `default`. The AI is blind to the landing tile (forest from 53 → skeleton 58). Concept risk: "serve che le scelte contino". Options: real costs, money at stake (D-6), hard-AI money check, 1-tile lookahead, cautious `default`.
- ⚠️ **D-3 — Money has no stake; bankruptcy rare** (estimate < 10 % per player per match; tiles net 0 per lap, chance ≈ −3.4 per draw). The user wants bankruptcy as a scene: more sinks or costs in data if it should happen.
- ⚠️ **D-4 — Matches last ≈ 8–12 min, not ≈ 45** (≈ 15–17 rounds for the winner of 4; ≈ 30 s per round; ≈ 6 turns stuck near the exact finish). Fix the concept number or lengthen through data (`max_rounds`, board, `win: percent`).
- ⚠️ **D-5 — AI cards are long**: `reading_words_per_second` 1.5 → wishing-well ≈ 19.7 s vs a 2.75 s turn. Suggest 2.5–3 words/s and a cap near 8 s (GDD 30 OQ 1).
- ⚠️ **D-6 — Money tie-break** = C-1 (design side: the only place money matters today).
- ⚠️ **D-7 — Pillar 3/5:** AI weights are engine config but encode openoca's money scale (ai rule 9; make them engine defaults overridable in `rules.json`, `ai_worth` per attribute); the bankruptcy hop is keyed on the pack id `bankrupt` (rendering rule 5; derive the arc from the move or a data flag, not the id).
- ⚠️ **H2 changed** — vita/fortuna are gone from `attributes.json` (only `position`, `money`), but game-concept (MVP hypothesis, Required, Key Dynamics) and attributes OQ 5 still name them.

### Info

D-8 attention budget 3 in a chance turn (passes) · D-9 one progression loop (position) · D-10 texts: innkeeper-bet reads backwards; "Festa del paese" vs "Festa di paese" titles · H1 changed (now money, see D-1) · H3 measured (D-4) · H7 still open (no player-to-player effect) · H10 worse (D-2) · H11 narrowed (cards keep the subject; timeline ties nothing to tile/pawn; P(≥ 2 deferred cards after a moving `all`) ≈ 17 %).

All D-3/D-4 numbers are hand estimates; a seeded headless simulation would confirm them.

---

## Cross-System Scenario Issues

Scenarios walked: 5 — S-1 bankruptcy during an `all` event with a victim in the well · S-2 AI goose chain into a chance choice · S-3 trap + skip in the timeline · S-4 exact finish during an `all` carriage ride · S-5 pause during an AI choice card.

### Warnings

- ⚠️ **S-1 — Bankruptcy in the well is a free +100** (1, 4, 7, 9, 10). `bankrupt` = `move_to 0` + `money set 100`; board rule 6: a trapped pawn is not moved by event moves → stays at 31 with 100, card says "torni alla partenza". Contradictory messaging. Fix: a generic data flag on `move_to` (e.g. frees from the trap), or bankruptcy releases the trap; add an AC.
- ⚠️ **S-2 — Is an imprevisto from your own tile "in turn"?** (8, 9, 1). GDD 8 rule 7: `move_again` does nothing "fuori da un turno"; the code looks for the turn on the stack, so an event loop pushed during the turn **is** in turn. State it in GDD 8/9 with an AC; chain depth across the event loop (I-new-3) still unstated.
- ⚠️ **S-3 — Skip marker on a turn spent escaping a trap** (7, 20). board rule 6: trap before skip; timeline rule 4 marks turns while `skip` > 0 → a trapped player shows a skip on a turn they will roll. No trap marker in the timeline although board Interactions expects one.
- ⚠️ **S-4 — Seat order decides 1st and 2nd in a simultaneous arrival** (11, 13, 31) — see D-2.

### Info

- ℹ️ **S-5** — pause during an AI card: consistent (controller stops, bar freezes, AI waits); whether Space inside the pause menu also triggers "Avanti" was not checked.

---

## GDDs Flagged for Revision

| GDD | Reason | Type | Priority |
|---|---|---|---|
| victory.md | C-1, C-9, C-16, C-22, S-4 | Consistency | Blocking |
| pack-format.md | C-2, C-4, C-6, C-13, C-14, C-20 | Consistency | Blocking |
| event-triggers.md | C-3, C-18 | Consistency | Blocking |
| timeline.md | C-3, C-16, C-17, C-22, C-29, S-3 | Consistency | Blocking |
| board.md | C-4, C-9, C-16, C-23, S-1, S-3 | Consistency | Blocking |
| lobby.md | D-2, C-5, C-7, C-16 | Design | Blocking |
| dice-movement.md | C-2, C-9, C-16, C-25, S-2 | Consistency | Warning |
| events-cards.md | D-1, C-9, C-10, C-18, C-31, S-2, D-10 | Design / Consistency | Warning |
| ai.md | D-1, D-7, C-15, C-16, C-30 | Design | Warning |
| attributes.md, game-concept.md | C-1 (option b), H2, D-4, C-22 | Consistency / Design | Warning |
| director.md | C-7, C-10, C-19 | Consistency | Warning |
| rendering.md | D-7, C-8, C-15, C-16 | Pillar 5 / Consistency | Warning |
| presentation-pacing.md | D-5, C-12, C-16, C-26, C-27 | Tuning / Consistency | Warning |
| screens.md, settings.md, themes.md, performance.md | C-6, C-8, C-11, C-12, C-13, C-14, C-22 | Consistency | Warning |
| pack-loading.md, localization.md, players.md, hud.md | C-5, C-16, C-21, C-23, C-24 | Consistency | Warning |
| systems-index.md, registry | C-17, C-14, C-32 | Consistency | Warning |

---

## Verdict: FAIL

4 blocking consistency issues (C-1 to C-4) and 1 blocking design issue (D-2).

Coverage limits (do not read as clean): camera.md and asset-pipeline.md were not
checked for consistency beyond their Dependencies; eight GDDs were outside the
design pass (above); 2e was not run on the colour formulas, camera or asset
pipeline.

### Required actions before re-running

1. C-1: decide money tie-break (drop rule 9.4 or reverse the decision) — victory.md, attributes.md, code.
2. C-2: add `exact_finish` to pack-format rule 9.
3. C-3: decide group look in the timeline (per-group look, or rewrite GDD 10 rule 7 / UI / AC-20).
4. C-4: one rule for `move_to` onto its own tile — board.md and pack-format.md to match GDD 8 and the code (or the reverse).
5. D-2: random seed per match and seat order policy in lobby.md (and director OQ 3).

---

## Fixes applied 2026-12-06 (same session, user decisions)

- ✅ C-1 / D-6 — user: "vince chi arriva prima, i soldi sono solo un mezzo". victory rule 9: left last, arrival order, position, seat order; AC-05 rewritten; `endMatch` no longer reads attributes (commit 8319761, regression test watched failing).
- ✅ D-2 — user: the first seat starts first; the seed is random except in tests. `matchSeed` (?seed=, config seed in a manual check, else crypto random); lobby rule 10b, AC-08, AC-09; director OQ 3 closed (commit 73c169f; unit and e2e tests watched failing). H10 / S-4 stay as designed: seat order breaks simultaneous arrivals.
- ✅ C-2 — pack-format rule 9 lists `exact_finish` (owner GDD 8).
- ✅ C-4 — board and pack-format Edge Cases now match GDD 8 and the code: `move_to` onto its own tile lands again (chain up to `max_chain`), validator warns `move_to_self`.
- ✅ C-3 — option A with core defaults (user 2026-12-06): `config.json` `event_groups` gives every group an icon and colour, the theme may override or extend per field (`theme.json` `event_groups`, icons by name only); the timeline draws the group until the event is drawn. GDD 20 rule 5 + AC-08/09, GDD 10 AC-20 no longer deferred, GDD 32 rule 2b, GDD 2, GDD 9 rule 10.
- ✅ S-1 — user: bankruptcy in the well takes you out and back to the start, written in the pack. New effect `release` (frees the subject from its trap, `trapReleased` reason `effect`); openoca `bankrupt` = `release`, `move_to 0`, `money set 100`. board rule 6 + AC-10, pack-format effect table, attributes rule; director tests watched failing; seed-7 hash re-pinned (the chain starts from the pack hash).
