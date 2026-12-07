# Cross-GDD Review Report — re-run

Date: 2026-12-06 (second run, after the fixes of the first run the same day)
Previous run: [gdd-cross-review-2026-12-06.md](gdd-cross-review-2026-12-06.md) — FAIL, 5 blockers, all fixed since (see its "Fixes applied").
GDDs Reviewed: 23 of 23 present (coverage partial, see below)
Not read: none refused or empty. Partly covered: the consistency pass did not re-check C-17, C-22…C-27, C-31 and did not re-run 2e (no formula changed); 2b/2f were targeted at the areas the fixes touched. The design pass read director, timeline, lobby, board by section only. Numbers in D2-* are hand estimates (no seeded headless simulation).
Focus: full (consistency + design theory + scenarios)
Systems Covered: 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 17, 18, 20, 21, 22, 25, 26, 27, 30, 31, 32

Method note: the GDDs (~420 KB) were too large to paste, so three `game-designer`
agents (consistency, design theory, scenarios) read the files and the code
themselves. The consistency agent hit its turn limit once and was resumed to
write its findings. Main session verified C2-1, C2-6 and D-4 against the files.
Registry used as baseline.

---

## Fix verification (first run's blockers)

All landed in the GDDs and match the code: C-1 (ranking never uses money), D-2
(random seed, seat order = turn order), C-2 (`exact_finish`), C-4 (`move_to`
onto its own tile), C-3 (event group look, core defaults + theme override), S-1
(`release` effect; openoca `bankrupt` = release, move_to 0, money set 100).
Residue of C-3, S-1, D-2 is listed below as C2-1, C2-2, C2-3, C2-6, C2-9.

## Prior consistency warnings C-5 … C-32 — status

| ID | Status | Evidence |
|---|---|---|
| C-5 | still open | screens rule 10 (line 73–74) still lists "scelta del pack" after MVP |
| C-6 | still open | screens rule 3 (line 49) "Nessun pulsante" unchanged |
| C-7 | partly fixed | seed + OQ 3 done; director rule 1 (line 47) still expects time of day and `matchId` from the lobby; `matchId` is built in src/main.ts, `timeOfDay` never passed |
| C-8 | still open | rendering rule 10 (half res, no shadows) vs performance rule 5 / settings line 49 (sun shadow + fake contact shadow) |
| C-9 | still open | victory rule 1 "alla fine di un loop" unchanged |
| C-10 | still open | director line 118 ("evento di solo testo") vs events-cards rule 5 ("Un evento con `effects` aspetta una conferma") |
| C-11 | still open | screens rule 10 "Le schermate dopo l'MVP. Impostazioni…" |
| C-12 | still open | `wait_for_me` only in settings (lines 48, 99, 169); presentation-pacing never mentions it |
| C-13 | still open | pack-format line 66 (pawns, markers, props, dice, ui) vs themes rule 1 (`models/`, `textures/`) |
| C-14 | still open | pack-format line 229 defers UI pairs to GDD 32; themes defines none, themes AC (line 205) requires 4.5:1 |
| C-15 | still open | ai.md "A valle: 30 Ritmo, 31 Lobby" while pacing lists 12 downstream; rendering "A valle 27" while performance lists 17 downstream; rendering lacks 25 upstream |
| C-16 | still open (most pairs) | e.g. players lacks 11, 20 downstream; pack-loading lacks 22, 27, 32 downstream; timeline lacks 7, 9, 11 upstream; rendering/HUD/pacing lack 8; pacing lacks 9; HUD lacks 11; screens lacks 32 upstream; AI lacks 7 upstream |
| C-17 | not checked | — |
| C-18 | partly fixed | AC-20 fixed; still "*provvisorio*" at event-triggers lines 17, 183, 344, 391; "GDD non ancora scritti" line 395; AC-19 "(differito finché non esistono i GDD 8, 9, 11, 12, 13)" line 503 — all exist now |
| C-19 | still open | director line 277 "nessuno di questi GDD esiste ancora"; Cross-References (503–511) lists only systems-index, 2, 4, 10, concept |
| C-20 | still open | pack-format lines 283–285 same stale note; Dependencies table header "Finché il suo GDD manca" (line 519) |
| C-21 | still open | localization line 163 "Finché il suo GDD manca", line 188 "GDD 30 (non ancora scritto)" |
| C-22 | not checked | — |
| C-23 … C-27 | not checked | — |
| C-28 | still open | themes Formulas "i posti sono al massimo 6 (oggi)"; players OQ up to 12 |
| C-29 | still open | timeline rule 3 "per chi o per tutti", rule 7 "e per chi" |
| C-30 | still open | ai.md line 130 "scende sotto zero" (money min 0) |
| C-31 | not checked | — |
| C-32 | still open | registry has no effect vocabulary, `event_groups`, `exact_finish`, AI weights or pacing constants |


