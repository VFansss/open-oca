import { describe, expect, it } from 'vitest';
import { Director, type GameEvent } from '../../../src/game/director';
import type { PlayerRow } from '../../../src/ui/hud';
import { applyShown, ShownRows } from '../../../src/ui/shown-rows';
import { die, makePack, scriptedRng, textEvent } from '../game/fixtures';

const rowsOf = (d: Director): PlayerRow[] => d.players.map(p => ({
  id: p.id, pos: p.pos, skip: p.skip, trapped: p.trapped, finishedRank: p.finishedRank, attrs: Object.fromEntries(p.attrs),
}));

/** A player who lands on tile 2, whose event takes 25 coins and a turn. */
function fined(): { d: Director; start: PlayerRow[] } {
  const fine = textEvent('fine', [{ type: 'attribute', attribute: 'money', delta: -25 }, { type: 'skip', turns: 1 }]);
  const pack = makePack({ length: 30, money: { initial: 100, min: 0 }, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [fine] } });
  const d = new Director({ pack, seed: 1, matchId: 'm', rng: scriptedRng([die(2), 0]), players: [{ id: 'a', name: 'A', controller: 'human' }] });
  const start = rowsOf(d);
  d.start();
  d.act({ type: 'roll', by: 'a' });
  if (d.phase === 'await_ack') d.act({ type: 'ack', by: 'a' });
  return { d, start };
}

describe('applyShown', () => {
  it('keeps the coins as they were until the screen shows the change', () => {
    const { d, start } = fined();
    const rolled = d.log.findIndex(e => e.type === 'rolled');
    for (const e of d.log.slice(0, rolled + 1)) applyShown(start, e);
    expect(start[0].attrs.money).toBe(100);
    expect(d.players[0].attrs.get('money')).toBe(75);
  });

  it('matches the director once the whole log is shown', () => {
    const { d, start } = fined();
    for (const e of d.log) applyShown(start, e);
    expect(start).toEqual(rowsOf(d));
    expect(start[0].attrs.money).toBe(75);
  });
});

describe('applyShown kicked (GDD 2 rule 9)', () => {
  it('drops the row of a kicked player once the screen shows the kick', () => {
    const rows: PlayerRow[] = ['a', 'b'].map(id => ({ id, pos: 0, skip: 0, trapped: null, finishedRank: null, attrs: {} }));
    applyShown(rows, { type: 'kicked', playerId: 'b' } as GameEvent);
    expect(rows.map(r => r.id)).toEqual(['a']);
  });
});

describe('ShownRows (GDD 21 AC-05, GDD 30 AC-06)', () => {
  it('keeps the tile a pawn left while its move holds the screen, and shows the new one after', () => {
    const { d, start } = fined();
    const shown = new ShownRows(start);
    const moved = d.log.find(e => e.type === 'moved')!;
    for (const e of d.log.slice(0, d.log.indexOf(moved) + 1)) shown.show(e);
    expect(shown.settle(moved)).toBe(false);
    expect(shown.rows[0].pos).toBe(0);
    expect(shown.settle(null)).toBe(true);
    expect(shown.rows[0].pos).toBe(2);
  });

  it('applies a held move before the next event, so the whole log ends where the director is', () => {
    const { d, start } = fined();
    const shown = new ShownRows(start);
    for (const e of d.log) shown.show(e);
    shown.settle(null);
    expect(shown.rows).toEqual(rowsOf(d));
  });
});
