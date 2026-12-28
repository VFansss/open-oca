// The pack validator (design/gdd/pack-format.md; ADR-0002). Synchronous and pure:
// files in, a frozen pack or the full list of problems out. A wrong pack never
// throws to the caller.

import { Fnv64 } from '../hash';
import { COLOR_RULES, contrast, darkVariant, deltaE, lab, luminance } from './color';
import { AUDIO_FILE, bytesOf, checkContainer, findRoot, pathIsSafe, type PackFile, type PackFiles } from './container';
import { joinPath, readJson, type JsonValue } from './json';
import { checkFigureModel, FIGURES_FILE, imageSize, readFigures, type PackFigure } from './figures';
import { findRemoves } from './merge';
import { ProblemList, type Problem } from './problems';
import {
  Actor, Attribute, Board, Categories, DirectorPresence, Figure, EFFECT_TYPES, Effect, EventDef, HOW_TO_PLAY_TEXT_CHARS, HOW_TO_PLAY_TITLE_CHARS, MAX_OPTIONS, Manifest, ModeDef, PlaylistDef, PositionAttribute, Questions, GHOST_FIXED_KEYS, RULESET_KEYS, RULESET_RULE_KEYS, Rules, RulesetDef, isTeamWin, Text, Theme, ThemeEventRef, TileType,
  type Category, type ClockSetting, type Question, type Ref, type ThemeMusic, type ThemeTexts, type ThemeUi, type TriggerRule, type UiPalette,
} from './schema';
import { textProblem } from './text';
import { applyTranslation, translationOf } from './translate';

/** A tile's relief as the board shows it (art bible, Section 3). */
export type Relief = 'bonus' | 'neutral' | 'malus' | 'blocking';

/** One board tile, with its type's values filled in. */
export interface PackTile {
  readonly index: number;
  readonly type: string;
  readonly name: Text;
  readonly text: Text | undefined;
  readonly look: string;
  readonly effects: readonly Effect[];
  readonly relief: Relief;
}

/** A valid pack: frozen, id-keyed tables as `Map`s (ADR-0002, Decision 6). */
export interface Pack {
  readonly manifest: Manifest;
  readonly rules: Rules;
  readonly attributes: ReadonlyMap<string, Attribute>;
  readonly position: PositionAttribute | null;
  readonly tileTypes: ReadonlyMap<string, TileType>;
  /** `id`: the board file's name (`classic-63`), for a theme's per-board tile names (GDD 32 rule 12b). */
  readonly board: PackBoard;
  readonly events: ReadonlyMap<string, readonly EventDef[]>;
  /** GDD 34 rule 7: the categories of questions, in the Mode's order; empty without questions. */
  readonly categories: readonly Category[];
  /** GDD 34 rules 10–11: the questions of the match by category, common and the theme's; empty without questions. */
  readonly questions: ReadonlyMap<string, readonly Question[]>;
  /** GDD 34 rule 4: the attribute that counts laps, or null. */
  readonly lapsAttribute: string | null;
  /** GDD 35 rule 10: the played Mode is everyone against everyone, or one team. */
  readonly kind: 'pvp' | 'coop';
  readonly themes: ReadonlyMap<string, Theme>;
  /** D6: FNV-1a 64 of the pack's files; a match record names the pack by it (ADR-0001). */
  readonly hash: string;
  /** The bytes of an audio file of the pack by its path (`themes/openoca/music/town.mp3`), for the music (GDD 23). */
  readonly audio: (path: string) => PackFile | undefined;
  /**
   * GDD 14: the pack's Modes and Rulesets, each already checked with every theme it can be
   * played with. The fields above are the default Ruleset's, with the common events.
   */
  readonly modes: ReadonlyMap<string, PackMode>;
  readonly rulesets: ReadonlyMap<string, PackRuleset>;
  /** The Ruleset the lobby offers first (GDD 14 rule 23). */
  readonly defaultRuleset: string;
  /** GDD 14 rule 30: the pack's playlists, in id order; none when it has no `playlists/`. */
  readonly playlists: ReadonlyMap<string, PackPlaylist>;
  /** The bytes of a file of the pack by its path, for the setup fingerprint (GDD 14, F2). */
  readonly file: (path: string) => PackFile | undefined;
  /** GDD 2 rule 3b: the languages of the pack's translation files, without the default one, sorted. */
  readonly languages: readonly string[];
  /** GDD 2 rule 13: the pack's figures in seat order; none when it has no `figures.json`. */
  readonly figures: readonly PackFigure[];
}

/** A board as the validator resolved it; `id` is the board file's name (`classic-63`), for a theme's per-board tile names (GDD 32 rule 12b). */
export interface PackBoard {
  readonly id: string;
  readonly length: number;
  readonly tiles: ReadonlyMap<number, PackTile>;
  /** GDD 34 rule 1: true when the board has no finish and tile 1 comes after `length`. */
  readonly wrap: boolean;
}

/** A Mode as the validator resolved it (GDD 14 rule 20): what is played. */
export interface PackMode {
  readonly id: string;
  readonly name: Text;
  readonly description: Text | undefined;
  /** GDD 14 rule 20b: "How to play", in order; empty when the pack gives none. */
  readonly howToPlay: readonly HowToPlay[];
  /** The Mode's file and its parents', and its resource files (GDD 14, F2). */
  readonly files: readonly string[];
  /** The Mode's own rules, before any Ruleset. */
  readonly rules: Rules;
  /** GDD 19 rule 3: the Mode's clock, or null when the lobby chooses. */
  readonly time: ClockSetting | null;
  readonly attributes: ReadonlyMap<string, Attribute>;
  readonly position: PositionAttribute | null;
  readonly tileTypes: ReadonlyMap<string, TileType>;
  readonly board: PackBoard;
  /** The common events by group, in file order. */
  readonly events: ReadonlyMap<string, readonly EventDef[]>;
  /** The groups the tiles and the events name (GDD 14, F1, first term). */
  readonly effectGroups: readonly string[];
  /** The Mode's theme ids. */
  readonly themes: readonly string[];
  /** Each theme's events by group, with the theme's words (GDD 14 rule 25). */
  readonly themeEvents: ReadonlyMap<string, ReadonlyMap<string, readonly EventDef[]>>;
  /** Each theme's files: theme.json, events.json when there is one, its tracks (GDD 14, F2). */
  readonly themeFiles: ReadonlyMap<string, readonly string[]>;
  /** GDD 34 rule 7: the Mode's categories, in file order; empty without `categories`. */
  readonly categories: readonly Category[];
  /** GDD 34 rule 10: each theme's questions by category, the common ones first. */
  readonly themeQuestions: ReadonlyMap<string, ReadonlyMap<string, readonly Question[]>>;
  /** GDD 34 rule 4: the attribute that counts laps, or null. */
  readonly lapsAttribute: string | null;
  /** GDD 35 rule 10: everyone against everyone, or one team. */
  readonly kind: 'pvp' | 'coop';
  /** GDD 36: its events or tiles need the rules' `cards` block. */
  readonly usesCards: boolean;
}

/** A Ruleset as the validator resolved it (GDD 14 rule 21): with which rules. */
export interface PackRuleset {
  readonly id: string;
  readonly name: Text;
  readonly description: Text | undefined;
  /** GDD 14 rule 20b: its own "How to play", shown in place of the Mode's; null when it has none. */
  readonly howToPlay: readonly HowToPlay[] | null;
  readonly mode: string;
  /** The Ruleset's file and its parents' (GDD 14, F2); none for an implicit Ruleset. */
  readonly files: readonly string[];
  /** The Mode's rules with the Ruleset's keys over them. */
  readonly rules: Rules;
  /** How many players and how many humans, when the Ruleset narrows them. */
  readonly players: { readonly total: readonly [number, number] | null; readonly humans: readonly [number, number] | null };
  /** GDD 19 rule 3: the clock the match must keep, or null when the lobby chooses. */
  readonly time: ClockSetting | null;
  /** The themes it can be played with, in the Mode's order. */
  readonly themes: readonly string[];
  readonly defaultTheme: string | null;
  /** The event groups a match can draw from (GDD 14, F1). */
  readonly groups: readonly string[];
  /** GDD 33: the ghost challenge it asks for (`questions`: how many, null for the Ruleset as it is); null when it asks for none. */
  readonly ghost: { readonly questions: number | null } | null;
  /** GDD 33 rule 3: the board the game built for a challenge of questions; null: the Mode's own. */
  readonly board: PackBoard | null;
}

/** A playlist as the validator resolved it (GDD 14 rule 30). */
export interface PackPlaylist {
  readonly id: string;
  readonly name: Text;
  readonly description: Text | undefined;
  readonly order: 'sequence' | 'shuffle';
  /** Each match: a Ruleset of the pack and a theme it allows, or null for a random one. */
  readonly entries: readonly { readonly ruleset: string; readonly theme: string | null }[];
  /** How many players every entry allows: the overlap of their Rulesets' limits (null: no limit). */
  readonly players: { readonly total: readonly [number, number] | null; readonly humans: readonly [number, number] | null };
}

/** The validator's answer: a pack with its warnings, or the problems that stop it. */
export type ValidationResult =
  | { readonly ok: true; readonly pack: Pack; readonly hash: string; readonly problems: readonly Problem[] }
  | { readonly ok: false; readonly problems: readonly Problem[] };

/** A format migration: brings the read documents of a pack written before `to` up to `to`. */
export interface Migration {
  readonly to: string;
  readonly migrate: (docs: Map<string, JsonValue>) => void;
}

/** Options: the running game's version, the player's language for messages, and (for tests) the migrations. */
export interface ValidateOptions {
  readonly gameVersion: string;
  readonly language: string;
  /** The format migrations; the game's own list when absent (rule 2, compatibility). */
  readonly migrations?: readonly Migration[];
}

/** How many player colours a theme has (GDD 13 rule 6: a player is their colour, nothing else). */
export const PLAYER_COLOR_COUNT = 12;

const PLAYER_COUNT = PLAYER_COLOR_COUNT;

/** The icons an event group may use in the timeline (GDD 32 rule 2b): drawn by the engine, named by packs. */
export const EVENT_GROUP_ICONS = ['star', 'chance', 'bankrupt', 'fox'] as const;

/**
 * Format migrations, each tied to the game version that changed the format
 * (rule 2, compatibility). The format starts at 0.1.0, so the list is empty.
 */
const MIGRATIONS: readonly Migration[] = [];

const FILES = { pack: 'pack.json', rules: 'rules.json', attributes: 'attributes.json', tileTypes: 'tile_types.json', board: 'board.json', events: 'events.json' } as const;
const ROOT_FILES = [FILES.rules, FILES.attributes, FILES.tileTypes, FILES.board, FILES.events];
const THEME_FILE = /^themes\/([a-z0-9_-]+)\/theme\.json$/;
const THEME_EVENTS = /^themes\/([a-z0-9_-]+)\/events\.json$/;
/** GDD 14 rule 19: a Mode's content, common (`modes/<mode>/questions.json`) or a theme's (`modes/<mode>/<theme>/events.json`). */
const MODE_CONTENT = /^modes\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)?(?:events|questions)\.json$/;
/** The library's folders (GDD 14 rule 19): each file inside is one set of resources of that kind. */
const LIBRARY_FILE = /^(boards|tiles|attributes|rules|events|modes|rulesets|playlists|categories)\/[a-z0-9_-]+\.json$/;
const MODE_FILE = /^modes\/([a-z0-9_-]+)\.json$/;
const RULESET_FILE = /^rulesets\/([a-z0-9_-]+)\.json$/;
const PLAYLIST_FILE = /^playlists\/([a-z0-9_-]+)\.json$/;
const SEMVER_KEYS = new Set(['game_version', 'version', 'min_version']);

/** GDD 14 Tuning Knobs: at most this many Modes (or Rulesets) in one `extends` chain. */
export const MAX_EXTENDS_DEPTH = 3;
/** The id of the Mode and Ruleset of a pack without `modes/` (GDD 14 rule 24). */
export const IMPLICIT_ID = 'default';

/** Validates the files of a pack (GDD 2, States and Transitions). */
export function validatePack(files: PackFiles, opts: ValidateOptions): ValidationResult {
  const problems = new ProblemList(opts.language);
  try {
    return run(files, opts, problems);
  } catch (e) {
    problems.error('', '', 'internal_error', { what: e instanceof Error ? e.message : String(e) });
    return { ok: false, problems: problems.list };
  }
}

