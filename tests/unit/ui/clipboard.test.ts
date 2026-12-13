// The copy buttons of the room (GDD 6 rule 4): a page over plain http (a home network,
// Tailscale) has no clipboard API, so the copy falls back to the selected field.
import { describe, expect, it } from 'vitest';
import { copyText } from '../../../src/ui/clipboard';

describe('copyText', () => {
  it('uses the clipboard API when the page has one', async () => {
    const written: string[] = [];
    const ok = await copyText('K7Q-2MF', { clipboard: { writeText: async t => { written.push(t); } }, selectAndCopy: () => false });
    expect([ok, written]).toEqual([true, ['K7Q-2MF']]);
  });

  it('falls back to copying the selected text when the page has no clipboard API (plain http)', async () => {
    const copied: string[] = [];
    const ok = await copyText('http://pc:8080/#room=K7Q2MF', { clipboard: undefined, selectAndCopy: t => { copied.push(t); return true; } });
    expect([ok, copied]).toEqual([true, ['http://pc:8080/#room=K7Q2MF']]);
  });

  it('falls back when the clipboard API refuses', async () => {
    const copied: string[] = [];
    const ok = await copyText('x', { clipboard: { writeText: () => Promise.reject(new Error('denied')) }, selectAndCopy: t => { copied.push(t); return true; } });
    expect([ok, copied]).toEqual([true, ['x']]);
  });

  it('says false when neither way copies', async () => {
    expect(await copyText('x', { clipboard: undefined, selectAndCopy: () => false })).toBe(false);
  });
});
