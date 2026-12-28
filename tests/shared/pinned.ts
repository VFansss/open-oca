// Values pinned by the determinism contract (ADR-0001; design/gdd/director.md, AC-18 and
// AC-22), shared by the Node tests and the browser check so both compare to one source.

/** D1 test vectors: the first three mulberry32 values of each seed, to 10 decimals. */
export const RNG_VECTORS: Readonly<Record<number, readonly string[]>> = {
  0: ['0.2664292087', '0.0003297457', '0.2232720274'],
  7: ['0.0117047532', '0.0619582576', '0.9769076328'],
  4294967295: ['0.8964226141', '0.1894782567', '0.7156526782'],
};

/**
 * The final log hash of the openoca match with seed 7, 4 AIs (src/play/determinism-check.ts).
 * Pinned 2026-12-06, re-pinned the same day for the well's even escape, the bankrupt event's
 * `release`, "tira ancora" / the goose outside a turn (S2-2) and the director presence
 * window (D2-4); re-pinned 2026-12-07 for the four new openoca themes, then their scenes, interfaces and texts (pack content only: the
 * chain starts from the pack hash); re-pinned 2026-12-12 for the Christmas theme (pack content only: without its
 * folder the old hash cdbd80499afddc14 comes back); re-pinned 2026-12-12 for openoca in the library format (GDD 14
 * rule 29, ADR-0004: pack files moved, same content; the log entries without their hashes are identical to the
 * old format's for seeds 1–20 on all six themes, GDD 14 AC-01); re-pinned 2026-12-12 for openoca in English with
 * its Italian in .it.json files (GDD 2 rule 3b; theme, Mode and Ruleset ids in English): the log entries without
 * their hashes are again identical for seeds 1–20, plain and on all six themes; re-pinned 2026-12-13 for the second
 * map (Mode sprint, Rulesets sprint and night-run, the playlists; GDD 14 rule 30) and the themes' `texts.boards` (pack
 * content only: the log entries without their hashes are identical for seeds 1–20); re-pinned 2026-12-19 for the quiz Mode (GDD 34)
 * and each Mode's content under modes/<mode>/ (pack content only: the log entries without their hashes are identical
 * for seeds 1–20 on every Ruleset and theme of the classic and sprint Modes); re-pinned 2026-12-20 for the quiz board's
 * empty tiles (pack content only: the classic log entries without their hashes are identical for seeds 1–20); re-pinned
 * 2026-12-20 for the 240 quiz questions (pack content only: the classic log entries without their hashes are identical
 * for seeds 1–20); re-pinned 2026-12-21 for the themes marina, downtown and mountain (pack content only: without
 * their folders the old hash 9499f69cb894e54a comes back, and the log entries without their hashes are identical for
 * seeds 1–20); re-pinned 2026-12-21 for their three soundtracks (pack content only: without the three music files
 * and theme.json music keys the hash 67f987908d3852ea comes back); re-pinned 2026-12-21 for the merge of the pack figures
 * (themes without player symbols, GDD 13 rule 6: pack content only, the log entries without their hashes are identical
 * for seeds 1–20 before and after the merge); re-pinned 2026-12-22 for the quiz's held feathers and the Ruleset
 * quiz-risk (pack content only: without them the hash ab849dd798e6845c comes back), and the same day for the quiz's
 * skip_idle_questions (pack content only: without it in rules/quiz.json the hash 4c7cb50b1e5fcf64 comes back); re-pinned
 * 2026-12-22 for the actors (GDD 35 rules 1–9): the director block became the actor `director` and the log entry
 * `directorPresence` became `actorPresence { actor }`; the log entries without their hashes, with that one renamed,
 * are identical for seeds 1–20 on every Ruleset and theme of the pack (1080 matches); re-pinned 2026-12-22 for the
 * cooperative Mode (GDD 35: pack content only, without its 15 files the hash 400c89af12548f9b comes back, and the log
 * entries without their hashes are identical for seeds 1–20 on every other Ruleset and theme, 1080 matches); re-pinned
 * 2026-12-23 for the fox's statue in rules/coop.json (GDD 35 rule 27g: pack content only, the log entries without their
 * hashes are identical for seeds 1–20 on every other Ruleset and theme, 1080 matches); re-pinned 2026-12-25 for the
 * coop playtest changes (GDD 35 rules 17b–17c: water slows, tiles at risk give way, the fox drags back; pack content
 * and two engine rules off by default: the log entries without their hashes are identical for seeds 1–20 on every
 * other Ruleset and theme, 1080 matches). Re-pinned
 * 2026-12-25 for the card Mode (GDD 36: pack content and engine rules off by default; the log entries without their
 * hashes are identical for seeds 1–20 on every other Ruleset and theme, 1440 matches); re-pinned the same day for its
 * first playtest (the Modes' order, the counted hand's life: the other Rulesets' entries identical again) and for two coop labels (words only); re-pinned
 * 2026-12-26 for the Ruleset quiz-challenge (GDD 33: pack content only, without its two files the hash 68787e7bfd775b6e comes
 * back, and the log entries without their hashes are identical for seeds 1–20 on every other Ruleset and theme, 1800 matches); re-pinned the same day for that Ruleset's own "How to play"
 * (words only: without them the hash 0dc1c0cef9988429 comes back, and the same 1800 matches are identical); re-pinned
 * 2026-12-27 for the four playlists (pack content only: with the two old ones the hash d5996e76b1047e24 comes back); re-pinned
 * 2026-12-28 for the night run in 4 minutes (pack content only: with 12 the hash 183c63b3ebdac615 comes back);
 * re-pinned the same day for its start at 17:00 (the same: with 19:00 the hash 14d3ecc3b516a7fa comes back), and for the
 * brambles that hold the fox of the den (GDD 35 rule 6b: pack content and the effect `hold`; the log entries without
 * their hashes are identical for seeds 1–20 on every Ruleset and theme outside the den), and
 * for the themes' tile names, kept to the classic board (GDD 32 rule 12b: words only, 1800 matches identical), and for the farmer's
 * fourth help (GDD 35 rule 27: pack content only, the matches of every Ruleset outside the pond identical). A change of
 * the engine's rules changes it: update it only together with the game version (ADR-0001, Consequences).
 */
