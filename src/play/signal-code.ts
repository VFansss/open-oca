// The invite and reply codes of a match over the network (GDD 6, rule 3; ADR-0009):
// a WebRTC session description, compressed and written in URL-safe characters, so
// it fits in a link (`#join=<code>`) or a message the players copy by hand. No
// signaling server: the host's offer travels in the link, the guest's answer back.

import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';

/** The code's format: the first character, so an old or foreign code is told apart. */
const FORMAT = 'a';

/** What a code carries: the description's kind and its SDP. */
export interface Signal {
  readonly type: 'offer' | 'answer';
  readonly sdp: string;
}

/** Writes a session description as a code. */
export function encodeSignal(s: Signal): string {
  const raw = deflateSync(strToU8(`${s.type === 'offer' ? 'o' : 'r'}${s.sdp}`), { level: 9 });
  return FORMAT + base64url(raw);
}

/** Reads a code back, or null when it is not one (cut short, mistyped, another format). */
export function decodeSignal(code: string): Signal | null {
  const c = code.trim().replace(/\s+/g, '');
  if (!c.startsWith(FORMAT)) return null;
  try {
    const text = strFromU8(inflateSync(unbase64url(c.slice(1))));
    const type = text[0] === 'o' ? 'offer' : text[0] === 'r' ? 'answer' : null;
    const sdp = text.slice(1);
    if (!type || !sdp.startsWith('v=0')) return null;
    return { type, sdp };
  } catch {
    return null;
  }
}

/** The invite link for `code`: this page with `#join=<code>`. */
export function inviteLink(pageUrl: string, code: string): string {
  return `${pageUrl.split('#')[0]}#join=${code}`;
}

/** The invite code in a page's hash, or null. */
export function joinCode(hash: string): string | null {
  const m = /^#join=([A-Za-z0-9_-]+)$/.exec(hash);
  return m ? m[1] : null;
}

/**
 * The invite in what a player pasted (GDD 6 rule 3b): a whole link with `#join=`, the
 * `#join=` part, or the bare code; null when it is none of these.
 */
export function inviteFrom(text: string): string | null {
  const t = text.trim();
  const hash = t.indexOf('#join=');
  if (hash >= 0) return joinCode(t.slice(hash));
  return /^[A-Za-z0-9_-]{16,}$/.test(t) ? t : null;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function base64url(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    const chars = i + 2 < b.length ? 4 : i + 1 < b.length ? 3 : 2;
    for (let k = 0; k < chars; k++) out += ALPHABET[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

function unbase64url(s: string): Uint8Array {
  if (s.length % 4 === 1) throw new Error('bad length');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    let n = 0;
    const part = s.slice(i, i + 4);
    for (let k = 0; k < 4; k++) {
      const v = k < part.length ? ALPHABET.indexOf(part[k]) : 0;
      if (v < 0) throw new Error('bad character');
      n = (n << 6) | v;
    }
    const bytes = part.length - 1;
    for (let k = 0; k < bytes; k++) out[o++] = (n >> (16 - 8 * k)) & 255;
  }
  return out.subarray(0, o);
}
