// design/gdd/audio.md, rules 3, 5, 6 and AC-03..AC-06: the soundtrack player, with a stand-in
// audio element and audio context (no page, no sound).
import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../src/game/rng';
import { MusicPlayer, type PlayableTrack, type TrackInfo } from '../../../src/play/music';

/** An audio element that only records what the player asks of it. */
class FakeAudio extends EventTarget {
  src = ''; loop = false; currentTime = 12; paused = true; plays = 0;
  play(): Promise<void> { this.paused = false; this.plays++; return Promise.resolve(); }
  pause(): void { this.paused = true; }
  removeAttribute(name: string): void { if (name === 'src') this.src = ''; }
}
const node = () => ({ gain: { value: -1 }, connect(next: unknown) { return next; } });
const fakeContext = () => ({ createGain: node, createMediaElementSource: node }) as unknown as AudioContext;

const track = (title: string): PlayableTrack => ({ info: { title, artist: 'A', album: 'B' }, url: `blob:${title}` });
function setup(volume = 0.6) {
  const el = new FakeAudio(), banners: TrackInfo[] = [];
  const player = new MusicPlayer({ element: el as unknown as HTMLAudioElement, rng: makeRng(3), onTrack: t => banners.push(t) });
  player.setVolume(volume);
  return { el, banners, player, connect: () => player.connect(fakeContext(), {} as AudioNode) };
}

describe('the soundtrack player (GDD 23)', () => {
  it('a play the browser refused is tried again on the next gesture (BUG-007)', async () => {
    // Arrange: the first play is refused, as a browser does without a gesture it accepts.
    const { el, player, connect } = setup();
    let refuse = true;
    el.play = function (this: FakeAudio) { this.plays++; if (refuse) return Promise.reject(new Error('NotAllowedError')); this.paused = false; return Promise.resolve(); };
    player.setTheme('k', [track('Town')], 'sequence');
    connect();
    await Promise.resolve();
    expect(el.paused).toBe(true);
    // Act: the next gesture.
    refuse = false;
    player.resume();
    // Assert
    expect([el.paused, el.plays]).toEqual([false, 2]);
  });

  it('waits for the first gesture: the theme chosen before plays then, with its banner once', () => {
    const { el, banners, player, connect } = setup();
    player.setTheme('openoca/diorama', [track('Town')], 'sequence');
    expect([el.paused, banners]).toEqual([true, []]);
    connect();
    expect([el.paused, el.src, banners.map(b => b.title)]).toEqual([false, 'blob:Town', ['Town']]);
  });

  it('a lone track loops in the element: its end starts it again with no banner (rule 3)', () => {
    const { el, banners, player, connect } = setup();
    player.setTheme('k', [track('Town')], 'sequence');
    connect();
    expect(el.loop).toBe(true);
    player.ended();
    expect([el.currentTime, el.src, banners.length]).toEqual([0, 'blob:Town', 1]);
  });

  it('with two tracks the end of one plays the next with its banner, and the element\'s own ended does the same', () => {
    const { el, banners, player, connect } = setup();
    player.setTheme('k', [track('Uno'), track('Due')], 'sequence');
    connect();
    expect(el.loop).toBe(false);
    player.ended();
    el.dispatchEvent(new Event('ended'));
    expect([el.src, banners.map(b => b.title)]).toEqual(['blob:Uno', ['Uno', 'Due', 'Uno']]);
  });

  it('the same theme again changes nothing; another theme starts its own track with the banner', () => {
    const { el, banners, player, connect } = setup();
    player.setTheme('a', [track('Town')], 'sequence');
    connect();
    player.setTheme('a', [track('Town')], 'sequence');
    player.setTheme('b', [track('Rush')], 'sequence');
    expect([el.src, banners.map(b => b.title)]).toEqual(['blob:Rush', ['Town', 'Rush']]);
  });

  it('music at 0 is off: the track pauses, no banner shows, and it comes back where it was (rule 6)', () => {
    const { el, banners, player, connect } = setup(0);
    player.setTheme('a', [track('Town')], 'sequence');
    connect();
    expect([el.paused, banners.length, player.now?.playing]).toEqual([true, 0, false]);
    player.setVolume(0.4);
    expect([el.paused, banners.length, player.now?.playing]).toEqual([false, 1, true]);
    player.setVolume(0);
    player.setVolume(0.4);
    expect([el.plays, banners.length]).toEqual([2, 1]);
  });

  it('a theme with no soundtrack stops the music', () => {
    const { el, player, connect } = setup();
    player.setTheme('a', [track('Town')], 'sequence');
    connect();
    player.setTheme('b', [], 'sequence');
    expect([el.paused, el.src, player.now]).toEqual([true, '', null]);
  });
});
