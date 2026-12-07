// The pack validator (design/gdd/pack-format.md; ADR-0002). Synchronous and pure:
// files in, a frozen pack or the full list of problems out. A wrong pack never
// throws to the caller.

import { Fnv64 } from '../hash';
import { COLOR_RULES, contrast, darkVariant, deltaE, lab, luminance } from './color';
import { AUDIO_FILE, checkContainer, findRoot, pathIsSafe, type PackFiles } from './container';
import { joinPath, readJson, type JsonValue } from './json';
import { findRemoves } from './merge';
import { ProblemList, type Problem } from './problems';
import {
  Attribute, Board, EFFECT_TYPES, Effect, EventDef, Manifest, PositionAttribute, Rules, Theme, TileType,
  type Text, type ThemeMusic, type ThemeTexts, type ThemeUi, type TriggerRule, type UiPalette,
} from './schema';
import { textProblem } from './text';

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
  readonly board: { readonly length: number; readonly tiles: ReadonlyMap<number, PackTile> };
  readonly events: ReadonlyMap<string, readonly EventDef[]>;
  readonly themes: ReadonlyMap<string, Theme>;
  /** D6: FNV-1a 64 of the pack's files; a match record names the pack by it (ADR-0001). */
  readonly hash: string;
  /** The bytes of an audio file of the pack by its path (`themes/openoca/music/town.mp3`), for the music (GDD 23). */
  readonly audio: (path: string) => Uint8Array | undefined;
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

/** The 12 player symbols of the art bible (Section 3); a theme restyles them, never replaces them. */
export const PLAYER_SYMBOLS = [
  'heart', 'diamond', 'star', 'triangle', 'moon', 'circle', 'drop', 'flower', 'mushroom', 'square', 'bell', 'cloud',
] as const;

const PLAYER_COUNT = PLAYER_SYMBOLS.length;

/** The icons an event group may use in the timeline (GDD 32 rule 2b): drawn by the engine, named by packs. */
export const EVENT_GROUP_ICONS = ['star', 'chance', 'bankrupt'] as const;

/**
 * Format migrations, each tied to the game version that changed the format
 * (rule 2, compatibility). The format starts at 0.1.0, so the list is empty.
 */
const MIGRATIONS: readonly Migration[] = [];

