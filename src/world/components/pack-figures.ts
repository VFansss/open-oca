// The figures of a pack on the table (design/gdd/players.md, rule 7 and the scale formula):
// each `.glb` of `pack.figures` is decoded once, brought to the pawn's height, centred on
// the base and stood on its top face. A figure with a tint mask wears the player's colour
// where the mask is white (GDD 2 rule 13). Which seat wears which figure is the lobby's
// (src/play/seat-look.ts).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Pack } from '../../game/pack';

/** The height of a figure above the base (GDD 13, `H`): with the base, a pawn stands about 0.9. */
export const FIGURE_HEIGHT = 0.82;

/** The height of the base's top face, where a figure stands (GDD 13 rule 7). */
export const BASE_TOP = 0.08;

/**
 * How to place a model whose bounding box is `box` (GDD 13, scale formula, AC-09): scale
 * `s = H / h`, then move it so the box's centre in plan is on the base's centre and its
 * lowest point on the base's top face. Null for a model with no height.
 */
export function fitFigure(box: THREE.Box3): { scale: number; position: THREE.Vector3 } | null {
  const h = box.max.y - box.min.y;
  if (box.isEmpty() || !(h > 1e-9) || !Number.isFinite(h)) return null;
  const scale = FIGURE_HEIGHT / h;
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  return { scale, position: new THREE.Vector3(-cx * scale, BASE_TOP - box.min.y * scale, -cz * scale) };
}

/** Marks a figure's meshes: a table being freed leaves them alone, the pack's cache owns them. */
const OWNED = 'packFigure';

/** True for an object that belongs to a pack figure (BoardScene.dispose skips it). */
export function isPackFigure(o: THREE.Object3D): boolean {
  return o.userData[OWNED] === true;
}

/** A figure's tint: the colour its mask's part has, and the mask (white where the player's colour goes). */
export interface FigureTint {
  readonly color: string;
  readonly mask: THREE.Texture;
}

/** The tint of each fitted figure that has one. Not in `userData`: a clone copies that as JSON. */
const tints = new WeakMap<THREE.Object3D, { from: THREE.Color; mask: THREE.Texture }>();

/** Marks a material made for one pawn by `dressFigure`: the pawn's owner frees it. */
const DRESSED = 'dressedFigure';

/**
 * Decodes one figure and fits it: a group holding the model, scaled and moved so it stands
 * on the base. With `tint`, `dressFigure` recolours it. Throws when the bytes cannot be read
 * or the model has no height.
 */
