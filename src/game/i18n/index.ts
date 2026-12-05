// Localization: every player-facing string comes from a strings table
// (data/ui_strings_<lang>.json), never from the code. Pack text (tiles, cards) is
// the pack's own and is shown as the pack wrote it.

import italian from '../../../data/ui_strings_it.json';

/** A strings table: key → text with {placeholders}. */
export type Strings = Readonly<Record<string, string>>;

/** Looks up and fills strings from one table. */
export class Translator {
  constructor(private readonly table: Strings) {}

  /**
   * The text for `key` with each {name} replaced by vars.name.
   * @throws when the key is missing or a placeholder has no value, so a gap is loud.
   */
  t(key: string, vars: Readonly<Record<string, string | number>> = {}): string {
    const text = this.table[key];
    if (text === undefined) throw new Error(`i18n: missing key "${key}"`);
    return text.replace(/\{(\w+)\}/g, (_, v: string) => {
      if (!(v in vars)) throw new Error(`i18n: "${key}" needs {${v}}`);
      return String(vars[v]);
    });
  }

  /** True when the table has `key`. */
  has(key: string): boolean { return key in this.table; }
}

/** The game's translator (Italian for now). */
export const i18n = new Translator(italian);
