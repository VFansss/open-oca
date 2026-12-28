// The sound effects (design/gdd/audio.md, rule 10): one short recording for each moment of the
// game, played through the effects' volume. Which files a moment has, and how loud, is
// data/config_sounds.json's; when a moment comes is main.ts's. No sound ever changes a match.

import type { Rng } from '../game/rng';

/** The moments that have a sound. */
export type SoundMoment = 'start' | 'roll' | 'step' | 'land' | 'card' | 'gain' | 'lose' | 'ask' | 'right' | 'wrong'
  | 'play' | 'hit' | 'rage' | 'fury' | 'button' | 'join' | 'arrive' | 'win' | 'defeat';

/** A moment's files (their names in assets/openoca/sounds/, without `.ogg`) and its volume. */
export interface MomentSound {
  readonly files: readonly string[];
  readonly volume: number;
}

/** What data/config_sounds.json says. */
export interface SoundTuning {
  /** The same moment does not sound again sooner than this. */
  readonly minGapSeconds: number;
  readonly moments: Readonly<Record<SoundMoment, MomentSound>>;
}

/** What the player needs from the page; the tests and the game pass their own. */
export interface SoundDeps {
  readonly tuning: SoundTuning;
  /** A file's bytes, or null when the game has no such file. */
  readonly bytes: (file: string) => Uint8Array | null;
  /** Picks among a moment's files: the device's own, never the match's. */
  readonly rng: Rng;
}

/**
 * Plays the effects. Nothing sounds before `connect` (the browser lets audio start only after a
 * gesture), nor while the audio is suspended: a late sound is worse than none.
 */
export class SoundPlayer {
  private ac: AudioContext | null = null;
  private out: AudioNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly last = new Map<SoundMoment, { file: string; at: number }>();
  private readonly counts: Partial<Record<SoundMoment, number>> = {};

  constructor(private readonly deps: SoundDeps) {}

  /**
   * Opens every file, on the first gesture. A file that cannot be read stays silent.
   * @param out the effects' volume.
   */
  async connect(ac: AudioContext, out: AudioNode): Promise<void> {
    if (this.ac) return;
    this.ac = ac;
    this.out = out;
    const files = new Set(Object.values(this.deps.tuning.moments).flatMap(m => m.files));
    await Promise.all([...files].map(async file => {
      const bytes = this.deps.bytes(file);
      if (!bytes) return;
      try { this.buffers.set(file, await ac.decodeAudioData(bytes.slice().buffer)); } catch { /* it stays silent */ }
    }));
  }

  /** The sound of a moment, now: with several files a random one, never the last one again. */
  play(moment: SoundMoment): void {
    const { ac, out } = this;
    if (!ac || !out || ac.state !== 'running') return;
    const { files, volume } = this.deps.tuning.moments[moment], before = this.last.get(moment), now = ac.currentTime;
    if (before && now - before.at < this.deps.tuning.minGapSeconds) return;
    const ready = files.filter(f => this.buffers.has(f));
    const choice = ready.length > 1 ? ready.filter(f => f !== before?.file) : ready;
    if (choice.length === 0) return;
    const file = choice[Math.floor(this.deps.rng() * choice.length)];
    const source = ac.createBufferSource(), gain = ac.createGain();
    source.buffer = this.buffers.get(file)!;
    gain.gain.value = volume;
    source.connect(gain).connect(out);
    source.start();
    this.last.set(moment, { file, at: now });
    this.counts[moment] = (this.counts[moment] ?? 0) + 1;
  }

  /** The files open and how many times each moment has sounded, for the checks. */
  get heard(): { files: number; moments: Partial<Record<SoundMoment, number>> } {
    return { files: this.buffers.size, moments: { ...this.counts } };
  }
}