function run(files: PackFiles, opts: ValidateOptions, problems: ProblemList): ValidationResult {
  const fail = (): ValidationResult => ({ ok: false, problems: problems.list });
  const root = findRoot(files, problems);
  if (!root) return fail();

  // A newer game_version stops everything with one error (Edge Cases, "Versioni").
  const manifestRead = readJson(bytesOf(root.get(FILES.pack)));
  const raw = manifestRead.value;
  const gameVersion = isObject(raw) && typeof raw.game_version === 'string' ? parseSemver(raw.game_version) : null;
  const running = parseSemver(opts.gameVersion);
  if (gameVersion && running && newerFormat(gameVersion, running)) {
    problems.error(FILES.pack, 'game_version', 'game_version_unsupported', { needed: raw && isObject(raw) ? String(raw.game_version) : '', game: opts.gameVersion });
    return fail();
  }

  const readable = checkContainer(root, problems);

  // Stage 2: read every JSON the pack may have; translation files aside (rule 3b).
  const docs = new Map<string, JsonValue>();
  const translations: { path: string; base: string; lang: string; value: JsonValue }[] = [];
  for (const path of [...readable].sort()) {
    if (!path.endsWith('.json')) continue;
    const tr = isKnownJson(path) ? null : translationOf(path);
    if (tr && isKnownJson(tr.base)) {
      const { value, problems: found } = readJson(bytesOf(root.get(path)));
      for (const p of found) problems.error(path, p.path, p.code, p.params);
      if (value !== undefined && found.length === 0) translations.push({ path, ...tr, value });
      continue;
    }
    if (!isKnownJson(path)) { problems.warn(path, '', 'unused_asset'); continue; }
    const { value, problems: found } = readJson(bytesOf(root.get(path)));
    for (const p of found) problems.error(path, p.path, p.code, p.params);
    if (value !== undefined && found.length === 0) docs.set(path, value);
    // `remove` belongs to derived packs only (GDD 3, rule 8); a full pack, or a merge that left one, is wrong.
    if (value !== undefined && path !== FILES.pack) for (const at of findRemoves(value)) problems.error(path, at, 'remove_in_full_pack');
  }

  // Stage 2b (rule 3b): each translation file merged into its base, in path order.
  const manifestDoc = docs.get(FILES.pack);
  const defaultLang = isObject(manifestDoc) && typeof manifestDoc.default_language === 'string' ? manifestDoc.default_language : null;
  const languages = new Set<string>();
  for (const t of translations) {
    const base = docs.get(t.base);
    if (base === undefined) { if (root.has(t.base)) continue; problems.error(t.path, '', 'translation_without_file', { file: t.base }); continue; }
    if (defaultLang === null) continue; // pack.json is wrong: Stage 4 says so
    if (t.lang === defaultLang) { problems.error(t.path, '', 'translation_default_language', { lang: t.lang }); continue; }
    const merged = applyTranslation(base, t.value, t.lang, defaultLang);
    for (const p of merged.problems) problems.error(t.path, p.path, p.code, p.params);
    if (merged.problems.length === 0) { docs.set(t.base, merged.value); languages.add(t.lang); }
  }

  // Stage 3: migrations from older formats.
  // Each migration newer than the pack's version runs, oldest first, on the read copies (never on the files).
  const migrations = [...(opts.migrations ?? MIGRATIONS)].sort((a, b) => compareSemver(parseSemver(a.to)!, parseSemver(b.to)!));
  if (gameVersion) for (const m of migrations) if (compareSemver(gameVersion, parseSemver(m.to)!) < 0) m.migrate(docs);

  // Stage 4: structure.
  const manifest = parse(Manifest, FILES.pack, docs, problems);
  if (!manifest) return fail();
  const lang = manifest.default_language;
  const derived = manifest.base !== undefined;
  if (manifest.base && manifest.base.id === manifest.id) problems.error(FILES.pack, 'base.id', 'base_same_id', { id: manifest.id });
  checkText(problems, FILES.pack, 'name', manifest.name, lang, true);
  if (manifest.subtitle !== undefined) checkText(problems, FILES.pack, 'subtitle', manifest.subtitle, lang, true);
  if (manifest.description !== undefined) checkText(problems, FILES.pack, 'description', manifest.description, lang, false);

  const themePaths = [...readable].filter(p => THEME_FILE.test(p)).sort();
  // GDD 14 rule 24: a pack with `modes/` is a library; without, its root files are one implicit Mode.
  const library = [...readable].some(p => MODE_FILE.test(p));
  if (!derived) {
    if (!library) for (const f of ROOT_FILES) if (!root.has(f)) problems.error(f, '', 'file_missing', { file: f });
    if (themePaths.length === 0) problems.error('themes', '', 'theme_missing');
  }
  const themes = new Map<string, Theme>();
  for (const path of themePaths) {
    const theme = parse(Theme, path, docs, problems);
    if (theme) themes.set(THEME_FILE.exec(path)![1], theme);
  }

  if (derived) {
    // Merging a derived pack with its base is GDD 3's: here it only passes structure (AC-07).
    parse(Rules, FILES.rules, docs, problems);
    parseAttributes(FILES.attributes, docs, problems, lang);
    parseEntries(TileType, FILES.tileTypes, docs, problems, false);
    parse(Board, FILES.board, docs, problems);
    parseEntries(EventDef, FILES.events, docs, problems, true);
    if (!problems.hasErrors()) problems.error(FILES.pack, 'base', 'derived_not_supported', { id: manifest.base!.id });
    return fail();
  }

  // Stage 5: references and meaning, Mode by Mode (GDD 14).
  const sources = library ? inOrder(readModes(docs, readable, themes, problems, lang), manifest.play?.modes ?? [], problems) : [implicitMode(manifest, themes)];
  if (library) for (const f of ROOT_FILES) if (root.has(f)) problems.warn(f, '', 'root_file_unused', { file: f });
  const modes = new Map<string, PackMode>();
  const ledger = new UnknownLedger();
  for (const src of sources) {
    const m = checkMode(src, docs, readable, themes, lang, problems, ledger);
    if (m) modes.set(src.id, m);
  }
  ledger.report(problems);
  const allGroups = modes.size === sources.length && sources.length > 0
    ? new Set([...modes.values()].flatMap(m => [...m.events.keys(), ...[...m.themeEvents.values()].flatMap(e => [...e.keys()])]))
    : null;
  for (const [name, theme] of themes) checkTheme(problems, `themes/${name}/theme.json`, theme, lang, allGroups);
  for (const [name, theme] of themes) if (theme.music) checkThemeMusic(problems, name, theme.music, readable);
  const figures = readFigures(docs, root, readable, lang, problems, (value, at) => {
    const r = Figure.safeParse(value);
    if (r.success) return r.data;
    translate(r.error.issues, FIGURES_FILE, at, value, problems);
    return null;
  });
  // Edge Cases: an asset nobody names is a warning (the preview is the lobby's, GDD 31).
  const cited = new Set(['preview.png']);
  for (const [name, theme] of themes) for (const t of theme.music?.tracks ?? []) cited.add(musicPath(name, t.file));
  const figuresDoc = docs.get(FIGURES_FILE);
  if (Array.isArray(figuresDoc)) for (const f of figuresDoc) if (isObject(f)) for (const k of ['model', 'tint_mask']) if (typeof f[k] === 'string') cited.add(f[k] as string);

  // A Ruleset names a Mode file: one that failed is reported there, not as unknown here.
  const declared = library ? [...docs.keys()].flatMap(f => MODE_FILE.exec(f)?.[1] ?? []) : [IMPLICIT_ID];
  const rulesets = readRulesets(docs, sources, declared, modes, problems, lang);
  const checkArt = (path?: string): void => {
    if (!path || cited.has(path)) return;
    cited.add(path);
    if (!readable.has(path)) problems.error(path, '', 'pack_art_missing', { file: path });
    else if (path.endsWith('.glb')) checkFigureModel(path, bytesOf(root.get(path)), problems);
    else {
      const icon = imageSize(bytesOf(root.get(path)));
      if (icon?.mime !== 'image/png' || Math.max(icon.width, icon.height) > 256) problems.error(path, '', 'pack_icon_format');
    }
  };
  checkArt(manifest.collectible_model);
  for (const [id, theme] of themes) {
    if (theme.scene?.goose_model) checkArt(`themes/${id}/${theme.scene.goose_model}`);
  }
  for (const mode of modes.values()) for (const category of mode.categories) checkArt(category.token_image);
  for (const { rules } of [...modes.values(), ...rulesets.values()]) {
    for (const actor of rules.actors ?? []) {
      checkArt(actor.icon_image);
      checkArt(actor.statue?.model);
      actor.collapse_models?.forEach(checkArt);
    }
  }
  for (const path of [...readable].sort()) if (!path.endsWith('.json') && !cited.has(path)) problems.warn(path, '', 'unused_asset');
  let defaultRuleset = [...rulesets.keys()].sort()[0] as string | undefined;
  if (manifest.play) {
    if (rulesets.has(manifest.play.ruleset) || docs.has(`rulesets/${manifest.play.ruleset}.json`)) defaultRuleset = manifest.play.ruleset;
    else problems.error(FILES.pack, 'play.ruleset', 'unknown_ruleset', { id: manifest.play.ruleset });
  }
  const playlists = readPlaylists(docs, rulesets, problems, lang);
  if (problems.hasErrors() || modes.size !== sources.length || defaultRuleset === undefined || !rulesets.has(defaultRuleset)) return fail();

  const rs = rulesets.get(defaultRuleset)!;
  const mode = modes.get(rs.mode)!;
  const pack: Pack = deepFreeze({
    manifest, rules: rs.rules,
    attributes: mode.attributes,
    position: mode.position,
    tileTypes: mode.tileTypes,
    board: mode.board,
    events: mode.events,
    categories: mode.categories,
    questions: mode.themeQuestions.get(rs.defaultTheme ?? rs.themes[0]) ?? new Map(),
    lapsAttribute: mode.lapsAttribute,
    kind: mode.kind,
    themes,
    hash: packHash(root),
    audio: audioOf(root, readable),
    modes, rulesets, defaultRuleset, playlists,
    file: fileOf(root, readable),
    languages: [...languages].sort(),
    figures,
  });
  return { ok: true, pack, hash: pack.hash, problems: problems.list };
}

// ---------------------------------------------------------------- library (GDD 14)

/** Where a Mode's resources are (GDD 14 rule 20). */
interface Layout {
  readonly board: string;
  readonly rules: string;
  readonly tiles: readonly string[];
  readonly attributes: readonly string[];
  readonly events: readonly string[];
  /** Theme ids. */
  readonly themes: readonly string[];
  /** GDD 34 rule 7: the categories file, or null. */
  readonly categories: string | null;
}

/** One paragraph of a Mode's "How to play" (GDD 14 rule 20b). */
export interface HowToPlay {
  readonly title: Text;
  readonly text: Text;
}

/** A Mode before its resources are checked: where they are, and its own files. */
interface ModeSource {
  readonly id: string;
  readonly name: Text;
  readonly description: Text | undefined;
  readonly howToPlay: readonly HowToPlay[];
  /** GDD 19 rule 3: the Mode's clock, or null when the lobby chooses. */
  readonly time: ClockSetting | null;
  readonly layout: Layout;
  /** The Mode's file and its parents' (none for the implicit Mode). */
  readonly own: readonly string[];
  /** GDD 34 rule 4: the attribute that counts laps, or null. */
  readonly lapsAttribute: string | null;
  /** GDD 35 rule 10. */
  readonly kind: 'pvp' | 'coop';
}

type Obj = Record<string, JsonValue>;

/** GDD 14 rule 24: the root files of a pack without `modes/`, as the Mode `default`. */
function implicitMode(manifest: Manifest, themes: ReadonlyMap<string, Theme>): ModeSource {
  return {
    id: IMPLICIT_ID, name: manifest.name, description: undefined, howToPlay: [], time: null, own: [], lapsAttribute: null, kind: 'pvp',
    layout: { board: FILES.board, rules: FILES.rules, tiles: [FILES.tileTypes], attributes: [FILES.attributes], events: [FILES.events], themes: [...themes.keys()].sort(), categories: null },
  };
}

/** GDD 14 rule 23: the Modes in the order the pack lists them (`play.modes`), then the ones it does not name, by id. */
function inOrder(sources: readonly ModeSource[], order: readonly string[], problems: ProblemList): readonly ModeSource[] {
  order.forEach((id, i) => {
    if (!sources.some(s => s.id === id) && !problems.hasErrors()) problems.error(FILES.pack, joinPath(joinPath('play', 'modes'), i), 'unknown_mode', { id });
  });
  const place = (s: ModeSource): number => { const i = order.indexOf(s.id); return i < 0 ? order.length : i; };
  return [...sources].sort((a, b) => place(a) - place(b));
}

/** The pack's `modes/*.json`, each with its `extends` applied and its references resolved (GDD 14 rules 19, 20, 22). */
function readModes(docs: ReadonlyMap<string, JsonValue>, readable: ReadonlySet<string>, themes: ReadonlyMap<string, Theme>, problems: ProblemList, lang: string): ModeSource[] {
  const raws = rawDefs(docs, MODE_FILE, problems);
  const out: ModeSource[] = [];
  for (const [id, { file }] of raws) {
    const chain = resolveChain(id, raws, problems, mergeMode);
    if (!chain) continue;
    if (chain.doc.id !== id) problems.error(file, 'id', 'id_not_file_name', { id: String(chain.doc.id), file });
    const def = parse(ModeDef, file, new Map([[file, chain.doc]]), problems);
    if (!def) continue;
    checkText(problems, file, 'name', def.name, lang, true);
    checkHowToPlay(def.how_to_play, problems, file, lang);
    const one = (ref: string, folder: string, key: string): string | null => refFiles(ref, folder, readable, problems, file, key)?.[0] ?? null;
    const board = one(def.board, 'boards', 'board');
    const rules = one(def.rules, 'rules', 'rules');
    const tiles = refFiles(def.tiles, 'tiles', readable, problems, file, 'tiles');
    const attributes = refFiles(def.attributes, 'attributes', readable, problems, file, 'attributes');
    const events = refFiles(def.events, 'events', readable, problems, file, 'events');
    const themeIds = themeRefs(def.themes, themes, problems, file);
    const categories = def.categories === undefined ? null : one(def.categories, 'categories', 'categories');
    if (!board || !rules || !tiles || !attributes || !events || !themeIds || (def.categories !== undefined && !categories)) continue;
    out.push({
      id, name: def.name, description: def.description, howToPlay: def.how_to_play ?? [], time: def.time ?? null, own: chain.files, lapsAttribute: def.laps_attribute ?? null, kind: def.kind ?? 'pvp',
      layout: { board, rules, tiles, attributes, events, themes: themeIds, categories },
    });
  }
  return out;
}

