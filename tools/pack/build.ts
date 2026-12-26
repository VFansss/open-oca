// npm run pack, the part that works in memory (design/gdd/asset-pipeline.md, rule 11): prepares
// each figure of a pack folder (keeps only its colour texture, at most 1024 px a side), zips the
// pack, then opens and loads the zip exactly as the game does, so the hash it reports is the one
// the game will compute. A figure with a `tint` and no `tint_mask` gets its mask here (GDD 2
// rule 13). Reading the folder and writing the zip is tools/pack.mjs's.

import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, textureCompress } from '@gltf-transform/functions';
import { zipSync } from 'fflate';
import sharp from 'sharp';
import type { PackLimits } from '../../src/config';
import type { AiTuning } from '../../src/game/ai';
import { ghostProblem, suitability, type GhostLimits } from '../../src/game/ghost';
import { FIGURE_LIMITS, FIGURES_FILE, loadPack, parseHex, problemMessage, TINT_TOLERANCE, tintMask, type LoadOptions, type Problem } from '../../src/game/pack';
import { openZip } from '../../src/play/zip';

/** What the command needs besides the files: how the game loads a pack and the zip limits. */
export interface BuildOptions {
  readonly load: LoadOptions;
  readonly limits: PackLimits;
  /** How the game judges a Ruleset that asks for a ghost challenge (ADR-0015 decision 3). */
  readonly ghost: { readonly tuning: AiTuning; readonly limits: GhostLimits };
}

/** The built pack: the zip and what identifies it, or the problems that stop it. */
export type BuildResult =
  | {
    readonly ok: true; readonly zip: Uint8Array; readonly id: string; readonly version: string; readonly hash: string; readonly warnings: readonly Problem[];
    /** The tint masks made for this zip, path in the pack → PNG bytes, to retouch by hand if needed. */
    readonly masks: ReadonlyMap<string, Uint8Array>;
  }
  | { readonly ok: false; readonly problems: readonly Problem[] };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** The material extensions whose textures go: everything but the colour (rule 11, point 2). */
const KEPT_EXTENSIONS = new Set(['KHR_texture_transform', 'KHR_materials_unlit', 'KHR_mesh_quantization', 'KHR_texture_basisu']);

/**
 * One figure ready for a pack: the colour texture alone, at most 1024 px a side, PNG or JPEG;
 * normal, occlusion, metal-roughness, emissive and the material extensions' textures go.
 * The mesh is left as it is: too many triangles is the validator's error, to fix at the source.
 */
export async function prepareFigure(bytes: Uint8Array): Promise<Uint8Array> {
  const doc: Document = await io.readBinary(bytes);
  for (const ext of doc.getRoot().listExtensionsUsed()) if (!KEPT_EXTENSIONS.has(ext.extensionName)) ext.dispose();
  for (const m of doc.getRoot().listMaterials()) {
    // The metal-roughness texture goes, but its factors multiply it: alone, a factor of 1 would
    // make a cloth full metal. Its mean (glTF: roughness in green, metal in blue) goes into them.
    const mr = m.getMetallicRoughnessTexture()?.getImage();
    if (mr) {
      const { channels } = await sharp(mr).stats();
      const mean = (c: number) => (channels[Math.min(c, channels.length - 1)]?.mean ?? 255) / 255;
      m.setRoughnessFactor(m.getRoughnessFactor() * mean(1)).setMetallicFactor(m.getMetallicFactor() * mean(2));
    }
    m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setEmissiveTexture(null);
  }
  const side = FIGURE_LIMITS.imageSide;
  await doc.transform(
    prune(),
    // `formats` is matched against the MIME type. Another format (WebP, AVIF) becomes PNG, which
    // the game reads (GDD 2 rule 13); PNG and JPEG keep their format, so a JPEG stays small.
    textureCompress({ encoder: sharp, targetFormat: 'png', formats: /^image\/(?!png$|jpeg$)/, resize: [side, side] }),
    textureCompress({ encoder: sharp, formats: /^image\/(png|jpeg)$/, resize: [side, side] }),
  );
  return io.writeBinary(doc);
}

