// design/gdd/network.md rule 12: a guest whose connection failed before it ever opened is told
// why, in place of a plain "connection lost".
import { describe, expect, it } from 'vitest';
import { guestError } from '../../src/online';

describe('guestError', () => {
  it('names why the connection failed when it never opened', () => {
    expect(guestError('joining', null, true, 'net_fail_hidden')).toBe('net_fail_hidden');
  });

  it('says the connection was lost when there is no reason', () => {
    expect(guestError('joining', null, true, null)).toBe('join_lost');
  });

  it('shows no error while the link is up', () => {
    expect(guestError('room', null, false, null)).toBeNull();
  });
});
