// Translation files of a pack (design/gdd/pack-format.md, rule 3b): `<file>.<lang>.json`
// beside `<file>.json` holds the same shape with only the texts, in another language.
// Merged into the base before the structure is checked, each text it names becomes
// `{ "<default>": "…", "<lang>": "…" }` (rule 3). Pure: no I/O, no clock.

import type { JsonValue } from './json';

/** `themes/japan/theme.it.json` → base `themes/japan/theme.json`, language `it`. */
export const TRANSLATION_FILE = /^(.+)\.([a-z]{2,3})\.json$/;

/** A problem found while merging a translation: the path inside the file and its code. */
export interface TranslationProblem {
  readonly path: string;
  readonly code: 'translation_unknown_key' | 'translation_id_mismatch' | 'translation_not_text' | 'translation_twice';
  readonly params: Readonly<Record<string, string>>;
}

/** The base file and language of a translation file path, or null when it is not one. */
export function translationOf(path: string): { readonly base: string; readonly lang: string } | null {
  const m = TRANSLATION_FILE.exec(path);
  return m ? { base: `${m[1]}.json`, lang: m[2] } : null;
}

type Obj = { [key: string]: JsonValue };
const isObj = (v: JsonValue | undefined): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const LANG = /^[a-z]{2,3}$/;
/** A text in object form (rule 3): language codes to strings. */
const isText = (v: JsonValue): boolean => isObj(v) && Object.keys(v).length > 0 && Object.entries(v).every(([k, x]) => LANG.test(k) && typeof x === 'string');

/**
 * Merges the translation `tr` (language `lang`) into `base`, a file in `defaultLang`.
 * - A string over a string, or over a text object, adds the language to that text.
 * - Objects merge by key; a key the base lacks is a problem. An `id` is not translated:
 *   it anchors the entry and must equal the base's.
 * - Arrays merge by index; the translation may be shorter, and `null` skips an entry.
 * Anything else (a number, a string over an object) is `translation_not_text`.
 */
export function applyTranslation(base: JsonValue, tr: JsonValue, lang: string, defaultLang: string): { value: JsonValue; problems: TranslationProblem[] } {
  const problems: TranslationProblem[] = [];
  const problem = (path: string, code: TranslationProblem['code'], params: Record<string, string> = {}): void => { problems.push({ path, code, params }); };
  const join = (at: string, k: string): string => (at ? `${at}.${k}` : k);

  const merge = (b: JsonValue, t: JsonValue, at: string): JsonValue => {
    if (typeof t === 'string') {
      if (typeof b === 'string') return { [defaultLang]: b, [lang]: t };
      if (isObj(b) && isText(b)) {
        if (Object.hasOwn(b, lang)) { problem(at, 'translation_twice', { lang }); return b; }
        return { ...b, [lang]: t };
      }
      problem(at, 'translation_not_text');
      return b;
    }
    if (Array.isArray(t)) {
      if (!Array.isArray(b) || t.length > b.length) { problem(at, 'translation_not_text'); return b; }
      return b.map((x, i) => (i < t.length && t[i] !== null ? merge(x, t[i], `${at}[${i}]`) : x));
    }
    if (isObj(t) && isObj(b) && !isText(b)) {
      // An entry whose id is not the base's would put its texts on another entry: none is taken.
      if (Object.hasOwn(t, 'id') && b.id !== t.id) {
        problem(join(at, 'id'), 'translation_id_mismatch', { id: String(t.id), expected: String(b.id) });
        return b;
      }
      const out: Obj = { ...b };
      for (const [k, v] of Object.entries(t)) {
        const p = join(at, k);
        if (k === 'id') continue;
        if (!Object.hasOwn(b, k)) { problem(p, 'translation_unknown_key', { key: k }); continue; }
        out[k] = merge(b[k], v, p);
      }
      return out;
    }
    problem(at, 'translation_not_text');
    return b;
  };

  return { value: merge(base, tr, ''), problems };
}
