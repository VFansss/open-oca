// FNV-1a 64 and the canonical form of ADR-0001 (docs/architecture/adr-0001-deterministic-director.md,
// "Hash a catena"). Synchronous, no BigInt: the 64-bit state is four 16-bit limbs.

/** A running FNV-1a 64 hash; feed bytes or strings, read `hex`. */
export class Fnv64 {
  // Limbs, low to high; the offset basis 0xcbf29ce484222325.
  private h0 = 0x2325;
  private h1 = 0x8422;
  private h2 = 0x9ce4;
  private h3 = 0xcbf2;

  /** Feeds raw bytes. */
  bytes(b: Uint8Array): this {
    let h0 = this.h0, h1 = this.h1, h2 = this.h2, h3 = this.h3;
    for (let i = 0; i < b.length; i++) {
      h0 ^= b[i];
      // h × 0x100000001b3 mod 2^64: the prime's limbs are 0x01b3 (bit 0) and 0x0100 (bit 32).
      const t0 = h0 * 0x1b3, t1 = h1 * 0x1b3 + (t0 >>> 16);
      const t2 = h2 * 0x1b3 + h0 * 0x100 + (t1 >>> 16), t3 = h3 * 0x1b3 + h1 * 0x100 + (t2 >>> 16);
      h0 = t0 & 0xffff; h1 = t1 & 0xffff; h2 = t2 & 0xffff; h3 = t3 & 0xffff;
    }
    this.h0 = h0; this.h1 = h1; this.h2 = h2; this.h3 = h3;
    return this;
  }

  /**
   * Feeds the UTF-8 bytes of a string, encoded here as TextEncoder would (a lone surrogate
   * as U+FFFD): the same bytes, without a buffer per string (ADR-0001's replay budget).
   */
  text(s: string): this {
    // ASCII, the log's usual text, mixes on locals as in bytes(); the first wider character
    // hands the rest to wide().
    let h0 = this.h0, h1 = this.h1, h2 = this.h2, h3 = this.h3;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c >= 0x80) {
        this.h0 = h0; this.h1 = h1; this.h2 = h2; this.h3 = h3;
        return this.wide(s, i);
      }
      h0 ^= c;
      const t0 = h0 * 0x1b3, t1 = h1 * 0x1b3 + (t0 >>> 16);
      const t2 = h2 * 0x1b3 + h0 * 0x100 + (t1 >>> 16), t3 = h3 * 0x1b3 + h1 * 0x100 + (t2 >>> 16);
      h0 = t0 & 0xffff; h1 = t1 & 0xffff; h2 = t2 & 0xffff; h3 = t3 & 0xffff;
    }
    this.h0 = h0; this.h1 = h1; this.h2 = h2; this.h3 = h3;
    return this;
  }

  /** text() from `from`, the first non-ASCII character, to the end. */
  private wide(s: string, from: number): this {
    for (let i = from; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) { this.byte(c); continue; }
      if (c < 0x800) { this.byte(0xc0 | (c >> 6)); this.byte(0x80 | (c & 0x3f)); continue; }
      if (c >= 0xd800 && c <= 0xdfff) {
        const lo = c <= 0xdbff && i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
        if (lo >= 0xdc00 && lo <= 0xdfff) {
          c = 0x10000 + ((c - 0xd800) << 10) + (lo - 0xdc00);
          i++;
          this.byte(0xf0 | (c >> 18)); this.byte(0x80 | ((c >> 12) & 0x3f));
          this.byte(0x80 | ((c >> 6) & 0x3f)); this.byte(0x80 | (c & 0x3f));
          continue;
        }
        c = 0xfffd;
      }
      this.byte(0xe0 | (c >> 12)); this.byte(0x80 | ((c >> 6) & 0x3f)); this.byte(0x80 | (c & 0x3f));
    }
    return this;
  }

  private byte(b: number): void {
    this.h0 ^= b;
    const t0 = this.h0 * 0x1b3;
    const t1 = this.h1 * 0x1b3 + (t0 >>> 16);
    const t2 = this.h2 * 0x1b3 + this.h0 * 0x100 + (t1 >>> 16);
    const t3 = this.h3 * 0x1b3 + this.h1 * 0x100 + (t2 >>> 16);
    this.h0 = t0 & 0xffff;
    this.h1 = t1 & 0xffff;
    this.h2 = t2 & 0xffff;
    this.h3 = t3 & 0xffff;
  }

  /** The hash as 16 lowercase hex digits. */
  get hex(): string {
    return hex4(this.h3) + hex4(this.h2) + hex4(this.h1) + hex4(this.h0);
  }
}

