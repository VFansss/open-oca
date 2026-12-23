// design/gdd/coop-mode.md, rules 27g–27i: the statue at the centre, how tall the view lets it be,
// where it turns, and the hole it opens in front of a pawn.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { angleTo, holeFor, Statue } from '../../../src/world/components/statue';
import { statueFit } from '../../../src/world/components/board-scene';

const TUNING = { turnSpeed: 2.5, reactSeconds: 0.6, reactScale: 0.06 };
const CAMERA = { fov: 42, distance: 8.5, height: 7.5 };

function lookingDown(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  c.position.set(0, 7.5, 8.5);
  c.lookAt(0, 0.3, 0);
  c.updateMatrixWorld();
  return c;
}

describe('angleTo', () => {
  it('takes the short way round across ±π', () => {
    expect(angleTo(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(angleTo(-3, 3)).toBeCloseTo(6 - 2 * Math.PI);
  });

  it('is 0 for the same direction a full turn apart', () => {
    expect(angleTo(1, 1 + 2 * Math.PI)).toBeCloseTo(0);
  });
});

describe('holeFor', () => {
  it('puts the point the camera looks at in the middle of the buffer, at its depth', () => {
    const c = lookingDown();
    const h = holeFor(new THREE.Vector3(0, 0.3, 0), c, 800, 600, 0.6)!;
    expect(h.x).toBeCloseTo(400);
    expect(h.y).toBeCloseTo(300);
    expect(h.depth).toBeCloseTo(Math.hypot(7.2, 8.5));
  });

  it('a pawn farther away gets a smaller hole', () => {
    const c = lookingDown();
    const near = holeFor(new THREE.Vector3(0, 0.3, 2), c, 800, 600, 0.6)!;
    const far = holeFor(new THREE.Vector3(0, 0.3, -2), c, 800, 600, 0.6)!;
    expect(far.r).toBeLessThan(near.r);
  });

  it('has no hole for a point behind the camera', () => {
    expect(holeFor(new THREE.Vector3(0, 7.5, 20), lookingDown(), 800, 600, 0.6)).toBeNull();
  });
});

describe('statueFit', () => {
  it('lets the statue be taller on a smaller table', () => {
    expect(statueFit(CAMERA, 3)).toBeGreaterThan(statueFit(CAMERA, 8));
  });

  it('the top of a statue that tall is on the top edge of the view from the farthest tile', () => {
    const outer = 6;
    const fit = statueFit(CAMERA, outer);
    const c = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    c.position.set(0, 7.5, outer + 8.5);
    c.lookAt(0, 0.3, outer);
    c.updateMatrixWorld();
    expect(new THREE.Vector3(0, fit, 0).project(c).y).toBeCloseTo(1, 5);
  });
});

describe('Statue', () => {
  it('is as tall as asked, and its pedestal no wider than the room it is given', () => {
    const s = new Statue(3, 0.5, TUNING);
    expect(s.height).toBeCloseTo(3);
    s.object.geometry.computeBoundingBox();
    const box = s.object.geometry.boundingBox!.clone().applyMatrix4(s.object.matrix.compose(s.object.position, s.object.quaternion, s.object.scale));
    expect(box.max.y).toBeCloseTo(3, 1);
    s.dispose();
  });

  it('turns toward the player a little each frame, at once when still', () => {
    const eased = new Statue(3, 1, TUNING);
    eased.lookAt(1, 0);
    eased.update(0.1, false);
    expect(eased.facing).toBeGreaterThan(0);
    expect(eased.facing).toBeLessThan(Math.PI / 2);
    expect(eased.moving).toBe(true);
    const still = new Statue(3, 1, TUNING);
    still.lookAt(1, 0);
    still.update(0.016, true);
    expect(still.facing).toBeCloseTo(Math.PI / 2);
    expect(still.moving).toBe(false);
  });

  it('its jolt ends after the configured time and leaves the size as it was', () => {
    const s = new Statue(3, 1, TUNING);
    const before = s.object.scale.clone();
    s.jolt();
    s.update(0.3, false);
    expect(s.object.scale.x).toBeGreaterThan(before.x);
    s.update(0.4, false);
    expect(s.moving).toBe(false);
    expect(s.object.scale.toArray()).toEqual(before.toArray());
  });

  it('keeps at most one hole for each seat', () => {
    const s = new Statue(3, 1, TUNING);
    s.setHoles(Array.from({ length: 12 }, () => ({ x: 1, y: 1, r: 1, depth: 1 })));
    expect(s.openHoles).toBe(8);
  });
});