export async function buildFigure(bytes: Uint8Array, tint?: FigureTint): Promise<THREE.Group> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const fit = fitFigure(new THREE.Box3().setFromObject(model));
  if (!fit) throw new Error('figure without height');
  model.scale.multiplyScalar(fit.scale);
  model.position.multiplyScalar(fit.scale).add(fit.position);
  const holder = new THREE.Group();
  holder.add(model);
  holder.traverse(o => {
    o.userData[OWNED] = true;
    if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  if (tint) tints.set(holder, { from: new THREE.Color(tint.color), mask: tint.mask });
  return holder;
}

/** True when `figure` (as built by `buildFigure`) takes the player's colour. */
export function hasTint(figure: THREE.Object3D): boolean {
  return tints.has(figure);
}

/**
 * How the texture's light and shade carry over to the player's colour (GDD 2 rule 13): the
 * ratio of a pixel's brightness to the tint's, raised to `power` and kept in [`min`, `max`].
 * Without it a dark cloth (navy, black) has a tint near zero brightness, so a slightly lighter
 * fold multiplies the colour many times (burnt, flat) and a darker one turns it black.
 */
export const TINT_LIGHT = { power: 0.5, min: 0.55, max: 1.35 } as const;

/** A number as a GLSL float literal. */
const glsl = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/**
 * A copy of `figure` for one pawn: with a tint, its textured materials become copies that
 * paint `color` where the mask is white, keeping the texture's light and shade (the ratio of
 * its brightness to the tint's, softened: see `TINT_LIGHT`); without one, a plain clone
 * sharing everything. Free it with `freeDressed`.
 */
export function dressFigure(figure: THREE.Object3D, color: string): THREE.Object3D {
  const copy = figure.clone();
  const tint = tints.get(figure);
  if (!tint) return copy;
  const to = new THREE.Color(color);
  copy.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const dress = (m: THREE.Material): THREE.Material => {
      if (!(m instanceof THREE.MeshStandardMaterial) || !m.map) return m;
      const d = m.clone();
      d.userData[DRESSED] = true;
      d.userData.tintTo = color;
      // The tint as the shader sees it: the texture's colour times the material's factor.
      const uniforms = { tintMask: { value: tint.mask }, tintFrom: { value: tint.from.clone().multiply(m.color) }, tintTo: { value: to } };
      d.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = 'uniform sampler2D tintMask;\nuniform vec3 tintFrom;\nuniform vec3 tintTo;\n' + shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            float tintAmount = texture2D(tintMask, vMapUv).r;
            float tintRatio = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(dot(tintFrom, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
            float tintLight = clamp(pow(tintRatio, ${glsl(TINT_LIGHT.power)}), ${glsl(TINT_LIGHT.min)}, ${glsl(TINT_LIGHT.max)});
            diffuseColor.rgb = mix(diffuseColor.rgb, tintTo * tintLight, tintAmount);
          }`,
        );
      };
      d.customProgramCacheKey = () => 'figure-tint';
      return d;
    };
    o.material = Array.isArray(o.material) ? o.material.map(dress) : dress(o.material);
  });
  return copy;
}

/** The colour a pawn's dressed figure wears (`dressFigure`), or null when it wears none: for the checks. */
export function dressedColor(o: THREE.Object3D): string | null {
  let found: string | null = null;
  o.traverse(m => {
    if (found === null && m instanceof THREE.Mesh) for (const x of ([] as THREE.Material[]).concat(m.material)) if (x.userData[DRESSED] === true) found = x.userData.tintTo as string;
  });
  return found;
}

/** Frees the materials `dressFigure` made for a pawn; the pack's own stay (they are the cache's). */
export function freeDressed(o: THREE.Object3D): void {
  if (!(o instanceof THREE.Mesh)) return;
  for (const m of ([] as THREE.Material[]).concat(o.material)) if (m.userData[DRESSED] === true) m.dispose();
}

/** A tint mask's PNG as a texture laid on the figure's UVs like its colour texture (glTF: not flipped). */
export async function maskTexture(png: Uint8Array): Promise<THREE.Texture> {
  const bitmap = await createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(bitmap);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** The figures of the pack decoded last: one pack at a time is kept. */
let cache: { pack: Pack; figures: Promise<(THREE.Group | null)[]> } | null = null;

/**
 * The fitted figures of `pack`, in its order; a figure that does not load is null, and its
 * seat keeps the archetype (GDD 13, Edge Cases). Decoded once per pack; the previous pack's
 * figures are freed.
 */
export function packFigures(pack: Pack): Promise<(THREE.Group | null)[]> {
  if (cache?.pack === pack) return cache.figures;
  if (cache) void cache.figures.then(freeFigures);
  const figures = Promise.all(pack.figures.map(async f => {
    const bytes = pack.file(f.model);
    if (!(bytes instanceof Uint8Array)) return null;
    try {
      const mask = f.tint && f.tintMask ? pack.file(f.tintMask) : undefined;
      return await buildFigure(bytes, f.tint && mask instanceof Uint8Array ? { color: f.tint, mask: await maskTexture(mask) } : undefined);
    } catch (err) {
      console.warn(`figure ${f.id}:`, err);
      return null;
    }
  }));
  cache = { pack, figures };
  return figures;
}

function freeFigures(list: (THREE.Group | null)[]): void {
  for (const g of list) if (g) tints.get(g)?.mask.dispose();
  for (const g of list) g?.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of ([] as THREE.Material[]).concat(o.material)) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}