/** GDD 14 rules 20b–20c: a Mode's or a Ruleset's "How to play": its texts, and a warning for each one too long. */
function checkHowToPlay(list: readonly HowToPlay[] | undefined, problems: ProblemList, file: string, lang: string): void {
  list?.forEach((h, i) => {
    const at = joinPath('how_to_play', i);
    checkText(problems, file, joinPath(at, 'title'), h.title, lang, true);
    checkText(problems, file, joinPath(at, 'text'), h.text, lang, false);
    // Short and to the point (rule 20c): a longer text is read, with a warning, in every language.
    for (const [k, max] of [['title', HOW_TO_PLAY_TITLE_CHARS], ['text', HOW_TO_PLAY_TEXT_CHARS]] as const) {
      const t = h[k];
      for (const [language, value] of typeof t === 'string' ? [[lang, t]] : Object.entries(t)) {
        if (value.length > max) problems.warn(file, joinPath(at, k), 'how_to_play_long', { language, length: value.length, max });
      }
    }
  });
}

/** The objects of the files a pattern matches, by the id in their name, in path order. */
function rawDefs(docs: ReadonlyMap<string, JsonValue>, pattern: RegExp, problems: ProblemList): Map<string, { file: string; doc: Obj }> {
  const raws = new Map<string, { file: string; doc: Obj }>();
  for (const file of [...docs.keys()].sort()) {
    const m = pattern.exec(file);
    if (!m) continue;
    const doc = docs.get(file);
    if (!isObject(doc)) { problems.error(file, '', 'wrong_type', { expected: 'object' }); continue; }
    raws.set(m[1], { file, doc });
  }
  return raws;
}

/**
 * A Mode or Ruleset with its parents merged in (GDD 14 rule 22), and the files of the
 * chain; null, with the problem, on a cycle, a missing parent or a chain too long.
 */
function resolveChain(id: string, raws: ReadonlyMap<string, { file: string; doc: Obj }>, problems: ProblemList, merge: (parent: Obj, child: Obj) => Obj): { doc: Obj; files: string[] } | null {
  const start = raws.get(id)!;
  const chain: string[] = [];
  for (let cur: string | null = id; cur !== null;) {
    if (chain.includes(cur)) { problems.error(start.file, 'extends', 'extends_cycle', { chain: [...chain, cur].join(' → ') }); return null; }
    const r = raws.get(cur);
    if (!r) { problems.error(raws.get(chain[chain.length - 1])!.file, 'extends', 'unknown_parent', { id: cur }); return null; }
    chain.push(cur);
    if (chain.length > MAX_EXTENDS_DEPTH) { problems.error(start.file, 'extends', 'extends_too_deep', { chain: chain.join(' → '), max: MAX_EXTENDS_DEPTH }); return null; }
    cur = typeof r.doc.extends === 'string' ? r.doc.extends : null;
  }
  let doc: Obj = {};
  for (const c of [...chain].reverse()) doc = merge(doc, raws.get(c)!.doc);
  delete doc.extends;
  return { doc, files: chain.map(c => raws.get(c)!.file) };
}

const REF_KEYS = new Set(['tiles', 'attributes', 'events', 'themes']);

/** GDD 14 decision 4: a child Mode's values replace its parent's; a list of references is edited with `add` and `remove`. */
function mergeMode(parent: Obj, child: Obj): Obj {
  const out: Obj = { ...parent };
  for (const [k, v] of Object.entries(child)) {
    if (REF_KEYS.has(k) && isObject(v) && (Object.hasOwn(v, 'add') || Object.hasOwn(v, 'remove'))) {
      const under = parent[k];
      const base: JsonValue[] = under === undefined ? [] : Array.isArray(under) ? under : [under];
      const remove = Array.isArray(v.remove) ? v.remove : [];
      const kept = base.filter(x => !remove.includes(x));
      for (const x of Array.isArray(v.add) ? v.add : []) if (!kept.includes(x)) kept.push(x);
      out[k] = kept;
    } else out[k] = v;
  }
  return out;
}

/** A child Ruleset's values replace its parent's; `players` and `theme` merge key by key. */
function mergeRuleset(parent: Obj, child: Obj): Obj {
  const out: Obj = { ...parent };
  for (const [k, v] of Object.entries(child)) {
    const under = parent[k];
    out[k] = (k === 'players' || k === 'theme') && isObject(v) && isObject(under) ? { ...under, ...v } : v;
  }
  return out;
}

/** The files a reference names (GDD 14 rule 19): a folder ending in `/` is every `.json` right inside it, in path order. */
function refFiles(ref: Ref, folder: string, readable: ReadonlySet<string>, problems: ProblemList, file: string, key: string): string[] | null {
  const list = typeof ref === 'string' ? [ref] : ref;
  const out: string[] = [];
  let ok = true;
  list.forEach((r, i) => {
    const at = typeof ref === 'string' ? key : joinPath(key, i);
    if (!r.startsWith(`${folder}/`)) { problems.error(file, at, 'resource_wrong_folder', { ref: r, folder }); ok = false; return; }
    const found = r.endsWith('/')
      // A folder holds its resources, not their translations (`classic.it.json`, GDD 2 rule 3b).
      ? [...readable].filter(p => p.startsWith(r) && /^[a-z0-9_-]+\.json$/.test(p.slice(r.length))).sort()
      : readable.has(r) ? [r] : [];
    if (found.length === 0) { problems.error(file, at, 'missing_resource', { ref: r }); ok = false; return; }
    for (const f of found) if (!out.includes(f)) out.push(f);
  });
  return ok ? out : null;
}

/** A Mode's themes (GDD 14 rule 20): `themes/` is every theme, `themes/<id>/` one. */
function themeRefs(ref: Ref, themes: ReadonlyMap<string, Theme>, problems: ProblemList, file: string): string[] | null {
  const list = typeof ref === 'string' ? [ref] : ref;
  const out: string[] = [];
  let ok = true;
  list.forEach((r, i) => {
    const at = typeof ref === 'string' ? 'themes' : joinPath('themes', i);
    const m = /^themes\/(?:([a-z0-9_-]+)\/)?$/.exec(r);
    if (!m) { problems.error(file, at, 'resource_wrong_folder', { ref: r, folder: 'themes' }); ok = false; return; }
    const found = m[1] === undefined ? [...themes.keys()].sort() : themes.has(m[1]) ? [m[1]] : [];
    if (found.length === 0) { problems.error(file, at, 'missing_resource', { ref: r }); ok = false; return; }
    for (const t of found) if (!out.includes(t)) out.push(t);
  });
  return ok ? out : null;
}

/**
 * The theme texts that name what a Mode does not have, counted over the Modes that play the
 * theme: one named by none of them is the error `theme_text_unknown` (GDD 32 rule 12, GDD 34).
 */
class UnknownLedger {
  private readonly checks = new Map<string, number>();
  private readonly misses = new Map<string, { file: string; path: string; params: Record<string, string>; n: number }>();
  /** A Mode checks the texts of a theme file. */
  checked(file: string): void { this.checks.set(file, (this.checks.get(file) ?? 0) + 1); }
  /** That Mode does not have what `path` names. */
  miss(file: string, path: string, params: Record<string, string>): void {
    const k = `${file}|${path}`;
    const m = this.misses.get(k);
    if (m) m.n++; else this.misses.set(k, { file, path, params, n: 1 });
  }
  /** Reports what every Mode missed. */
  report(problems: ProblemList): void {
    for (const m of this.misses.values()) if (m.n >= (this.checks.get(m.file) ?? 0)) problems.error(m.file, m.path, 'theme_text_unknown', m.params);
  }
}

/** Checks one Mode's resources together (GDD 2 Stage 5, over the Mode's files) and resolves its themes' events. */
function checkMode(src: ModeSource, docs: ReadonlyMap<string, JsonValue>, readable: ReadonlySet<string>, themes: ReadonlyMap<string, Theme>, lang: string, problems: ProblemList, ledger: UnknownLedger): PackMode | null {
  const L = src.layout;
  const rules = parse(Rules, L.rules, docs, problems);
  if (rules) withActors(rules, problems, L.rules);

  const attributes = new Map<string, Attribute>();
  let position: PositionAttribute | null = null;
  let attrsOk = true;
  for (const f of L.attributes) {
    const a = parseAttributes(f, docs, problems, lang);
    if (!a) { attrsOk = false; continue; }
    if (!a.complete) attrsOk = false;
    for (const [k, v] of a.map) {
      if (attributes.has(k)) { problems.error(f, '', 'duplicate_id', { id: k }); attrsOk = false; } else attributes.set(k, v);
    }
    if (a.position) {
      if (position) { problems.error(f, '', 'duplicate_id', { id: 'position' }); attrsOk = false; } else position = a.position;
    }
  }

  const tileTypes: Record<string, TileType> = Object.create(null) as Record<string, TileType>;
  const tileFiles: { file: string; entries: Record<string, TileType> }[] = [];
  let tilesOk = true;
  for (const f of L.tiles) {
    const t = parseEntries(TileType, f, docs, problems, false);
    if (!t) { tilesOk = false; continue; }
    if (!t.complete) tilesOk = false;
    tileFiles.push({ file: f, entries: t.entries });
    for (const [k, v] of Object.entries(t.entries)) {
      if (Object.hasOwn(tileTypes, k)) { problems.error(f, k, 'duplicate_id', { id: k }); tilesOk = false; } else tileTypes[k] = v;
    }
  }

  const board = parse(Board, L.board, docs, problems);

  // GDD 34 rule 7: the categories of the Mode's questions.
  const categories: Category[] = [];
  let categoriesOk = true;
  if (L.categories) {
    const list = parse(Categories, L.categories, docs, problems);
    if (!list) categoriesOk = false;
    else list.forEach((c, i) => {
      if (categories.some(x => x.id === c.id)) { problems.error(L.categories!, joinPath(joinPath('', i), 'id'), 'duplicate_id', { id: c.id }); categoriesOk = false; return; }
      checkText(problems, L.categories!, joinPath(joinPath('', i), 'name'), c.name, lang, true);
      categories.push(c);
    });
  }

  const events: Record<string, EventDef[]> = Object.create(null) as Record<string, EventDef[]>;
  const eventFiles: { file: string; entries: Record<string, EventDef[]> }[] = [];
  let eventsOk = true;
  for (const f of L.events) {
    const e = parseEntries(EventDef, f, docs, problems, true);
    if (!e) { eventsOk = false; continue; }
    if (!e.complete) eventsOk = false;
    eventFiles.push({ file: f, entries: e.entries });
    for (const [g, list] of Object.entries(e.entries)) events[g] = [...(events[g] ?? []), ...list];
  }

  // GDD 14 rules 19–22 (2026-12-19): a Mode's content is under its folder, `modes/<mode>/`; a Mode
  // that extends another finds there what its own folder lacks, then the theme's folder (older packs).
  const chainIds = src.own.length > 0 ? src.own.map(f => MODE_FILE.exec(f)![1]) : [src.id];
  const contentFile = (rel: string): string | null => chainIds.map(id => `modes/${id}/${rel}`).find(f => readable.has(f)) ?? null;
  const eventsFile = (t: string): string => contentFile(`${t}/events.json`) ?? `themes/${t}/events.json`;
  // Groups a theme brings of its own count as known (GDD 14 rule 25).
  const themeGroups = L.themes.flatMap(t => {
    const doc = docs.get(eventsFile(t));
    return isObject(doc) ? Object.keys(doc) : [];
  });
  const ctx: Context = {
    problems, lang,
    attributes: attrsOk ? attributes : null,
    groups: eventsOk ? new Set([...Object.keys(events), ...themeGroups]) : null,
    length: board ? board.length : null,
    usedGroups: new Set(),
    effectGroups: new Set(),
    categories: categoriesOk ? new Set(categories.map(c => c.id)) : null,
    wrap: board?.wrap === true,
    tileChanges: new Set(),
    cardUses: new Set(),
    heldActors: [],
  };
  // GDD 14 decision 6: an event id is one event, in every group and file the Mode uses.
  const seen = new Set<string>();
  for (const { file, entries } of eventFiles) checkEvents(ctx, file, entries, seen);
  for (const { file, entries } of tileFiles) checkTileTypes(ctx, file, entries);
  const tiles = board && tilesOk ? checkBoard(ctx, L.board, board, tileTypes) : null;
  if (rules) checkRules(ctx, L.rules, rules, tilesOk ? tileTypes : null, eventsOk ? events : null);
  if (rules) checkWin(ctx, L.rules, rules.win, categories.length > 0);
  // A pack without modes/ has no Mode file to say its kind: a team's win makes it coop (GDD 35 rule 26).
  const kind = src.id === IMPLICIT_ID && rules && isTeamWin(rules.win) ? 'coop' : src.kind;
  if (rules) checkKind(problems, L.rules, kind, rules.win);
  // GDD 34 rules 4 and 7: the laps' attribute and each category's token are attributes of the player.
  const playerAttr = (id: string, file: string, at: string): void => {
    if (!attrsOk) return;
    const a = attributes.get(id);
    if (!a) problems.error(file, at, 'unknown_attribute', { id });
    else if (!(a.entities ?? ['player']).includes('player')) problems.error(file, at, 'attribute_entity', { id, entity: 'player' });
  };
  if (src.lapsAttribute) playerAttr(src.lapsAttribute, src.own[0] ?? L.rules, 'laps_attribute');
  categories.forEach((c, i) => playerAttr(c.attribute, L.categories!, joinPath(joinPath('', i), 'attribute')));
  for (const t of L.themes) {
    const theme = themes.get(t);
    if (theme?.texts) ledger.checked(`themes/${t}/theme.json`);
    if (theme?.texts) checkThemeTexts(problems, `themes/${t}/theme.json`, theme.texts, lang, {
      events: eventsOk ? events : null,
      tileTypes: tilesOk ? tileTypes : null,
      tiles: board ? board.tiles : null,
      attributes: attrsOk ? attributes : null,
      board: boardId(L.board),
      boards: new Set([boardId(L.board), ...[...readable].flatMap(f => /^boards\/([a-z0-9_-]+)\.json$/.exec(f)?.[1] ?? [])]),
    }, ledger);
  }
  const themeEvents = new Map<string, ReadonlyMap<string, readonly EventDef[]>>();
  for (const t of L.themes) {
    const resolved = eventsOk ? themeEventsOf(ctx, t, eventsFile(t), themes.get(t), docs, readable, events) : null;
    if (resolved) themeEvents.set(t, resolved);
  }
  // GDD 34 rules 9–10: the Mode's common questions, then each theme's; every category needs one in every theme.
  const commonQuestions = contentFile('questions.json') ?? `modes/${src.id}/questions.json`;
  const common = readable.has(commonQuestions) ? checkQuestions(ctx, commonQuestions, docs, new Set()) : [];
  let questionsOk = common !== null;
  const themeQuestions = new Map<string, ReadonlyMap<string, readonly Question[]>>();
  for (const t of L.themes) {
    const file = contentFile(`${t}/questions.json`) ?? `modes/${src.id}/${t}/questions.json`;
    const seen = new Set((common ?? []).map(q => q.id));
    const own = readable.has(file) ? checkQuestions(ctx, file, docs, seen) : [];
    if (own === null || common === null) { questionsOk = false; continue; }
    const byCat = new Map<string, Question[]>(categories.map(c => [c.id, []]));
    for (const q of [...common, ...own]) byCat.get(q.category)?.push(q);
    if (categoriesOk) for (const c of categories) if (byCat.get(c.id)!.length === 0) {
      problems.error(readable.has(file) ? file : (readable.has(commonQuestions) ? commonQuestions : L.categories!), '', 'category_without_questions', { category: c.id, theme: t });
      questionsOk = false;
    }
    themeQuestions.set(t, byCat);
  }
  if (categories.length === 0 && (readable.has(commonQuestions) || L.themes.some(t => contentFile(`${t}/questions.json`) !== null))) {
    problems.error(readable.has(commonQuestions) ? commonQuestions : `modes/${src.id}`, '', 'questions_without_categories', { mode: src.id });
    questionsOk = false;
  }
  if (rules && eventsOk && tilesOk && board && eventFiles.length > 0) {
    for (const g of Object.keys(events).sort()) if (!ctx.usedGroups.has(g)) problems.warn(eventFiles[0].file, g, 'unused_group', { id: g });
  }
  if (!rules || !attrsOk || !tilesOk || !eventsOk || !board || !tiles || themeEvents.size !== L.themes.length || !categoriesOk || !questionsOk) return null;

  const themeFiles = new Map<string, readonly string[]>();
  for (const t of L.themes) {
    const own = [`themes/${t}/theme.json`, eventsFile(t), contentFile(`${t}/questions.json`) ?? ''].filter(f => readable.has(f));
    themeFiles.set(t, [...own, ...(themes.get(t)?.music?.tracks ?? []).map(tr => musicPath(t, tr.file))]);
  }
  return {
    id: src.id, name: src.name, description: src.description, howToPlay: src.howToPlay,
    files: [...src.own, L.board, L.rules, ...L.tiles, ...L.attributes, ...L.events, ...(L.categories ? [L.categories] : []), commonQuestions].filter(f => readable.has(f)),
    rules, time: src.time, attributes, position,
    tileTypes: new Map(Object.entries(tileTypes)),
    board: { id: boardId(L.board), length: board.length, tiles, wrap: board.wrap === true },
    events: new Map(Object.entries(events)),
    effectGroups: [...ctx.effectGroups].sort(),
    themes: L.themes,
    themeEvents,
    themeFiles,
    categories,
    themeQuestions,
    lapsAttribute: src.lapsAttribute,
    kind,
    usesCards: ctx.cardUses.size > 0,
  };
}

