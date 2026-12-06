// The strict JSON reader for pack files (ADR-0002, Decision 2; GDD 2, rule 3).
// JSON.parse hides duplicate keys and builds objects with a prototype, so pack
// files never go through it: this reader reports every duplicate, refuses
// __proto__ / constructor / prototype (after escapes are resolved), builds
// prototype-free objects and checks numbers and sizes.

/** One problem found while reading, at a value path such as `tiles.31.effects[0].to`. */
export interface JsonProblem {
  path: string;
  code: 'json_syntax' | 'json_encoding' | 'duplicate_key' | 'forbidden_key' | 'bad_number' | 'too_deep' | 'too_large';
  params: Record<string, string | number>;
}

/** Sizes no pack file may exceed (GDD 3 will tune them; generous until then). */
export const JSON_LIMITS = { depth: 64, stringLength: 20000, arrayItems: 10000, objectKeys: 10000 } as const;

/** A JSON value as the reader returns it: objects have no prototype. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Appends a key or index to a path: `a` + `b` → `a.b`, `a` + 0 → `a[0]`. */
export function joinPath(path: string, key: string | number): string {
  if (typeof key === 'number') return `${path}[${key}]`;
  return path === '' ? key : `${path}.${key}`;
}

/**
 * Reads UTF-8 JSON bytes. Returns the value (null when the text cannot be read
 * at all) and every problem found; a syntax error stops the reading, other
 * problems are collected.
 */
export function readJson(bytes: Uint8Array): { value: JsonValue | undefined; problems: JsonProblem[] } {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { value: undefined, problems: [{ path: '', code: 'json_encoding', params: {} }] };
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const reader = new Reader(text);
  try {
    reader.ws();
    const value = reader.value('', 0);
    reader.ws();
    if (reader.pos < text.length) reader.fail('testo in più dopo il valore');
    return { value, problems: reader.problems };
  } catch (e) {
    if (e instanceof SyntaxStop) return { value: undefined, problems: [...reader.problems, e.problem] };
    throw e;
  }
}

class SyntaxStop {
  constructor(readonly problem: JsonProblem) {}
}

class Reader {
  pos = 0;
  readonly problems: JsonProblem[] = [];
  private line = 1;
  private lineStart = 0;

  constructor(private readonly s: string) {}

  fail(what: string, path = ''): never {
    this.syncLine();
    throw new SyntaxStop({ path, code: 'json_syntax', params: { what, line: this.line, column: this.pos - this.lineStart + 1 } });
  }

  private syncLine(): void {
    for (let i = this.lineStart; i < this.pos && i < this.s.length; i++) {
      if (this.s.charCodeAt(i) === 10) { this.line++; this.lineStart = i + 1; }
    }
  }

  ws(): void {
    for (;;) {
      const c = this.s.charCodeAt(this.pos);
      if (c === 32 || c === 9 || c === 10 || c === 13) this.pos++;
      else return;
    }
  }

  value(path: string, depth: number): JsonValue {
    if (depth > JSON_LIMITS.depth) {
      this.problems.push({ path, code: 'too_deep', params: { limit: JSON_LIMITS.depth } });
      this.fail('troppi livelli annidati', path);
    }
    const c = this.s[this.pos];
    if (c === '{') return this.object(path, depth);
    if (c === '[') return this.array(path, depth);
    if (c === '"') return this.string(path);
    if (c === 't') return this.word('true', true);
    if (c === 'f') return this.word('false', false);
    if (c === 'n') return this.word('null', null);
    if (c === '-' || (c !== undefined && c >= '0' && c <= '9')) return this.number(path);
    return this.fail(c === undefined ? 'il file finisce troppo presto' : `carattere inatteso «${c}»`, path);
  }

  private word<T>(w: string, v: T): T {
    if (this.s.startsWith(w, this.pos)) { this.pos += w.length; return v; }
    return this.fail(`testo inatteso, ci voleva ${w}`);
  }

  private object(path: string, depth: number): { [key: string]: JsonValue } {
    const out = Object.create(null) as { [key: string]: JsonValue };
    const seen = new Set<string>();
    this.pos++;
    this.ws();
    if (this.s[this.pos] === '}') { this.pos++; return out; }
    let count = 0;
    for (;;) {
      this.ws();
      if (this.s[this.pos] !== '"') this.fail('ci voleva una chiave tra virgolette doppie', path);
      const key = this.string(path);
      const at = joinPath(path, key);
      this.ws();
      if (this.s[this.pos] !== ':') this.fail('ci voleva «:» dopo la chiave', at);
      this.pos++;
      this.ws();
      const v = this.value(at, depth + 1);
      if (FORBIDDEN_KEYS.has(key)) this.problems.push({ path: at, code: 'forbidden_key', params: { key } });
      else if (seen.has(key)) this.problems.push({ path: at, code: 'duplicate_key', params: { key } });
      else { seen.add(key); out[key] = v; }
      if (++count === JSON_LIMITS.objectKeys + 1) this.problems.push({ path, code: 'too_large', params: { limit: JSON_LIMITS.objectKeys } });
      this.ws();
      const c = this.s[this.pos];
      if (c === ',') { this.pos++; continue; }
      if (c === '}') { this.pos++; return out; }
      this.fail('ci voleva «,» o «}»', path);
    }
  }

  private array(path: string, depth: number): JsonValue[] {
    const out: JsonValue[] = [];
    this.pos++;
    this.ws();
    if (this.s[this.pos] === ']') { this.pos++; return out; }
    for (;;) {
      this.ws();
      out.push(this.value(joinPath(path, out.length), depth + 1));
      if (out.length === JSON_LIMITS.arrayItems + 1) this.problems.push({ path, code: 'too_large', params: { limit: JSON_LIMITS.arrayItems } });
      this.ws();
      const c = this.s[this.pos];
      if (c === ',') { this.pos++; continue; }
      if (c === ']') { this.pos++; return out; }
      this.fail('ci voleva «,» o «]»', path);
    }
  }

  private string(path: string): string {
    this.pos++;
    let out = '';
    let start = this.pos;
    for (;;) {
      const c = this.s.charCodeAt(this.pos);
      if (Number.isNaN(c)) this.fail('testo tra virgolette non chiuso', path);
      if (c === 34) { out += this.s.slice(start, this.pos); this.pos++; break; }
      if (c < 0x20) this.fail('carattere di controllo in un testo', path);
      if (c === 92) {
        out += this.s.slice(start, this.pos);
        const e = this.s[this.pos + 1];
        const simple: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e !== undefined && Object.hasOwn(simple, e)) { out += simple[e]; this.pos += 2; }
        else if (e === 'u') {
          const hex = this.s.slice(this.pos + 2, this.pos + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) this.fail('sequenza \\u non valida', path);
          out += String.fromCharCode(parseInt(hex, 16));
          this.pos += 6;
        } else this.fail('sequenza con «\\» non valida', path);
        start = this.pos;
        continue;
      }
      this.pos++;
    }
    if (out.length > JSON_LIMITS.stringLength) this.problems.push({ path, code: 'too_large', params: { limit: JSON_LIMITS.stringLength } });
    return out;
  }

  private number(path: string): number {
    const m = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(this.s.slice(this.pos, this.pos + 400));
    if (!m) return this.fail('numero non valido', path);
    this.pos += m[0].length;
    const n = Number(m[0]);
    if (!Number.isFinite(n) || Object.is(n, -0) || (Number.isInteger(n) && !Number.isSafeInteger(n))) {
      this.problems.push({ path, code: 'bad_number', params: { value: m[0].slice(0, 40) } });
    }
    return n;
  }
}
