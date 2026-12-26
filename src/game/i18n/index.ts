// Localization: every player-facing string comes from a strings table
// (data/ui_strings_<lang>.json), never from the code. English is the base language:
// ui_strings_en.json has every key, the other tables translate it (GDD 5, rule 1).
// Pack text (tiles, cards) is the pack's own, in its languages (GDD 2, rules 3 and 3b).

import english from '../../../data/ui_strings_en.json';
import italian from '../../../data/ui_strings_it.json';

/** A strings table: key → text with {placeholders}. */
export type Strings = Readonly<Record<string, string>>;

/** Looks up and fills strings: the current table, then the base table (GDD 5, rule 3). */
export class Translator {
  /**
   * @param table the current language's table
   * @param base the base language's table (English), used for keys the current one lacks
   * @param strict true in development and tests: a gap throws; false in production: it shows and goes on
   */
  constructor(
    private table: Strings,
    private readonly base: Strings = table,
    private readonly strict = true,
  ) {}

  /**
   * The text for `key` with each {name} replaced by vars.name, once: an inserted value is
   * never read again as a placeholder (AC-10).
   * @throws when strict and the key is missing or a placeholder has no value, so a gap is loud.
   */
  t(key: string, vars: Readonly<Record<string, string | number>> = {}): string {
    const text = this.table[key] ?? this.base[key];
    if (text === undefined) {
      if (this.strict) throw new Error(`i18n: missing key "${key}"`);
      return key;
    }
    return text.replace(/\{(\w+)\}/g, (all, v: string) => {
      if (Object.hasOwn(vars, v)) return String(vars[v]);
      if (this.strict) throw new Error(`i18n: "${key}" needs {${v}}`);
      return all;
    });
  }

  /** Changes the current table: from here on every text is in its language (GDD 5, rule 1). What is already written stays. */
  speak(table: Strings): void { this.table = table; }

  /** True when the current or the base table has `key`. */
  has(key: string): boolean { return key in this.table || key in this.base; }
}

/**
 * The language to show (GDD 5, rule 1): the saved one, else the browser's first two
 * letters, each only when the game has its table; else the base language `en`.
 */
export function pickLanguage(saved: string | null, browser: string | null, tables: readonly string[]): string {
  for (const want of [saved, browser?.slice(0, 2).toLowerCase() ?? null]) if (want && tables.includes(want)) return want;
  return BASE_LANGUAGE;
}

/** The base language: its table has every key, and it is the fallback for a missing one. */
export const BASE_LANGUAGE = 'en';

const TABLES: Readonly<Record<string, Strings>> = { en: english, it: italian };

/** The languages with a table of the game's strings. */
export const LANGUAGES: readonly string[] = Object.keys(TABLES);

/** The game's strings in `language`; the base language's when the game has no table for it. */
export function stringsOf(language: string): Strings { return Object.hasOwn(TABLES, language) ? TABLES[language] : english; }

/** What a language calls itself ("Italiano"), for the options' list: each table says it (GDD 5, rule 1b). */
export function languageName(language: string): string { return stringsOf(language).language_name; }

/** The text of `key` in every language, to know a default written before the language changed (a seat called "You"). */
export function inEveryLanguage(key: string): string[] { return LANGUAGES.map(l => stringsOf(l)[key] ?? english[key as keyof typeof english]); }

/** The game's translator in `language` over the English base, strict outside production builds. */
export function makeTranslator(strict: boolean, language: string = BASE_LANGUAGE): Translator {
  return new Translator(stringsOf(language), english, strict);
}

/** The game's translator for checks and tools: English, strict. */
export const i18n = new Translator(english);
