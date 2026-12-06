// design/gdd/performance.md, rules 8 and 10: the idle frame cap and the performance-mode hint.
import { describe, expect, it } from 'vitest';
import { FrameWatch, drawDue } from '../../../src/play/frame-watch';

const TUNING = { windowSeconds: 10, p95Ms: 20 };

describe('FrameWatch (the performance-mode hint, rule 10)', () => {
  it('30 ms frames for 10 s ask for the hint once, never again in the visit', () => {
    const w = new FrameWatch(TUNING);
    const asks = Array.from({ length: 400 }, () => w.add(0.03)).filter(Boolean);
    expect(asks).toHaveLength(1);
  });

  it('16 ms frames never ask; neither do a few slow ones among them', () => {
    const w = new FrameWatch(TUNING);
    const frames = Array.from({ length: 700 }, (_, i) => (i % 50 === 0 ? 0.05 : 0.016));
    expect(frames.some(dt => w.add(dt))).toBe(false);
  });

  it('nothing is decided before the window is full', () => {
    const w = new FrameWatch(TUNING);
    expect(Array.from({ length: 300 }, () => w.add(0.03)).some(Boolean)).toBe(false); // 9 s
  });

  it('a new match measures again, but a hint already shown stays shown', () => {
    const w = new FrameWatch(TUNING);
    for (let i = 0; i < 400; i++) w.add(0.03);
    w.restart();
    expect(Array.from({ length: 400 }, () => w.add(0.03)).some(Boolean)).toBe(false);
  });
});

describe('drawDue (rule 8: at most 30 draws a second while idle)', () => {
  it('moving draws every frame; idle draws only once 1/30 s has passed', () => {
    expect(drawDue(false, 0.001, 30)).toBe(true);
    expect(drawDue(true, 0.017, 30)).toBe(false);
    expect(drawDue(true, 0.034, 30)).toBe(true);
  });
});
