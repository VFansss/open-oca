import { describe, expect, it } from 'vitest';
import { Director } from '../../../src/game/director';
import { makeRng } from '../../../src/game/rng';
import { textIn } from '../../../src/game/pack';
import { describe as describeEvent } from '../../../src/ui/describe';
import { i18n } from '../../../src/game/i18n';
import { classicPack, seats } from '../game/fixtures';

describe('the Italian strings', () => {
  it('describe every event of full classic matches without a gap', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const pack = classicPack();
      const read = (t: Parameters<typeof textIn>[0]): string => textIn(t, 'it', pack.manifest.default_language);
      const d = new Director({ pack, players: seats(4).map(s => ({ ...s, controller: 'ai' })), seed, rng: makeRng(seed), matchId: 'm' });
      d.start();
      while (d.phase !== 'over') {
        const by = d.actor!.id;
        d.act(d.phase === 'await_roll' ? { type: 'roll', by } : d.phase === 'await_ack' ? { type: 'ack', by } : { type: 'choose', by, option: 1 });
      }
      // t() throws on a missing key or placeholder, so a gap fails here.
      for (const e of d.log) expect(() => describeEvent(e, id => id, pack, i18n, read)).not.toThrow();
    }
  });
});