/**
 * GDD 34 rule 9: one questions file. Each question's category is the Mode's, its texts are
 * there, its answers differ; ids are one question each, across the common file and the theme's.
 * Null when the file is wrong.
 */
function checkQuestions(ctx: Context, file: string, docs: ReadonlyMap<string, JsonValue>, seen: Set<string>): Question[] | null {
  const list = parse(Questions, file, docs, ctx.problems);
  if (!list) return null;
  let ok = true;
  list.forEach((q, i) => {
    const at = joinPath('', i);
    if (seen.has(q.id)) { ctx.problems.error(file, joinPath(at, 'id'), 'duplicate_id', { id: q.id }); ok = false; }
    seen.add(q.id);
    if (ctx.categories && !ctx.categories.has(q.category)) { ctx.problems.error(file, joinPath(at, 'category'), 'unknown_category', { id: q.category }); ok = false; }
    checkText(ctx.problems, file, joinPath(at, 'text'), q.text, ctx.lang, true);
    q.answers.forEach((a, j) => checkText(ctx.problems, file, joinPath(joinPath(at, 'answers'), j), a, ctx.lang, true));
    // The same words twice would make two answers look alike, in any language.
    const langs = new Set(q.answers.flatMap(a => typeof a === 'string' ? [''] : Object.keys(a)));
    for (const l of langs) {
      const words = q.answers.map(a => (typeof a === 'string' ? a : a[l] ?? '').trim().toLowerCase()).filter(w => w !== '');
      if (new Set(words).size !== words.length) { ctx.problems.error(file, joinPath(at, 'answers'), 'duplicate_answers', { id: q.id }); ok = false; break; }
    }
  });
  return ok ? list : null;
}

/** GDD 34 rule 21 and Edge Cases: `collect` needs categories; a board that wraps has no finish to reach. */
function checkWin(ctx: Context, file: string, win: Rules['win'], hasCategories: boolean): void {
  if (win.type === 'collect' && !hasCategories) ctx.problems.error(file, 'win', 'collect_without_categories');
  if (win.type !== 'collect' && ctx.wrap) ctx.problems.error(file, 'win', 'wrap_without_finish', { type: win.type });
}

/** GDD 35 rule 10: a `coop` Mode wins as a team, a `pvp` one never does. */
function checkKind(problems: ProblemList, file: string, kind: 'pvp' | 'coop', win: Rules['win']): void {
  if (kind === 'coop' && !isTeamWin(win)) problems.error(file, 'win', 'coop_without_team_win');
  if (kind === 'pvp' && isTeamWin(win)) problems.error(file, 'win', 'team_win_in_pvp');
}

/** An event with a theme's words over it; its effects are the event's own (GDD 32 rule 12, GDD 14 rule 25). */
export function withWords(e: EventDef, w: { title?: Text; text?: Text; options?: readonly Text[] } | undefined): EventDef {
  if (!w) return e;
  return {
    ...e,
    title: w.title ?? e.title,
    text: w.text ?? e.text,
    ...(e.options ? { options: e.options.map((o, i) => ({ ...o, label: w.options?.[i] ?? o.label })) } : {}),
  };
}

/**
 * A theme's events by group (GDD 14 rules 12–13, 25): its `events.json`, calls to common
 * events and events of its own; without that file every common event, with the words of
 * `texts.events` when the theme has them. Groups in the common order, then the theme's own.
 */
function themeEventsOf(ctx: Context, t: string, file: string, theme: Theme | undefined, docs: ReadonlyMap<string, JsonValue>, readable: ReadonlySet<string>, common: Readonly<Record<string, readonly EventDef[]>>): Map<string, readonly EventDef[]> | null {
  const { problems, lang } = ctx;
  if (!readable.has(file)) {
    const words = theme?.texts?.events;
    return new Map(Object.entries(common).map(([g, list]) => [g, list.map(e => withWords(e, words?.[e.id]))]));
  }
  const doc = docs.get(file);
  if (doc === undefined) return null;
  if (!isObject(doc)) { problems.error(file, '', 'wrong_type', { expected: 'object' }); return null; }
  if (theme?.texts?.events) problems.error(`themes/${t}/theme.json`, 'texts.events', 'theme_events_twice', { file });
  const byId = new Map<string, { group: string; ev: EventDef }>();
  for (const [g, list] of Object.entries(common)) for (const ev of list) byId.set(ev.id, { group: g, ev });
  const found = new Map<string, EventDef[]>();
  const seen = new Set<string>();
  let ok = true;
  for (const [group, list] of Object.entries(doc)) {
    if (!ID.test(group)) { problems.error(file, group, 'bad_format', { value: group }); ok = false; continue; }
    if (!Array.isArray(list)) { problems.error(file, group, 'wrong_type', { expected: 'array' }); ok = false; continue; }
    const out: EventDef[] = [];
    list.forEach((item, i) => {
      const at = joinPath(group, i);
      const id = isObject(item) && typeof item.id === 'string' ? item.id : null;
      if (id !== null) {
        if (seen.has(id)) problems.error(file, joinPath(at, 'id'), 'duplicate_id', { id });
        seen.add(id);
      }
      const own = isObject(item) && (Object.hasOwn(item, 'effects') || Object.hasOwn(item, 'target') || (Array.isArray(item.options) && item.options.some(o => isObject(o) && !Text.safeParse(o).success)));
      if (own) {
        // Rule 13: a common event is called, never changed.
        if (id !== null && byId.has(id)) { problems.error(file, at, 'theme_event_changes_common', { id }); ok = false; return; }
        const r = EventDef.safeParse(item);
        if (!r.success) { translate(r.error.issues, file, at, item, problems); ok = false; return; }
        checkEvent(ctx, file, at, r.data);
        out.push(r.data);
        return;
      }
      const r = ThemeEventRef.safeParse(item);
      if (!r.success) { translate(r.error.issues, file, at, item, problems); ok = false; return; }
      const w = r.data;
      const c = byId.get(w.id);
      if (!c) { problems.error(file, joinPath(at, 'id'), 'unknown_common_event', { id: w.id }); ok = false; return; }
      if (c.group !== group) { problems.error(file, joinPath(at, 'id'), 'common_event_wrong_group', { id: w.id, group: c.group }); ok = false; return; }
      const want = c.ev.options?.length ?? 0;
      if (w.options && w.options.length !== want) { problems.error(file, joinPath(at, 'options'), 'option_count_mismatch', { id: w.id, count: w.options.length, needed: want }); ok = false; return; }
      for (const k of ['title', 'text'] as const) if (w[k] !== undefined) checkText(problems, file, joinPath(at, k), w[k]!, lang, k === 'title');
      w.options?.forEach((o, j) => checkText(problems, file, joinPath(joinPath(at, 'options'), j), o, lang, true));
      out.push(withWords(c.ev, w));
    });
    found.set(group, out);
  }
  if (!ok) return null;
  const order = [...Object.keys(common).filter(g => found.has(g)), ...[...found.keys()].filter(g => !Object.hasOwn(common, g))];
  return new Map(order.map(g => [g, found.get(g)!]));
}

/** The Rulesets (GDD 14 rule 21); a pack without any has one per Mode, named like it, that changes nothing. */
function readRulesets(docs: ReadonlyMap<string, JsonValue>, sources: readonly ModeSource[], declared: readonly string[], modes: ReadonlyMap<string, PackMode>, problems: ProblemList, lang: string): Map<string, PackRuleset> {
  const out = new Map<string, PackRuleset>();
  const raws = rawDefs(docs, RULESET_FILE, problems);
  if (raws.size === 0) {
    for (const src of sources) {
      const mode = modes.get(src.id);
      if (mode) out.set(src.id, rulesetOf({ id: src.id, name: src.name, mode: src.id }, [], mode, problems, ''));
    }
    return out;
  }
  // The closed list first (decision 5), so a wrong key is named as such, then left out.
  const clean = new Map<string, { file: string; doc: Obj }>();
  for (const [id, { file, doc }] of raws) {
    const kept: Obj = {};
    for (const [k, v] of Object.entries(doc)) {
      if (RULESET_KEYS.includes(k)) kept[k] = v; else problems.error(file, k, 'ruleset_key_not_allowed', { key: k, allowed: RULESET_KEYS.join(', ') });
    }
    if ((kept.mode === undefined) === (kept.extends === undefined)) problems.error(file, '', 'ruleset_needs_one_parent');
    clean.set(id, { file, doc: kept });
  }
  for (const [id, { file }] of clean) {
    const chain = resolveChain(id, clean, problems, mergeRuleset);
    if (!chain) continue;
    if (chain.doc.id !== id) problems.error(file, 'id', 'id_not_file_name', { id: String(chain.doc.id), file });
    const def = parse(RulesetDef, file, new Map([[file, chain.doc]]), problems);
    if (!def) continue;
    checkText(problems, file, 'name', def.name, lang, true);
    checkHowToPlay(def.how_to_play, problems, file, lang);
    if (!declared.includes(def.mode)) { problems.error(file, 'mode', 'unknown_mode', { id: def.mode }); continue; }
    const mode = modes.get(def.mode);
    if (mode) out.set(id, rulesetOf(def, chain.files, mode, problems, file));
  }
  return out;
}

