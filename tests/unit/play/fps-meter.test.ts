import { describe, expect, it } from 'vitest';
import { FpsMeter } from '../../../src/play/fps-meter';

const WINDOW = 0.5;
const tick = (m: FpsMeter, n: number, dt: number, drew = true) => {
  let r = null;
  for (let i = 0; i < n; i++) r = m.add(dt, drew) ?? r;
  return r;
};

describe('FpsMeter (GDD 27 rule 12)', () => {
  it('reads 60 fps and a 17 ms worst frame from steady 60 Hz frames', () => {
    const m = new FpsMeter(WINDOW);
    expect(tick(m, 30, 1 / 60)).toEqual({ fps: 60, worstMs: 17, idle: false });
  });

  it('gives nothing until the window closes', () => {
    const m = new FpsMeter(WINDOW);
    expect(tick(m, 10, 1 / 60)).toBeNull();
    expect(m.reading).toBeNull();
  });

  it('shows one long frame as the worst, while the average stays high', () => {
    const m = new FpsMeter(WINDOW);
    tick(m, 10, 1 / 60);
    m.add(0.1, true);
    const r = tick(m, 18, 1 / 60)!;
    expect(r.worstMs).toBe(100);
    expect(r.fps).toBe(50); // 25 frames in half a second
  });

  it('marks a window where the idle cap skipped draws, and counts the gap between draws', () => {
    const m = new FpsMeter(WINDOW);
    let r = null;
    for (let i = 0; i < 30; i++) r = m.add(1 / 60, i % 2 === 0) ?? r;
    expect(r).toEqual({ fps: 30, worstMs: 33, idle: true });
  });

  it('starts every window afresh: after an idle window, steady frames read 60 and not idle', () => {
    const m = new FpsMeter(WINDOW);
    for (let i = 0; i < 30; i++) m.add(1 / 60, i % 2 === 1);
    expect(tick(m, 30, 1 / 60)).toEqual({ fps: 60, worstMs: 17, idle: false });
  });

  it('counts a stall that spans two windows in the window where it ends', () => {
    const m = new FpsMeter(WINDOW);
    tick(m, 30, 1 / 60, false);
    expect(tick(m, 30, 1 / 60)!.worstMs).toBe(517);
  });
});
