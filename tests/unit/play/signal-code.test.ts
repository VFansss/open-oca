// GDD 6 rule 3 and ADR-0009: the invite and reply codes carry an SDP intact, fit in a
// link, and anything that is not a code reads as null.
import { describe, expect, it } from 'vitest';
import { decodeSignal, encodeSignal, inviteFrom, inviteLink, joinCode } from '../../../src/play/signal-code';

// An offer as Chromium writes it after gathering (shape of the 2026-12-13 spike), one host candidate.
const OFFER = [
  'v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
  'm=application 54321 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:1 1 udp 2113937151 0b5c1a2e-7f3d-4c1b-9a2e-3d4f5a6b7c8d.local 54321 typ host generation 0 network-cost 999',
  'a=ice-ufrag:Ab12', 'a=ice-pwd:abcdefghijklmnopqrstuvwx', 'a=ice-options:trickle',
  'a=fingerprint:sha-256 6B:8B:5A:1C:2D:3E:4F:50:61:72:83:94:A5:B6:C7:D8:E9:FA:0B:1C:2D:3E:4F:50:61:72:83:94:A5:B6:C7:D8',
  'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
].join('\r\n');

describe('signal codes', () => {
  it('an offer and an answer come back exactly as written', () => {
    for (const type of ['offer', 'answer'] as const) {
      expect(decodeSignal(encodeSignal({ type, sdp: OFFER }))).toEqual({ type, sdp: OFFER });
    }
  });

  it('a code is URL-safe and shorter than the SDP it carries', () => {
    const code = encodeSignal({ type: 'offer', sdp: OFFER });
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(code.length).toBeLessThan(OFFER.length);
  });

  it('a code pasted with spaces or line breaks still reads', () => {
    const code = encodeSignal({ type: 'answer', sdp: OFFER });
    const pasted = `  ${code.slice(0, 40)}\n${code.slice(40, 90)} ${code.slice(90)}\n`;
    expect(decodeSignal(pasted)?.sdp).toBe(OFFER);
  });

  it('a cut, mistyped or foreign code reads as null', () => {
    const code = encodeSignal({ type: 'offer', sdp: OFFER });
    expect(decodeSignal(code.slice(0, code.length - 10))).toBeNull();
    expect(decodeSignal('z' + code.slice(1))).toBeNull();
    expect(decodeSignal(code.slice(0, 20) + '!' + code.slice(21))).toBeNull();
    expect(decodeSignal('')).toBeNull();
    expect(decodeSignal('ahello')).toBeNull();
  });

  it('the invite link puts the code after #join= and the page reads it back', () => {
    const link = inviteLink('https://example.org/open-oca/?lang=it#old', 'aBc-_9');
    expect(link).toBe('https://example.org/open-oca/?lang=it#join=aBc-_9');
    expect(joinCode(new URL(link).hash)).toBe('aBc-_9');
    expect(joinCode('#join=')).toBeNull();
    expect(joinCode('#other=abc')).toBeNull();
  });
});

describe('an invite pasted in "Join a room" (GDD 6 rule 3b)', () => {
  const code = 'eJyrVkrLz1eyUkpKLFKqBQAdeQRR';
  it('is read from a whole link, from its #join= part, or as the bare code', () => {
    expect(inviteFrom(`https://example.org/oca/?x=1#join=${code}`)).toBe(code);
    expect(inviteFrom(`  #join=${code}
`)).toBe(code);
    expect(inviteFrom(code)).toBe(code);
  });

  it('is null for text that is not an invite', () => {
    expect(inviteFrom('hello')).toBeNull();
    expect(inviteFrom('https://example.org/oca/')).toBeNull();
    expect(inviteFrom('')).toBeNull();
  });
});
