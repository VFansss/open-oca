// The rage over the pawns (design/gdd/card-mode.md, GDD 36 rule 7): smoke while it builds up, flames
// at the top, nothing for a calm table.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RageFx, type RagePawn } from '../../../src/world/components/rage-fx';

const pawn = (share: number): RagePawn => ({ at: new THREE.Vector3(1, 0, 2), color: '#cc3344', share });
const counts = (fx: RageFx): number[] => fx.object.children.map(c => (c as THREE.InstancedMesh).count);

describe('RageFx', () => {
  it('draws nothing, and asks for no frames, while everybody is calm', () => {
    const fx = new RageFx();
    fx.update(0.016, [pawn(0), pawn(0)], false);
    expect(fx.busy).toBe(false);
    expect(counts(fx)).toEqual([0, 0]);
  });

  it('smokes more as the rage builds up, and burns only at the top', () => {
    const fx = new RageFx();
    fx.update(0.016, [pawn(1 / 3)], false);
    const [none, little] = counts(fx);
    fx.update(0.016, [pawn(2 / 3)], false);
    const [still, more] = counts(fx);
    expect([none, still]).toEqual([0, 0]);
    expect(little).toBeGreaterThan(0);
    expect(more).toBeGreaterThan(little);
    fx.update(0.016, [pawn(1)], false);
    expect(counts(fx)[0]).toBeGreaterThan(0);
    expect(counts(fx)[1]).toBe(0);
  });

  it('with reduced motion the flames stand still', () => {
    const fx = new RageFx();
    const shape = (): number[] => { fx.update(0.5, [pawn(1)], true); return [...(fx.object.children[0] as THREE.InstancedMesh).instanceMatrix.array.slice(0, 32)]; };
    expect(shape()).toEqual(shape());
    expect(fx.busy).toBe(true);
  });
});
