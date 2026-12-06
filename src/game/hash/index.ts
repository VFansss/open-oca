// FNV-1a 64 and the canonical form of ADR-0001 (docs/architecture/adr-0001-deterministic-director.md,
// "Hash a catena"). Synchronous, no BigInt: the 64-bit state is four 16-bit limbs.

const encoder = new TextEncoder();

/** A running FNV-1a 64 hash; feed bytes or strings, read `hex`. */
export class Fnv64 {
  // Limbs, low to high; the offset basis 0xcbf29ce484222325.
  private h0 = 0x2325;
  private h1 = 0x8422;
  private h2 = 0x9ce4;
  private h3 = 0xcbf2;

  /** Feeds raw bytes. */
  bytes(b: Uint8Array): this {
    for (let i = 0; i < b.length; i++) {
      this.h0 ^= b[i];
      // h × 0x100000001b3 mod 2^64: the prime's limbs are 0x01b3 (bit 0) and 0x0100 (bit 32).
      const t0 = this.h0 * 0x1b3;
      const t1 = this.h1 * 0x1b3 + (t0 >>> 16);
      const t2 = this.h2 * 0x1b3 + this.h0 * 0x100 + (t1 >>> 16);
      const t3 = this.h3 * 0x1b3 + this.h1 * 0x100 + (t2 >>> 16);
      this.h0 = t0 & 0xffff;
      this.h1 = t1 & 0xffff;
      this.h2 = t2 & 0xffff;
      this.h3 = t3 & 0xffff;
    }
    return this;
  }

  /** Feeds the UTF-8 bytes of a string. */
  text(s: string): this {
    return this.bytes(encoder.encode(s));
  }

  /** The hash as 16 lowercase hex digits. */
  get hex(): string {
    return [this.h3, this.h2, this.h1, this.h0].map(v => v.toString(16).padStart(4, '0')).join('');
  }
}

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
    case 'object':
      if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
      return `{${Object.keys(v as object).sort().filter(k => (v as Record<string, unknown>)[k] !== undefined)
        .map(k => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
    default:
      throw new Error(`canonical: unsupported ${typeof v}`);
  }
}
