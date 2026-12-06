// design/gdd/systems-index.md, request 17: the timeline marks the turns a player will
// not play because of a skip, so the skip is visible before it happens.
import { describe, expect, it } from 'vitest';
import { Director, type TimelineItem } from '../../../../src/game/director';
import { die, makePack, scriptedRng, seats } from '../fixtures';

/** Seat `a` rolls a 2 onto a tile that skips `turns` turns; seat `b` rolls a 1. */
function afterSkip(turns: number): Director {
  const pack = makePack({ length: 30, tiles: { 2: [{ type: 'skip', turns }] } });
  const d = new Director({ pack, players: seats(2), seed: 1, rng: scriptedRng([die(2), die(1), die(1), die(1), die(1)]), matchId: 'm' });
  d.start();
  d.act({ type: 'roll', by: 'a' });
  return d;
}
const turnsOf = (items: TimelineItem[], id: string): TimelineItem[] => items.filter(i => i.kind === 'turn' && i.subject === id);

describe('skipped turns on the timeline', () => {
  it('a skip of 1 marks the player\'s next turn only, never the other player\'s', () => {
    const d = afterSkip(1);
    const items = d.timeline(3, 12);
    const next = turnsOf(items, 'a').filter(i => i.status === 'future' || i.status === 'projected');
    expect(next.length).toBeGreaterThan(0);
    expect(next[0].skipped).toBe(true);
    expect(next.slice(1).some(i => i.skipped)).toBe(false);
    expect(turnsOf(items, 'b').some(i => i.skipped)).toBe(false);
  });

  it('the skipped turn stays marked once played, and the turn after it is not', () => {
    const d = afterSkip(1);
    d.act({ type: 'roll', by: 'b' }); // b plays; a's turn is skipped; b again
    const items = d.timeline(6, 12);
    const a = turnsOf(items, 'a');
    const played = a.filter(i => i.status === 'past' || i.status === 'current');
    expect(played.map(i => !!i.skipped)).toEqual([false, true].slice(-played.length));
    expect(a.filter(i => i.status === 'future' || i.status === 'projected').some(i => i.skipped)).toBe(false);
  });

  it('a turn with no skip pending is never marked', () => {
    const pack = makePack({ length: 30 });
    const d = new Director({ pack, players: seats(2), seed: 1, rng: scriptedRng([die(2)]), matchId: 'm' });
    d.start();
    d.act({ type: 'roll', by: 'a' });
    expect(d.timeline(3, 12).some(i => i.skipped)).toBe(false);
  });
});
