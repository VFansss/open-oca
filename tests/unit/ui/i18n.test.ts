import { describe, expect, it } from 'vitest';
import { Director } from '../../../src/game/director';
import { makeRng } from '../../../src/game/rng';
import { describe as describeEvent } from '../../../src/ui/describe';
import { Translator, i18n } from '../../../src/ui/i18n';
import { classicPack, seats } from '../game/fixtures';

describe('Translator', () => {
  it('fills every placeholder', () => {
    const tr = new Translator({ hi: 'Ciao {name}, hai {n} monete' });
    expect(tr.t('hi', { name: 'Anna', n: 3 })).toBe('Ciao Anna, hai 3 monete');
  });

  it('throws on a missing key or a missing placeholder value', () => {
    const tr = new Translator({ hi: 'Ciao {name}' });
    expect(() => tr.t('nope')).toThrow('missing key');
    expect(() => tr.t('hi')).toThrow('needs {name}');
  });
});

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
