// Merging a derived pack over its base (design/gdd/pack-loading.md, rules 6–8). Works on
// the parsed JSON of each file: the result is a full pack's files, validated afterwards
// like any other pack. Pure functions, no I/O.

import type { JsonValue } from './json';

type Obj = { [key: string]: JsonValue };

const isObj = (v: JsonValue | undefined): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const LANG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/** A pack Text in object form: language codes to strings (GDD 2, rule 3). */
function isText(v: JsonValue | undefined): v is Obj {
  return isObj(v) && Object.keys(v).length > 0 && Object.entries(v).every(([k, x]) => LANG.test(k) && typeof x === 'string');
}

/** True for `{ "remove": true }` with nothing else but an id (rule 8). */
const isRemove = (v: JsonValue | undefined): boolean => isObj(v) && v.remove === true;

/**
 * Merges `over` onto `base` field by field. Objects merge key by key; two Texts join
 * their languages (rule 7; a plain string in the base counts as `lang`); a list or a
 * plain value from `over` replaces the base's.
 */
export function mergeValue(base: JsonValue | undefined, over: JsonValue, lang: string): JsonValue {
  if (isText(over) && (isText(base) || typeof base === 'string')) {
    return { ...(typeof base === 'string' ? { [lang]: base } : base), ...over };
  }
  if (isObj(over) && isObj(base) && !isText(base)) {
    const out: Obj = { ...(base as Obj) };
    for (const [k, v] of Object.entries(over)) out[k] = mergeValue((base as Obj)[k], v, lang);
    return out;
  }
  return over;
}

/** Merges two lists of items with an `id`: same id merges (or is removed), a new id goes at the end. */
function mergeById(base: JsonValue | undefined, over: JsonValue, lang: string): JsonValue {
  if (!Array.isArray(over)) return over;
  const out: JsonValue[] = Array.isArray(base) ? [...base] : [];
  for (const item of over) {
    const id = isObj(item) ? item.id : undefined;
    const at = out.findIndex(x => isObj(x) && id !== undefined && x.id === id);
    if (isRemove(item)) { if (at >= 0) out.splice(at, 1); continue; }
    if (at >= 0) out[at] = mergeValue(out[at], item, lang);
    else out.push(item);
  }
  return out;
}

/** Merges two objects keyed by name: same key merges (or is removed), `whole` keys replace, a new key is added. */
function mergeByKey(base: JsonValue | undefined, over: JsonValue, lang: string, whole = false): JsonValue {
  if (!isObj(over)) return over;
  const out: Obj = isObj(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(over)) {
    if (isRemove(v)) { delete out[k]; continue; }
    out[k] = whole || !(k in out) ? v : mergeValue(out[k], v, lang);
  }
  return out;
}

/**
 * One file of a derived pack over the same file of its base (rule 6), by the file's
 * name. `lang` is the base's default language, for plain-string Texts.
 */
export function mergeFile(path: string, base: JsonValue | undefined, over: JsonValue, lang: string): JsonValue {
  switch (path) {
    case 'rules.json': {
      if (!isObj(over)) return over;
      const { triggers, ...rest } = over;
      const merged = mergeValue(base, rest, lang) as Obj;
      if (triggers !== undefined) merged.triggers = mergeById(isObj(base) ? base.triggers : undefined, triggers, lang);
      return merged;
    }
    case 'attributes.json':
    case 'figures.json':
      return mergeById(base, over, lang);
    case 'tile_types.json': {
      // Same key: fields merge, but `effects` is replaced whole.
      if (!isObj(over)) return over;
      const out = mergeByKey(base, over, lang) as Obj;
      for (const [k, v] of Object.entries(over)) if (isObj(v) && v.effects !== undefined && isObj(out[k])) (out[k] as Obj).effects = v.effects;
      return out;
    }
    case 'board.json': {
      if (!isObj(over)) return over;
      const out: Obj = isObj(base) ? { ...base } : {};
      if (over.length !== undefined) out.length = over.length;
      if (over.tiles !== undefined) out.tiles = mergeByKey(out.tiles, over.tiles, lang, true);
      for (const [k, v] of Object.entries(over)) if (k !== 'length' && k !== 'tiles') out[k] = v;
      return out;
    }
    case 'events.json': {
      if (!isObj(over)) return over;
      const out: Obj = isObj(base) ? { ...base } : {};
      for (const [group, list] of Object.entries(over)) out[group] = mergeById(out[group], list, lang);
      return out;
    }
    default:
      return mergeValue(base, over, lang);
  }
}

/** The path and key of every `"remove": true` in a JSON value: forbidden in a full pack (rule 8). */
export function findRemoves(v: JsonValue, path = ''): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => findRemoves(x, `${path}[${i}]`));
  if (!isObj(v)) return [];
  if (v.remove === true) return [path];
  return Object.entries(v).flatMap(([k, x]) => findRemoves(x, path ? `${path}.${k}` : k));
}
