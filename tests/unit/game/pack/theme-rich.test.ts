// design/gdd/themes.md, rules 10–12 and AC-09..AC-11: a theme's scene, interface and words.
import { describe, expect, it } from 'vitest';
import { validatePack, type ValidationResult } from '../../../../src/game/pack/validate';
import { themedPack } from '../../../../src/game/pack/themed';
import { files, fixture, type FixtureDocs } from './fixture';
import { classicPack } from '../fixtures';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const OPTS = { gameVersion: '0.1.0', language: 'it' };
const check = (docs: FixtureDocs): ValidationResult => validatePack(files(docs), OPTS);
const errors = (r: ValidationResult) => r.problems.filter(p => p.severity === 'error').map(p => [p.path, p.code]);
const withTheme = (f: (t: Json) => void): FixtureDocs => {
  const docs = fixture();
  f(docs['themes/classic/theme.json'] as Json);
  return docs;
};
const PALETTE = {
  panel: '#fbf6ec', surface: '#ffffff', ink: '#2a1a1a', muted: '#5a4a46', line: '#d8c8b0',
  accent: '#c8402e', accent_ink: '#fff8f0', roll: '#2e3a66', roll_ink: '#fff8f0', veil: '#f4e6dc',
};

describe('a rich theme (GDD 32 rules 10–12)', () => {
  it('a scene, an interface and texts that name what the pack has pass with no problems', () => {
    const r = check(withTheme(t => {
      t.scene = {
        decor: 'city', decor_colors: ['#1e1a2e', '#2a2340', '#5a5470'], ground: '#14101e', table: '#221a33',
        tiles: { start: '#2e2a4a', goose: '#24304a', bonus: '#1f3a3a' },
        day: { sky: '#3a3f6a', hemi_sky: '#b8a8ff', hemi_ground: '#2a1a3a', hemi: 1.3, sun: '#ffb0d8', sun_intensity: 1.7 },
        neon: { colors: ['#ff2a9a', '#00e5ff'], day: 0.4, night: 1, lights: 2, tile_rims: true },
      };
      t.ui = { font: 'mono', light: PALETTE };
      t.texts = {
        events: { gift: { title: 'Accredito', text: 'Trovi dei crediti.' } },
        tile_types: { goose: { name: 'Drone-oca' } },
        tiles: { '6': { name: 'Il ponte sospeso' } },
        attributes: { money: { label: 'Crediti' }, position: { label: 'Nodo' } },
      };
    }));
    expect(r.problems).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('AC-10: an interface text pair under 4.5:1 is an error naming the pair', () => {
    const r = check(withTheme(t => { t.ui = { dark: { ...PALETTE, muted: '#e8e0d8' } }; }));
    expect(errors(r)).toEqual([['ui.dark.muted', 'color_contrast'], ['ui.dark.muted', 'color_contrast']]);
  });

  it('AC-11: renaming what the pack lacks, or giving an event the wrong number of choices, is an error', () => {
    const r = check(withTheme(t => {
      t.texts = {
        events: { ghost: { title: 'X' } },
        tile_types: { dragon: { name: 'Y' } },
        tiles: { '7': { name: 'Z' } },
        attributes: { mana: { label: 'Mana' } },
      };
    }));
    expect(errors(r)).toEqual([
      ['texts.events.ghost', 'theme_text_unknown'],
      ['texts.tile_types.dragon', 'theme_text_unknown'],
      ['texts.tiles.7', 'theme_text_unknown'],
      ['texts.attributes.mana', 'theme_text_unknown'],
    ]);
    const options = check(withTheme(t => { t.texts = { events: { gift: { options: ['Uno'] } } }; }));
    expect(errors(options)).toEqual([['texts.events.gift.options', 'theme_text_options']]);
  });

  it('an unknown landscape or font is a schema error', () => {
    expect(check(withTheme(t => { t.scene = { decor: 'volcano' }; })).ok).toBe(false);
    expect(check(withTheme(t => { t.ui = { font: 'comic' }; })).ok).toBe(false);
  });
});

describe('themedPack (GDD 32 rule 12)', () => {
  const pack = (f: (t: Json) => void) => {
    const r = check(withTheme(f));
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    return r.pack;
  };

  it('AC-09: the theme renames events, tiles and attributes and keeps their effects, ids and hash', () => {
    const p = pack(t => {
      t.texts = {
        events: { gift: { title: 'Accredito', text: 'Trovi dei crediti.' } },
        tile_types: { goose: { name: 'Drone-oca', text: 'Il drone ti trascina.' } },
        tiles: { '6': { name: 'Il ponte sospeso' } },
        attributes: { money: { label: 'Crediti' }, position: { label: 'Nodo' } },
      };
    });
    const themed = themedPack(p, p.themes.get('classic'));
    const gift = themed.events.get('events')![0];
    expect([gift.id, gift.title, gift.text]).toEqual(['gift', 'Accredito', 'Trovi dei crediti.']);
    expect(gift.effects).toEqual(p.events.get('events')![0].effects);
    expect(themed.board.tiles.get(5)!.name).toBe('Drone-oca');
    expect(themed.board.tiles.get(5)!.text).toBe('Il drone ti trascina.');
    expect(themed.board.tiles.get(6)!.name).toBe('Il ponte sospeso');
    expect(themed.board.tiles.get(6)!.effects).toEqual(p.board.tiles.get(6)!.effects);
    expect(themed.attributes.get('money')!.label).toBe('Crediti');
    expect(themed.position!.label).toBe('Nodo');
    expect(themed.hash).toBe(p.hash);
    expect(themed.rules).toBe(p.rules);
  });

  it('a theme without texts gives the pack itself', () => {
    const p = pack(() => {});
    expect(themedPack(p, p.themes.get('classic'))).toBe(p);
  });
});

describe('the pawns are the same in every openoca theme (GDD 32 rule 4b)', () => {
  it('each openoca theme has the Diorama pastello colours, symbols and dark ink, in the same order', () => {
    const themes = classicPack().themes;
    const diorama = themes.get('openoca')!.colors;
    const look = (c: typeof diorama) => ({ players: c.players.map(p => [p.color, p.symbol]), ink: c.variant_ink });
    expect(themes.size).toBeGreaterThan(1);
    for (const [id, t] of themes) expect([id, look(t.colors)]).toEqual([id, look(diorama)]);
  });
});

describe('a dark theme measures the pawns against its tiles (GDD 32 rule 4b, pack-format D2)', () => {
  const dark = (tile: string): FixtureDocs => withTheme(t => {
    Object.assign(t.colors, { dark: true, tile_plain: tile, table_frame: '#f2f0ff', background: '#0c0814', forced_dark_sky: '#241a38', panel_light: '#f4f0ff' });
  });

  it('the Diorama colours on a near-black board pass', () => {
    expect(errors(check(dark('#1a1426')))).toEqual([]);
  });

  it('a board too light for the darkest pawns names each pawn against tile_plain', () => {
    const found = check(dark('#3a3446')).problems.filter(p => p.code === 'color_contrast');
    expect(found.length).toBeGreaterThan(0);
    for (const p of found) expect(p.params).toMatchObject({ b: 'tile_plain' });
  });
});