## Consistency Issues (new)


**Blocking:** none.

**C2-1 — Warning (2c/2f) — timeline still says "Sorpresa" for an unstarted event.** timeline rule 3 ("Prima mostra "Sorpresa", per chi o per tutti"), rule 7 ("evento non iniziato: "Sorpresa" e per chi"), Edge Case ("Se si apre la card di un evento futuro: "Sorpresa"") and AC-03 ("mostra "Sorpresa" e non il titolo") vs rule 5 ("Aperto, il dettaglio dice il nome del gruppo e "che cosa sarà si scopre quando arriva"") and the code: hud.ts line 469 titles an unstarted event loop with the group label ("Imprevisto", "Regista", "Bancarotta"); the string `surprise` ("Evento a sorpresa") is used only for non-event loops. AC-03 cannot pass as written. Options: (a) rewrite rule 3, rule 7, Edge Case, AC-03 to "group name + 'che cosa sarà…'"; (b) change the code so the title is "Sorpresa" and the group shows only as icon.

**C2-2 — Info (2c) — timeline Game Feel (line 151):** "una stella grigia tra me e Bruna" — events now show the group look ("?" purple for `events`). Update the example.

**C2-3 — Info (2b) — two loop kinds share one look.** timeline rule 5: director command = "una stella nel grigio del regista, "Regista""; the `director` event group default = `star`, no colour (→ director grey), label `group_director` "Regista" (config.json line 22, ui_strings_it line 66). A queued director-group event and a director command are indistinguishable in the timeline. Options: distinct icon or label for one of them; or state it is intended.

**C2-4 — Warning (2a) — timeline upstream misses the systems its new rules use.** timeline Dependencies "A monte: 1, 5, 10, 30, 13, 32" — rule 3 and rule 5 depend on GDD 9 (draw timing, groups; events-cards lists 20 downstream), rule 4 on GDD 7 (`skip` counter, Cross-References row), rule 7 / Interactions on GDD 11 (`max_rounds`; victory lists 20 downstream). Add 7, 9, 11 upstream.

**C2-5 — Warning (2d) — core `event_groups` defaults written in three GDDs, no owner named.** The default values (`events` "?" `#7a55c8`, `director` star, `bankruptcy` broken coin `#c8372d`, fallback colour = theme `director`, label `group_<id>` → `group_default`) are spelled out in timeline rule 5, themes rule 2b and (by reference) events-cards rule 10; config.json holds the knob. Neither GDD lists `event_groups` in its Tuning Knobs as owner. Options: (a) GDD 20 owns the core defaults (Tuning Knobs row), GDD 32 owns only the theme override; (b) GDD 32 owns both; the others link instead of repeating values.

**C2-6 — Warning (2c) — AI scoring ignores the new `release` effect.** ai.md line 46: "Formulas (`trap`, `move_again`, `event`) valgono 0"; the score table (lines ~100–106) has no `release` row. pack-format rule 4 now has 9 effects. Options: add `release` = 0 explicitly; or give it a worth (escaping a trap is valuable to a trapped AI).

**C2-7 — Warning (2a) — new one-way links not in C-16.** themes upstream lacks 5 Localizzazione (localization lists 32 downstream; themes rule 2 `name` and 2b `label` are pack text) and 27 Prestazioni (performance lists 32 downstream; themes rule 9 cites the GDD 27 budget). pack-loading upstream lists only 2, but localization and asset-pipeline both list 3 downstream. camera upstream lacks 27 (performance lists 18 downstream). director says 7, 13, 31 are "contratti … senza dipendenza dichiarata" (line 468–469) while board lists 1 upstream and lobby lists 1 downstream.

