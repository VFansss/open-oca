// What this browser remembers of the ghost challenges (GDD 33 rules 8, 12; ADR-0015 decisions 8
// and 12): the GUID that stands for the player, the challenges launched and played, a result the
// server has not taken yet, and the verdicts on the packs' Rulesets. One JSON value under one key.
// Two tabs may write it: every change reads it again first.

import type { GhostNew } from './ghost-client';
import type { KeyValueStore } from './settings';

/** The key the whole value is saved under. */
export const GHOSTS_KEY = 'open-oca.ghosts';
const VERSION = 1;
/** Verdicts kept: a few packs in a few versions. */
const FITS_MAX = 20;
/** Challenges kept: more than anybody plays before the oldest expire. */
const ENTRIES_MAX = 200;

/** A result on its way: a new challenge, or the end of an attempt. */
export type Unsent = { readonly new: GhostNew } | { readonly finish: { readonly moves: string; readonly ms: readonly number[] } };

/** A challenge of "Your challenges". */
export interface GhostEntry {
  /** The code, or `new-<time>` for a challenge the server has not taken yet. */
  readonly id: string;
  readonly code: string | null;
  /** True for one launched here. */
  readonly launched: boolean;
  /** The setup code: pack, Ruleset, theme. */
  readonly setup: string;
  readonly questions: number;
  /** When the server deletes it (GDD 33 rule 13); from then on it is not here either. */
  readonly expires: number;
  /** Started and never ended ("Not finished"), ended but not sent, ended and sent, or ended with no leaderboard to go in. */
  readonly state: 'started' | 'unsent' | 'done' | 'lost';
  readonly score: number;
  /** The whole answering time, in milliseconds. */
  readonly ms: number;
  /** The place and how many finished, as last read; null before. */
  readonly place: number | null;
  readonly players: number | null;
  readonly unsent?: Unsent;
}

interface Saved { readonly guid: string; readonly entries: readonly GhostEntry[]; readonly fits: Readonly<Record<string, unknown>> }

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const STATES: readonly GhostEntry['state'][] = ['started', 'unsent', 'done', 'lost'];
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** A random version 4 UUID from 16 random bytes: `crypto.randomUUID` is missing on a page served over plain http. */
export function newGuid(random: (n: number) => Uint8Array): string {
  const b = Uint8Array.from(random(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}

/** The browser's memory of the challenges; with a store that is missing or throws, this visit's only. */
export class GhostStore {
  private memory: Saved;

  constructor(private readonly store: KeyValueStore | null, private readonly now: () => number, private readonly random: (n: number) => Uint8Array) {
    this.memory = { guid: newGuid(random), entries: [], fits: {} };
  }

  /** The player on this browser: random, made once, sent only to the room server (ADR-0015 decision 8). */
  get guid(): string {
    const s = this.read();
    if (this.fresh) this.write(s); // the first time: kept from now on
    return s.guid;
  }

  /** The challenges not expired, newest first. */
  get entries(): readonly GhostEntry[] { return this.read().entries; }

  entry(id: string): GhostEntry | undefined { return this.entries.find(e => e.id === id); }

  /** Adds a challenge, on top, or replaces the one with its id. */
  put(e: GhostEntry): void { this.replace(e.id, e); }

  /** Puts `e` in the place of the challenge `id`: a new one gets its code from the server. */
  replace(id: string, e: GhostEntry): void {
    const s = this.read(), had = s.entries.some(x => x.id === id);
    const entries = had ? s.entries.map(x => (x.id === id ? e : x)) : [e, ...s.entries.filter(x => x.id !== e.id)];
    this.write({ ...s, entries: entries.slice(0, ENTRIES_MAX) });
  }

  /** The saved verdict on a Ruleset (`GhostFit`'s key), or undefined. */
  fit(key: string): unknown { return this.read().fits[key]; }

  setFit(key: string, verdict: unknown): void {
    const s = this.read(), { [key]: _old, ...rest } = s.fits;
    this.write({ ...s, fits: Object.fromEntries([...Object.entries(rest), [key, verdict]].slice(-FITS_MAX)) });
  }

  // ── Internals ────────────────────────────────────────────────────────────────────

  /** True until this browser has a GUID saved. */
  private fresh = true;

  private read(): Saved {
    let raw: unknown = null;
    try { raw = JSON.parse(this.store?.getItem(GHOSTS_KEY) ?? 'null'); } catch { raw = null; }
    if (isObject(raw) && raw.version === VERSION && typeof raw.guid === 'string' && GUID.test(raw.guid)) {
      this.fresh = false;
      this.memory = { guid: raw.guid, entries: (Array.isArray(raw.entries) ? raw.entries as unknown[] : []).flatMap(entryOf), fits: isObject(raw.fits) ? raw.fits : {} };
    }
    const now = this.now();
    return { ...this.memory, entries: this.memory.entries.filter(e => e.expires > now) };
  }

  private write(s: Saved): void {
    this.memory = s;
    try { this.store?.setItem(GHOSTS_KEY, JSON.stringify({ version: VERSION, ...s })); this.fresh = false; } catch { /* full or blocked: this visit only */ }
  }
}

/** A saved challenge checked field by field; one that is not is dropped. What waits to be sent is checked by the server. */
function entryOf(v: unknown): GhostEntry[] {
  if (!isObject(v) || typeof v.id !== 'string' || (v.code !== null && typeof v.code !== 'string') || typeof v.setup !== 'string') return [];
  if (!count(v.questions) || !count(v.expires) || !count(v.score) || !count(v.ms) || !STATES.includes(v.state as GhostEntry['state'])) return [];
  const unsent = isObject(v.unsent) && (isObject(v.unsent.new) || isObject(v.unsent.finish)) ? v.unsent as unknown as Unsent : undefined;
  if (v.state === 'unsent' && !unsent) return [];
  return [{
    id: v.id, code: v.code, launched: v.launched === true, setup: v.setup, questions: v.questions, expires: v.expires, state: v.state as GhostEntry['state'],
    score: v.score, ms: v.ms, place: count(v.place) ? v.place : null, players: count(v.players) ? v.players : null, ...(unsent ? { unsent } : {}),
  }];
}
