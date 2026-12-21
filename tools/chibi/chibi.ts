// npm run chibi, the part that works in memory (design/gdd/asset-pipeline.md, rule 13): makes a
// copy of one figure with a bigger head, for the game's chibi look, without making the model
// again. Everything above the neck grows around the base of the head, so the head grows upward
// and outward and the body stays as it is; just under the neck a short band widens little by
// little, so the neck does not tear. Every vertex keeps its texture coordinates: the texture,
// and a tint mask made from it, stay right. It is a choice for one model, not a rule of the
// game: the game sees the result as any other figure. Reading and writing the files is
// tools/chibi.mjs's.

import { NodeIO, type Accessor, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, dequantize, flatten } from '@gltf-transform/functions';

/** How much bigger the head gets, and where the neck is. */
export interface ChibiOptions {
  /** The head's scale: 1.5 makes it half as big again. */
  readonly head: number;
  /** The neck's height as a fraction of the model's height, from its feet: the narrowest point above the shoulders (about 0.85 for a person). */
  readonly neck: number;
  /** The band under the neck that widens little by little, as a fraction of the height. */
  readonly blend: number;
}

/** The values the command takes when one is not given. */
export const CHIBI_DEFAULTS: ChibiOptions = { head: 1.5, neck: 0.85, blend: 0.02 };

/** The limits of each option: outside them the command refuses. */
export const CHIBI_LIMITS = { head: [1, 3], neck: [0.3, 0.98], blend: [0, 0.3] } as const;

/** The chibi copy and the model's height before and after (in the model's own units). */
export interface ChibiResult {
  readonly glb: Uint8Array;
  readonly height: { readonly before: number; readonly after: number };
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** `t` in 0..1 eased at both ends. */
const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Where vertex `v` (world space, Y up) goes: above the neck it scales by `s` around the pivot
 * `p` (the base of the head, on the neck's plane); in the band under the neck only its distance
 * from the head's axis grows, from 1 at the band's bottom to `s` at the neck; lower it stays.
 */
export function chibiPoint(v: readonly [number, number, number], p: readonly [number, number, number], s: number, band: number): [number, number, number] {
  const [x, y, z] = v;
  if (y >= p[1]) return [p[0] + (x - p[0]) * s, p[1] + (y - p[1]) * s, p[2] + (z - p[2]) * s];
  if (band <= 0 || y <= p[1] - band) return [x, y, z];
  const k = 1 + (s - 1) * smooth((y - (p[1] - band)) / band);
  return [p[0] + (x - p[0]) * k, y, p[2] + (z - p[2]) * k];
}

/** Refuses options outside CHIBI_LIMITS, with the reason. */
export function checkChibiOptions(o: ChibiOptions): string | null {
  for (const key of ['head', 'neck', 'blend'] as const) {
    const [lo, hi] = CHIBI_LIMITS[key];
    if (!Number.isFinite(o[key]) || o[key] < lo || o[key] > hi) return `--${key} must be between ${lo} and ${hi}`;
  }
  return null;
}

/**
 * The chibi copy of a GLB figure. A model with a skeleton is refused: its bones would stay where
 * they were (use the version without one, as the game does).
 */
export async function chibi(bytes: Uint8Array, opts: ChibiOptions = CHIBI_DEFAULTS): Promise<ChibiResult> {
  const bad = checkChibiOptions(opts);
  if (bad) throw new Error(bad);
  const doc: Document = await io.readBinary(bytes);
  const root = doc.getRoot();
  if (root.listSkins().length > 0) throw new Error('the model has a skeleton: use the version without one');
  // Every mesh in world space: no parent moves it, its node has no transform of its own.
  await doc.transform(dequantize(), flatten());
  for (const node of root.listNodes()) if (node.getMesh()) clearNodeTransform(node);

  const positions = new Set<Accessor>();
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    if (pos) positions.add(pos);
    if (prim.listTargets().length > 0) throw new Error('the model has morph targets: not supported');
  }
  if (positions.size === 0) throw new Error('the model has no mesh');

  // The model's height, and the head's axis: the middle of what is above the neck.
  let minY = Infinity, maxY = -Infinity;
  const v: number[] = [0, 0, 0];
  for (const a of positions) for (let i = 0; i < a.getCount(); i++) {
    a.getElement(i, v);
    minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]);
  }
  const height = maxY - minY;
  if (!(height > 0)) throw new Error('the model has no height');
  const neckY = minY + height * opts.neck;
  let sx = 0, sz = 0, n = 0;
  for (const a of positions) for (let i = 0; i < a.getCount(); i++) {
    a.getElement(i, v);
    if (v[1] >= neckY) { sx += v[0]; sz += v[2]; n++; }
  }
  if (n === 0) throw new Error('nothing above the neck: lower --neck');
  const pivot = [sx / n, neckY, sz / n] as const;

  let after = -Infinity;
  for (const a of positions) for (let i = 0; i < a.getCount(); i++) {
    a.getElement(i, v);
    const out = chibiPoint([v[0], v[1], v[2]], pivot, opts.head, height * opts.blend);
    a.setElement(i, out);
    after = Math.max(after, out[1]);
  }
  return { glb: await io.writeBinary(doc), height: { before: height, after: after - minY } };
}
