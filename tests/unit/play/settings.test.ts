// design/gdd/settings.md — the local profile: one JSON value, every field checked on its own.
import { describe, expect, it } from 'vitest';
import { SETTINGS_KEY, SettingsStore, motionReduced, validateSettings, type KeyValueStore } from '../../../src/play/settings';
import { restoreSetup, defaultSetup, type SetupLimits } from '../../../src/play/match-setup';

const DEFAULTS = { name: 'Tu', volume: 0.5, musicVolume: 0.7, sfxVolume: 1 } as const;

/** A store kept in a map; `failWrites` makes every write throw, like private browsing. */
function memoryStore(initial: string | null = null, failWrites = false): KeyValueStore & { saved: string | null; writes: number } {
  return {
    saved: initial,
    writes: 0,
    getItem(key) { return key === SETTINGS_KEY ? this.saved : null; },
    setItem(key, value) {
      if (failWrites) throw new Error('QuotaExceededError');
      if (key === SETTINGS_KEY) { this.saved = value; this.writes++; }
    },
  };
}

describe('settings', () => {
  it('AC-01: with nothing saved the defaults hold: the first name, turbo off, volume 0.5', () => {
    const s = new SettingsStore(memoryStore(), DEFAULTS).value;
    expect(s).toMatchObject({ version: 1, name: 'Tu', turbo: 'off', volume: 0.5, muted: false, ui_theme: 'auto', lobby: null, language: null });
  });

  it('AC-02: a renamed first seat and turbo on survive a reload', () => {
    const store = memoryStore();
    const a = new SettingsStore(store, DEFAULTS);
    a.set({ name: 'Zia Carla' });
    a.set({ turbo: 'turbo' });
    const b = new SettingsStore(store, DEFAULTS).value;
    expect(b.name).toBe('Zia Carla');
    expect(b.turbo).toBe('turbo');
  });

  it('AC-03: a wrong field takes its default, the others stay', () => {
    const s = new SettingsStore(memoryStore('{"version":1,"volume":4,"turbo":"sì","name":"Ugo"}'), DEFAULTS).value;
    expect(s.volume).toBe(1);
    expect(s.turbo).toBe('off');
    expect(s.name).toBe('Ugo');
  });

  it('the turbo keeps its three states; the old switch saved as true reads as turbo (GDD 30 rule 5)', () => {
    const read = (v: string): unknown => new SettingsStore(memoryStore(`{"version":1,"turbo":${v}}`), DEFAULTS).value.turbo;
    expect([read('"off"'), read('"turbo"'), read('"hyper"'), read('true'), read('false'), read('"veloce"')])
      .toEqual(['off', 'turbo', 'hyper', 'turbo', 'off', 'off']);
  });

  it('AC-04: an unreadable value gives every default without an error', () => {
    expect(new SettingsStore(memoryStore('{non json'), DEFAULTS).value.name).toBe('Tu');
    expect(new SettingsStore(memoryStore('[1,2]'), DEFAULTS).value.volume).toBe(0.5);
  });

  it('AC-05: a value from a newer version is left untouched until the player changes something', () => {
    const newer = '{"version":2,"name":"Futuro","volume":0.2}';
    const store = memoryStore(newer);
    const s = new SettingsStore(store, DEFAULTS);
    expect(s.value.name).toBe('Tu');
    expect(store.saved).toBe(newer);
    s.set({ turbo: 'turbo' });
    expect(JSON.parse(store.saved!)).toMatchObject({ version: 1, turbo: 'turbo' });
  });

  it('AC-06: a store that throws on every write keeps the value for this visit, silently', () => {
    const s = new SettingsStore(memoryStore(null, true), DEFAULTS);
    expect(() => s.set({ turbo: 'turbo' })).not.toThrow();
    expect(s.value.turbo).toBe('turbo');
    expect(s.saved).toBe(false);
  });

  it('works with no store at all (storage blocked)', () => {
    const s = new SettingsStore(null, DEFAULTS);
    s.set({ volume: 0.3 });
    expect(s.value.volume).toBe(0.3);
  });

  it('AC-09: validateSettings rounds the volume to the 0.05 step and clamps it', () => {
    expect(validateSettings({ volume: 0.73 }, DEFAULTS).volume).toBe(0.75);
    expect(validateSettings({ volume: -1 }, DEFAULTS).volume).toBe(0);
    expect(validateSettings({ volume: 'forte' }, DEFAULTS).volume).toBe(0.5);
    expect(validateSettings({ volume: Number.NaN }, DEFAULTS).volume).toBe(0.5);
  });

  it('a name is trimmed to 16 characters; a blank one goes back to the default; ui_theme only takes its three values', () => {
    expect(validateSettings({ name: '   ' }, DEFAULTS).name).toBe('Tu');
    expect(validateSettings({ name: '  Abcdefghijklmnopqrstu ' }, DEFAULTS).name).toBe('Abcdefghijklmnop');
    expect(validateSettings({ ui_theme: 'dark' }, DEFAULTS).ui_theme).toBe('dark');
    expect(validateSettings({ ui_theme: 'neon' }, DEFAULTS).ui_theme).toBe('auto');
  });
});

