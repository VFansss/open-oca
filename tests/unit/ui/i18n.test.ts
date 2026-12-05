import { describe, expect, it } from 'vitest';
import { Director } from '../../../src/game/director';
import { makeRng } from '../../../src/game/rng';
import { describe as describeEvent } from '../../../src/ui/describe';
import { i18n } from '../../../src/game/i18n';
import { classicPack, seats } from '../game/fixtures';

describe('the Italian strings', () => {
  it('describe every event of full classic matches without a gap', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const d = new Director({ pack: classicPack(), players: seats(4).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(seed), matchId: 'm' });
      d.start();
      while (d.phase !== 'over') {
        d.act(d.phase === 'awaitRoll' ? { type: 'roll' } : d.phase === 'awaitAck' ? { type: 'ack' } : { type: 'choose', option: 1 });
      }
      for (const e of d.events) expect(() => describeEvent(e, id => id, classicPack(), i18n)).not.toThrow();
    }
  });
});