const hex4 = (v: number): string => (0x10000 + v).toString(16).slice(1);

/** FNV-1a 64 of a string's UTF-8 bytes, as 16 hex digits. */
export function fnv64(s: string): string {
  return new Fnv64().text(s).hex;
}

/**
 * The canonical form of a log value: keys sorted, no spaces; only safe integers,
 * strings, booleans, null, arrays and plain objects. Anything else throws.
 */
export function canonical(v: unknown): string {
  if (v === null) return 'null';
  switch (typeof v) {
    case 'boolean': return v ? 'true' : 'false';
    case 'string': return JSON.stringify(v);
    case 'number':
      if (!Number.isSafeInteger(v) || Object.is(v, -0)) throw new Error(`canonical: not a safe integer: ${v}`);
      return String(v);
    case 'object': {
      if (Array.isArray(v)) {
        let out = '[';
        for (let i = 0; i < v.length; i++) out += (i ? ',' : '') + canonical(v[i]);
        return out + ']';
      }
      const o = v as Record<string, unknown>, keys = Object.keys(o).sort();
      let out = '{', first = true;
      for (const k of keys) {
        if (o[k] === undefined) continue;
        out += (first ? '' : ',') + JSON.stringify(k) + ':' + canonical(o[k]);
        first = false;
      }
      return out + '}';
    }
    default:
      throw new Error(`canonical: unsupported ${typeof v}`);
  }
}

const keyText = new Map<string, string>();

/** True when JSON.stringify(s) is s in quotes: no quote, backslash, control or surrogate. */
function plain(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x20 || c === 0x22 || c === 0x5c || (c >= 0xd800 && c <= 0xdfff)) return false;
  }
  return true;
}

/**
 * Feeds `h` the bytes of `canonical(v)` without building the string (ADR-0001's replay
 * budget: the log's chain hash runs once per entry). Same rules, same errors.
 */
export function hashCanonical(h: Fnv64, v: unknown): Fnv64 {
  if (v === null) return h.text('null');
  switch (typeof v) {
    case 'boolean': return h.text(v ? 'true' : 'false');
    case 'string': return plain(v) ? h.text('"').text(v).text('"') : h.text(JSON.stringify(v));
    case 'number':
      if (!Number.isSafeInteger(v) || Object.is(v, -0)) throw new Error(`canonical: not a safe integer: ${v}`);
      return h.text(String(v));
    case 'object': {
      if (Array.isArray(v)) {
        h.text('[');
        for (let i = 0; i < v.length; i++) { if (i) h.text(','); hashCanonical(h, v[i]); }
        return h.text(']');
      }
      const o = v as Record<string, unknown>, keys = Object.keys(o).sort();
      h.text('{');
      let first = true;
      for (const k of keys) {
        if (o[k] === undefined) continue;
        if (!first) h.text(',');
        let kt = keyText.get(k);
        if (kt === undefined) { kt = JSON.stringify(k) + ':'; if (keyText.size < 1000) keyText.set(k, kt); }
        h.text(kt);
        hashCanonical(h, o[k]);
        first = false;
      }
      return h.text('}');
    }
    default:
      throw new Error(`canonical: unsupported ${typeof v}`);
  }
}
