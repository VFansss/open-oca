// The local profile (design/gdd/settings.md): one JSON value under one key, read once at
// start and written whole on every change. Only this module touches the browser's
// storage, and it gets it injected, so the tests run without a page (rule 5, ADR-0003).

import { SHOT_FREQUENCIES, type ShotFrequency } from './camera-shots';
import { PAD_STYLES, type PadChoice, type PadStyle } from './gamepad';
import { SPEEDS, type Speed } from './match-setup';

/** The key the whole object is saved under (rule 1). */
export const SETTINGS_KEY = 'open-oca.settings';
/** The object's version this game knows (rule 1). */
const VERSION = 1;

/** The interface's light: follow the hour, or always light or dark (GDD 32). */
export type UiTheme = 'auto' | 'light' | 'dark';
export const MINIATURE_STYLES = ['classic', 'detailed', 'auto'] as const;
export type MiniatureStyle = typeof MINIATURE_STYLES[number];
/** Reduced motion (GDD 24 rule 3): follow the device's setting, or always on or off. */
export type ReduceMotion = 'auto' | 'on' | 'off';
/** The event log's look (GDD 21 rule 7b): off brings the toasts back. */
export type EventLogLook = 'off' | 'strong' | 'light' | 'faint';
/** The event log's size in CSS pixels, as the player left it; null is the default size. */
export interface EventLogSize { readonly w: number; readonly h: number }

/** The saved settings, version 1 (rule 2). */
export interface Settings {
  readonly version: 1;
  readonly name: string;
  readonly language: string | null;
  /** The general volume: everything goes through it (GDD 23 rule 6). */
  readonly volume: number;
  /** The music's volume, under the general one; 0 is music off. */
  readonly music_volume: number;
  /** The sound effects' volume, under the general one. */
  readonly sfx_volume: number;
  readonly muted: boolean;
  /** The turbo button's state (GDD 30 rule 5); an older `true` reads as 'turbo'. */
  readonly turbo: Speed;
  readonly ui_theme: UiTheme;
  readonly wait_for_me: boolean;
  readonly performance: boolean;
  readonly miniatures: MiniatureStyle;
  /** The frame-rate display in a corner of the screen (GDD 27 rule 12). */
  readonly show_fps: boolean;
  /** How often the camera takes a close look in slow motion (GDD 18 rule 10). */
  readonly camera_shots: ShotFrequency;
  /** The interface's text size, 1 to 1.5 (GDD 24 rule 2). */
  readonly text_scale: number;
  /** Fewer moving things: no transitions, no die tumble, no fades (GDD 24 rule 3). */
  readonly reduce_motion: ReduceMotion;
  /** The players' colours from the palette told apart with colour blindness (GDD 24 rule 4). */
  readonly colorblind: boolean;
  /** A card's reading time multiplied, 1 to 2 (GDD 24 rule 5). */
  readonly reading_scale: number;
  /** Stronger text and borders on the panels (GDD 24 rule 6). */
  readonly high_contrast: boolean;
  /** Whose symbols the gamepad's buttons show: its maker's, or always one's (GDD 24 rule 7e). */
  readonly pad_style: PadChoice;
  /** The event log on a wide screen, and how it looks (GDD 21 rule 7b). */
  readonly event_log: EventLogLook;
  /** The event log's size, dragged by its corner; null until the player resizes it. */
  readonly event_log_size: EventLogSize | null;
  /** The event log's distance from the top in pixels, moved by its handle; null is the top. */
  readonly event_log_top: number | null;
  /** The log's lines in their short form, without the pack's prose (playtest of 2026-12-15). */
  readonly event_log_short: boolean;
  /** The hidden debug mode: network diagnostics on the online screens (GDD 22 rule 5d). */
  readonly debug: boolean;
  /** The last lobby, checked by `restoreSetup` when it is used. */
  readonly lobby: unknown;
}

/** The defaults that come from config.json: the first seat's name and the three volumes. */
export interface SettingsDefaults {
  readonly name: string;
  readonly volume: number;
  readonly musicVolume: number;
  readonly sfxVolume: number;
}

/** The part of `localStorage` the settings use. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const UI_THEMES: readonly UiTheme[] = ['auto', 'light', 'dark'];
const REDUCE_MOTION: readonly ReduceMotion[] = ['auto', 'on', 'off'];
const LOG_LOOKS: readonly EventLogLook[] = ['off', 'strong', 'light', 'faint'];
/** A saved log size is kept within these bounds; the screen clamps it again to what fits. */
const LOG_W = [160, 1600] as const;
const LOG_H = [80, 1600] as const;
const LOG_TOP = [0, 3000] as const;
/** The scales' step: the options offer 1, 1.25, 1.5 for the text, 1, 1.5, 2 for reading. */
const SCALE_STEP = 0.25;
const VOLUME_STEP = 0.05;
const NAME_MAX = 16;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bool = (v: unknown): boolean => v === true;

/** The turbo's state: one of the three speeds; the old switch's `true` is turbo, anything else off. */
function speed(v: unknown): Speed {
  if (v === true) return 'turbo';
  return SPEEDS.includes(v as Speed) ? v as Speed : 'off';
}

