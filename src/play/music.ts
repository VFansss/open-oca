// The soundtrack player (design/gdd/audio.md, rules 3–7): one audio element routed through
// the general volume, following the playlist of the theme on screen. Which track comes next
// is playlist.ts's; this file only plays it, and says when a new track starts (the banner).

import type { Rng } from '../game/rng';
import { nextTrack, startPlaylist, type MusicOrder, type Playlist } from './playlist';

/** What the banner shows of a track (rule 5). */
export interface TrackInfo {
  readonly title: string;
  readonly artist: string;
  readonly album?: string;
}

/** A track ready to play: its credits and a URL the audio element can open. */
export interface PlayableTrack {
  readonly info: TrackInfo;
  readonly url: string;
}

/** What the player needs from the page; the tests and the game pass their own. */
export interface MusicDeps {
  /** The element that plays the tracks, made once. */
  readonly element: HTMLAudioElement;
  /** Reads the random order (rule 4). */
  readonly rng: Rng;
  /** A new track starts: the banner (rule 5). */
  readonly onTrack: (info: TrackInfo) => void;
}

/**
 * Plays a theme's soundtrack. Nothing sounds before `connect` (the browser lets audio start
 * only after a gesture); a theme chosen before then starts when it comes.
 */
export class MusicPlayer {
  private tracks: readonly PlayableTrack[] = [];
  private list: Playlist | null = null;
  private key = '';
  private gain: GainNode | null = null;
  private volume = 0;
  /** True while the current track has not been heard yet: its banner waits for it to start. */
  private fresh = false;

  constructor(private readonly deps: MusicDeps) {
    deps.element.addEventListener('ended', () => this.ended());
  }

  /**
   * The soundtrack of the theme on screen (rule 3). The same key changes nothing; another
   * key starts its playlist from its first track (or a random one), with the banner.
   * @param key what names the theme: the pack and the theme id.
   */
  setTheme(key: string, tracks: readonly PlayableTrack[], order: MusicOrder): void {
    if (key === this.key) return;
    this.key = key;
    this.tracks = tracks;
    this.list = tracks.length > 0 ? startPlaylist(tracks.length, order, this.deps.rng) : null;
    this.load(true);
  }

  /** Routes the music through `out` (the general volume) and starts it: called on the first gesture. */
  connect(ac: AudioContext, out: AudioNode): void {
    if (this.gain) return;
    this.gain = ac.createGain();
    this.gain.gain.value = this.volume;
    ac.createMediaElementSource(this.deps.element).connect(this.gain).connect(out);
    this.sync();
  }

  /**
   * A new gesture: a track the browser refused to start (no gesture it accepted yet) is tried
   * again. Some browsers refuse the first one (BUG-007); without this the music never came.
   */
  resume(): void { this.sync(); }

  /** The music's volume, 0–1 (rule 6); 0 is music off: the track pauses where it is. */
  setVolume(v: number): void {
    this.volume = v;
    if (this.gain) this.gain.gain.value = v;
    this.sync();
  }

  /** The track ended (the element's `ended`, or a check): the next one, or the same again (rule 3). */
  ended(): void {
    if (!this.list) return;
    const next = nextTrack(this.list, this.deps.rng);
    this.list = next.list;
    if (next.banner) this.load(true);
    else { this.deps.element.currentTime = 0; this.sync(); }
  }

  /** The track playing, for the checks: its index in the theme and its title; null without music. */
  get now(): { index: number; title: string; playing: boolean } | null {
    if (!this.list) return null;
    return { index: this.list.track, title: this.tracks[this.list.track].info.title, playing: this.audible };
  }

  private get audible(): boolean { return this.gain !== null && this.volume > 0 && this.list !== null; }

  /** Puts the playlist's track in the element; `banner` when it is a new one. */
  private load(banner: boolean): void {
    const el = this.deps.element;
    if (!this.list) { el.pause(); el.removeAttribute('src'); return; }
    // A lone track loops in the element itself: no gap, no `ended`, no banner (rule 3).
    el.loop = this.tracks.length === 1;
    el.src = this.tracks[this.list.track].url;
    this.fresh = banner;
    this.sync();
  }

  /** Plays when it can be heard, pauses when not; a fresh track shows its banner as it starts. */
  private sync(): void {
    const el = this.deps.element;
    if (!this.audible) { el.pause(); return; }
    if (el.paused) el.play().catch(() => { /* the browser refused: it starts on the next gesture */ });
    if (this.fresh) {
      this.fresh = false;
      this.deps.onTrack(this.tracks[this.list!.track].info);
    }
  }
}