/**
 * GDD 14 rule 30: the playlists. Each entry names a Ruleset of the pack and a theme that
 * Ruleset allows; the players every entry allows must overlap.
 */
function readPlaylists(docs: ReadonlyMap<string, JsonValue>, rulesets: ReadonlyMap<string, PackRuleset>, problems: ProblemList, lang: string): Map<string, PackPlaylist> {
  const out = new Map<string, PackPlaylist>();
  for (const [id, { file, doc }] of rawDefs(docs, PLAYLIST_FILE, problems)) {
    const def = parse(PlaylistDef, file, new Map([[file, doc]]), problems);
    if (!def) continue;
    if (def.id !== id) problems.error(file, 'id', 'id_not_file_name', { id: def.id, file });
    checkText(problems, file, 'name', def.name, lang, true);
    let ok = true;
    const span = (key: 'total' | 'humans'): readonly [number, number] | null => {
      let lo = -Infinity, hi = Infinity, any = false;
      for (const e of def.entries) {
        const v = rulesets.get(e.ruleset)?.players[key];
        if (v) { lo = Math.max(lo, v[0]); hi = Math.min(hi, v[1]); any = true; }
      }
      return any ? [lo, hi] : null;
    };
    def.entries.forEach((e, i) => {
      const at = joinPath(joinPath('entries', i), 'ruleset');
      const rs = rulesets.get(e.ruleset);
      if (!rs) { problems.error(file, at, 'unknown_ruleset', { id: e.ruleset }); ok = false; return; }
      if (rs.ghost?.questions) { problems.error(file, at, 'playlist_ghost_challenge', { id: e.ruleset }); ok = false; return; } // GDD 33 rule 1
      if (e.theme !== undefined && !rs.themes.includes(e.theme)) {
        problems.error(file, joinPath(joinPath('entries', i), 'theme'), 'playlist_theme_not_allowed', { id: e.theme, ruleset: e.ruleset });
        ok = false;
      }
    });
    if (!ok) continue;
    const players = { total: span('total'), humans: span('humans') };
    if ((players.total && players.total[0] > players.total[1]) || (players.humans && players.humans[0] > players.humans[1])) {
      problems.error(file, 'entries', 'playlist_players_disjoint', { id });
      continue;
    }
    out.set(id, {
      id, name: def.name, description: def.description, order: def.order ?? 'sequence',
      entries: def.entries.map(e => ({ ruleset: e.ruleset, theme: e.theme ?? null })), players,
    });
  }
  return out;
}

/** A Ruleset over its Mode: the rules with its keys over the Mode's, its limits, themes and used groups (GDD 14 rules 14, 21; F1). */
function rulesetOf(def: Pick<RulesetDef, 'id' | 'name' | 'mode'> & Partial<RulesetDef>, files: readonly string[], mode: PackMode, problems: ProblemList, file: string): PackRuleset {
  const rules: Record<string, unknown> = { ...mode.rules };
  for (const k of RULESET_RULE_KEYS) {
    if (def[k] === undefined) continue;
    if (def[k] === null) delete rules[k]; else rules[k] = def[k];
  }
  const questions = def.ghost_challenge && def.ghost_challenge !== true ? def.ghost_challenge.questions : null;
  if (questions !== null) return questionsRuleset(def, files, mode, rules as Rules, questions, problems, file);
  const merged = rules as Rules;
  const known = new Set([...mode.events.keys(), ...[...mode.themeEvents.values()].flatMap(e => [...e.keys()])]);
  // GDD 35 rule 9: a Ruleset's older `director` key is its actor `director`; `null` takes the actors away.
  if (def.director !== undefined) {
    delete merged.director;
    if (def.actors !== undefined && def.actors !== null) problems.error(file, 'director', 'director_and_actors', {});
    else if (def.director === null) delete merged.actors;
    else { merged.actors = [legacyActor(def.director)]; problems.warn(file, 'director', 'director_renamed', {}); }
  }
  if (def.actors || (def.director && !def.actors)) checkActors(merged.actors ?? [], problems, file, known, null);
  if (def.win) checkKind(problems, file, mode.kind, merged.win);
  if (def.win || def.cards || def.actors !== undefined) checkCards(merged, mode.attributes, problems, file);
  if (def.cards === null && mode.usesCards) problems.error(file, 'cards', 'cards_without_rules');
  const span = (key: 'total' | 'humans', low: number, high: number): readonly [number, number] | null => {
    const v = def.players?.[key];
    if (!v) return null;
    if (v[0] > v[1] || v[0] < low || v[1] > high) { problems.error(file, `players.${key}`, 'players_out_of_range', { min: v[0], max: v[1], low, high }); return null; }
    return [v[0], v[1]];
  };
  const total = span('total', 1, PLAYER_COUNT);
  const humans = span('humans', 0, total ? total[1] : PLAYER_COUNT);
  const { themes, dflt } = rulesetThemes(def, mode, problems, file);
  const groups = [...new Set([...mode.effectGroups, ...merged.triggers.map(t => t.group), ...(merged.actors ?? []).map(a => a.group)])].sort();
  // Rule 14: every group the match can draw from has an event in every theme it can be played with.
  for (const t of themes) {
    const evFile = mode.themeFiles.get(t)?.find(f => f.endsWith('/events.json'));
    if (!evFile) continue; // without events.json the theme has the common events
    const ev = mode.themeEvents.get(t);
    for (const g of groups) if (!ev?.get(g)?.length) problems.error(evFile, g, 'empty_group', { theme: t, group: g, ruleset: def.id });
  }
  // GDD 34: a Ruleset's `win` meets the Mode's board and categories like the Mode's own.
  if (def.win) {
    if (def.win.type === 'collect' && mode.categories.length === 0) problems.error(file, 'win', 'collect_without_categories');
    if (def.win.type !== 'collect' && mode.board.wrap) problems.error(file, 'win', 'wrap_without_finish', { type: def.win.type });
  }
  return {
    id: def.id, name: def.name, description: def.description, howToPlay: def.how_to_play ?? null, mode: mode.id, files,
    rules: merged, players: { total, humans }, time: def.time === undefined ? mode.time : def.time, themes, defaultTheme: dflt, groups,
    ghost: def.ghost_challenge ? { questions: null } : null, board: null,
  };
}

/** The themes a Ruleset can be played with, in the Mode's order, and its default one. */
function rulesetThemes(def: Partial<RulesetDef>, mode: PackMode, problems: ProblemList, file: string): { readonly themes: readonly string[]; readonly dflt: string | null } {
  const allowed = def.theme?.allowed ?? mode.themes;
  for (const t of allowed) if (!mode.themes.includes(t)) problems.error(file, 'theme.allowed', 'theme_not_in_mode', { id: t, mode: mode.id });
  const themes = mode.themes.filter(t => allowed.includes(t));
  const dflt = def.theme?.default ?? null;
  if (dflt !== null && !themes.includes(dflt)) problems.error(file, 'theme.default', 'theme_not_in_mode', { id: dflt, mode: mode.id });
  return { themes, dflt };
}

/**
 * GDD 33 rules 1–4: the Ruleset of a challenge of `n` questions. The pack says only how many:
 * one player, a board as long as the questions with one question a tile, the categories in turn
 * in the pack's order, one step a turn (a die of one face), nothing drawn, the end on the last tile.
 */
function questionsRuleset(def: Pick<RulesetDef, 'id' | 'name' | 'mode'> & Partial<RulesetDef>, files: readonly string[], mode: PackMode, rules: Rules, n: number, problems: ProblemList, file: string): PackRuleset {
  for (const k of GHOST_FIXED_KEYS) if (Object.hasOwn(def, k)) problems.error(file, k, 'ghost_challenge_fixed_key', { key: k });
  const { themes, dflt } = rulesetThemes(def, mode, problems, file);
  const at = 'ghost_challenge.questions';
  const cats = mode.categories;
  if (cats.length === 0) problems.error(file, at, 'ghost_challenge_without_categories', { mode: mode.id });
  checkKind(problems, file, mode.kind, { type: 'first' });
  // The tile of each category is the Mode's own, so it keeps the pack's name and look.
  const types = cats.map(c => {
    const found = [...mode.tileTypes].find(([, t]) => t.effects.length === 1 && t.effects[0].type === 'question' && t.effects[0].category === c.id);
    if (!found) problems.error(file, at, 'ghost_challenge_without_tile', { category: c.id });
    return found;
  });
  cats.forEach((c, i) => {
    // A challenge never asks the same question twice (ADR-0015 decision 4).
    const need = Math.floor(n / cats.length) + (i < n % cats.length ? 1 : 0);
    for (const t of themes) {
      const have = mode.themeQuestions.get(t)?.get(c.id)?.length ?? 0;
      if (have < need) problems.error(file, at, 'ghost_challenge_few_questions', { category: c.id, theme: t, have, need });
    }
  });
  const tiles = new Map<number, PackTile>();
  for (let i = 1; i <= n; i++) {
    const found = types[(i - 1) % types.length];
    if (!found) continue; // reported above
    const [type, t] = found;
    tiles.set(i, { index: i, type, name: t.name, text: t.text, look: t.look, effects: t.effects, relief: reliefAt(t.relief, i, t.effects) });
  }
  const { director: _d, actors: _a, flood: _f, cards: _c, ...rest } = rules;
  return {
    id: def.id, name: def.name, description: def.description, howToPlay: def.how_to_play ?? null, mode: mode.id, files,
    rules: {
      ...rest, dice: { count: 1, faces: 1 }, win: { type: 'first' }, max_rounds: n, exact_finish: false, triggers: [],
      final_question: false, correct_answer_rolls_again: false, held_token_rerolls: 0, held_token_lost_on_wrong: false, skip_idle_questions: false,
    },
    players: { total: [1, 1], humans: [1, 1] }, time: def.time === undefined ? mode.time : def.time, themes, defaultTheme: dflt, groups: [],
    ghost: { questions: n },
    // No board file has a colon in its name: a theme's names for the pack's own boards never land here.
    board: { id: `ghost:${n}`, length: n, tiles, wrap: false },
  };
}

// ---------------------------------------------------------------- structure

interface Schema<T> {
  safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: readonly object[] } };
}

interface Issue {
  readonly code: string;
  readonly path: readonly PropertyKey[];
  readonly [k: string]: unknown;
}

/** Parses one file with its schema, translating every issue; null when the file is absent or wrong. */
function parse<T>(schema: Schema<T>, file: string, docs: ReadonlyMap<string, JsonValue>, problems: ProblemList): T | null {
  if (!docs.has(file)) return null;
  const input = docs.get(file);
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  translate(r.error.issues, file, '', input, problems);
  return null;
}

/** Turns Zod issues into game problems (ADR-0002, Decision 5); unions are flattened. */
function translate(raw: readonly object[], file: string, base: string, input: unknown, problems: ProblemList, prefix: readonly PropertyKey[] = []): void {
  for (const issue of raw as readonly Issue[]) {
    const keys = [...prefix, ...issue.path];
    const path = keys.reduce<string>((p, k) => joinPath(p, typeof k === 'number' ? k : String(k)), base);
    const last = keys.length > 0 ? String(keys[keys.length - 1]) : '';
    switch (issue.code) {
      case 'unrecognized_keys':
        for (const k of issue.keys as string[]) problems.error(file, joinPath(path, k), 'unknown_key', { key: k });
        break;
      case 'invalid_type':
        if (valueAt(input, keys) === undefined) problems.error(file, path, 'missing_key', { key: last });
        else problems.error(file, path, 'wrong_type', { expected: String(issue.expected) });
        break;
      case 'invalid_value':
        problems.error(file, path, 'bad_value', { allowed: (issue.values as unknown[]).map(String).join(', ') });
        break;
      case 'invalid_format':
        if (SEMVER_KEYS.has(last)) problems.error(file, path, 'bad_semver', { value: String(valueAt(input, keys)) });
        else problems.error(file, path, 'bad_format', { value: String(valueAt(input, keys)) });
        break;
      case 'too_small':
        problems.error(file, path, 'too_small', { min: String(issue.minimum) });
        break;
      case 'too_big':
        problems.error(file, path, 'too_big', { max: String(issue.maximum) });
        break;
      case 'invalid_union':
        translateUnion(issue, keys, path, file, base, input, problems);
        break;
      default:
        problems.error(file, path, 'bad_format', { value: String(valueAt(input, keys)) });
    }
  }
}