/** A volume: clamped to 0–1 and rounded to the 0.05 step; not a number gives the default (Formulas). */
function level(v: unknown, fallback: number): number {
  const x = typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(1, Math.max(0, v)) / VOLUME_STEP) * VOLUME_STEP : fallback;
  return Number(x.toFixed(2));
}

/** A scale: clamped to min–max and rounded to the 0.25 step; not a number gives 1. */
function scale(v: unknown, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 1;
  return Math.round(Math.min(max, Math.max(1, v)) / SCALE_STEP) * SCALE_STEP;
}

/** A saved log size: two finite numbers, rounded and kept within bounds; anything else is null. */
function logSize(v: unknown): EventLogSize | null {
  if (!isObject(v) || typeof v.w !== 'number' || typeof v.h !== 'number' || !Number.isFinite(v.w) || !Number.isFinite(v.h)) return null;
  const clamp = (x: number, [lo, hi]: readonly [number, number]): number => Math.round(Math.min(hi, Math.max(lo, x)));
  return { w: clamp(v.w, LOG_W), h: clamp(v.h, LOG_H) };
}

/** A saved log position: a finite number, rounded and kept within bounds; anything else is null. */
function logTop(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.round(Math.min(LOG_TOP[1], Math.max(LOG_TOP[0], v)));
}

/** Every field from its default. */
export function defaultSettings(d: SettingsDefaults): Settings {
  return validateSettings({}, d);
}

/** Each field checked on its own: a wrong one takes its default, unknown ones are dropped (rule 3, Formulas). */
export function validateSettings(raw: Record<string, unknown>, d: SettingsDefaults): Settings {
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, NAME_MAX) : '';
  return {
    version: VERSION,
    name: name || d.name,
    language: typeof raw.language === 'string' && raw.language !== '' ? raw.language : null,
    volume: level(raw.volume, d.volume),
    music_volume: level(raw.music_volume, d.musicVolume),
    sfx_volume: level(raw.sfx_volume, d.sfxVolume),
    muted: bool(raw.muted),
    turbo: speed(raw.turbo),
    ui_theme: UI_THEMES.includes(raw.ui_theme as UiTheme) ? raw.ui_theme as UiTheme : 'auto',
    wait_for_me: bool(raw.wait_for_me),
    performance: bool(raw.performance),
    show_fps: bool(raw.show_fps),
    miniatures: raw.miniatures === 'detailed' || raw.miniatures === 'classic' ? raw.miniatures : 'auto',
    camera_shots: SHOT_FREQUENCIES.includes(raw.camera_shots as ShotFrequency) ? raw.camera_shots as ShotFrequency : 'rare',
    text_scale: scale(raw.text_scale, 1.5),
    reduce_motion: REDUCE_MOTION.includes(raw.reduce_motion as ReduceMotion) ? raw.reduce_motion as ReduceMotion : 'auto',
    colorblind: bool(raw.colorblind),
    reading_scale: scale(raw.reading_scale, 2),
    high_contrast: bool(raw.high_contrast),
    pad_style: PAD_STYLES.includes(raw.pad_style as PadStyle) ? raw.pad_style as PadStyle : 'auto',
    event_log: LOG_LOOKS.includes(raw.event_log as EventLogLook) ? raw.event_log as EventLogLook : 'strong',
    event_log_size: logSize(raw.event_log_size),
    event_log_top: logTop(raw.event_log_top),
    event_log_short: bool(raw.event_log_short),
    debug: bool(raw.debug),
    lobby: isObject(raw.lobby) ? raw.lobby : null,
  };
}

/**
 * The settings of this visit. Reads the store once; every `set` writes the whole object.
 * A store that is missing or throws leaves the values in memory, with no error (rule 4).
 */
export class SettingsStore {
  #value: Settings;
  #saved = false;

  /** @param store the browser's storage, or null when it cannot be reached. */
  constructor(private readonly store: KeyValueStore | null, private readonly defaults: SettingsDefaults) {
    this.#value = this.#read();
  }

  /** The current settings. */
  get value(): Settings { return this.#value; }

  /** True when the last write reached the store ("Salvato"); false while only in memory. */
  get saved(): boolean { return this.#saved; }

  /** Changes some fields, checks them like a read, and saves the whole object. */
  set(patch: Partial<Omit<Settings, 'version'>>): void {
    this.#value = validateSettings({ ...this.#value, ...patch }, this.defaults);
    try {
      this.store?.setItem(SETTINGS_KEY, JSON.stringify(this.#value));
      this.#saved = this.store !== null;
    } catch {
      this.#saved = false;
    }
  }

  #read(): Settings {
    let raw: unknown = null;
    try {
      const text = this.store?.getItem(SETTINGS_KEY) ?? null;
      raw = text === null ? null : JSON.parse(text);
    } catch {
      raw = null;
    }
    // A newer version is not understood: defaults, and the saved value is not written over until a change.
    if (!isObject(raw) || (typeof raw.version === 'number' && raw.version > VERSION)) return defaultSettings(this.defaults);
    return validateSettings(raw, this.defaults);
  }
}

/** Whether motion is reduced: the setting, or the device's preference when it says 'auto'. */
export function motionReduced(setting: ReduceMotion, devicePrefers: boolean): boolean {
  return setting === 'auto' ? devicePrefers : setting === 'on';
}

/** The browser's storage, or null when reading it throws (blocked storage, sandboxed frame). */
export function browserStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
