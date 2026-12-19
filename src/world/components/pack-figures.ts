// The figures of a pack on the table (design/gdd/players.md, rule 7 and the scale formula):
// each `.glb` of `pack.figures` is decoded once, brought to the pawn's height, centred on
// the base and stood on its top face. Seat i takes figure i while there are some; the
// other seats keep their archetype.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Pack } from '../../game/pack';

/** The height of a figure above the base (GDD 13, `H`): with the base, a pawn stands about 0.9. */
export const FIGURE_HEIGHT = 0.82;

/** The height of the base's top face, where a figure stands (GDD 13 rule 7). */
export const BASE_TOP = 0.08;

/** The pack figure seat `seat` takes, or null when it keeps its archetype (GDD 13 rule 7, AC-08). */
export function figureIndexForSeat(seat: number, figures: number): number | null {
  return seat >= 0 && seat < figures ? seat : null;
}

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

/**
 * Decodes one figure and fits it: a group holding the model, scaled and moved so it stands
 * on the base. Throws when the bytes cannot be read or the model has no height.
 */
export async function buildFigure(bytes: Uint8Array): Promise<THREE.Group> {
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
  return holder;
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
    if (!bytes) return null;
    try {
      return await buildFigure(bytes);
    } catch (err) {
      console.warn(`figure ${f.id}:`, err);
      return null;
    }
  }));
  cache = { pack, figures };
  return figures;
}

function freeFigures(list: (THREE.Group | null)[]): void {
  for (const g of list) g?.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of ([] as THREE.Material[]).concat(o.material)) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}