function translateUnion(issue: Issue, keys: readonly PropertyKey[], path: string, file: string, base: string, input: unknown, problems: ProblemList): void {
  if (issue.note === 'No matching discriminator') {
    const value = String(valueAt(input, keys));
    const options = (issue.options as unknown[]).map(String);
    const isEffect = options.length === EFFECT_TYPES.length && EFFECT_TYPES.every(t => options.includes(t));
    if (isEffect) problems.error(file, path, 'bad_effect_type', { value, allowed: EFFECT_TYPES.join(', ') });
    else problems.error(file, path, 'bad_value', { allowed: options.join(', ') });
    return;
  }
  // Pick the branch that got furthest: not a type mismatch at the union itself, fewest issues.
  const branches = (issue.errors as Issue[][]).filter(b => !(b.length === 1 && b[0].code === 'invalid_type' && b[0].path.length === 0));
  if (branches.length === 0) {
    const expected = (issue.errors as Issue[][]).map(b => String(b[0]?.expected)).join(' | ');
    problems.error(file, path, 'wrong_type', { expected });
    return;
  }
  const best = branches.reduce((a, b) => (b.length < a.length ? b : a));
  translate(best, file, base, input, problems, keys);
}

function valueAt(v: unknown, keys: readonly PropertyKey[]): unknown {
  let cur = v;
  for (const k of keys) {
    if (cur === null || typeof cur !== 'object') return undefined;
    const key = typeof k === 'number' ? k : String(k);
    if (!Object.hasOwn(cur, key)) return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
  }
  return cur;
}

/**
 * Parses an id-keyed file entry by entry (`tile_types.json`, or `events.json` with
 * a list per group), so one wrong entry does not hide the checks of the others.
 */
function parseEntries<T>(schema: Schema<T>, file: string, docs: ReadonlyMap<string, JsonValue>, problems: ProblemList, lists: false): { entries: Record<string, T>; complete: boolean } | null;
function parseEntries<T>(schema: Schema<T>, file: string, docs: ReadonlyMap<string, JsonValue>, problems: ProblemList, lists: true): { entries: Record<string, T[]>; complete: boolean } | null;
function parseEntries<T>(schema: Schema<T>, file: string, docs: ReadonlyMap<string, JsonValue>, problems: ProblemList, lists: boolean): { entries: Record<string, T | T[]>; complete: boolean } | null {
  if (!docs.has(file)) return null;
  const doc = docs.get(file);
  if (!isObject(doc)) { problems.error(file, '', 'wrong_type', { expected: 'object' }); return null; }
  const entries: Record<string, T | T[]> = Object.create(null) as Record<string, T | T[]>;
  let complete = true;
  const one = (value: unknown, path: string): T | null => {
    const r = schema.safeParse(value);
    if (r.success) return r.data;
    translate(r.error.issues, file, path, value, problems);
    complete = false;
    return null;
  };
  for (const key of Object.keys(doc)) {
    if (!ID.test(key)) { problems.error(file, key, 'bad_format', { value: key }); complete = false; continue; }
    const value = doc[key];
    if (!lists) {
      const item = one(value, key);
      if (item) entries[key] = item;
      continue;
    }
    if (!Array.isArray(value)) { problems.error(file, key, 'wrong_type', { expected: 'array' }); complete = false; continue; }
    entries[key] = value.map((v, i) => one(v, joinPath(key, i))).filter((x): x is T => x !== null);
  }
  return { entries, complete };
}

const ID = /^[a-z0-9_-]{1,40}$/;

const isObject = (v: unknown): v is Record<string, JsonValue> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** `attributes.json` with `position` held to its reserved shape (rule 8). */
function parseAttributes(file: string, docs: ReadonlyMap<string, JsonValue>, problems: ProblemList, lang: string): { map: Map<string, Attribute>; position: PositionAttribute | null; complete: boolean } | null {
  const list = docs.get(file);
  if (list === undefined) return null;
  if (!Array.isArray(list)) { problems.error(file, '', 'wrong_type', { expected: 'array' }); return null; }
  const map = new Map<string, Attribute>();
  let position: PositionAttribute | null = null;
  let ok = true;
  list.forEach((item, i) => {
    const at = joinPath('', i);
    if (isObject(item) && item.id === 'position') {
      const r = PositionAttribute.safeParse(item);
      if (!r.success) { problems.error(file, at, 'reserved_attribute'); ok = false; return; }
      position = r.data;
      checkText(problems, file, joinPath(at, 'label'), r.data.label, lang, true);
      return;
    }
    const r = Attribute.safeParse(item);
    if (!r.success) { translate(r.error.issues, file, at, item, problems); ok = false; return; }
    const a = r.data;
    if (map.has(a.id)) { problems.error(file, joinPath(at, 'id'), 'duplicate_id', { id: a.id }); ok = false; return; }
    map.set(a.id, a);
    checkText(problems, file, joinPath(at, 'label'), a.label, lang, true);
    const lo = a.min ?? -9999, hi = a.max ?? 9999;
    if (a.min !== undefined && a.max !== undefined && a.min > a.max) problems.error(file, at, 'attribute_bounds', { min: a.min, max: a.max });
    else if (a.initial < lo || a.initial > hi) problems.error(file, joinPath(at, 'initial'), 'attribute_initial_out_of_bounds', { initial: a.initial, min: lo, max: hi });
    if (a.min !== undefined && a.min === a.max) problems.warn(file, at, 'attribute_fixed', { id: a.id });
  });
  return { map, position, complete: ok };
}

function checkText(problems: ProblemList, file: string, path: string, t: Text, lang: string, required: boolean): void {
  const code = textProblem(t, lang, required);
  if (code) problems.error(file, path, code, { language: lang });
  // Pack texts have no placeholders in the MVP: a {word} is shown as written, probably not what the author meant (GDD 5, rule 6).
  if ((typeof t === 'string' ? [t] : Object.values(t)).some(s => /\{\w+\}/.test(s))) problems.warn(file, path, 'text_braces');
}

// ---------------------------------------------------------------- meaning

interface Context {
  readonly problems: ProblemList;
  readonly lang: string;
  /** null when the file failed: references into it are not checked. */
  readonly attributes: ReadonlyMap<string, Attribute> | null;
  readonly groups: ReadonlySet<string> | null;
  readonly length: number | null;
  /** Every group a tile, an event, a trigger or the director names. */
  readonly usedGroups: Set<string>;
  /** The groups tiles and events name (GDD 14, F1): the part no Ruleset changes. */
  readonly effectGroups: Set<string>;
  /** GDD 34 rule 7: the Mode's category ids; null when the categories file failed. */
  readonly categories: ReadonlySet<string> | null;
  /** GDD 34 rule 1: the Mode's board wraps. */
  readonly wrap: boolean;
  /** GDD 35 rule 15: the `flood`/`drain` counts the Mode's effects use (`level`, `count`). */
  readonly tileChanges: Set<string>;
  /** GDD 36: what of the Mode's content needs the rules' `cards` block (`strike`, `deal`, a hand). */
  readonly cardUses: Set<string>;
  /** GDD 35 rule 6b: the actors a `hold` names, with where. */
  readonly heldActors: { readonly file: string; readonly path: string; readonly actor: string }[];
}

/** Checks one list of effects; `entity` is who receives them (`player` for tiles and events). */
function checkEffects(ctx: Context, file: string, path: string, effects: readonly Effect[], inOption = false): void {
  const { problems } = ctx;
  effects.forEach((e, i) => {
    const at = joinPath(path, i);
    switch (e.type) {
      case 'attribute': {
        if (e.attribute === 'position') { problems.error(file, joinPath(at, 'attribute'), 'attribute_position'); break; }
        if (!ctx.attributes) break;
        const def = ctx.attributes.get(e.attribute);
        if (!def) { problems.error(file, joinPath(at, 'attribute'), 'unknown_attribute', { id: e.attribute }); break; }
        // GDD 35 rule 6: with `actor`, an attribute of that actor.
        const entity = e.actor !== undefined ? `actor:${e.actor}` : 'player';
        if (e.actor !== undefined && e.who !== undefined) problems.error(file, at, 'effect_shape', { what: 'actor | who' });
        if (!(def.entities ?? ['player']).includes(entity)) problems.error(file, at, 'attribute_entity', { id: e.attribute, entity });
        const forms = [e.delta !== undefined, e.min !== undefined || e.max !== undefined, e.set !== undefined].filter(Boolean).length;
        if (forms !== 1 || ((e.min === undefined) !== (e.max === undefined))) problems.error(file, at, 'effect_shape', { what: 'delta | min+max | set' });
        else checkRange(ctx, file, at, e.min, e.max);
        break;
      }
      case 'move': {
        const forms = [e.by !== undefined, e.min !== undefined || e.max !== undefined].filter(Boolean).length;
        if (forms !== 1 || ((e.min === undefined) !== (e.max === undefined))) problems.error(file, at, 'effect_shape', { what: 'by | min+max' });
        else if (e.by === 0) problems.error(file, joinPath(at, 'by'), 'move_zero');
        else checkRange(ctx, file, at, e.min, e.max);
        break;
      }
      case 'move_to':
        if (ctx.length !== null && e.to > ctx.length) problems.error(file, joinPath(at, 'to'), 'move_to_out_of_board', { to: e.to, length: ctx.length });
        break;
      case 'event':
        ctx.usedGroups.add(e.group);
        ctx.effectGroups.add(e.group);
        if (ctx.groups && !ctx.groups.has(e.group)) problems.error(file, joinPath(at, 'group'), 'unknown_group', { id: e.group });
        break;
      case 'question':
        if (ctx.categories && !ctx.categories.has(e.category)) problems.error(file, joinPath(at, 'category'), 'unknown_category', { id: e.category });
        break;
      case 'flood':
      case 'drain':
        ctx.tileChanges.add(e.count === 'level' ? 'level' : 'count');
        break;
      case 'strike':
        // GDD 36 rule 4: a strike is a card a player plays before their roll.
        ctx.cardUses.add('strike');
        if (!inOption) problems.error(file, at, 'strike_outside_option');
        break;
      case 'deal':
        ctx.cardUses.add('deal');
        break;
      case 'hold':
        ctx.heldActors.push({ file, path: joinPath(at, 'actor'), actor: e.actor });
        break;
      default:
        break;
    }
    // GDD 35 rule 13: `among` only with `chosen`; `chosen` only in an option, which a player chooses.
    if ('among' in e && e.among !== undefined && e.who !== 'chosen') problems.error(file, joinPath(at, 'among'), 'among_without_chosen');
    if ('who' in e && e.who === 'chosen' && !inOption) problems.error(file, joinPath(at, 'who'), 'chosen_outside_option');
  });
  if (inOption) {
    const among = new Set(effects.filter(e => 'who' in e && e.who === 'chosen').map(e => ('among' in e ? e.among : undefined) ?? 'free'));
    if (among.size > 1) problems.error(file, path, 'chosen_among_mismatch');
  }
}

function checkRange(ctx: Context, file: string, at: string, min: number | undefined, max: number | undefined): void {
  if (min === undefined || max === undefined) return;
  if (min > max) ctx.problems.error(file, at, 'range_inverted', { min, max });
  else if (min === max) ctx.problems.warn(file, at, 'range_single', { value: min });
}

/** A file of events; `seen` holds the ids met so far in the Mode (GDD 14 decision 6: one id, one event). */
function checkEvents(ctx: Context, file: string, events: Readonly<Record<string, readonly EventDef[]>>, seen: Set<string>): void {
  for (const [group, list] of Object.entries(events)) {
    if (list.length === 0) ctx.problems.error(file, group, 'group_empty', { id: group });
    list.forEach((ev, i) => {
      const at = joinPath(joinPath('', group), i);
      if (seen.has(ev.id)) ctx.problems.error(file, joinPath(at, 'id'), 'duplicate_id', { id: ev.id });
      seen.add(ev.id);
      checkEvent(ctx, file, at, ev);
    });
  }
}

/** One event's texts, options and effects (GDD 7); ids are checked across files by the Mode. */
function checkEvent(ctx: Context, file: string, at: string, ev: EventDef): void {
  checkText(ctx.problems, file, joinPath(at, 'title'), ev.title, ctx.lang, true);
  checkText(ctx.problems, file, joinPath(at, 'text'), ev.text, ctx.lang, false);
  const hasEffects = ev.effects !== undefined, hasOptions = ev.options !== undefined;
  if (hasEffects === hasOptions) ctx.problems.error(file, at, 'event_effects_and_options');
  if (hasOptions) {
    if (ev.target === 'all') ctx.problems.error(file, joinPath(at, 'target'), 'event_options_all');
    if (ev.options!.length < 2 || ev.options!.length > MAX_OPTIONS) ctx.problems.error(file, joinPath(at, 'options'), 'event_options_count', { count: ev.options!.length, max: MAX_OPTIONS });
    ev.options!.forEach((o, j) => {
      checkText(ctx.problems, file, joinPath(joinPath(joinPath(at, 'options'), j), 'label'), o.label, ctx.lang, true);
      checkEffects(ctx, file, joinPath(joinPath(joinPath(at, 'options'), j), 'effects'), o.effects, true);
    });
  }
  if (ev.default !== undefined && (!hasOptions || ev.default < 0 || ev.default >= ev.options!.length)) ctx.problems.error(file, joinPath(at, 'default'), 'event_default', { default: ev.default });
  if (hasEffects) checkEffects(ctx, file, joinPath(at, 'effects'), ev.effects!);
  if (ev.cards) {
    ctx.cardUses.add('cards');
    if (!hasOptions) ctx.problems.error(file, joinPath(at, 'cards'), 'cards_without_options');
  }
}