**C2-8 — Info (2c) — theme validator codes live only in themes.md.** `event_group_icon_unknown` (error) and `event_group_unknown` (warning) are defined in themes rule 2b and implemented (validate.ts 548–550, pack_problems.json 81–82); pack-format (which runs the validator, rule 9 / AC list) has no AC for them. Fine if GDD 32 owns them; add an AC there or in GDD 2.

**C2-9 — Info (2c) — director still describes the old seed origin.** Tuning row "seed | … | data file (configurazione della lobby)" (line 294) and Edge Case "Se la lobby non fornisce un seed: lo genera la lobby" (line 446) vs lobby 10b (always a fresh crypto seed; `config.json` only with `?manual=1`, `?seed=` in tests). Reword to point at lobby 10b.

**C2-10 — Info (2c) — `matchId` and time of day have no source GDD.** director rule 1 (line 47) expects both from the lobby; lobby Interactions row 1 gives only "i giocatori, il seed"; code builds `matchId` in src/main.ts and never passes `timeOfDay`, so `time_of_day` trigger conditions (event-triggers rule 6) can never be true in MVP. Options: lobby owns `matchId` (and states time of day is absent in MVP), or director rule 1 says main/play layer supplies them.


---

## Game Design Issues

### Prior D-items — status

- D-1 OPEN. events.json unchanged. ai.md Formulas still `tile_worth` 10 / `skip_cost` 30 / `reroll_worth` 25; ai.md Core Rule 5 "A punteggio uguale vince la prima opzione" → option 0 wins or ties in 7/7 choice events (peddler 0/0 and guard-dog −20/−20 are ties). No event has `default`. AI still blind to landing tile (ai rule 8: sees only "le opzioni della card, la sua posizione, la lunghezza del tabellone"). ai.md OQ "Il livello difficile considera i soldi disponibili" still open.
- D-2 CLOSED (matchSeed, lobby 10b).
- D-3 OPEN. No faucet/sink changed. Recount: forced chance events net +60 over 16 (≈ +3.75/draw), choice costs −135 if always paying; director group 4 faucets (+20 +10 +15 +5) vs 1 sink (−20) → ≈ +3.75 per director event per player at 0.25/round. Starting 100, a player reaches 0 essentially only by a voluntary purchase (see D2-1).
- D-4 OPEN. game-concept Core Identity "~45 minuti per partita", Session-Level "Una partita da ~45 minuti", Anti-Pillar "una partita resta sui 45 minuti", MVP "divertente per ~45 minuti"; systems-index MVP row and row 30 "contro una partita di ~45 minuti". Measured ≈ 8–12 min (4 players) not reconciled.
- D-5 OPEN. events-cards Formulas: `reading_words_per_second` 1,5, `reading_extra_seconds` 3, no cap; own example "Pioggia improvvisa … la card resta 12,3 s" for a 1-skip card.
- D-6 CLOSED (with C-1).
- D-7 OPEN, both halves. ai.md rule 9: "Sono del motore, non del pack: un pack non cambia il modo di giocare dell'IA" (Pillar 3/5). rendering.md rule 5: "Il salto della bancarotta è ancora più alto (2,4) … la scena confronta la causa con `bankrupt` … oggi il salto alto non scatta mai" — still id-keyed and now also means the intended bankruptcy scene has no visual punctuation.
- D-8 INFO unchanged (passes for 2–4; see D2-5 for 12 players).
- D-9 INFO unchanged (one progression loop: position).
- D-10 OPEN. innkeeper-bet text "L'oste scommette 20 monete che non tiri un altro dado subito" vs "Accetta (-20, tiri ancora)" still reads backwards; `village-feast` "Festa di paese" vs director `stroke-of-luck` "Festa del paese" (a lottery) still near-identical titles.
- H2 OPEN. game-concept Key Dynamics "(soldi, vita, fortuna)", Core Mechanics 3, MVP item 3 "attributi (soldi, vita, fortuna)"; attributes.md Overview "soldi, vita, fortuna, sfacciataggine" and fantasy line "perdere un punto di vita per salvare un turno"; systems-index item 4 "(soldi, vita, fortuna…)". attributes.json has only position, money.
- S-1 CLOSED (release effect).

### New issues

#### Blocking
None.

#### Warnings

