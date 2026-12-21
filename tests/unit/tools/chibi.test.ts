// design/gdd/asset-pipeline.md, rule 13 (AC-11, AC-12): npm run chibi gives one figure a bigger
// head, keeps its body and texture coordinates, and the game still fits it on its base.
import { NodeIO } from '@gltf-transform/core';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BASE_TOP, buildFigure, FIGURE_HEIGHT } from '../../../src/world/components/pack-figures';
import { chibi, chibiPoint, checkChibiOptions, CHIBI_DEFAULTS } from '../../../tools/chibi/chibi';
import { stickFigureGlb } from '../../shared/stick-figure';

/** The positions and texture coordinates of every vertex of a GLB, in order. */
async function vertices(glb: Uint8Array): Promise<{ pos: number[][]; uv: number[][] }> {
  const doc = await new NodeIO().readBinary(glb);
  const pos: number[][] = [], uv: number[][] = [];
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const p = prim.getAttribute('POSITION')!, t = prim.getAttribute('TEXCOORD_0');
    for (let i = 0; i < p.getCount(); i++) { pos.push(p.getElement(i, [])); if (t) uv.push(t.getElement(i, [])); }
  }
  return { pos, uv };
}

describe('chibiPoint', () => {
  const pivot = [0, 1.44, 0] as const;
  it('scales a point above the neck around the base of the head', () => {
    const [x, y, z] = chibiPoint([0.1, 1.64, 0], pivot, 1.5, 0.09);
    expect([x, y, z].map(n => Number(n.toFixed(9)))).toEqual([0.15, 1.74, 0]);
  });
  it('leaves a point under the band where it is, and only widens one in the band', () => {
    expect(chibiPoint([0.2, 1.0, 0.1], pivot, 1.5, 0.09)).toEqual([0.2, 1.0, 0.1]);
    const [x, y] = chibiPoint([0.2, 1.40, 0], pivot, 1.5, 0.09);
    expect(y).toBe(1.40);
    expect(x).toBeGreaterThan(0.2);
    expect(x).toBeLessThan(0.3);
  });
  it('is continuous at the neck', () => {
    const below = chibiPoint([0.2, 1.44 - 1e-9, 0], pivot, 1.5, 0.09), at = chibiPoint([0.2, 1.44, 0], pivot, 1.5, 0.09);
    expect(below[0]).toBeCloseTo(at[0], 6);
    expect(below[1]).toBeCloseTo(at[1], 6);
  });
});

describe('npm run chibi (asset pipeline rule 13)', () => {
  it('AC-11: the stick man gets a head 1.5 times as big; the legs and the texture coordinates do not change', async () => {
    const source = stickFigureGlb();
    const r = await chibi(source, { ...CHIBI_DEFAULTS, head: 1.5, neck: 0.8 });
    // The fifth of the height above the neck becomes 1.5 times as tall.
    const h = r.height.before;
    expect(h).toBeCloseTo(1.8, 1);
    expect(r.height.after).toBeCloseTo(h * 0.8 + h * 0.2 * 1.5, 5);
    const [a, b] = await Promise.all([vertices(source), vertices(r.glb)]);
    expect(b.uv).toEqual(a.uv);
    expect(b.pos.length).toBe(a.pos.length);
    const minY = Math.min(...a.pos.map(p => p[1])), neck = minY + h * 0.8, band = h * CHIBI_DEFAULTS.blend;
    const low = a.pos.map((p, i) => [p, b.pos[i]] as const).filter(([p]) => p[1] < neck - band);
    expect(low.length).toBeGreaterThan(0);
    for (const [p, q] of low) expect(q).toEqual(p);
    const headWidth = (vs: number[][]) => { const xs = vs.filter(p => p[1] > neck + 0.05).map(p => p[0]); return Math.max(...xs) - Math.min(...xs); };
    expect(headWidth(b.pos)).toBeGreaterThan(headWidth(a.pos) * 1.4);
  });

  it('AC-12: the game fits the chibi copy on its base like any figure, the head now a bigger share of it', async () => {
    const g = await buildFigure((await chibi(stickFigureGlb())).glb);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    expect(box.min.y).toBeCloseTo(BASE_TOP, 5);
    expect(box.max.y - box.min.y).toBeCloseTo(FIGURE_HEIGHT, 5);
  });

  it('refuses options out of range', async () => {
    expect(checkChibiOptions({ ...CHIBI_DEFAULTS, head: 0.5 })).toMatch(/--head/);
    expect(checkChibiOptions({ ...CHIBI_DEFAULTS, neck: 1.2 })).toMatch(/--neck/);
    expect(checkChibiOptions({ ...CHIBI_DEFAULTS, blend: Number.NaN })).toMatch(/--blend/);
    expect(checkChibiOptions(CHIBI_DEFAULTS)).toBeNull();
    await expect(chibi(stickFigureGlb(), { ...CHIBI_DEFAULTS, head: 5 })).rejects.toThrow(/--head/);
  });

  it('refuses bytes that are not a model', async () => {
    await expect(chibi(new Uint8Array([1, 2, 3]))).rejects.toThrow();
  });
});
