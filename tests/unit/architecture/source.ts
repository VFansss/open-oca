/**
 * Reads the project's sources and strips them down to code for the
 * architecture tests (ADR-0003). Pure functions, plus one loader that reads the
 * files through Vite's `import.meta.glob` in `?raw` mode (no `node:fs`).
 *
 * Regular-expression literals are told from a division by the token before the
 * `/` (code review 2026-12-06: `src/game/pack/svg.ts` has regexes with quotes).
 *
 * Limit, accepted by ADR-0003: dynamic access (`globalThis['Date']`,
 * `import(variable)`) is invisible to a text scan.
 */
import { FORBIDDEN_GLOBALS, FORBIDDEN_MEMBERS } from './rules';

/** Every `.ts` file under `src/`, keyed by its path relative to the project root (`src/game/rng.ts`). */
export function loadSources(): Map<string, string> {
  const raw = import.meta.glob('../../../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const out = new Map<string, string>();
  for (const [path, text] of Object.entries(raw)) out.set(path.replace(/^(\.\.\/)+/, ''), text);
  return out;
}

/**
 * Replaces comments and the contents of string and template literals with
 * spaces, keeping line breaks and the code inside `${ … }`, so a word in a
 * comment or a string never counts as code.
 */
export function stripCommentsAndStrings(src: string): string {
  return strip(src, false);
}

/** Replaces only comments with spaces, keeping strings: import specifiers are read from this. */
export function stripComments(src: string): string {
  return strip(src, true);
}

function strip(src: string, keepStrings: boolean): string {
  let out = '';
  let i = 0;
  // Each entry is the brace depth at which a template's `${` was opened.
  const templates: number[] = [];
  let depth = 0;
  const blankComment = (s: string): string => s.replace(/[^\n]/g, ' ');
  const blank = (s: string): string => (keepStrings ? s : blankComment(s));

  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1];
    if (c === '/' && next === '/') {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? src.length : end;
      out += blankComment(src.slice(i, stop));
      i = stop;
    } else if (c === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += blankComment(src.slice(i, stop));
      i = stop;
    } else if (c === '/' && startsRegex(out)) {
      // A regular-expression literal: its body is blanked, so a quote in it opens no string.
      const j = regexEnd(src, i);
      out += '/' + blankComment(src.slice(i + 1, j - 1)) + '/';
      i = j;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      out += c + blank(src.slice(i + 1, j)) + (src[j] === c ? c : '');
      i = src[j] === c ? j + 1 : j;
    } else if (c === '`' || (c === '}' && templates.length > 0 && templates[templates.length - 1] === depth)) {
      // Start of a template, or the `}` closing a `${`: read template text up to `${` or the closing backtick.
      if (c === '}') templates.pop();
      let j = i + 1;
      while (j < src.length && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) j += src[j] === '\\' ? 2 : 1;
      out += c + blank(src.slice(i + 1, j));
      if (src[j] === '$') {
        out += '${';
        templates.push(depth);
        i = j + 2;
      } else {
        out += src[j] === '`' ? '`' : '';
        i = j + 1;
      }
    } else {
      if (c === '{') depth++;
      else if (c === '}') depth--;
      out += c;
      i++;
    }
  }
  return out;
}

/** Keywords after which a `/` starts a regex, not a division. */
const REGEX_AFTER_WORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'else', 'do', 'yield', 'await', 'instanceof']);

/**
 * True when a `/` at the end of `before` (the code read so far) starts a regex:
 * after an operator or an opening bracket, or after a keyword such as `return`.
 * After a name, a number, `)` or `]` it is a division.
 */
function startsRegex(before: string): boolean {
  const m = /(\S)\s*$/.exec(before);
  if (!m) return true;
  const last = m[1];
  if (/[\w$]/.test(last)) {
    const word = /([\w$]+)\s*$/.exec(before)![1];
    return REGEX_AFTER_WORDS.has(word);
  }
  return !/[)\]]/.test(last);
}

/** The index just past a regex literal that opens at `start` (its flags included); stops at a line end. */
function regexEnd(src: string, start: number): number {
  let j = start + 1;
  let inClass = false;
  while (j < src.length && src[j] !== '\n') {
    const c = src[j];
    if (c === '\\') { j += 2; continue; }
    if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) break;
    j++;
  }
  if (src[j] !== '/') return j;
  j++;
  while (j < src.length && /[a-z]/i.test(src[j])) j++;
  return j;
}

/** One use of a forbidden API: the file, the line and the name. */
export interface Violation {
  file: string;
  line: number;
  name: string;
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Finds forbidden global names and member accesses in already-stripped code.
 * A name counts only as a global: not after a `.`, and on word boundaries.
 */
export function findForbidden(file: string, code: string): Violation[] {
  const found: Violation[] = [];
  const patterns: [string, RegExp][] = [
    ...FORBIDDEN_GLOBALS.map((n): [string, RegExp] => [n, new RegExp(`(?<![.\\w$])${escape(n)}(?![\\w$])`, 'g')]),
    ...FORBIDDEN_MEMBERS.map((n): [string, RegExp] => {
      const [obj, prop] = n.split('.');
      return [n, new RegExp(`(?<![.\\w$])${escape(obj)}\\s*\\.\\s*${escape(prop)}(?![\\w$])`, 'g')];
    }),
  ];
  for (const [name, re] of patterns) {
    for (const m of code.matchAll(re)) {
      const line = code.slice(0, m.index).split('\n').length;
      found.push({ file, line, name });
    }
  }
  return found.sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));
}
