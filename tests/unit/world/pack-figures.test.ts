// design/gdd/players.md, rule 7 and the scale formula (AC-08, AC-09): which seat takes which
// pack figure, and how a figure is brought onto its base.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makePawn } from '../../../src/world/components/figures';
import { BASE_TOP, buildFigure, dressFigure, fitFigure, FIGURE_HEIGHT, freeDressed, hasTint, isPackFigure, TINT_LIGHT } from '../../../src/world/components/pack-figures';
import { stickFigureGlb } from '../../shared/stick-figure';

const boxOf = (o: THREE.Object3D): THREE.Box3 => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };

// Which seat takes which figure is tests/unit/play/seat-look.test.ts (GDD 13 AC-08).
describe('a pawn on its base (GDD 13 rule 7)', () => {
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

describe("a figure in the player's colour (GDD 2 rule 13)", () => {
  /** The stick man with a tint, its material given a colour texture (the loader decodes none here). */
  async function tinted(): Promise<{ figure: THREE.Group; original: THREE.MeshStandardMaterial; mask: THREE.Texture }> {
    const mask = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const figure = await buildFigure(stickFigureGlb(), { color: '#5a8ce6', mask });
    const mesh = figure.getObjectByProperty('type', 'Mesh') as THREE.Mesh;
    const original = mesh.material as THREE.MeshStandardMaterial;
    original.map = new THREE.Texture();
    return { figure, original, mask };
  }
  const materialOf = (o: THREE.Object3D) => (o.getObjectByProperty('type', 'Mesh') as THREE.Mesh).material as THREE.MeshStandardMaterial;

  it("a pawn's copy gets its own material that mixes the player's colour in by the mask; the figure keeps its own", async () => {
    const { figure, original, mask } = await tinted();
    expect(hasTint(figure)).toBe(true);
    const dressed = materialOf(dressFigure(figure, '#d94f4f'));
    expect(dressed).not.toBe(original);
    expect(materialOf(figure)).toBe(original);
    expect(dressed.map).toBe(original.map);
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: 'void main() {\n#include <map_fragment>\n}', vertexShader: '' };
    dressed.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.uniforms.tintMask.value).toBe(mask);
    expect(`#${(shader.uniforms.tintTo.value as THREE.Color).getHexString()}`).toBe('#d94f4f');
    expect(shader.fragmentShader).toMatch(/uniform sampler2D tintMask;[\s\S]*#include <map_fragment>[\s\S]*mix\(diffuseColor\.rgb, tintTo \* tintLight, tintAmount\)/);
  });

  it("keeps a dark cloth's light and shade within bounds, so the player's colour neither burns nor turns black", async () => {
    const { figure } = await tinted();
    const dressed = materialOf(dressFigure(figure, '#d94f4f'));
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: 'void main() {\n#include <map_fragment>\n}', vertexShader: '' };
    dressed.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain(`tintLight = clamp(pow(tintRatio, ${TINT_LIGHT.power}), ${TINT_LIGHT.min}, ${TINT_LIGHT.max})`);
    // A fold ten times brighter than a navy tint, or ten times darker, stays a shade of the colour.
    const light = (ratio: number) => Math.min(TINT_LIGHT.max, Math.max(TINT_LIGHT.min, ratio ** TINT_LIGHT.power));
    expect([light(10), light(0.1), light(1)]).toEqual([TINT_LIGHT.max, TINT_LIGHT.min, 1]);
  });

  it('two pawns get two materials, and freeing one frees only its own', async () => {
    const { figure, original } = await tinted();
    const a = dressFigure(figure, '#d94f4f'), b = dressFigure(figure, '#4f7fd9');
    expect(materialOf(a)).not.toBe(materialOf(b));
    let freed = 0, originalFreed = 0;
    materialOf(a).addEventListener('dispose', () => freed++);
    original.addEventListener('dispose', () => originalFreed++);
    a.traverse(freeDressed);
    expect([freed, originalFreed]).toEqual([1, 0]);
  });

  it('a figure without a tint is a plain clone sharing its material', async () => {
    const figure = await buildFigure(stickFigureGlb());
    expect(hasTint(figure)).toBe(false);
    expect(materialOf(dressFigure(figure, '#d94f4f'))).toBe(materialOf(figure));
  });
});
