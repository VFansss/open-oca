// design/gdd/audio.md, rule 10 and AC-09, AC-10: the sound effects, with a stand-in audio
// context (no page, no sound), and the files the game ships.
import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import { makeRng } from '../../../src/game/rng';
import { soundBytes, soundNames } from '../../../src/play/bundled-sounds';
import { SoundPlayer, type MomentSound, type SoundMoment, type SoundTuning } from '../../../src/play/sounds';

/** An audio context that records which file starts, and how loud; its clock is moved by hand. */
function fakeContext() {
  const started: { file: string; volume: number }[] = [];
  const ac = {
    state: 'running', currentTime: 1,
    decodeAudioData: (b: ArrayBuffer) => {
      const file = new TextDecoder().decode(b);
      return file === 'broken' ? Promise.reject(new Error('EncodingError')) : Promise.resolve({ file });
    },
    createGain: () => ({ gain: { value: -1 }, connect: (n: unknown) => n }),
    createBufferSource: () => {
      let gain = { gain: { value: -1 } };
      const s = { buffer: null as { file: string } | null, connect(n: typeof gain) { gain = n; return n; }, start() { started.push({ file: s.buffer!.file, volume: gain.gain.value }); } };
      return s;
    },
  };
  return { ac, started };
}
const SILENT: MomentSound = { files: [], volume: 1 };
/** A tuning where only the named moments have a sound. */
function tuning(moments: Partial<Record<SoundMoment, MomentSound>>, minGapSeconds = 0.1): SoundTuning {
  const all = Object.fromEntries(Object.keys(config.sounds.moments).map(m => [m, SILENT])) as Record<SoundMoment, MomentSound>;
  return { minGapSeconds, moments: { ...all, ...moments } };
}
async function setup(t: SoundTuning) {
  const { ac, started } = fakeContext();
  const player = new SoundPlayer({ tuning: t, bytes: f => (f === 'absent' ? null : new TextEncoder().encode(f)), rng: makeRng(5) });
  const connect = () => player.connect(ac as unknown as AudioContext, {} as AudioNode);
  return { ac, started, player, connect };
}

describe('the sound effects (GDD 23 rule 10)', () => {
  it('nothing sounds before the first gesture, nor while the audio is suspended', async () => {
    const { ac, started, player, connect } = await setup(tuning({ roll: { files: ['a'], volume: 1 } }));
    player.play('roll');
    await connect();
    ac.state = 'suspended';
    player.play('roll');
    expect(started).toEqual([]);
    ac.state = 'running';
    player.play('roll');
    expect(started).toEqual([{ file: 'a', volume: 1 }]);
  });

  it('plays a moment at its own volume; an empty moment is silent', async () => {
    const { started, player, connect } = await setup(tuning({ hit: { files: ['h'], volume: 0.4 } }));
    await connect();
    player.play('hit');
    player.play('button');
    expect(started).toEqual([{ file: 'h', volume: 0.4 }]);
    expect(player.heard).toEqual({ files: 1, moments: { hit: 1 } });
  });

  it('with several files uses them all, never the same twice in a row', async () => {
    const { ac, started, player, connect } = await setup(tuning({ step: { files: ['a', 'b', 'c'], volume: 1 } }));
    await connect();
    for (let i = 0; i < 40; i++) { ac.currentTime += 1; player.play('step'); }
    const files = started.map(s => s.file);
    expect(new Set(files)).toEqual(new Set(['a', 'b', 'c']));
    expect(files.some((f, i) => i > 0 && f === files[i - 1])).toBe(false);
  });

  it('the same moment does not sound again within the gap; another one does', async () => {
    const { ac, started, player, connect } = await setup(tuning({ gain: { files: ['g'], volume: 1 }, lose: { files: ['l'], volume: 1 } }, 0.1));
    await connect();
    player.play('gain'); player.play('gain'); player.play('lose');
    ac.currentTime += 0.11;
    player.play('gain');
    expect(started.map(s => s.file)).toEqual(['g', 'l', 'g']);
  });

  it('a file that is missing or cannot be read is skipped: the others play', async () => {
    const { ac, started, player, connect } = await setup(tuning({ roll: { files: ['broken', 'absent', 'ok'], volume: 1 }, win: { files: ['broken'], volume: 1 } }));
    await connect();
    for (let i = 0; i < 5; i++) { ac.currentTime += 1; player.play('roll'); player.play('win'); }
    expect(started.map(s => s.file)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
  });

  it('every file the config names ships, is an MP3, and none is left over', () => {
    const named = Object.values(config.sounds.moments).flatMap(m => m.files);
    expect([...new Set(named)].sort()).toEqual(soundNames());
    for (const f of named) {
      const b = soundBytes(f)!;
      const isMp3 = (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
      expect(isMp3, f).toBe(true);
    }
  });
});
