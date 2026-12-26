import { describe, expect, it } from 'vitest';
import { inEveryLanguage, languageName, LANGUAGES, pickLanguage, stringsOf, Translator } from '../../../../src/game/i18n';
import english from '../../../../data/ui_strings_en.json';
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
    const tr = new Translator(english);
    expect(tr.t('event_skip_next_one', { name: 'Bruna' })).toBe('Bruna will skip a turn');
    expect(tr.t('event_skip_next_many', { name: 'Bruna', turns: 3 })).toBe('Bruna will skip 3 turns');
  });

  it('the Italian table translates the English one, over the English base', () => {
    const tr = new Translator(italian, english);
    expect(tr.t('event_skip_next_one', { name: 'Bruna' })).toBe('Bruna salterà un turno');
  });
});

describe('a change of language (GDD 5, rules 1 and 1b)', () => {
  it('AC-13: from there on every text is in the new language, a gap still in the base one', () => {
    const tr = new Translator(english, { ...english, only_base: 'Base' });
    expect(tr.t('options_title')).toBe('Options');
    tr.speak(italian);
    expect(tr.t('options_title')).toBe('Opzioni');
    expect(tr.t('only_base')).toBe('Base');
    expect(tr.has('only_base')).toBe(true);
  });
  it('AC-12: every language of the game says its own name, and no two are the same', () => {
    const names = LANGUAGES.map(languageName);
    expect(names).toEqual(['English', 'Italiano']);
    expect(new Set(names).size).toBe(LANGUAGES.length);
  });
  it('a language without a table has the base one\'s strings', () => {
    expect(stringsOf('de')).toBe(stringsOf('en'));
    expect(stringsOf('toString')).toBe(stringsOf('en'));
  });
  it('AC-14: a default is known in whichever language it was written', () => {
    expect(inEveryLanguage('seat_you_name')).toEqual(['You', 'Tu']);
  });
});

describe('pickLanguage (GDD 5, rule 1)', () => {
  const tables = ['en', 'it'];
  it('AC-01: no saved language and a German browser give English, the base language', () => {
    expect(pickLanguage(null, 'de-DE', tables)).toBe('en');
  });
  it('the saved language wins, then the browser\'s, each only with a table', () => {
    expect(pickLanguage('en', 'it-IT', tables)).toBe('en');
    expect(pickLanguage(null, 'it-IT', tables)).toBe('it');
    expect(pickLanguage('fr', 'de', tables)).toBe('en');
  });
});