describe('restoreSetup (the saved lobby)', () => {
  const limits: SetupLimits = { names: ['Tu', 'Bruna', 'Ottavio', 'Gemma'], minPlayers: 2 };
  const base = defaultSetup(limits, 1, 'openoca');

  it('AC-08: a saved theme the pack no longer has falls back to the first one; the seats stay', () => {
    const saved = { seats: [{ kind: 'human', name: 'Zia', aiLevel: 'hard' }, { kind: 'ai', name: 'Robo', aiLevel: 'easy' }], theme: 'notte' };
    const s = restoreSetup(saved, base, limits, ['openoca', 'mare']);
    expect(s.theme).toBe('openoca');
    expect(s.seats[0]).toEqual({ kind: 'human', name: 'Zia', aiLevel: 'hard' });
    expect(s.seats[1]).toEqual({ kind: 'ai', name: 'Robo', aiLevel: 'easy' });
    expect(s.seats).toHaveLength(4);
    expect(s.seats[2]).toEqual(base.seats[2]);
  });

  it('more saved seats than config has keep the first ones; the first seat is never empty; bad fields take the default', () => {
    const many = Array.from({ length: 6 }, () => ({ kind: 'empty', name: 42, aiLevel: 'genius' }));
    const s = restoreSetup({ seats: many, theme: 'mare' }, base, limits, ['openoca', 'mare']);
    expect(s.seats).toHaveLength(4);
    expect(s.seats[0].kind).toBe('human');
    expect(s.seats[1]).toEqual({ kind: 'empty', name: 'Bruna', aiLevel: 'normal' });
    expect(s.theme).toBe('mare');
  });

  it('anything that is not a saved lobby gives the base setup', () => {
    expect(restoreSetup(null, base, limits, ['openoca'])).toBe(base);
    expect(restoreSetup('x', base, limits, ['openoca'])).toBe(base);
  });
});

describe('the music and effects volumes (GDD 23 rule 6, settings.md)', () => {
  const D = { name: 'Tu', volume: 0.5, musicVolume: 0.7, sfxVolume: 1 } as const;

  it('take their defaults from config.json when nothing is saved', () => {
    expect(validateSettings({}, D)).toMatchObject({ volume: 0.5, music_volume: 0.7, sfx_volume: 1 });
  });

  it('are rounded to the 0.05 step and clamped like the volume; a wrong one takes its default', () => {
    expect(validateSettings({ music_volume: 0.33, sfx_volume: 7 }, D)).toMatchObject({ music_volume: 0.35, sfx_volume: 1 });
    expect(validateSettings({ music_volume: 'piano', sfx_volume: -2 }, D)).toMatchObject({ music_volume: 0.7, sfx_volume: 0 });
  });

  it('music at 0 is music off, and is kept', () => {
    const s = new SettingsStore(memoryStore(null), D);
    s.set({ music_volume: 0 });
    expect(new SettingsStore(memoryStore(JSON.stringify(s.value)), D).value.music_volume).toBe(0);
  });
});

