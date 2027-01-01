// The Setup of a match (design/gdd/modes-rulesets.md, rules 26–27, F1–F2; ADR-0004): the
// lobby's choice resolved into the Pack the director plays, with a readable setup code and
// a fingerprint of the files it uses. Pure: the same pack and choice give the same Setup.

import { themedPack } from './themed';
import type { PackFile } from './container';
import { packHash, type Pack, type PackRuleset } from './validate';

/** GDD 14 Tuning Knobs: hex characters of the setup fingerprint (8–16). */
export const SETUP_FINGERPRINT_HEX = 8;

/** What the lobby chose (GDD 14 rule 28). */
export interface SetupChoice {
  readonly ruleset: string;
  readonly theme: string;
  readonly players: number;
}

/** A match ready to play: the Pack the director gets, and how to name it (GDD 14 rule 26). */
export interface Setup {
  readonly choice: SetupChoice;
  readonly mode: string;
  /** The Mode's resources, the Ruleset's rules and the theme's events, with the theme's words. */
  readonly pack: Pack;
  /** `<pack>@<version>:<mode>:<ruleset>:<theme>:p<players>~<fingerprint>` (GDD 14 rule 27). */
  readonly code: string;
  readonly fingerprint: string;
  /** GDD 14, F1: the events the theme has in the groups the match can draw from. */
  readonly eventCount: number;
}

/** A setup code read back (GDD 14 rule 27). */
export interface SetupCode {
  readonly pack: { readonly id: string; readonly version: string };
  readonly mode: string;
  readonly choice: SetupChoice;
  readonly fingerprint: string;
}

/** The Ruleset of a choice, or the pack's default when the choice names none it has. */
export function rulesetOf(pack: Pack, id: string): PackRuleset {
  return pack.rulesets.get(id) ?? pack.rulesets.get(pack.defaultRuleset)!;
}

/**
 * GDD 14, F1: the events of `theme` in the groups a match of `ruleset` can draw from,
 * for the lobby ("Carta di riso · 25 eventi").
 */
export function eventCount(pack: Pack, ruleset: string, theme: string): number {
  const rs = rulesetOf(pack, ruleset);
  const events = pack.modes.get(rs.mode)!.themeEvents.get(theme);
  return rs.groups.reduce((n, g) => n + (events?.get(g)?.length ?? 0), 0);
}

/**
 * GDD 14, F2: the first `SETUP_FINGERPRINT_HEX` hex characters of the pack hash function
 * over the files the Setup uses only, so a change elsewhere in the pack leaves it alone.
 */
export function setupFingerprint(pack: Pack, ruleset: string, theme: string): string {
  const rs = rulesetOf(pack, ruleset);
  const mode = pack.modes.get(rs.mode)!;
  const used = new Map<string, PackFile>();
  for (const path of [...rs.files, ...mode.files, ...(mode.themeFiles.get(theme) ?? [])]) {
    // A file's translations (GDD 2 rule 3b) are part of it: a changed word changes the fingerprint.
    for (const p of [path, ...pack.languages.map(l => path.replace(/\.json$/, `.${l}.json`))]) {
      const bytes = pack.file(p);
      if (bytes) used.set(p, bytes);
    }
  }
  return packHash(used).slice(0, SETUP_FINGERPRINT_HEX);
}

/**
 * The pack with the table of a Ruleset, as a match lays it: its rules, its Mode's tiles, its board.
 * For a picture of it (GDD 31 rule 1b), without the texts and the code a match needs.
 */
export function tableOf(pack: Pack, ruleset: string): Pack {
  const rs = rulesetOf(pack, ruleset), mode = pack.modes.get(rs.mode)!;
  return { ...pack, rules: rs.rules, tileTypes: mode.tileTypes, board: rs.board ?? mode.board };
}

/**
 * Resolves the lobby's choice (GDD 14 rule 26). On a valid pack it never fails: every
 * Ruleset × theme was checked when the pack was loaded (ADR-0004). A theme the Ruleset
 * does not allow becomes its default one.
 */
export function resolveSetup(pack: Pack, choice: SetupChoice): Setup {
  const rs = rulesetOf(pack, choice.ruleset);
  const mode = pack.modes.get(rs.mode)!;
  const theme = rs.themes.includes(choice.theme) ? choice.theme : (rs.defaultTheme ?? rs.themes[0]);
  const resolved: Pack = Object.freeze({
    ...pack,
    rules: rs.rules,
    attributes: attributesFor(mode.attributes, choice.players, rs.rules.cards?.target),
    position: mode.position,
    tileTypes: mode.tileTypes,
    board: rs.board ?? mode.board,
    events: mode.themeEvents.get(theme)!,
    categories: mode.categories,
    questions: mode.themeQuestions.get(theme) ?? new Map(),
    lapsAttribute: mode.lapsAttribute,
    kind: mode.kind,
  });
  const fixed: SetupChoice = { ruleset: rs.id, theme, players: choice.players };
  const fingerprint = setupFingerprint(pack, rs.id, theme);
  return {
    choice: fixed,
    mode: mode.id,
    pack: themedPack(resolved, pack.themes.get(theme)),
    code: setupCode(pack, mode.id, fixed, fingerprint),
    fingerprint,
    eventCount: eventCount(pack, rs.id, theme),
  };
}

/**
 * GDD 36 rule 8: the attributes of a match of `players`: one with `by_players` starts, and is full,
 * at its value for them. `target`, the Ruleset's `cards.target`, may bring its own values.
 */
export function attributesFor(attributes: Pack['attributes'], players: number, target?: { readonly attribute: string; readonly by_players?: readonly number[] }): Pack['attributes'] {
  const values = (id: string, own: readonly number[] | undefined): readonly number[] | undefined => (target?.attribute === id ? target.by_players : undefined) ?? own;
  if (![...attributes].some(([id, a]) => values(id, a.by_players))) return attributes;
  return new Map([...attributes].map(([id, a]) => {
    const by = values(id, a.by_players);
    if (!by) return [id, a];
    const full = by[Math.min(Math.max(1, players), by.length) - 1];
    return [id, Object.freeze({ ...a, initial: full, max: full })];
  }));
}

/** Writes a setup code (GDD 14 rule 27). */
export function setupCode(pack: Pack, mode: string, choice: SetupChoice, fingerprint: string): string {
  return `${pack.manifest.id}@${pack.manifest.version}:${mode}:${choice.ruleset}:${choice.theme}:p${choice.players}~${fingerprint}`;
}

const CODE = /^([a-z0-9_-]{3,40})@((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)):([a-z0-9_-]{1,40}):([a-z0-9_-]{1,40}):([a-z0-9_-]{1,40}):p([1-9]\d?)~([0-9a-f]{8,16})$/;

/** Reads a setup code back; null when it is not one (GDD 14 rule 27). */
export function parseSetupCode(code: string): SetupCode | null {
  const m = CODE.exec(code);
  if (!m) return null;
  return {
    pack: { id: m[1], version: m[2] },
    mode: m[3],
    choice: { ruleset: m[4], theme: m[5], players: Number(m[6]) },
    fingerprint: m[7],
  };
}
