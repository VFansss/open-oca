// design/gdd/rendering.md (GDD 17) AC-06: the landscape around the table comes from the
// match seed alone, so the same seed puts the trees and the rocks in the same places.
import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { makeDecor, MEADOW_COLORS, type DecorKind } from '../../../src/world/components/decor';
import { makeRng } from '../../../src/game/rng';

/** Every mesh of a landscape, as its position rounded to a millimetre. */
function spots(kind: DecorKind, seed: number): string[] {
  const d = makeDecor(kind, 10, makeRng(seed), MEADOW_COLORS);
  const out: string[] = [];
  const take = (o: THREE.Object3D): void => o.traverse(m => { out.push([m.position.x, m.position.y, m.position.z].map(v => v.toFixed(3)).join(',')); });
  take(d.solid); take(d.glow); d.sky.forEach(take);
  return out;
}

describe('the landscape (GDD 17 AC-06)', () => {
  it.each<DecorKind>(['meadow', 'city', 'deadwood', 'sakura', 'asteroids', 'christmas', 'marina', 'downtown', 'mountains'])('%s: the same seed puts every part in the same place; another seed moves them', kind => {
    const first = spots(kind, 7);
    expect(first.length).toBeGreaterThan(5);
    expect(spots(kind, 7)).toEqual(first);
    expect(spots(kind, 8)).not.toEqual(first);
  });
});