function checkTileTypes(ctx: Context, file: string, types: Readonly<Record<string, TileType>>): void {
  for (const [id, t] of Object.entries(types)) {
    checkText(ctx.problems, file, joinPath(id, 'name'), t.name, ctx.lang, true);
    if (t.text !== undefined) checkText(ctx.problems, file, joinPath(id, 'text'), t.text, ctx.lang, false);
    checkEffects(ctx, file, joinPath(id, 'effects'), t.effects);
    if (t.relief === 'by_destination' && !t.effects.some(e => e.type === 'move_to')) {
      ctx.problems.error(file, joinPath(id, 'relief'), 'by_destination_no_move_to');
    }
  }
}

function checkBoard(ctx: Context & { readonly length: number | null }, file: string, board: Board, types: Readonly<Record<string, TileType>>): Map<number, PackTile> {
  const tiles = new Map<number, PackTile>();
  const jumps = new Map<number, number>();
  for (const key of Object.keys(board.tiles).sort((a, b) => Number(a) - Number(b))) {
    const index = Number(key);
    const def = board.tiles[key];
    const at = joinPath('tiles', key);
    // On a board that wraps the last tile is a tile of the ring like any other (GDD 34 rule 1).
    if (index <= 0 || index > board.length || (index === board.length && !board.wrap)) { ctx.problems.error(file, at, 'tile_out_of_board', { tile: index, length: board.length }); continue; }
    if (!Object.hasOwn(types, def.type)) { ctx.problems.error(file, joinPath(at, 'type'), 'unknown_tile_type', { id: def.type }); continue; }
    const type = types[def.type];
    if (def.name !== undefined) checkText(ctx.problems, file, joinPath(at, 'name'), def.name, ctx.lang, true);
    if (def.text !== undefined) checkText(ctx.problems, file, joinPath(at, 'text'), def.text, ctx.lang, false);
    const effects = def.effects ?? type.effects;
    if (def.effects) checkEffects(ctx, file, joinPath(at, 'effects'), def.effects);
    for (const e of effects) {
      if (e.type !== 'move_to') continue;
      if (e.to === index) ctx.problems.warn(file, at, 'move_to_self', { tile: index });
      jumps.set(index, e.to);
    }
    if (type.relief === 'by_destination' && !effects.some(e => e.type === 'move_to')) {
      ctx.problems.error(file, at, 'by_destination_no_move_to');
    }
    // GDD 34 rule 18: a trap without an escape opens when "nobody is behind", which a ring does not have.
    if (board.wrap && effects.some(e => e.type === 'trap' && e.escape === undefined)) ctx.problems.error(file, at, 'trap_needs_escape_on_wrap', { tile: index });
    tiles.set(index, {
      index, type: def.type, name: def.name ?? type.name, text: def.text ?? type.text, look: def.look ?? type.look,
      effects, relief: reliefAt(type.relief, index, effects),
    });
  }
  for (const [from] of jumps) {
    const seen = new Set<number>([from]);
    let at = jumps.get(from)!;
    while (jumps.has(at) && !seen.has(at)) { seen.add(at); at = jumps.get(at)!; }
    if (at === from && seen.size > 1 && from === Math.min(...seen)) ctx.problems.warn(file, joinPath('tiles', from), 'move_to_cycle', { tiles: [...seen].join(' → ') });
  }
  return tiles;
}

/** A tile's relief; `by_destination` is `bonus` when the jump goes forward, else `malus` (AC-15). */
export function reliefAt(relief: TileType['relief'], index: number, effects: readonly Effect[]): Relief {
  if (relief !== 'by_destination') return relief;
  const jump = effects.find(e => e.type === 'move_to');
  return jump && jump.type === 'move_to' && jump.to > index ? 'bonus' : 'malus';
}

/** Which optional conditions each trigger point admits (GDD 10, rule 5). */
const ALLOWED_CONDITIONS: Readonly<Record<TriggerRule['at'], readonly string[]>> = {
  match_start: ['for_each'],
  round_start: ['for_each', 'round'],
  round_end: ['for_each', 'round'],
  loop_start: ['round', 'loop', 'subject'],
  loop_end: ['round', 'loop', 'subject'],
  tile_landed: ['round', 'tiles', 'tile_types', 'subject'],
  attribute_threshold: ['round', 'attribute', 'at_most', 'at_least'],
};
const CONDITION_KEYS = ['for_each', 'round', 'tiles', 'tile_types', 'loop', 'attribute', 'at_most', 'at_least', 'subject'] as const;
const ROUND_POINTS = new Set(['match_start', 'round_start', 'round_end']);
/** The periods a `time_of_day` condition may name (GDD 10; GDD 19 rule 6). */
export const TIMES_OF_DAY = ['dawn', 'day', 'dusk', 'night'] as const;

/**
 * GDD 35 rule 9: the `director` block of older packs as the actor `director`. Its name is empty:
 * the interface names it from its own strings ("The director"), so no text lives in the code.
 */
export function legacyActor(d: DirectorPresence): Actor {
  return { id: 'director', name: '', icon: 'director', presence: { chance: d.presence, every: d.every_loops }, group: d.group };
}

/** GDD 35 rule 9: turns a Mode's `director` block into its one actor, in place; both at once is an error. */
function withActors(rules: Rules, problems: ProblemList, file: string): void {
  if (!rules.director) return;
  if (rules.actors) problems.error(file, 'director', 'director_and_actors', {});
  else { rules.actors = [legacyActor(rules.director)]; problems.warn(file, 'director', 'director_renamed', {}); }
  delete rules.director;
}

/** GDD 35 rules 1–3: unique ids, known groups, a presence window that is one. */
function checkActors(actors: readonly Actor[], problems: ProblemList, file: string, groups: ReadonlySet<string> | null, used: Set<string> | null): void {
  const ids = new Set<string>();
  actors.forEach((a, i) => {
    const at = joinPath('actors', i);
    if (ids.has(a.id)) problems.error(file, joinPath(at, 'id'), 'duplicate_actor', { id: a.id });
    ids.add(a.id);
    used?.add(a.group);
    if (groups && !groups.has(a.group)) problems.error(file, joinPath(at, 'group'), 'unknown_group', { id: a.group });
    const p = a.presence?.chance;
    if (p && p.min > p.max) problems.error(file, joinPath(at, 'presence'), 'actor_presence_range', { id: a.id, min: p.min, max: p.max });
    else if (p && p.max === 0) problems.warn(file, joinPath(at, 'presence'), 'actor_never', { id: a.id });
  });
}

/**
 * GDD 35 rules 5 and 14–19: `flood`/`drain` need the Ruleset's `flood`, and `count: "level"` its
 * level and table; the level is an attribute of an actor of the Ruleset. An actor's own event
 * plays at once: it asks nobody, so it has no options.
 */
function checkFlood(ctx: Context, file: string, rules: Rules, events: Readonly<Record<string, readonly EventDef[]>> | null): void {
  const { problems } = ctx;
  const f = rules.flood;
  if (ctx.tileChanges.size > 0 && !f) problems.error(file, 'flood', 'flood_without_rules');
  if (f) {
    checkEffects(ctx, file, joinPath('flood', 'gone_effects'), f.gone_effects);
    if (ctx.tileChanges.has('level') && (!f.level || !f.per_level)) problems.error(file, 'flood', 'flood_without_table');
    if (f.level) {
      if (!(rules.actors ?? []).some(a => a.id === f.level!.actor)) problems.error(file, joinPath('flood', 'level'), 'unknown_actor', { id: f.level.actor });
      const def = ctx.attributes?.get(f.level.attribute);
      if (ctx.attributes && !def) problems.error(file, joinPath('flood', 'level'), 'unknown_attribute', { id: f.level.attribute });
      else if (def && !(def.entities ?? ['player']).includes(`actor:${f.level.actor}`)) problems.error(file, joinPath('flood', 'level'), 'attribute_entity', { id: f.level.attribute, entity: `actor:${f.level.actor}` });
    }
  }
  // Only an actor that acts by itself plays its events as their subject; the others' groups are a player's (a trigger's).
  if (events) for (const a of rules.actors ?? []) {
    if (a.presence && (events[a.group] ?? []).some(e => e.options !== undefined)) problems.error(file, 'actors', 'actor_event_options', { id: a.id, group: a.group });
  }
  for (const h of ctx.heldActors) if (!(rules.actors ?? []).some(a => a.id === h.actor)) problems.error(h.file, h.path, 'unknown_actor', { id: h.actor });
  if (ctx.cardUses.size > 0 && !rules.cards) problems.error(file, 'cards', 'cards_without_rules');
  checkCards(rules, ctx.attributes, problems, file);
  const win = rules.win;
  if (win.type === 'team' && win.lose) {
    if (!(rules.actors ?? []).some(a => a.id === win.lose!.actor)) problems.error(file, joinPath('win', 'lose'), 'unknown_actor', { id: win.lose.actor });
    const def = ctx.attributes?.get(win.lose.attribute);
    if (ctx.attributes && !def) problems.error(file, joinPath('win', 'lose'), 'unknown_attribute', { id: win.lose.attribute });
  }
}

/** GDD 36 rules 1, 4 and 7: the enemy of `win: defeat` and of the cards is an actor with that attribute; the fury is a player's. */
function checkCards(rules: Rules, attributes: ReadonlyMap<string, Attribute> | null, problems: ProblemList, file: string): void {
  const has = (at: string, attribute: string, entity: string): void => {
    const def = attributes?.get(attribute);
    if (attributes && !def) problems.error(file, at, 'unknown_attribute', { id: attribute });
    else if (def && !(def.entities ?? ['player']).includes(entity)) problems.error(file, at, 'attribute_entity', { id: attribute, entity });
  };
  const ofActor = (at: string, t: { readonly actor: string; readonly attribute: string }): void => {
    if (!(rules.actors ?? []).some(a => a.id === t.actor)) problems.error(file, at, 'unknown_actor', { id: t.actor });
    has(at, t.attribute, `actor:${t.actor}`);
  };
  if (rules.win.type === 'defeat') ofActor('win', rules.win);
  if (!rules.cards) return;
  ofActor(joinPath('cards', 'target'), rules.cards.target);
  if (rules.cards.fury) has(joinPath('cards', 'fury'), rules.cards.fury.attribute, 'player');
}

function checkRules(ctx: Context, file: string, rules: Rules, types: Readonly<Record<string, TileType>> | null, events: Readonly<Record<string, readonly EventDef[]>> | null): void {
  const { problems } = ctx;
  if (rules.max_chain < 3) problems.warn(file, 'max_chain', 'max_chain_low', { value: rules.max_chain });
  checkActors(rules.actors ?? [], problems, file, ctx.groups, ctx.usedGroups);
  checkFlood(ctx, file, rules, events);
  const ids = new Set<string>();
  rules.triggers.forEach((t, i) => {
    const at = joinPath('triggers', i);
    if (ids.has(t.id)) problems.error(file, joinPath(at, 'id'), 'duplicate_id', { id: t.id });
    ids.add(t.id);
    ctx.usedGroups.add(t.group);
    if (ctx.groups && !ctx.groups.has(t.group)) problems.error(file, joinPath(at, 'group'), 'unknown_group', { id: t.group });

    const misplaced = CONDITION_KEYS.filter(k => t[k] !== undefined && !ALLOWED_CONDITIONS[t.at].includes(k));
    if (misplaced.length > 0) problems.error(file, at, 'trigger_fields', { id: t.id, at: t.at, fields: misplaced.join(', ') });

    if (t.at === 'attribute_threshold') {
      if (t.attribute === undefined || (t.at_most === undefined) === (t.at_least === undefined)) problems.error(file, at, 'trigger_threshold', { id: t.id });
      else {
        const def = ctx.attributes?.get(t.attribute);
        if (ctx.attributes && !def) problems.error(file, joinPath(at, 'attribute'), 'unknown_attribute', { id: t.attribute });
        else if (def) {
          const n = (t.at_most ?? t.at_least)!;
          if ((def.min !== undefined && n < def.min) || (def.max !== undefined && n > def.max)) problems.warn(file, at, 'threshold_unreachable', { id: t.id, value: n });
        }
      }
    }
    if (ctx.length !== null) for (const tile of t.tiles ?? []) if (tile <= 0 || tile > ctx.length) problems.error(file, joinPath(at, 'tiles'), 'tile_out_of_board', { tile, length: ctx.length });
    if (types) for (const type of t.tile_types ?? []) if (!Object.hasOwn(types, type)) problems.error(file, joinPath(at, 'tile_types'), 'unknown_tile_type', { id: type });

    const r = t.round;
    if (r && r.from !== undefined && r.to !== undefined && r.to < r.from) problems.warn(file, joinPath(at, 'round'), 'trigger_round_range', { id: t.id, from: r.from, to: r.to });
    if (t.chance === 0) problems.warn(file, joinPath(at, 'chance'), 'trigger_never', { id: t.id });
    const hours = (t.time_of_day ?? []).filter(h => !(TIMES_OF_DAY as readonly string[]).includes(h));
    if (hours.length > 0) problems.error(file, joinPath(at, 'time_of_day'), 'trigger_time_of_day', { id: t.id, value: hours.join(', '), allowed: TIMES_OF_DAY.join(', ') });
    if (t.cooldown_rounds === 1 && ROUND_POINTS.has(t.at)) problems.warn(file, joinPath(at, 'cooldown_rounds'), 'trigger_cooldown_useless', { id: t.id, at: t.at });
    if ((t.at === 'loop_start' || t.at === 'loop_end') && t.loop === 'event' && t.cooldown_rounds === undefined && (t.chance ?? 1) === 1) {
      problems.warn(file, at, 'trigger_event_loop', { id: t.id });
    }
    const subjectless = (ROUND_POINTS.has(t.at) && (t.for_each ?? 'none') === 'none') || ((t.at === 'loop_start' || t.at === 'loop_end') && t.loop === 'command');
    if (subjectless && events && Object.hasOwn(events, t.group) && events[t.group].some(e => e.target === 'current')) {
      problems.warn(file, at, 'trigger_no_subject', { id: t.id, group: t.group });
    }
  });
}