// Re-pinned 2026-12-28 for Sol y Socarrat's soundtrack and MP3 OST conversion (pack content only).
export const PINNED_SEED7_HASH = 'c0de3a0db0aeffef';

/**
 * GDD 35 AC-15: the final log hash of the cooperative check match, seed 7, four AIs on "All for goose"
 * (src/play/determinism-check.ts, coopCheckMatch). Pinned 2026-12-22; re-pinned 2026-12-23 for the fox's statue
 * (pack content only, rule 27j: the coop log entries without their hashes are identical with and without it);
 * re-pinned 2026-12-25 for the first playtest's changes (rules 17b–17c, the fox's bite, the flood at 60–70%): the
 * coop match itself changes; re-pinned 2026-12-25 for the card Mode (GDD 36: pack content only for this match), and again for its first playtest (the same);
 * re-pinned the same day for two labels of its help cards ("you skip this turn", words only); re-pinned 2026-12-26 for the
 * Ruleset quiz-challenge (GDD 33: pack content only, without its two files the hash 353bea6258f831b4 comes back), and the
 * same day for its own "How to play" (words only: without them the hash 0e53387d3e532ab0 comes back);
 * re-pinned 2026-12-27 for the four playlists (pack content only: with the two old ones the hash a6ee47842cbd4570 comes back);
 * re-pinned 2026-12-28 for the night run in 4 minutes (pack content only: with 12 the hash 967323a6967ab722 comes back),
 * and the same day for its start at 17:00 (the same: with 19:00 the hash 417a7fb736329a0b comes back), and for the
 * den's brambles (pack content only for this match), and for the themes' tile names (words only),
 * and for the farmer's fourth help, which holds the fox (rule 27: the coop match itself changes).
 */
// Re-pinned 2026-12-28 for Sol y Socarrat's soundtrack and MP3 OST conversion (pack content only).
export const PINNED_COOP_SEED7_HASH = '8ce94b905d97212e';
