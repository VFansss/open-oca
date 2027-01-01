// design/gdd/rendering.md (GDD 17) AC-06: the landscape around the table comes from the
// match seed alone, so the same seed puts the trees and the rocks in the same places.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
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

/** The corners on the ground of every group called `name`, one box each. */
function footprints(root: THREE.Object3D, name: string): THREE.Vector2[][] {
  root.updateMatrixWorld(true);
  return root.children.filter(o => o.name === name).map(o => {
    const inverse = o.matrixWorld.clone().invert(), box = new THREE.Box3();
    o.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return;
      m.geometry.computeBoundingBox();
      box.union((m.geometry as THREE.BufferGeometry).boundingBox!.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld)));
    });
    return [[box.min.x, box.min.z], [box.max.x, box.min.z], [box.max.x, box.max.z], [box.min.x, box.max.z]]
      .map(([x, z]) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(o.matrixWorld); return new THREE.Vector2(v.x, v.z); });
  });
}

/** True when two rectangles overlap: no side of either one separates them. */
function overlap(a: THREE.Vector2[], b: THREE.Vector2[]): boolean {
  return [a, b].every(q => [0, 1].every(i => {
    const axis = q[i + 1].clone().sub(q[i]);
    const [pa, pb] = [a, b].map(r => r.map(p => p.dot(axis)));
    return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
  }));
}

describe('downtown (GDD 32 rule 10)', () => {
  it.each([4, 6, 10])('on a table of radius %i no car runs into another car or a tower', radius => {
    for (let seed = 1; seed <= 20; seed++) {
      const d = makeDecor('downtown', radius, makeRng(seed), MEADOW_COLORS);
      const cars = footprints(d.solid, 'car'), towers = footprints(d.solid, 'tower');
      expect(cars.length).toBeGreaterThan(14);
      expect(towers).toHaveLength(64);
      cars.forEach((c, i) => {
        expect(cars.slice(i + 1).some(o => overlap(c, o)), `seed ${seed}, car ${i} and a car`).toBe(false);
        expect(towers.some(o => overlap(c, o)), `seed ${seed}, car ${i} and a tower`).toBe(false);
      });
    }
  });
});

describe('the marina (GDD 32 rule 10)', () => {
  it.each([4, 6, 10])('on a table of radius %i no boat runs into another boat, a pier, a buoy or the lighthouse', radius => {
    for (let seed = 1; seed <= 20; seed++) {
      const d = makeDecor('marina', radius, makeRng(seed), MEADOW_COLORS);
      const [moored, anchored, piers, buoys, rock] = ['moored', 'anchored', 'pier', 'buoy', 'rock'].map(n => footprints(d.solid, n));
      expect([anchored.length, piers.length, buoys.length, rock.length]).toEqual([6, 6, 12, 1]);
      expect(moored.length).toBeGreaterThan(10);
      const still = [...piers, ...buoys, ...rock], boats = [...anchored, ...moored];
      boats.forEach((b, i) => {
        const who = `seed ${seed}, ${i < anchored.length ? 'anchored' : 'moored'} boat ${i}`;
        expect(boats.slice(i + 1).some(o => overlap(b, o)), `${who} and a boat`).toBe(false);
        expect(still.some(o => overlap(b, o)), `${who} and a pier, a buoy or the lighthouse`).toBe(false);
      });
    }
  });
});