describe('the graphics switches (GDD 27 rules 10, 12, settings.md)', () => {
  it('starts with the frame-rate display and the performance mode off', () => {
    expect(validateSettings({}, DEFAULTS)).toMatchObject({ show_fps: false, performance: false });
  });

  it('keeps a saved true, and reads anything that is not true as off', () => {
    expect(validateSettings({ show_fps: true, performance: true }, DEFAULTS)).toMatchObject({ show_fps: true, performance: true });
    expect(validateSettings({ show_fps: 'sì', performance: 1 }, DEFAULTS)).toMatchObject({ show_fps: false, performance: false });
  });
});

describe('the accessibility settings (GDD 24 rules 2-6)', () => {
  it('start at normal text, motion as the device says, normal colours and reading time', () => {
    expect(validateSettings({}, DEFAULTS)).toMatchObject({
      text_scale: 1, reduce_motion: 'auto', colorblind: false, reading_scale: 1, high_contrast: false,
    });
  });

  it('keep saved values, round the scales to the 0.25 step and clamp them', () => {
    const s = validateSettings({ text_scale: 1.3, reading_scale: 7, reduce_motion: 'on', colorblind: true, high_contrast: true }, DEFAULTS);
    expect(s).toMatchObject({ text_scale: 1.25, reading_scale: 2, reduce_motion: 'on', colorblind: true, high_contrast: true });
    expect(validateSettings({ text_scale: 0.2, reading_scale: 'x', reduce_motion: 'maybe' }, DEFAULTS))
      .toMatchObject({ text_scale: 1, reading_scale: 1, reduce_motion: 'auto' });
  });

  it('reduce motion on auto follows the device; on and off override it', () => {
    expect(motionReduced('auto', true)).toBe(true);
    expect(motionReduced('auto', false)).toBe(false);
    expect(motionReduced('on', false)).toBe(true);
    expect(motionReduced('off', true)).toBe(false);
  });
});

describe('the hidden debug mode (GDD 22 rule 5d)', () => {
  it('starts off and keeps a saved true; anything else is off', () => {
    expect(validateSettings({}, DEFAULTS).debug).toBe(false);
    expect(validateSettings({ debug: true }, DEFAULTS).debug).toBe(true);
    expect(validateSettings({ debug: 'yes' }, DEFAULTS).debug).toBe(false);
  });
});

describe('the event log (GDD 21 rule 7b)', () => {
  it('starts on the strong look and keeps a saved look; an unknown one is strong', () => {
    expect(validateSettings({}, DEFAULTS).event_log).toBe('strong');
    for (const look of ['off', 'light', 'faint'] as const) expect(validateSettings({ event_log: look }, DEFAULTS).event_log).toBe(look);
    expect(validateSettings({ event_log: 'loud' }, DEFAULTS).event_log).toBe('strong');
  });

  it('keeps a dragged size rounded and within bounds; a broken one is the default size', () => {
    expect(validateSettings({}, DEFAULTS).event_log_size).toBeNull();
    expect(validateSettings({ event_log_size: { w: 320.6, h: 410.2 } }, DEFAULTS).event_log_size).toEqual({ w: 321, h: 410 });
    expect(validateSettings({ event_log_size: { w: 5, h: 99999 } }, DEFAULTS).event_log_size).toEqual({ w: 160, h: 1600 });
    expect(validateSettings({ event_log_size: { w: 'wide', h: 300 } }, DEFAULTS).event_log_size).toBeNull();
    expect(validateSettings({ event_log_size: [300, 300] }, DEFAULTS).event_log_size).toBeNull();
  });

  it('starts with full lines and keeps a saved choice of short ones; anything else is full', () => {
    expect(validateSettings({}, DEFAULTS).event_log_short).toBe(false);
    expect(validateSettings({ event_log_short: true }, DEFAULTS).event_log_short).toBe(true);
    expect(validateSettings({ event_log_short: 'yes' }, DEFAULTS).event_log_short).toBe(false);
  });

  it('keeps a moved position rounded and within bounds; anything else is the top', () => {
    expect(validateSettings({}, DEFAULTS).event_log_top).toBeNull();
    expect(validateSettings({ event_log_top: 212.7 }, DEFAULTS).event_log_top).toBe(213);
    expect(validateSettings({ event_log_top: -5 }, DEFAULTS).event_log_top).toBe(0);
    expect(validateSettings({ event_log_top: 'low' }, DEFAULTS).event_log_top).toBeNull();
  });
});