**D2-1 — The only realistic road to bankruptcy is a choice whose card hides the consequence (3c, 3d, 3g).** Because faucets outpace forced sinks (D-3), money falls to 0 mainly when a player picks a paid option with balance ≤ cost (rules.json trigger `at_most: 0`, attributes.json `min: 0`): e.g. 40 coins + peddler "Compra la mappa (-40, avanti di 4)" → 0 → `bankrupt` → `move_to 0`. events-cards rule 9: the label is "una convenzione del pack, il gioco non la genera" — nothing warns "this bankrupts you". Conflicts with attributes.md Game Feel "così il giocatore non si sente imbrogliato" and makes the intended drama self-inflicted rather than "l'imprevisto fa la storia". Hard AI does it deterministically (peddler tie → option 0; ai.md Edge Case "Se l'IA ha 5 soldi e l'opzione costa 40: oggi non lo considera"). Options: (a) card/HUD shows the post-choice balance or a bankruptcy marker on an option that would trigger the threshold (engine-generic: preview threshold triggers); (b) accept as intended drama and state it in events-cards Edge Cases + an AC; (c) move bankruptcy pressure to forced sinks (data) so it comes from imprevisti, not misclicks.

**D2-2 — Obvious optimal human policy: "pay whenever balance > cost" (3c).** Money's only function is bankruptcy insurance (victory rule 9 no longer reads it; no shop, no gate). Its value is therefore ≈ 0 above the largest single hit and huge near 0 — a step function, while every option prices money linearly. Result: every choice is a non-choice except when near bankruptcy; guard-dog is the one real dilemma and there the human optimum (pay −20, money worthless) differs from hard AI (runs −2, tie rule). Concept risk game-concept Design Risks "serve che le scelte contino"; events-cards Game Feel "la scelta conta (soldi contro caselle)". Distinct from D-1 (AI tie rule) — this is the human side. Options: give money a second use in data (a tile/event that is only good if you can pay, e.g. a toll that blocks or skips if you can't; a choice priced in turns not coins), make costs scale with a risk (move `min`/`max` ranges so paying is a gamble), or accept that Challenge is priority 8 and choices are flavour — then say so in game-concept.

**D2-3 — AI difficulty levels are nearly indistinguishable, and hard is not monotonic (3e).** Estimate (≈ 13/63 chance tiles, ≈ 16 turns for the winner, 7/16 choice events → ≈ 1,4 choices per player per match): tiles gained per choice ≈ 2,7 (hard, ai.md scoring) vs ≈ 1,36 (easy, uniform) → ≈ 1,9 tiles per match ≈ half a die roll; normal (`normal_mistake` 0,2 → 0,9 of best, ai.md Formulas) is ≈ 0,2 tiles from hard. Hard can be worse than easy near 0 coins (D2-1). lobby Overview "sceglie un livello" is a visible choice with no perceivable effect (false choice, SDT autonomy). Options: (a) widen the gap in data — hard gets money awareness + 1-tile lookahead, easy prefers the empty option; (b) reframe levels as personalities (ai.md OQ "Personalità per archetipo") so the difference is legible flavour, not strength; (c) hide the level selector in the MVP lobby (Pillar 1: one step less).

**D2-4 — Director event density scales inversely with player count (3a, 3f Pillar 2).** rules.json `director_surprise`: `round_start`, `chance` 0,25. Per player-turn the rate is 0,25 / N: 1 per 8 turns at 2 players, 1 per 48 at 12. The main source of shared "scenes" (all `all`-target) nearly vanishes in the 12-player case the game advertises, while round length grows. No GDD states the intended rate. Options: a trigger keyed per turn instead of per round, `chance` scaled by player count via a data field (engine-generic), or document 2–4 as the tuning target and accept the 12-player dilution.

#### Info

