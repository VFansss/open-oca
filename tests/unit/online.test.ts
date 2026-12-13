// design/gdd/network.md rule 12: a guest whose connection the room server closed is told why,
// in place of a plain "connection lost".
import { describe, expect, it } from 'vitest';
import { guestError } from '../../src/online';
import { hashRoom, roomCodeFrom, roomLink } from '../../src/play/relay';

describe('guestError', () => {
  it('names why the server closed the connection', () => {
    expect(guestError('joining', null, true, 'join_not_found')).toBe('join_not_found');
  });

  it('says the connection was lost when there is no reason', () => {
    expect(guestError('joining', null, true, null)).toBe('join_lost');
  });

  it('shows no error while the link is up', () => {
    expect(guestError('room', null, false, null)).toBeNull();
  });
});

describe('room codes on the page (GDD 6 rules 3 and 3b)', () => {
  it('reads a code typed any way, or a whole link', () => {
    expect(roomCodeFrom(' k7q-2mf ')).toBe('K7Q2MF');
    expect(roomCodeFrom('https://oca.example/#room=K7Q2MF')).toBe('K7Q2MF');
    expect(roomCodeFrom('K7Q2M')).toBeNull();
    expect(roomCodeFrom('K7Q2M0')).toBeNull(); // 0 is not in the alphabet
  });

  it('writes the link as this page with #room=', () => {
    expect(roomLink('https://oca.example/play?x=1#old', 'K7Q2MF')).toBe('https://oca.example/play?x=1#room=K7Q2MF');
  });

  it('reads the hash: a room, an old invite, or nothing', () => {
    expect(hashRoom('#room=K7Q2MF')).toEqual({ code: 'K7Q2MF' });
    expect(hashRoom('#join=abcdefabcdefabcdef')).toBe('old');
    expect(hashRoom('#room=bad')).toBeNull();
    expect(hashRoom('')).toBeNull();
  });
});