/** The colour texture of a figure (its first material's base colour) as encoded bytes, or null. */
export async function colourTexture(glb: Uint8Array): Promise<Uint8Array | null> {
  const doc = await io.readBinary(glb);
  for (const m of doc.getRoot().listMaterials()) {
    const image = m.getBaseColorTexture()?.getImage();
    if (image) return image;
  }
  return null;
}

/**
 * The tint mask of a texture (GDD 2 rule 13): a greyscale PNG of the same size, white where the
 * texture has `tint` (within `tolerance`), black elsewhere.
 */
export async function makeTintMask(texture: Uint8Array, tint: string, tolerance = TINT_TOLERANCE): Promise<Uint8Array> {
  const { data, info } = await sharp(texture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = tintMask(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), parseHex(tint), tolerance);
  return new Uint8Array(await sharp(mask, { raw: { width: info.width, height: info.height, channels: 1 } }).toColourspace('b-w').png().toBuffer());
}

type FigureEntry = { id?: unknown; model?: unknown; tint?: unknown; tint_mask?: unknown; tint_tolerance?: unknown };

/**
 * Adds a mask to every figure of `out` that has a `tint` and no `tint_mask`, a model in the
 * folder and a colour texture; rewrites `figures.json` to name the masks. Gives the masks made.
 */
async function addTintMasks(out: Record<string, Uint8Array>): Promise<Map<string, Uint8Array>> {
  const made = new Map<string, Uint8Array>();
  const file = out[FIGURES_FILE];
  if (!file) return made;
  let list: unknown;
  try { list = JSON.parse(new TextDecoder().decode(file)); } catch { return made; } // the validator says what is wrong
  if (!Array.isArray(list)) return made;
  for (const f of list as FigureEntry[]) {
    if (typeof f !== 'object' || f === null || f.tint_mask !== undefined) continue;
    if (typeof f.tint !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(f.tint) || typeof f.id !== 'string' || typeof f.model !== 'string') continue;
    const glb = out[f.model];
    const texture = glb ? await colourTexture(glb) : null;
    if (!texture) continue; // no texture, nothing to mask: the validator warns
    const path = `figures/${f.id}.tint.png`;
    const tolerance = typeof f.tint_tolerance === 'number' ? f.tint_tolerance : TINT_TOLERANCE;
    const mask = await makeTintMask(texture, f.tint, tolerance);
    out[path] = mask;
    made.set(path, mask);
    f.tint_mask = path;
  }
  if (made.size > 0) out[FIGURES_FILE] = new TextEncoder().encode(JSON.stringify(list, null, 2));
  return made;
}

/** True for a path the pack keeps: no hidden files or folders, no OS litter. */
function kept(path: string): boolean {
  return !path.split('/').some(part => part.startsWith('.') || part === 'Thumbs.db' || part === '__MACOSX');
}

/** Builds the zip of a pack folder, given as path → bytes relative to the folder. */
export async function buildPack(folder: ReadonlyMap<string, Uint8Array>, opts: BuildOptions): Promise<BuildResult> {
  const out: Record<string, Uint8Array> = {};
  for (const [path, bytes] of folder) {
    if (!kept(path)) continue;
    out[path] = /^figures\/[^/]+\.glb$/.test(path) ? await prepareFigure(bytes) : bytes;
  }
  const masks = await addTintMasks(out);
  const zip = zipSync(out, { level: 9 });
  const opened = openZip(zip, opts.limits);
  if (!opened.ok) {
    const p = opened.problem;
    const message = problemMessage(p.code, p.params, opts.load.language);
    return { ok: false, problems: [{ severity: 'error', code: p.code, file: p.file, path: '', params: p.params, message }] };
  }
  const r = loadPack(opened.files, opts.load);
  if (!r.ok) return { ok: false, problems: r.problems };
  // ADR-0015 decision 3: the author learns here what the game will say of each challenge asked for.
  const challenges = [...r.pack.rulesets.values()].filter(rs => rs.ghost)
    .map(rs => ghostProblem(r.pack, rs.id, suitability(r.pack, rs.id, opts.ghost.tuning, opts.ghost.limits), opts.ghost.limits, opts.load.language));
  return {
    ok: true, zip, id: r.pack.manifest.id, version: r.pack.manifest.version, hash: r.hash,
    warnings: [...r.problems.filter(p => p.severity !== 'error'), ...challenges.filter(p => p !== null)], masks,
  };
}