- **D2-5 — Attention at 12 players (3b).** hud.md rule 2–3: one row per player with tile, state, attributes (≤ 3) → 12 rows plus timeline, card, toast. A director `all` move (`headwind` −2, `carriage-ride` +2, `pothole` −1) lands 12 pawns, each able to defer a chance/goose loop (events-cards rule 7); prior H11 ≈ 17 % for ≥ 2 deferred cards at 4 players will be far higher at 12, producing a burst of back-to-back cards at 12,3 s each (D-5). Consider a cap or batching rule for deferred cards from one `all` event; playtest at 8–12.
- **D2-6 — Bankruptcy refill can be a net gain near the start (3d).** `bankrupt` sets money to 100 regardless of debt; a player at tile ≤ 2 with ≤ 10 coins loses ≤ 4 tiles and gains up to 100 coins by buying the wishing well. Harmless while money is worthless (D2-2); becomes an exploit in any pack where money buys progress. Note in pack-format/attributes Edge Cases as a pack-author caution, or offer `set` vs `delta` guidance.
- **D2-7 — Results screen invites reading money as score (3g).** victory.md Game Feel "Chi perde vede subito la sua posizione e i soldi, così ha una storia da raccontare". Fine as narrative; make sure the column is visibly not a ranking key (order/labeling) to stay coherent with "vince chi arriva prima".
- **D2-8 — Director group is a net faucet (3d).** events.json `director`: money +20, +10, +15, +5, −20 → mean +6/event among money events; movement +2, −2, −1 → mean −1/3 tile. The director pushes the economy away from the bankruptcy scene the concept wants (game-concept Submission "la bancarotta può riportarti alla partenza: è una scena voluta"). Part of D-3's fix space.
- **3f pillar scan:** no new anti-pillar violation found; `release` effect (S-1 fix) is generic and data-driven, consistent with Pillar 5. Pillar 1/4 not assessed for design (technical).
- **3a:** still a single progression loop (position); money is subordinate and never competes for attention (D-9). No loop competition issue beyond D2-2.


---

## Cross-System Scenario Issues

Scenarios walked: 7 — S2-1 freed from the well inside an `all` move · S2-2 reroll/move_again outside a turn · S2-3 arrival then bankruptcy in the same list · S2-4 event for a subject who finished or left · S2-5 bankruptcy keeps skips · S2-6 director surprise in the arrival round · S2-7 pause/turbo during an `all` card.

### Status of earlier findings

- **S-2: still OPEN (Warning), partly clarified.** Director rule 7 now says an `event` effect plays "dentro il turno, che riprende dopo (GDD 9)", which implies an imprevisto from your own tile is "in turn". But GDD 8 rules 7–8 ("Fuori da un turno (un evento senza turno) … non fa nulla") and GDD 9 Edge Cases ("`reroll` o `move_again` fuori da un turno (evento del regista): non fanno nulla") still do not define "in turn". The code's test is `turnOf(pid)`: the subject's turn loop is somewhere on the stack (859–863). There is no AC for a `reroll` from an imprevisto inside your own turn, and chain depth across the event loop was not re-checked. S2-2 below shows what this costs the player.
- **S-3: still OPEN (Warning), unchanged.** Timeline rule 4 and its Formulas line ("i primi `s` suoi turni non iniziati … hanno il divieto") still ignore the trap. The code's `willSkip` (386–392, 425–427) counts only `p.skip`, while `begin()` (728–739) checks the trap before the skip. With the openoca well (`escape: even`) the trapped player rolls on the turn marked "Turno saltato", and the turn that is really skipped shows no mark. The timeline still has no trap marker, although board.md Interactions (line 125) lists "20 Timeline, 21 HUD | turni saltati, stato in trappola".

### New scenarios

#### S2-1 ⚠️ Warning: being freed from the well inside an `all` move depends on seat order (board 6, director 8 "Evento `all`", dice 10)
- **Trigger:** director surprise `carriage-ride` (all, +2) or `headwind` (all, −2). P_A is trapped in the well (31). P_B is at 29 (or at 33 for headwind).
- **Order:** director rule 8: "i bersagli ricevono la lista uno alla volta, nell'ordine dei posti". Each target's `move` checks `holdsInTrap` when that target's list runs (804).
- **Data flow:** if P_B's seat is before P_A's: P_B lands on 31, the `trap` effect frees P_A (`released`, 823–825) and traps P_B. Then P_A's list runs, P_A is no longer trapped, and P_A moves ±2 out of the well in the same event. If P_A's seat is first: P_A gets `stuck`, then P_B frees P_A, and P_A stays on 31 until its next turn.
- **Player sees:** the same card, with a different result depending only on seat order. Board rule 6 says "Al turno dopo il liberato gioca normalmente", which implies no movement before the next turn. The board Edge Case "due pedine arrivano sulla stessa trappola nello stesso effetto `all`" does not cover a freed player who is then moved.
- **Failure mode:** hidden ordering dependency, plus contradictory messaging (freed "for the next turn", but moved now). There is no AC.
- **Options:** (a) keep it and document it as drama (board Edge Case + AC); (b) a pawn freed during an `all` event receives no moves from that event; (c) `released` takes effect at the start of the freed player's next turn.