// ---------------------------------------------------------------- theme

function checkTheme(problems: ProblemList, file: string, theme: Theme, lang: string, groups: ReadonlySet<string> | null): void {
  checkText(problems, file, 'name', theme.name, lang, true);
  const c = theme.colors;
  // GDD 32 rule 2b: event group looks — known icon, readable on the light panel, a valid label.
  for (const [g, look] of Object.entries(theme.event_groups ?? {})) {
    const at = `event_groups.${g}`;
    if (groups && !groups.has(g)) problems.warn(file, at, 'event_group_unknown', { id: g });
    if (look.icon !== undefined && !(EVENT_GROUP_ICONS as readonly string[]).includes(look.icon)) {
      problems.error(file, `${at}.icon`, 'event_group_icon_unknown', { icon: look.icon, allowed: EVENT_GROUP_ICONS.join(', ') });
    }
    if (look.color !== undefined) pair(problems, file, `${at}.color`, look.color, c.panel_light, g, 'panel_light');
    if (look.label !== undefined) checkText(problems, file, `${at}.label`, look.label, lang, true);
  }
  const err = (path: string, code: string, params: Record<string, string | number>): void => problems.error(file, path, code, params);
  const r2 = (n: number): string => n.toFixed(2);
  const r1 = (n: number): string => n.toFixed(1);

  if (c.players.length !== PLAYER_COUNT) err('colors.players', 'theme_players_count', { count: c.players.length, needed: PLAYER_COUNT });
  c.players.forEach((p, i) => {
    const at = `colors.players[${i}]`;
    const m = lab(p.color);
    const { min, max } = COLOR_RULES.playerLightness;
    if (m.L < min || m.L > max) err(`${at}.color`, 'color_lightness', { color: p.color, value: r1(m.L), min, max });
    if (m.C < COLOR_RULES.playerChroma) err(`${at}.color`, 'color_chroma_low', { color: p.color, value: r1(m.C), limit: COLOR_RULES.playerChroma });
    const dark = darkVariant(p.color, c.variant_ink);
    if (c.dark) {
      // A dark board (GDD 32 rule 4b): the pawn stands out by its colour against the dark tiles;
      // its dark parts (hat, base) sit on that colour, and the light frame is never behind it.
      pair(problems, file, `${at}.color`, p.color, c.tile_plain, p.color, 'tile_plain');
    } else {
      pair(problems, file, `${at}.color`, p.color, c.table_frame, p.color, 'table_frame');
      pair(problems, file, `${at}.color`, dark, c.tile_plain, `${p.color} (dark variant)`, 'tile_plain');
    }
    pair(problems, file, `${at}.color`, dark, c.panel_light, `${p.color} (dark variant)`, 'panel_light');
  });
  for (let i = 0; i < c.players.length; i++) {
    for (let j = i + 1; j < c.players.length; j++) {
      const d = deltaE(c.players[i].color, c.players[j].color);
      if (d < COLOR_RULES.playerDeltaE) {
        err(`colors.players[${j}].color`, 'color_too_close', { a: c.players[i].color, b: c.players[j].color, value: r1(d), min: COLOR_RULES.playerDeltaE });
      }
    }
  }
  pair(problems, file, 'colors.table_frame', c.table_frame, c.tile_plain, 'table_frame', 'tile_plain');
  pair(problems, file, 'colors.table_frame', c.table_frame, c.background, 'table_frame', 'background');
  const director = lab(c.director);
  if (director.C > COLOR_RULES.directorChroma) err('colors.director', 'color_chroma_high', { color: c.director, value: r1(director.C), limit: COLOR_RULES.directorChroma });
  const tile = lab(c.tile_plain);
  if (c.dark ? tile.L > COLOR_RULES.tileDarkLightness : tile.L < COLOR_RULES.tileLightLightness) {
    err('colors.tile_plain', 'color_tile_lightness', { color: c.tile_plain, value: r1(tile.L), limit: c.dark ? COLOR_RULES.tileDarkLightness : COLOR_RULES.tileLightLightness });
  }
  if (theme.ui) checkUi(problems, file, theme.ui);
  const sky = luminance(c.forced_dark_sky);
  if (sky > COLOR_RULES.forcedDarkSkyLuminance) err('colors.forced_dark_sky', 'color_sky_too_bright', { value: r2(sky), max: COLOR_RULES.forcedDarkSkyLuminance });
}

/** GDD 32 rule 11: each interface palette holds every text pair to 4.5:1. */
function checkUi(problems: ProblemList, file: string, ui: ThemeUi): void {
  for (const mode of ['light', 'dark'] as const) {
    const p = ui[mode];
    if (!p) continue;
    const pairs: [keyof UiPalette, keyof UiPalette][] = [
      ['ink', 'panel'], ['ink', 'surface'], ['muted', 'panel'], ['muted', 'surface'], ['accent_ink', 'accent'], ['roll_ink', 'roll'],
    ];
    for (const [a, b] of pairs) {
      const value = contrast(p[a], p[b]);
      if (value < COLOR_RULES.textContrast) {
        problems.error(file, `ui.${mode}.${a}`, 'color_contrast', { a, b, value: value.toFixed(2), min: COLOR_RULES.textContrast });
      }
    }
  }
}

/** What a theme's texts may rename: the pack's events, tile types, tiles and attributes. */
interface TextTargets {
  readonly events: Record<string, readonly EventDef[]> | null;
  readonly tileTypes: Record<string, TileType> | null;
  readonly tiles: Record<string, unknown> | null;
  readonly attributes: ReadonlyMap<string, unknown> | null;
  /** The Mode's board id: its tiles are renamed by `texts.boards[board]` when there is one, else by `texts.tiles`. */
  readonly board: string;
  /** Every board id of the pack: the keys `texts.boards` may name. */
  readonly boards: ReadonlySet<string>;
}

/** A board file's id: its name without the folder and `.json` (`boards/classic-63.json` → `classic-63`). */
function boardId(path: string): string {
  return path.replace(/^.*\//, '').replace(/\.json$/, '');
}

/** GDD 32 rule 12: a theme renames only what the pack has, and an event's options one for one. */
function checkThemeTexts(problems: ProblemList, file: string, texts: ThemeTexts, lang: string, to: TextTargets, ledger: UnknownLedger): void {
  // A key one Mode lacks may be another Mode's (GDD 34: the quiz has no goose): only a key no Mode has is wrong.
  const unknown = (path: string, what: string, key: string): void => ledger.miss(file, path, { what, id: key });
  const words = (path: string, w: { name?: Text; text?: Text; title?: Text; label?: Text }): void => {
    for (const k of ['name', 'text', 'title', 'label'] as const) if (w[k] !== undefined) checkText(problems, file, `${path}.${k}`, w[k]!, lang, true);
  };
  if (texts.events && to.events) {
    const all = new Map(Object.values(to.events).flat().map(e => [e.id, e]));
    for (const [key, w] of Object.entries(texts.events)) {
      const at = `texts.events.${key}`;
      const ev = all.get(key);
      if (!ev) { unknown(at, 'events', key); continue; }
      words(at, w);
      if (w.options) {
        const want = ev.options?.length ?? 0;
        if (w.options.length !== want) problems.error(file, `${at}.options`, 'theme_text_options', { id: key, count: w.options.length, needed: want });
        w.options.forEach((o, i) => checkText(problems, file, `${at}.options[${i}]`, o, lang, true));
      }
    }
  }
  if (texts.tile_types && to.tileTypes) {
    for (const [key, w] of Object.entries(texts.tile_types)) {
      if (!(key in to.tileTypes)) unknown(`texts.tile_types.${key}`, 'tile_types', key); else words(`texts.tile_types.${key}`, w);
    }
  }
  // GDD 32 rule 12b: the tiles of this Mode's board are renamed by its own entry in `boards`, else by `tiles`.
  for (const key of Object.keys(texts.boards ?? {})) if (!to.boards.has(key)) unknown(`texts.boards.${key}`, 'boards', key);
  const own = texts.boards?.[to.board];
  const tileWords = own ?? texts.tiles;
  const base = own ? `texts.boards.${to.board}` : 'texts.tiles';
  if (tileWords && to.tiles) {
    for (const [key, w] of Object.entries(tileWords)) {
      if (!(key in to.tiles)) unknown(`${base}.${key}`, 'tiles', key); else words(`${base}.${key}`, w);
    }
  }
  if (texts.attributes && to.attributes) {
    for (const [key, w] of Object.entries(texts.attributes)) {
      if (!to.attributes.has(key) && key !== 'position') unknown(`texts.attributes.${key}`, 'attributes', key); else words(`texts.attributes.${key}`, w);
    }
  }
}

/** D2: a graphics pair must reach 3:1. */
function pair(problems: ProblemList, file: string, path: string, a: string, b: string, nameA: string, nameB: string): void {
  const value = contrast(a, b);
  if (value < COLOR_RULES.graphicsContrast) problems.error(file, path, 'color_contrast', { a: nameA, b: nameB, value: value.toFixed(2), min: COLOR_RULES.graphicsContrast });
}

// ---------------------------------------------------------------- versions, hash, freeze

/** A version as its three numbers. */
export type Semver = readonly [number, number, number];

/** Parses `major.minor.patch`; null for anything else. */
export function parseSemver(s: string): Semver | null {
  const m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(s);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Negative, zero or positive as `a` is older, the same or newer than `b`. */
export function compareSemver(a: Semver, b: Semver): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/** A pack for a newer minor or major is refused; a newer patch never changes the format. */
function newerFormat(pack: Semver, game: Semver): boolean {
  return pack[0] > game[0] || (pack[0] === game[0] && pack[1] > game[1]);
}

/** GDD 23 rule 2: each track names an audio file of the pack, in the theme's folder. */
function checkThemeMusic(problems: ProblemList, name: string, music: ThemeMusic, readable: ReadonlySet<string>): void {
  const file = `themes/${name}/theme.json`;
  music.tracks.forEach((t, i) => {
    const path = musicPath(name, t.file);
    if (!AUDIO_FILE.test(t.file)) problems.error(file, `music.tracks[${i}].file`, 'theme_music_format', { file: t.file });
    else if (!pathIsSafe(path) || !readable.has(path)) problems.error(file, `music.tracks[${i}].file`, 'theme_music_missing', { file: t.file });
  });
}

/** The pack path of a theme's track: the file is written from the theme's folder. */
export function musicPath(theme: string, file: string): string {
  return `themes/${theme}/${file}`;
}

/** The audio files of the pack, read by path; outside the frozen tables (a typed array cannot be frozen). */
function audioOf(root: PackFiles, readable: ReadonlySet<string>): (path: string) => PackFile | undefined {
  const audio = new Map([...root].filter(([p]) => AUDIO_FILE.test(p) && readable.has(p)));
  return path => audio.get(path);
}

function isKnownJson(path: string): boolean {
  return (Object.values(FILES) as string[]).includes(path) || path === FIGURES_FILE || THEME_FILE.test(path) || THEME_EVENTS.test(path) || LIBRARY_FILE.test(path) || MODE_CONTENT.test(path);
}

/** Every readable file of the pack by path, outside the frozen tables, for the setup fingerprint (GDD 14, F2). */
function fileOf(root: PackFiles, readable: ReadonlySet<string>): (path: string) => PackFile | undefined {
  return path => (readable.has(path) ? root.get(path) : undefined);
}

const TEXT_FILES = /\.(json|svg)$/;
const decoder = new TextDecoder('utf-8', { fatal: false, ignoreBOM: false });
const encoder = new TextEncoder();

/**
 * ADR-0001: FNV-1a 64 over path and bytes in path order; text files NFC with LF line ends.
 * An audio file counts by its path and its length only (GDD 23 rule 2): music never changes
 * a match, and reading megabytes of it would break the validation budget (GDD 27, AC-28).
 */
export function packHash(files: PackFiles): string {
  const h = new Fnv64();
  for (const path of [...files.keys()].sort()) {
    const file = files.get(path)!, raw = bytesOf(file);
    h.text(path).bytes(new Uint8Array([0]));
    if (AUDIO_FILE.test(path)) h.text(`audio:${file.length}`);
    else h.bytes(TEXT_FILES.test(path) ? encoder.encode(decoder.decode(raw).replace(/\r\n?/g, '\n').normalize('NFC')) : raw);
    h.bytes(new Uint8Array([0]));
  }
  return h.hex;
}

function deepFreeze<T>(v: T): T {
  if (v instanceof Map && Object.isFrozen(v)) return v; // shared between a Mode and the pack
  if (v instanceof Map) {
    for (const x of v.values()) deepFreeze(x);
    const m = v as Map<unknown, unknown>;
    const locked = (): never => { throw new TypeError('pack is read-only'); };
    Object.defineProperties(m, { set: { value: locked }, delete: { value: locked }, clear: { value: locked } });
  } else if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    for (const x of Object.values(v)) deepFreeze(x);
  }
  if (v !== null && typeof v === 'object') Object.freeze(v);
  return v;
}
