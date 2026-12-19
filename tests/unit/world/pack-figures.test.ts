// design/gdd/players.md, rule 7 and the scale formula (AC-08, AC-09): which seat takes which
// pack figure, and how a figure is brought onto its base.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makePawn } from '../../../src/world/components/figures';
import { BASE_TOP, buildFigure, figureIndexForSeat, fitFigure, FIGURE_HEIGHT, isPackFigure } from '../../../src/world/components/pack-figures';
import { stickFigureGlb } from '../../shared/stick-figure';

const boxOf = (o: THREE.Object3D): THREE.Box3 => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };

describe('which figure a seat takes (GDD 13 rule 7)', () => {
  it('AC-08: with 2 figures and 4 seats, seats 0 and 1 take the figures and 2 and 3 their archetype', () => {
    expect([0, 1, 2, 3].map(seat => figureIndexForSeat(seat, 2))).toEqual([0, 1, null, null]);
  });

  it('a pack with no figures leaves every seat its archetype', () => {
    expect([0, 1, 5].map(seat => figureIndexForSeat(seat, 0))).toEqual([null, null, null]);
  });

  it('AC-08: every pawn stands on a base of its seat colour, with a figure or an archetype on it', () => {
    const figure = new THREE.Group();
    const withFigure = makePawn(0, '#d94f4f', '#6c2727', figure);
    const archetype = makePawn(2, '#4f7fd9', '#27406c');
    for (const [pawn, color] of [[withFigure, '#d94f4f'], [archetype, '#4f7fd9']] as const) {
      const base = pawn.getObjectByName('base')!;
      const colours = base.children.map(c => `#${((c as THREE.Mesh).material as THREE.MeshLambertMaterial).color.getHexString()}`);
      expect(colours).toContain(color);
      expect(pawn.getObjectByName('figure')).toBeDefined();
    }
    expect(withFigure.getObjectByName('figure')).toBe(figure);
  });

  it('the base is wider than the old one and its coloured top is at the height a figure stands on', () => {
    const base = makePawn(0, '#d94f4f', '#6c2727').getObjectByName('base')!;
    const box = boxOf(base);
    expect(box.max.x).toBeGreaterThanOrEqual(0.33);
    expect(box.max.y).toBeCloseTo(BASE_TOP, 5);
  });
});

describe('fitting a figure on the base (GDD 13, scale formula)', () => {
  it('scales by H / h and moves the box onto the base', () => {
    const box = new THREE.Box3(new THREE.Vector3(1, 2, -3), new THREE.Vector3(2, 3.8, -2));
    const fit = fitFigure(box)!;
    expect(fit.scale).toBeCloseTo(FIGURE_HEIGHT / 1.8, 9);
    const moved = box.clone().applyMatrix4(new THREE.Matrix4().makeScale(fit.scale, fit.scale, fit.scale)).translate(fit.position);
    expect(moved.min.y).toBeCloseTo(BASE_TOP, 9);
    expect(moved.max.y).toBeCloseTo(BASE_TOP + FIGURE_HEIGHT, 9);
    expect((moved.min.x + moved.max.x) / 2).toBeCloseTo(0, 9);
    expect((moved.min.z + moved.max.z) / 2).toBeCloseTo(0, 9);
  });

  it('gives null for a model with no height', () => {
    expect(fitFigure(new THREE.Box3(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 1, 1)))).toBeNull();
    expect(fitFigure(new THREE.Box3())).toBeNull();
  });

  it.each([1.8, 0.05])('AC-09: a stick figure %f tall, away from the origin, stands 0.82 tall on the base, centred', async height => {
    const g = await buildFigure(stickFigureGlb({ height, offset: [3, -2, 5] }));
    const box = boxOf(g);
    expect(box.min.y).toBeCloseTo(BASE_TOP, 5);
    expect(box.max.y - box.min.y).toBeCloseTo(FIGURE_HEIGHT, 5);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(0, 5);
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(0, 5);
  });

  it('marks every part of a built figure so a table being freed leaves it to the pack', async () => {
    const g = await buildFigure(stickFigureGlb());
    const meshes: THREE.Object3D[] = [];
    g.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.every(isPackFigure)).toBe(true);
    expect(isPackFigure(g.clone().children[0])).toBe(true);
  });

  it('refuses bytes that are not a model', async () => {
    await expect(buildFigure(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow();
  });
});
