import { describe, expect, it } from 'vitest';
import { Translator } from '../../../../src/game/i18n';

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