#### S2-2 ⚠️ Warning: "Tira ancora" and "Avanzi di nuovo" do nothing when a director `all` move lands you there; paid options lose money (dice 7–8, events-cards Edge Cases, director 7–8, AI)
- **Trigger:** the director surprise is queued at the end of the round (T4; director rule 6 example "[T1, T2, T3, T4, evento]"), so no turn is on the stack. `carriage-ride` +2 lands a player on goose 27 (from 25), on `lucky_die` 3 (from 1), or on a chance tile (e.g. 7, 40, 44 …).
- **Order:** inside `all`, the tile list runs: `move_again` → `turnOf` undefined → returns with no log entry (813–814); `reroll` → returns with no log entry (835–836). The chance imprevisto is set aside (rule 8) and plays after the `all` event with that player as `current`. It is still not in a turn.
- **Player sees:** the tile card "Avanzi di nuovo dello stesso numero." / "Tira ancora il dado.", or the cards `tailwind` "tira ancora il dado", `innkeeper-bet` "Accetta (−20, tiri ancora)" and `fortune-teller` "Ascoltala (−10, tiri ancora)". Nothing happens, and no log event explains it. With the paid options the player loses 20 or 10 coins for nothing. The AI's `scoreEffects` adds `rerollWorth` unconditionally (ai/index.ts:35), so the AI prefers the paid option. The extra cost can also push a player into bankruptcy.
- **Failure mode:** contradictory messaging and a broken reward. Rules-wise it matches GDD 8 AC-06 ("nessuno si muove"), so this is not a code bug; the GDDs miss the player-facing consequence.
- **Options:** (a) log a `noEffect` event (reason `no_turn`) and show "nessun turno in corso" on the card; (b) the AI and the option list know when an option's `reroll`/`move_again` cannot apply (score 0, or mark the option); (c) bank the reroll for the subject's next turn (design change); (d) pack-side: keep paid `reroll` options out of groups reachable outside a turn (fragile).

