// npm run pack, the part that works in memory (design/gdd/asset-pipeline.md, rule 11): prepares
// each figure of a pack folder (keeps only its colour texture, at most 1024 px a side), zips the
// pack, then opens and loads the zip exactly as the game does, so the hash it reports is the one
// the game will compute. Reading the folder and writing the zip is tools/pack.mjs's.

import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, textureCompress } from '@gltf-transform/functions';
import { zipSync } from 'fflate';
import sharp from 'sharp';
import type { PackLimits } from '../../src/config';
import { FIGURE_LIMITS, loadPack, problemMessage, type LoadOptions, type Problem } from '../../src/game/pack';
import { openZip } from '../../src/play/zip';

/** What the command needs besides the files: how the game loads a pack and the zip limits. */
export interface BuildOptions {
  readonly load: LoadOptions;
  readonly limits: PackLimits;
}

/** The built pack: the zip and what identifies it, or the problems that stop it. */
export type BuildResult =
  | { readonly ok: true; readonly zip: Uint8Array; readonly id: string; readonly version: string; readonly hash: string; readonly warnings: readonly Problem[] }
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
    m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setEmissiveTexture(null);
  }
  const side = FIGURE_LIMITS.imageSide;
  await doc.transform(
    prune(),
    // Another format (WebP, AVIF) becomes PNG, which the game reads (GDD 2 rule 13).
    textureCompress({ encoder: sharp, targetFormat: 'png', formats: /^(?!png$|jpeg$).*/, resize: [side, side] }),
    textureCompress({ encoder: sharp, formats: /^(png|jpeg)$/, resize: [side, side] }),
  );
  return io.writeBinary(doc);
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
  const zip = zipSync(out, { level: 9 });
  const opened = openZip(zip, opts.limits);
  if (!opened.ok) {
    const p = opened.problem;
    const message = problemMessage(p.code, p.params, opts.load.language);
    return { ok: false, problems: [{ severity: 'error', code: p.code, file: p.file, path: '', params: p.params, message }] };
  }
  const r = loadPack(opened.files, opts.load);
  if (!r.ok) return { ok: false, problems: r.problems };
  return {
    ok: true, zip, id: r.pack.manifest.id, version: r.pack.manifest.version, hash: r.hash,
    warnings: r.problems.filter(p => p.severity !== 'error'),
  };
}
