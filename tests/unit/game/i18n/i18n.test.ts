import { describe, expect, it } from 'vitest';
import { pickLanguage, Translator } from '../../../../src/game/i18n';
import italian from '../../../../data/ui_strings_it.json';

describe('Translator', () => {
  it('fills every placeholder', () => {
    const tr = new Translator({ hi: 'Ciao {name}, hai {n} monete' });
    expect(tr.t('hi', { name: 'Anna', n: 3 })).toBe('Ciao Anna, hai 3 monete');
  });

  it('AC-04: throws on a missing key or a missing placeholder value, naming them', () => {
    const tr = new Translator({ hi: 'Ciao {name}', roll: '{name} tira {total}' });
    expect(() => tr.t('nope')).toThrow('missing key');
    expect(() => tr.t('hi')).toThrow('needs {name}');
    expect(() => tr.t('roll', { name: 'Bruna' })).toThrow(/"roll" needs \{total\}/);
  });

  it('AC-03: a key missing from the current table comes from the base table', () => {
    const tr = new Translator({ hi: 'Hello' }, { hi: 'Ciao', roll: 'Tira il dado' });
    expect(tr.t('roll')).toBe('Tira il dado');
    expect(tr.t('hi')).toBe('Hello');
  });

  it('not strict (production): a missing key shows the key, a missing value its placeholder, and nothing throws', () => {
    const tr = new Translator({ hi: 'Ciao {name}' }, undefined, false);
    expect(tr.t('nope')).toBe('nope');
    expect(tr.t('hi')).toBe('Ciao {name}');
  });

  it('AC-10: a value is inserted once, never read again as a placeholder', () => {
    const tr = new Translator({ roll: '{name} tira {total}' });
    expect(tr.t('roll', { name: '{total}', total: 4 })).toBe('{total} tira 4');
  });

  it('AC-05: one and many', () => {
    const tr = new Translator(italian);
    expect(tr.t('event_skip_next_one', { name: 'Bruna' })).toBe('Bruna salterà un turno');
    expect(tr.t('event_skip_next_many', { name: 'Bruna', turns: 3 })).toBe('Bruna salterà 3 turni');
  });
});

describe('pickLanguage (GDD 5, rule 1)', () => {
  const tables = ['it'];
  it('AC-01: no saved language and a German browser give Italian', () => {
    expect(pickLanguage(null, 'de-DE', tables)).toBe('it');
  });
  it('the saved language wins, then the browser\'s, each only with a table', () => {
    expect(pickLanguage('en', 'it-IT', ['it', 'en'])).toBe('en');
    expect(pickLanguage(null, 'en-GB', ['it', 'en'])).toBe('en');
    expect(pickLanguage('fr', 'de', ['it', 'en'])).toBe('it');
  });
});