#### S2-3 ⚠️ Warning: reach the finish, then go bankrupt in the same list and restart from 0 (victory 1, director 8 Soglie, attributes threshold, AI)
- **Trigger:** a player with ≤10 coins lands on chance 61 and draws `wishing-well`, then takes option 1 `[money −10, move +2]` → 63. Any event list that combines a money loss with a move onto `length` does the same.
- **Order:** the effects apply in order (rule 8), and the pawn is on 63. At the end-of-list boundary the thresholds are evaluated (rule 8 "Soglie"). `bankruptcy` `launch: now` runs `release`, `move_to 0`, `set 100`. Then the event loop ends, and `finishLoop` (621–626) finds pos 0, so there is no `finished`.
- **GDD check:** this is consistent with victory rule 1 ("arriva quando, alla fine di un loop, la sua pedina è sulla casella `length`") and the Edge Case "sull'arrivo a metà loop e un effetto lo riporta indietro … non arriva". But no GDD says explicitly that bankruptcy beats an arrival, and there is no AC.
- **Player sees:** the pawn hops onto 63, then the "Bancarotta: torni alla partenza" card plays and the pawn returns to 0. The AI does not model thresholds: option 1 scores −10 + 2·tileWorth, so the AI takes it.
- **Failure mode:** a compounding spike. It may be intended drama (see the user's "drama over balance" preference), but it is undocumented, and the AI walks into it blindly.
- **Options:** (a) keep it: add a victory/attributes Edge Case + AC, and optionally make the AI subtract a bankruptcy penalty when an option crosses `at_most`; (b) a pawn on `length` is exempt from threshold rules (arrival wins); (c) record the arrival the moment the pawn reaches `length` (changes victory rule 1).

#### S2-4 ⚠️ Warning: an event scheduled for a subject who finished or left: GDDs disagree, and the timeline reveals an event that never played (events-cards Edge Cases, director Edge Cases, timeline 3/7 + States)
- **Trigger:** a non-`now` launch with a subject (oca master `launch`, or a pack rule `next`/`in_loops`/`round`), whose subject finishes or is kicked before the loop starts. A `for_each: none` launch on a group with `current` events behaves the same way (`no_subject`).
- **GDD claims disagree:**
  - GDD 9: "il loop cade, la card non si mostra; la timeline lo segna caduto".
  - GDD 1: "gli eventi su di lui si estraggono e cadono se l'evento estratto è `current`". An `all` draw plays anyway.
  - GDD 20 States: "Una riga può sparire (loop caduto)". That contradicts "segna caduto".
- **Code:** `startLoop` emits `loopStarted`, draws (consuming RNG), emits `eventDrawn`, then drops only if `target === 'current'` (596–606). The dropped run goes to `history` with `started = true` and `event` set, so the past timeline row shows the event (`shown = r.started`, 394–396). Its card shows "evento iniziato: titolo e testo" for an event that never happened. The row does not disappear, and there is no dropped mark. Presentation also spends `loop_seconds` on the `loopStarted`.
- **Openoca reach:** only master launches (openoca rules have no subject-bearing non-`now` launch), so this is a consistency Warning, Info for the shipped pack.
- **Options:** (a) align GDD 9 to GDD 1 and the code (draw, drop only `current`), and give the timeline a "caduto" row state that hides the event; (b) drop before drawing when the subject is gone (no RNG use; changes determinism hashes); (c) remove dropped loops from the timeline entirely (GDD 20 wording).

#### S2-5 ℹ️ Info: bankruptcy keeps pending skips (board 5–6, attributes, events `bankrupt`)
- **Trigger:** a player with `skip` ≥ 1 (from locanda 19, prigione 52, `sudden-rain` or `worn-shoes`) goes bankrupt through `chicken-thief` (director, end of round) or `goose-tax`.
- **Flow:** `release`, `move_to 0`, `set 100`. `skip` is untouched, so the next turn at 0 is skipped. The timeline marks it correctly (it is not trapped).
- **Player sees:** "torni alla partenza e ricominci con 100 monete", then a skipped turn. The word "ricominci" suggests a clean slate. The pack format cannot clear `skip` (the `skip` effect only adds), so a pack author could not express a full reset even if they wanted one.
- **Options:** (a) accept and document (board rule 6 already keeps skips after a trap exit); (b) add `skip` with `set` (e.g. `set: 0`) to the pack format; (c) change the card text.

#### S2-6 ℹ️ Info: director surprise in the round someone arrives (director 4, 6, 14; victory 1)
- `round_start` `chance 0.25` from round 2. `place()` with ref `first` and T4 `n = g` puts the event after the last turn (944–949), which matches director rule 6. The timeline shows a "Sorpresa" star at the end of the round. In openoca (`win: first`) the arrival's `loop_end` check ends the match, and the surprise goes into `matchOver.dropped`. That is consistent with director Edge Case "Se un evento è pianificato oltre la fine della partita". The only visible effect is that the star disappears at match end. No issue.

#### S2-7 ℹ️ Info: pause / turbo / "Avanti" during an `all` card (pacing 2, 5–7; director 12; S-5 follow-up)
- An `all` event has no director wait (`begin` 715–721). Its card is a timed read (`eventShown` `max(base, lettura)`). Turbo divides it by `turbo_speed`, and Space/Enter closes it (main.ts:322). A human choice on a set-aside imprevisto then waits at `caughtUp`. This is consistent.
- **S-5 answered for the keyboard:** while paused, `step()` clears the keys and returns (main.ts:341), so Space in the pause menu does not trigger "Avanti" or a roll.
- **Not verified:** mouse clicks on the HUD card buttons while paused. `humanAct` (main.ts:143–148) does not check `paused`. Whether the pause overlay blocks pointer input was not checked.
- **Wording gap:** local pause never reaches the director (no `pause` command; `setPaused` is presentation-only), while director rule 12 / pacing rule 7 say "il regista non accetta azioni". The outcome is the same, but the GDDs should say that the local pause is presentation-only, so it is not in the record.
- **Options:** (a) one line in GDD 1/30; (b) an e2e check that a click on a card button during pause is ignored.


---

## GDDs Flagged for Revision

| GDD | Reason | Type | Priority |
|-----|--------|------|----------|
| timeline.md | C2-1 "Sorpresa" left in rules 3/7, Edge Case, AC-03; C2-2, C2-3, C2-4, C2-5; S-3, S2-4 | Consistency / Scenario | Warning |
| ai.md | C2-6 `release` missing from scoring; D-1, D-7, D2-3; S2-2, S2-3 (AI blind to no-turn rerolls and thresholds) | Consistency / Design | Warning |
| events-cards.md | D2-1 bankruptcy hidden in a paid option; D-5, D-10; S2-2, S2-4 | Design / Scenario | Warning |
| board.md | S2-1 freed pawn moved in the same `all` event; S2-5; S-3 | Scenario | Warning |
| dice-movement.md | S-2, S2-2 "in turn" undefined, no AC | Scenario | Warning |
| victory.md | S2-3 bankruptcy beats an arrival in the same list, undocumented; D2-7 | Scenario / Design | Warning |
| director.md | C2-9, C2-10, C-7, C-19; S2-4 | Consistency | Warning |
| themes.md | C2-5, C2-7, C2-8, C-13, C-14, C-28 | Consistency | Warning |
| game-concept.md, attributes.md, systems-index.md | D-4 "~45 minuti", H2 "vita, fortuna", D2-2 money has one use | Design | Warning |
| rules.json (openoca pack data) | D2-4 director surprise per round dilutes with N; D-3, D2-8 economy | Design | Warning |

---

## Verdict: CONCERNS

No blocking issue. Warnings: consistency 5 new + 20 prior still open or partly
fixed; design 4 new + 7 prior open; scenarios 4 new + S-2, S-3 open.

The 8 prior warnings not re-checked (C-17, C-22…C-27, C-31) are unknown, not clean.

### Suggested order

1. Quick text fixes (minutes each): C2-1 + C2-2 (timeline "Sorpresa", "stella grigia"), C2-6 (`release` in ai.md), C2-9, C2-4/C2-7 dependency rows, C-18…C-21 stale "non ancora scritto".
2. Decisions for the user: D2-1 (warn before an option that bankrupts?), S2-2 (reroll outside a turn: warn, score 0, or bank it?), S2-3 (does bankruptcy beat an arrival?), S2-1 (freed pawn moves in the same event?), D2-3 (AI levels), D2-4 (director surprise rate), D-4 (match length).
3. Pack data tuning after a seeded headless simulation (D-3, D2-8, D2-2).

---

## Fixes applied 2026-12-06 (same session, user decisions)

- ✅ S2-3 — user: "l'arrivo vale più della bancarotta". A pawn on `length` fires no threshold rule (victory Edge Case + AC-09, attributes rule 9; commit 9fecdb7).
- ✅ S2-2 — user: a "tira ancora" reached outside your turn must give you another move after the current one. `reroll` outside the player's turn = an extra turn right after the current loop (does not use up a skip); `move_again` outside a turn repeats the walk that brought the pawn there. No director card gives a reroll, so none was removed (dice-movement rules 7–8 + AC-06; commit 09b3130).
- ✅ D2-4 — user design: `rules.json` `director { presence {min, max} 0–100, every_loops, group }`; a whole percent drawn in the window every n player loops, the event planned after the next loop (visible in the timeline); openoca 20–40 every 4 (event-triggers rule 11, T6, AC-21; commit 9c8a6a7).
- ✅ D2-1 — user: add the warning if cheap. A card option that would set off a threshold rule shows "⚠ <group>" (events-cards UI + AC-09; commit 3c1a0c6).
- ✅ D-4 — user: target ~30 minutes with 2–4 players, longer with more; measured with people, not with automatic AI matches (game-concept, systems-index).
- ✅ C2-1, C2-2 (timeline "Sorpresa", "stella grigia"), C2-4 (timeline upstream), C2-5 (core `event_groups` owned by GDD 20), C2-6 (`release` in ai.md), C2-9, C2-10 (seed, `matchId`, time of day source in director rule 1), C-18 … C-21 (stale "non ancora scritto" for GDDs that exist).
- ➕ Main menu (user request, not from this review): screens rules 5–5c, lobby two columns (lobby AC-10); commit 368a454.
- ℹ️ D2-3 answered in conversation (AI levels: hand estimate, not a test).
- ✅ S2-1 (2026-12-07) — user: "sì", a pawn freed inside an `all` move makes that move in the same event, whatever the seat order (board rule 6 + Edge Case + AC-11, director rule 8).
- ✅ D-3, D2-2, D2-8 (2026-12-07) — user: the money balance (faucets and sinks) is fine as it is; no data change.