const FILES = { pack: 'pack.json', rules: 'rules.json', attributes: 'attributes.json', tileTypes: 'tile_types.json', board: 'board.json', events: 'events.json' } as const;
const THEME_FILE = /^themes\/([a-z0-9_-]+)\/theme\.json$/;
const SEMVER_KEYS = new Set(['game_version', 'version', 'min_version']);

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
  const manifestRead = readJson(root.get(FILES.pack)!);
  const raw = manifestRead.value;
  const gameVersion = isObject(raw) && typeof raw.game_version === 'string' ? parseSemver(raw.game_version) : null;
  const running = parseSemver(opts.gameVersion);
  if (gameVersion && running && newerFormat(gameVersion, running)) {
    problems.error(FILES.pack, 'game_version', 'game_version_unsupported', { needed: raw && isObject(raw) ? String(raw.game_version) : '', game: opts.gameVersion });
    return fail();
  }

  const readable = checkContainer(root, problems);

  // Stage 2: read every JSON the pack may have.
  const docs = new Map<string, JsonValue>();
  for (const path of [...readable].sort()) {
    if (!path.endsWith('.json')) continue;
    if (!isKnownJson(path)) { problems.warn(path, '', 'unused_asset'); continue; }
    const { value, problems: found } = readJson(root.get(path)!);
    for (const p of found) problems.error(path, p.path, p.code, p.params);
    if (value !== undefined && found.length === 0) docs.set(path, value);
    // `remove` belongs to derived packs only (GDD 3, rule 8); a full pack, or a merge that left one, is wrong.
    if (value !== undefined && path !== FILES.pack) for (const at of findRemoves(value)) problems.error(path, at, 'remove_in_full_pack');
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
  if (manifest.description !== undefined) checkText(problems, FILES.pack, 'description', manifest.description, lang, false);

  const themePaths = [...readable].filter(p => THEME_FILE.test(p)).sort();
  if (!derived) {
    for (const f of [FILES.rules, FILES.attributes, FILES.tileTypes, FILES.board, FILES.events]) {
      if (!root.has(f)) problems.error(f, '', 'file_missing', { file: f });
    }
    if (themePaths.length === 0) problems.error('themes', '', 'theme_missing');
  }

  const rules = parse(Rules, FILES.rules, docs, problems);
  const attributes = parseAttributes(docs, problems, lang);
  const tileTypes = parseEntries(TileType, FILES.tileTypes, docs, problems, false);
  const board = parse(Board, FILES.board, docs, problems);
  const events = parseEntries(EventDef, FILES.events, docs, problems, true);
  const themes = new Map<string, Theme>();
  for (const path of themePaths) {
    const theme = parse(Theme, path, docs, problems);
    if (theme) themes.set(THEME_FILE.exec(path)![1], theme);
  }

  if (derived) {
    // Merging a derived pack with its base is GDD 3's: here it only passes structure (AC-07).
    if (!problems.hasErrors()) problems.error(FILES.pack, 'base', 'derived_not_supported', { id: manifest.base!.id });
    return fail();
  }

  // Stage 5: references and meaning.
  const groupIds = events?.complete ? new Set(Object.keys(events.entries)) : null;
  for (const [name, theme] of themes) checkTheme(problems, `themes/${name}/theme.json`, theme, lang, groupIds);
  for (const [name, theme] of themes) if (theme.music) checkThemeMusic(problems, name, theme.music, readable);
  // Edge Cases: an asset nobody names is a warning (the preview is the lobby's, GDD 31).
  const cited = new Set(['preview.png']);
  for (const [name, theme] of themes) for (const t of theme.music?.tracks ?? []) cited.add(musicPath(name, t.file));
  for (const path of [...readable].sort()) if (!path.endsWith('.json') && !cited.has(path)) problems.warn(path, '', 'unused_asset');
  for (const [name, theme] of themes) {
    if (theme.texts) checkThemeTexts(problems, `themes/${name}/theme.json`, theme.texts, lang, {
      events: events?.complete ? events.entries : null,
      tileTypes: tileTypes?.complete ? tileTypes.entries : null,
      tiles: board ? board.tiles : null,
      attributes: attributes?.complete ? attributes.map : null,
    });
  }
  // Each check runs on what parsed; a reference into a file that failed is not checked (AC-18).
  const ctx: Context = {
    problems, lang,
    attributes: attributes?.complete ? attributes.map : null,
    groups: events?.complete ? new Set(Object.keys(events.entries)) : null,
    length: board ? board.length : null,
    usedGroups: new Set(),
  };
  if (events) checkEvents(ctx, events.entries);
  if (tileTypes) checkTileTypes(ctx, tileTypes.entries);
  const tiles = board && tileTypes?.complete ? checkBoard(ctx, board, tileTypes.entries) : null;
  if (rules) checkRules(ctx, rules, tileTypes?.complete ? tileTypes.entries : null, events?.complete ? events.entries : null);
  if (rules && events && tileTypes?.complete && board) {
    for (const g of Object.keys(events.entries).sort()) if (!ctx.usedGroups.has(g)) problems.warn(FILES.events, g, 'unused_group', { id: g });
  }
  if (problems.hasErrors() || !rules || !attributes || !tileTypes || !events || !board || !tiles) return fail();

  const pack: Pack = deepFreeze({
    manifest, rules,
    attributes: new Map(attributes.map),
    position: attributes.position,
    tileTypes: new Map(Object.entries(tileTypes.entries)),
    board: { length: board.length, tiles },
    events: new Map(Object.entries(events.entries)),
    themes,
    hash: packHash(root),
    audio: audioOf(root, readable),
  });
  return { ok: true, pack, hash: pack.hash, problems: problems.list };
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
function parseAttributes(docs: ReadonlyMap<string, JsonValue>, problems: ProblemList, lang: string): { map: Map<string, Attribute>; position: PositionAttribute | null; complete: boolean } | null {
  const file = FILES.attributes;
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
  readonly usedGroups: Set<string>;
}

/** Checks one list of effects; `entity` is who receives them (`player` for tiles and events). */
function checkEffects(ctx: Context, file: string, path: string, effects: readonly Effect[]): void {
  const { problems } = ctx;
  effects.forEach((e, i) => {
    const at = joinPath(path, i);
    switch (e.type) {
      case 'attribute': {
        if (e.attribute === 'position') { problems.error(file, joinPath(at, 'attribute'), 'attribute_position'); break; }
        if (!ctx.attributes) break;
        const def = ctx.attributes.get(e.attribute);
        if (!def) { problems.error(file, joinPath(at, 'attribute'), 'unknown_attribute', { id: e.attribute }); break; }
        if (!(def.entities ?? ['player']).includes('player')) problems.error(file, at, 'attribute_entity', { id: e.attribute, entity: 'player' });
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
        if (ctx.groups && !ctx.groups.has(e.group)) problems.error(file, joinPath(at, 'group'), 'unknown_group', { id: e.group });
        break;
      default:
        break;
    }
  });
}

function checkRange(ctx: Context, file: string, at: string, min: number | undefined, max: number | undefined): void {
  if (min === undefined || max === undefined) return;
  if (min > max) ctx.problems.error(file, at, 'range_inverted', { min, max });
  else if (min === max) ctx.problems.warn(file, at, 'range_single', { value: min });
}

function checkEvents(ctx: Context, events: Readonly<Record<string, readonly EventDef[]>>): void {
  const file = FILES.events;
  for (const [group, list] of Object.entries(events)) {
    if (list.length === 0) ctx.problems.error(file, group, 'group_empty', { id: group });
    const ids = new Set<string>();
    list.forEach((ev, i) => {
      const at = joinPath(joinPath('', group), i);
      if (ids.has(ev.id)) ctx.problems.error(file, joinPath(at, 'id'), 'duplicate_id', { id: ev.id });
      ids.add(ev.id);
      checkText(ctx.problems, file, joinPath(at, 'title'), ev.title, ctx.lang, true);
      checkText(ctx.problems, file, joinPath(at, 'text'), ev.text, ctx.lang, false);
      const hasEffects = ev.effects !== undefined, hasOptions = ev.options !== undefined;
      if (hasEffects === hasOptions) ctx.problems.error(file, at, 'event_effects_and_options');
      if (hasOptions) {
        if (ev.target === 'all') ctx.problems.error(file, joinPath(at, 'target'), 'event_options_all');
        if (ev.options!.length !== 2) ctx.problems.error(file, joinPath(at, 'options'), 'event_options_count', { count: ev.options!.length });
        ev.options!.forEach((o, j) => {
          checkText(ctx.problems, file, joinPath(joinPath(joinPath(at, 'options'), j), 'label'), o.label, ctx.lang, true);
          checkEffects(ctx, file, joinPath(joinPath(joinPath(at, 'options'), j), 'effects'), o.effects);
        });
      }
      if (ev.default !== undefined && (!hasOptions || (ev.default !== 0 && ev.default !== 1))) ctx.problems.error(file, joinPath(at, 'default'), 'event_default', { default: ev.default });
      if (hasEffects) checkEffects(ctx, file, joinPath(at, 'effects'), ev.effects!);
    });
  }
}

function checkTileTypes(ctx: Context, types: Readonly<Record<string, TileType>>): void {
  const file = FILES.tileTypes;
  for (const [id, t] of Object.entries(types)) {
    checkText(ctx.problems, file, joinPath(id, 'name'), t.name, ctx.lang, true);
    if (t.text !== undefined) checkText(ctx.problems, file, joinPath(id, 'text'), t.text, ctx.lang, false);
    checkEffects(ctx, file, joinPath(id, 'effects'), t.effects);
    if (t.relief === 'by_destination' && !t.effects.some(e => e.type === 'move_to')) {
      ctx.problems.error(file, joinPath(id, 'relief'), 'by_destination_no_move_to');
    }
  }
}

function checkBoard(ctx: Context & { readonly length: number | null }, board: Board, types: Readonly<Record<string, TileType>>): Map<number, PackTile> {
  const file = FILES.board;
  const tiles = new Map<number, PackTile>();
  const jumps = new Map<number, number>();
  for (const key of Object.keys(board.tiles).sort((a, b) => Number(a) - Number(b))) {
    const index = Number(key);
    const def = board.tiles[key];
    const at = joinPath('tiles', key);
    if (index <= 0 || index >= board.length) { ctx.problems.error(file, at, 'tile_out_of_board', { tile: index, length: board.length }); continue; }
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
  loop_start: ['round', 'loop'],
  loop_end: ['round', 'loop'],
  tile_landed: ['round', 'tiles', 'tile_types'],
  attribute_threshold: ['round', 'attribute', 'at_most', 'at_least'],
};
const CONDITION_KEYS = ['for_each', 'round', 'tiles', 'tile_types', 'loop', 'attribute', 'at_most', 'at_least'] as const;
const ROUND_POINTS = new Set(['match_start', 'round_start', 'round_end']);
/** The hours a `time_of_day` condition may name: the game's day and night (GDD 10; provisional until GDD 19). */
export const TIMES_OF_DAY = ['day', 'night'] as const;

function checkRules(ctx: Context, rules: Rules, types: Readonly<Record<string, TileType>> | null, events: Readonly<Record<string, readonly EventDef[]>> | null): void {
  const file = FILES.rules;
  const { problems } = ctx;
  if (rules.max_chain < 3) problems.warn(file, 'max_chain', 'max_chain_low', { value: rules.max_chain });
  const dir = rules.director;
  if (dir) {
    ctx.usedGroups.add(dir.group);
    if (ctx.groups && !ctx.groups.has(dir.group)) problems.error(file, 'director.group', 'unknown_group', { id: dir.group });
    if (dir.presence.min > dir.presence.max) problems.error(file, 'director.presence', 'director_presence_range', { min: dir.presence.min, max: dir.presence.max });
    else if (dir.presence.max === 0) problems.warn(file, 'director.presence', 'director_never', {});
  }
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
  const symbols = new Set<string>();
  c.players.forEach((p, i) => {
    const at = `colors.players[${i}]`;
    if (!(PLAYER_SYMBOLS as readonly string[]).includes(p.symbol)) err(`${at}.symbol`, 'theme_symbol_unknown', { symbol: p.symbol, allowed: PLAYER_SYMBOLS.join(', ') });
    else if (symbols.has(p.symbol)) err(`${at}.symbol`, 'theme_symbol_duplicate', { symbol: p.symbol });
    symbols.add(p.symbol);
    const m = lab(p.color);
    const { min, max } = COLOR_RULES.playerLightness;
    if (m.L < min || m.L > max) err(`${at}.color`, 'color_lightness', { color: p.color, value: r1(m.L), min, max });
    if (m.C < COLOR_RULES.playerChroma) err(`${at}.color`, 'color_chroma_low', { color: p.color, value: r1(m.C), limit: COLOR_RULES.playerChroma });
    const dark = darkVariant(p.color, c.variant_ink);
    if (c.dark) {
      // A dark board (GDD 32 rule 4b): the pawn stands out by its colour against the dark tiles;
      // its dark parts (hat, base) sit on that colour, and the light frame is never behind it.
      pair(problems, file, `${at}.color`, p.color, c.tile_plain, `${p.symbol}`, 'tile_plain');
    } else {
      pair(problems, file, `${at}.color`, p.color, c.table_frame, `${p.symbol}`, 'table_frame');
      pair(problems, file, `${at}.color`, dark, c.tile_plain, `${p.symbol} (variante scura)`, 'tile_plain');
    }
    pair(problems, file, `${at}.color`, dark, c.panel_light, `${p.symbol} (variante scura)`, 'panel_light');
  });
  for (let i = 0; i < c.players.length; i++) {
    for (let j = i + 1; j < c.players.length; j++) {
      const d = deltaE(c.players[i].color, c.players[j].color);
      if (d < COLOR_RULES.playerDeltaE) {
        err(`colors.players[${j}].color`, 'color_too_close', { a: c.players[i].symbol, b: c.players[j].symbol, value: r1(d), min: COLOR_RULES.playerDeltaE });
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
}

/** GDD 32 rule 12: a theme renames only what the pack has, and an event's options one for one. */
function checkThemeTexts(problems: ProblemList, file: string, texts: ThemeTexts, lang: string, to: TextTargets): void {
  const unknown = (path: string, what: string, key: string): void => problems.error(file, path, 'theme_text_unknown', { what, id: key });
  const words = (path: string, w: { name?: Text; text?: Text; title?: Text; label?: Text }): void => {
    for (const k of ['name', 'text', 'title', 'label'] as const) if (w[k] !== undefined) checkText(problems, file, `${path}.${k}`, w[k]!, lang, true);
  };
  if (texts.events && to.events) {
    const all = new Map(Object.values(to.events).flat().map(e => [e.id, e]));
    for (const [key, w] of Object.entries(texts.events)) {
      const at = `texts.events.${key}`;
      const ev = all.get(key);
      if (!ev) { unknown(at, 'evento', key); continue; }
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
      if (!(key in to.tileTypes)) unknown(`texts.tile_types.${key}`, 'tipo di casella', key); else words(`texts.tile_types.${key}`, w);
    }
  }
  if (texts.tiles && to.tiles) {
    for (const [key, w] of Object.entries(texts.tiles)) {
      if (!(key in to.tiles)) unknown(`texts.tiles.${key}`, 'casella', key); else words(`texts.tiles.${key}`, w);
    }
  }
  if (texts.attributes && to.attributes) {
    for (const [key, w] of Object.entries(texts.attributes)) {
      if (!to.attributes.has(key) && key !== 'position') unknown(`texts.attributes.${key}`, 'attributo', key); else words(`texts.attributes.${key}`, w);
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
function audioOf(root: ReadonlyMap<string, Uint8Array>, readable: ReadonlySet<string>): (path: string) => Uint8Array | undefined {
  const audio = new Map([...root].filter(([p]) => AUDIO_FILE.test(p) && readable.has(p)));
  return path => audio.get(path);
}

function isKnownJson(path: string): boolean {
  return (Object.values(FILES) as string[]).includes(path) || THEME_FILE.test(path);
}

const TEXT_FILES = /\.(json|svg)$/;
const decoder = new TextDecoder('utf-8', { fatal: false, ignoreBOM: false });
const encoder = new TextEncoder();

/**
 * ADR-0001: FNV-1a 64 over path and bytes in path order; text files NFC with LF line ends.
 * An audio file counts by its path and its length only (GDD 23 rule 2): music never changes
 * a match, and reading megabytes of it would break the validation budget (GDD 27, AC-28).
 */
export function packHash(files: ReadonlyMap<string, Uint8Array>): string {
  const h = new Fnv64();
  for (const path of [...files.keys()].sort()) {
    const raw = files.get(path)!;
    h.text(path).bytes(new Uint8Array([0]));
    if (AUDIO_FILE.test(path)) h.text(`audio:${raw.length}`);
    else h.bytes(TEXT_FILES.test(path) ? encoder.encode(decoder.decode(raw).replace(/\r\n?/g, '\n').normalize('NFC')) : raw);
    h.bytes(new Uint8Array([0]));
  }
  return h.hex;
}

function deepFreeze<T>(v: T): T {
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
