import { describe as suite, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/game/director';
import { describe as describeEvent, signed } from '../../../src/ui/describe';
import { i18n } from '../../../src/game/i18n';
import { makePack } from '../game/fixtures';

const pack = makePack();
const name = (id: string): string => ({ a: 'Anna', b: 'Bruno' })[id] ?? id;
const ev = (e: object): GameEvent => ({ seq: 0, round: 1, loopId: 0, ...e }) as GameEvent;

suite('describe', () => {
  it('names the roll', () => {
    expect(describeEvent(ev({ type: 'rolled', playerId: 'a', dice: [4], total: 4 }), name, pack, i18n)).toBe('Anna tira 4');
  });

  it('shows an attribute change with its sign and the pack label', () => {
    expect(describeEvent(ev({ type: 'attribute', playerId: 'b', attribute: 'money', requested: -30, applied: -30, value: 70, cause: 'tile' }), name, pack, i18n)).toBe('Bruno: -30 soldi');
  });

  it('says nothing for a plain move or a reset with no change', () => {
    expect(describeEvent(ev({ type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' }), name, pack, i18n)).toBeNull();
    expect(describeEvent(ev({ type: 'attribute', playerId: 'a', attribute: 'money', requested: 0, applied: 0, value: 100, cause: 'tile' }), name, pack, i18n)).toBeNull();
  });

  it('tells a bounce and a release by name', () => {
    expect(describeEvent(ev({ type: 'moved', playerId: 'a', from: 60, to: 61, path: [61, 62, 63, 62, 61], bounced: true, cause: 'roll' }), name, pack, i18n))
      .toContain('rimbalza alla casella 61');
    expect(describeEvent(ev({ type: 'released', playerId: 'a', by: 'b' }), name, pack, i18n)).toBe('Bruno libera Anna!');
  });

  it('announces the winner', () => {
    expect(describeEvent(ev({ type: 'matchOver', reason: 'win', ranking: ['b', 'a'] }), name, pack, i18n)).toBe('Partita finita: vince Bruno!');
  });
});

suite('signed', () => {
  it('puts a plus on positive numbers only', () => {
    expect([signed(5), signed(-5), signed(0)]).toEqual(['+5', '-5', '0']);
  });
});
