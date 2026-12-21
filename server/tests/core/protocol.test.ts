// ADR-0013, "Protocollo del relay": the envelopes are checked by hand on both sides, and a room
// code reads the same however it is typed or pasted.
import { describe, expect, it } from 'vitest';
import { formatRoomCode, newRoomCode, normalizeRoomCode, parseGuestFrame, parseHostFrame, parseServerFrame } from '../../src/core/protocol';

describe('host frames', () => {
  it('reads every kind with its fields', () => {
    expect(parseHostFrame('{"r":"m","link":"g1","m":{"t":"room"}}')).toEqual({ r: 'm', link: 'g1', m: { t: 'room' } });
    expect(parseHostFrame('{"r":"sig","link":"g2","s":{"sdp":"x"}}')).toEqual({ r: 'sig', link: 'g2', s: { sdp: 'x' } });
    expect(parseHostFrame('{"r":"direct","link":"g3"}')).toEqual({ r: 'direct', link: 'g3' });
    expect(parseHostFrame('{"r":"drop","link":"g4"}')).toEqual({ r: 'drop', link: 'g4' });
    expect(parseHostFrame('{"r":"path","link":"g5","path":"direct"}')).toEqual({ r: 'path', link: 'g5', path: 'direct' });
    expect(parseHostFrame('{"r":"note","kind":"match_start","players":4}')).toEqual({ r: 'note', kind: 'match_start', players: 4 });
  });

  it('refuses a missing or malformed link, an unknown kind, and text that is not JSON', () => {
    expect(parseHostFrame('{"r":"m","m":1}')).toBeNull();
    expect(parseHostFrame('{"r":"m","link":"host","m":1}')).toBeNull();
    expect(parseHostFrame('{"r":"path","link":"g1","path":"turn"}')).toBeNull();
    expect(parseHostFrame('{"r":"note","kind":"cheat"}')).toBeNull();
    expect(parseHostFrame('{"r":"note","kind":"match_end","players":-1}')).toBeNull();
    expect(parseHostFrame('{"r":"shout"}')).toBeNull();
    expect(parseHostFrame('not json')).toBeNull();
    expect(parseHostFrame('[1,2]')).toBeNull();
  });
});

describe("the host's listing (GDD 6 rule 3c)", () => {
  const good = { host: 'Bea', ruleset: 'classic', title: 'Classic · With the director', free: 2, players: 2, inMatch: false };
  it('reads a public listing, and null for a private room', () => {
    expect(parseHostFrame(JSON.stringify({ r: 'list', listing: good }))).toEqual({ r: 'list', listing: good });
    expect(parseHostFrame(JSON.stringify({ r: 'list', listing: null }))).toEqual({ r: 'list', listing: null });
  });
  it('refuses a listing with long texts, odd numbers or extra fields', () => {
    for (const bad of [{ ...good, host: 'x'.repeat(25) }, { ...good, title: 'x'.repeat(81) }, { ...good, ruleset: '' }, { ...good, free: -1 }, { ...good, players: 1.5 },
      { ...good, free: 99 }, { ...good, inMatch: 'yes' }, { ...good, extra: 1 }, { ...good, host: undefined }]) {
      expect(parseHostFrame(JSON.stringify({ r: 'list', listing: bad }))).toBeNull();
    }
  });
  const pack = { id: 'openoca', version: '1.0.0', hash: '0123456789abcdef', name: 'Open Oca' };
  it("reads the room's pack (protocol 5), and a listing without one from an older host", () => {
    expect(parseHostFrame(JSON.stringify({ r: 'list', listing: { ...good, pack } }))).toEqual({ r: 'list', listing: { ...good, pack } });
    expect(parseHostFrame(JSON.stringify({ r: 'list', listing: good }))).toEqual({ r: 'list', listing: good });
  });
  it('refuses a pack with a bad hash, long texts or extra fields', () => {
    for (const bad of [{ ...pack, hash: 'XYZ' }, { ...pack, hash: '' }, { ...pack, name: 'x'.repeat(81) }, { ...pack, id: '' }, { ...pack, version: 'v'.repeat(21) }, { ...pack, extra: 1 }, 'openoca', null]) {
      expect(parseHostFrame(JSON.stringify({ r: 'list', listing: { ...good, pack: bad } }))).toBeNull();
    }
  });
});

describe('guest frames', () => {
  it('reads a message, a signal and the switch, and nothing else', () => {
    expect(parseGuestFrame('{"r":"m","m":{"t":"hello"}}')).toEqual({ r: 'm', m: { t: 'hello' } });
    expect(parseGuestFrame('{"r":"sig","s":1}')).toEqual({ r: 'sig', s: 1 });
    expect(parseGuestFrame('{"r":"direct"}')).toEqual({ r: 'direct' });
    expect(parseGuestFrame('{"r":"drop","link":"g1"}')).toBeNull();
    expect(parseGuestFrame('{"r":"m"}')).toBeNull();
  });
});

describe('server frames', () => {
  it('reads what the server sends', () => {
    expect(parseServerFrame('{"r":"hello","v":1,"role":"guest","link":"g2"}')).toEqual({ r: 'hello', v: 1, role: 'guest', link: 'g2' });
    expect(parseServerFrame('{"r":"join","link":"g2"}')).toEqual({ r: 'join', link: 'g2' });
    expect(parseServerFrame('{"r":"closed","reason":"full"}')).toEqual({ r: 'closed', reason: 'full' });
    expect(parseServerFrame('{"r":"join"}')).toBeNull();
    expect(parseServerFrame('{"r":"m","link":7,"m":1}')).toBeNull();
  });
});

describe('room codes', () => {
  it('are made from the alphabet without 0, O, 1, I or L', () => {
    const code = newRoomCode(Uint8Array.from([0, 1, 2, 3, 4, 255]));
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
  });

  it('read the same in any case, with or without the dash, or inside a link', () => {
    expect(normalizeRoomCode('K7Q-2MF', 6)).toBe('K7Q2MF');
    expect(normalizeRoomCode(' k7q2mf ', 6)).toBe('K7Q2MF');
    expect(normalizeRoomCode('https://x.github.io/open-oca/#room=K7Q2MF', 6)).toBe('K7Q2MF');
  });

  it('refuse a wrong length or a symbol outside the alphabet', () => {
    expect(normalizeRoomCode('K7Q2M', 6)).toBeNull();
    expect(normalizeRoomCode('K7Q2M0', 6)).toBeNull();
    expect(normalizeRoomCode('hello world', 6)).toBeNull();
  });

  it('show as two halves with a dash', () => {
    expect(formatRoomCode('K7Q2MF')).toBe('K7Q-2MF');
  });
});
