import { describe as suite, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/game/director';
import { describe as describeEvent, signed } from '../../../src/ui/describe';
import { i18n } from '../../../src/game/i18n';
import { textIn, type Text } from '../../../src/game/pack';
import { makePack } from '../game/fixtures';

const pack = makePack();
const read = (t: Text): string => textIn(t, 'it', 'it');
const name = (id: string): string => ({ a: 'Anna', b: 'Bruno' })[id] ?? id;
const ev = (e: object): GameEvent => ({ seq: 0, round: 1, loopId: 0, ...e }) as GameEvent;

suite('describe', () => {
  it('names the roll', () => {
    expect(describeEvent(ev({ type: 'rolled', playerId: 'a', dice: [4], total: 4 }), name, pack, i18n, read)).toBe('Anna tira 4');
  });

  it('shows an attribute change with its sign and the pack label', () => {
    expect(describeEvent(ev({ type: 'attribute', entity: 'b', attribute: 'money', requested: -30, applied: -30, value: 70, cause: 'tile' }), name, pack, i18n, read)).toBe('Bruno: -30 soldi');
  });

  it('says nothing for a plain move or a reset with no change', () => {
    expect(describeEvent(ev({ type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' }), name, pack, i18n, read)).toBeNull();
    expect(describeEvent(ev({ type: 'attribute', entity: 'a', attribute: 'money', requested: 0, applied: 0, value: 100, cause: 'tile' }), name, pack, i18n, read)).toBeNull();
  });

  it('tells a bounce and a release by name', () => {
    expect(describeEvent(ev({ type: 'moved', playerId: 'a', from: 60, to: 61, path: [61, 62, 63, 62, 61], bounced: true, cause: 'roll' }), name, pack, i18n, read))
      .toContain('rimbalza alla casella 61');
    expect(describeEvent(ev({ type: 'released', playerId: 'a', by: 'b' }), name, pack, i18n, read)).toBe('Bruno libera Anna!');
  });

  it('tells a lone trapped player is released and a kicked player is gone', () => {
    expect(describeEvent(ev({ type: 'trapReleased', playerId: 'a', reason: 'unreachable' }), name, pack, i18n, read)).toContain('Anna');
    expect(describeEvent(ev({ type: 'kicked', playerId: 'b' }), name, pack, i18n, read)).toContain('Bruno');
  });

  it('announces the winner', () => {
    expect(describeEvent(ev({ type: 'matchOver', reason: 'win', ranking: ['b', 'a'], dropped: [] }), name, pack, i18n, read)).toBe('Partita finita: vince Bruno!');
  });
});

// Feedback request (2026-12-06): a tile's move says why, so the goose jump is understood.
suite('describe: why a pawn moves', () => {
  const goose = makePack({
    tileTypes: { goose: { name: 'Oca', text: 'Avanzi di nuovo dello stesso numero.', effects: [{ type: 'move_again' }], look: 'goose', relief: 'bonus' } },
    tiles: { 5: 'goose', 7: [{ type: 'move', by: -3 }] },
    events: { q: [{ id: 'storm', title: 'Tempesta', text: 't', target: 'all', effects: [{ type: 'move', by: -2 }] }] },
  });
  const at = (e: object): string | null => describeEvent(ev(e), name, goose, i18n, read);

  it('landing on the goose names the player, the tile and what it does', () => {
    expect(at({ type: 'landed', playerId: 'a', index: 5, tileType: 'goose' })).toBe('Anna — Oca: Avanzi di nuovo dello stesso numero.');
  });

  it('a tile without text still names the player and the tile', () => {
    expect(at({ type: 'landed', playerId: 'b', index: 7, tileType: 'fx' })).toBe('Bruno — Effetto (casella 7)');
  });

  it('the goose jump says why, how far and where to', () => {
    expect(at({ type: 'moved', playerId: 'a', from: 5, to: 10, path: [6, 7, 8, 9, 10], bounced: false, cause: 'tile:5' }))
      .toBe('Oca: Anna avanza di 5, fino alla casella 10');
  });

  it('a move back from a tile or an event names its cause', () => {
    expect(at({ type: 'moved', playerId: 'b', from: 7, to: 4, path: [6, 5, 4], bounced: false, cause: 'tile:7' }))
      .toBe('Effetto: Bruno torna indietro di 3, alla casella 4');
    expect(at({ type: 'moved', playerId: 'b', from: 7, to: 5, path: [6, 5], bounced: false, cause: 'event:storm' }))
      .toBe('Tempesta: Bruno torna indietro di 2, alla casella 5');
  });

  it('a plain roll move says nothing more', () => {
    expect(at({ type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' })).toBeNull();
  });
});

suite('signed', () => {
  it('puts a plus on positive numbers only', () => {
    expect([signed(5), signed(-5), signed(0)]).toEqual(['+5', '-5', '0']);
  });
});
