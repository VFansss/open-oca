/**
 * The only platform classes `src/game/` may use (ADR-0001 for the hash,
 * ADR-0002 for pack files, ADR-0003 for the headless boundary).
 *
 * `tsconfig.headless.json` has no DOM library, so these two are declared here.
 * `skipLibCheck: true` skips this file, so keep it minimal and review changes.
 */
declare class TextEncoder {
  /** Encodes a string as UTF-8 bytes. */
  encode(input?: string): Uint8Array;
}

declare class TextDecoder {
  /** `fatal: true` makes invalid UTF-8 throw instead of being replaced. */
  constructor(label?: string, options?: { fatal?: boolean; ignoreBOM?: boolean });
  /** Decodes UTF-8 bytes to a string. */
  decode(input?: Uint8Array): string;
}
