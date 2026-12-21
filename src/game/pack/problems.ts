// The problems a pack can have (design/gdd/pack-format.md, rule 10; ADR-0002, Decision 5).
// Each problem has a stable game code; the message is built from code and params
// in the player's language, never taken from a library.

import english from '../../../data/pack_problems_en.json';
import italian from '../../../data/pack_problems_it.json';

/** How bad a problem is: an error stops the pack, a warning does not. */
export type Severity = 'error' | 'warning';

/** One problem, with the file and the value path where it is. */
export interface Problem {
  readonly severity: Severity;
  readonly file: string;
  readonly path: string;
  readonly code: string;
  readonly params: Readonly<Record<string, string | number>>;
  readonly message: string;
}

/** At most this many problems are reported; then one `too_many_problems` closes the list. */
export const PROBLEM_CAP = 1000;

/** Pack strings copied into params are cut to this length. */
export const PARAM_TEXT_LIMIT = 120;

/** One table per language (data/pack_problems_<lang>.json); English is the base (GDD 5, rule 1). */
const MESSAGES: Readonly<Record<string, Readonly<Record<string, string>>>> = { en: english, it: italian };

/** Fills a message template; unknown codes fall back to the code itself, so nothing is lost. */
export function problemMessage(code: string, params: Readonly<Record<string, string | number>>, language: string): string {
  const table = Object.hasOwn(MESSAGES, language) ? MESSAGES[language] : MESSAGES.en;
  const template = Object.hasOwn(table, code) ? table[code] : Object.hasOwn(MESSAGES.en, code) ? MESSAGES.en[code] : code;
  return template.replace(/\{(\w+)\}/g, (all, k: string) => (Object.hasOwn(params, k) ? String(params[k]) : all));
}

/** Collects problems with the cap, the text limit and the language in one place. */
export class ProblemList {
  private readonly items: Problem[] = [];
  /** Problems already in the list: two Modes reading one file report its problems once (GDD 14). */
  private readonly keys = new Set<string>();
  private capped = false;

  constructor(private readonly language: string) {}

  /** Adds a problem; past the cap only one `too_many_problems` is kept. */
  add(severity: Severity, file: string, path: string, code: string, params: Record<string, string | number> = {}): void {
    if (this.capped) return;
    const key = JSON.stringify([severity, file, path, code, params]);
    if (this.keys.has(key)) return;
    this.keys.add(key);
    if (this.items.length >= PROBLEM_CAP) {
      this.capped = true;
      this.items.push(this.make('error', file, '', 'too_many_problems', { limit: PROBLEM_CAP }));
      return;
    }
    this.items.push(this.make(severity, file, path, code, params));
  }

  /** Shorthand for an error. */
  error(file: string, path: string, code: string, params: Record<string, string | number> = {}): void {
    this.add('error', file, path, code, params);
  }

  /** Shorthand for a warning. */
  warn(file: string, path: string, code: string, params: Record<string, string | number> = {}): void {
    this.add('warning', file, path, code, params);
  }

  /** True when at least one error was found in `file` (or in any file without one). */
  hasErrors(file?: string): boolean {
    return this.items.some(p => p.severity === 'error' && (file === undefined || p.file === file));
  }

  /** Every problem so far. */
  get list(): readonly Problem[] { return this.items; }

  private make(severity: Severity, file: string, path: string, code: string, params: Record<string, string | number>): Problem {
    const cut: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(params)) cut[k] = typeof v === 'string' && v.length > PARAM_TEXT_LIMIT ? `${v.slice(0, PARAM_TEXT_LIMIT)}…` : v;
    return { severity, file, path, code, params: cut, message: problemMessage(code, cut, this.language) };
  }
}
