import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import { layoutRadius, spiralLayout } from '../../../src/world/components/layout';

const T = config.layout;

describe('spiralLayout', () => {
  it('places one spot per tile, start outside and finish at the centre', () => {
    const spots = spiralLayout(64, T);
    expect(spots).toHaveLength(64);
    const r = spots.map(s => Math.hypot(s.x, s.z));
    expect(r[0]).toBeCloseTo(layoutRadius(spots), 6);
    expect(r[63]).toBeCloseTo(T.innerRadius, 6);
  });

  it('keeps neighbouring tiles about one spacing apart', () => {
    const spots = spiralLayout(64, T);
    for (let i = 1; i < spots.length; i++) {
      const d = Math.hypot(spots[i].x - spots[i - 1].x, spots[i].z - spots[i - 1].z);
      expect(d).toBeGreaterThan(T.spacing * 0.85);
      expect(d).toBeLessThan(T.spacing * 1.15);
    }
  });

  it('never overlaps two tiles', () => {
    const spots = spiralLayout(64, T);
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        expect(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z)).toBeGreaterThan(T.spacing * 0.8);
      }
    }
  });
});
