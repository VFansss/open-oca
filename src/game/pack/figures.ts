// Figures: the 3D models a pack puts on the players' bases (design/gdd/pack-format.md,
// rule 13; design/gdd/players.md, rule 7). Reads `figures.json` and checks each `.glb`
// without decoding it: the glTF JSON chunk gives the triangles, the extensions and
// the images; an image's own header gives its size. Pure, no I/O, no three.js.

import { bytesOf, type PackFiles } from './container';
import { joinPath, readJson, type JsonValue } from './json';
import type { ProblemList } from './problems';
import type { Text } from './schema';
import { textProblem } from './text';

/** The figures file at the pack root (rule 13). */
export const FIGURES_FILE = 'figures.json';

/** The limits of a figure's model (rule 13; GDD 27 rule 4 for the triangles). */
export const FIGURE_LIMITS = { triangles: 3000, images: 1, imageSide: 1024 } as const;

/** A figure of a valid pack: its model's bytes are `pack.file(model)`. */
export interface PackFigure {
  readonly id: string;
  readonly name: Text;
  /** The `.glb` path inside the pack, under `figures/`. */
  readonly model: string;
  /** The colour the mask's part has in the texture (`#rrggbb`); with `tintMask`, recoloured with the player's colour. */
  readonly tint?: string;
  /** The PNG path of the tint mask inside the pack: white where the player's colour goes. */
  readonly tintMask?: string;
}

/** What a `.glb` holds, as far as the checks need it. */
export interface GlbInfo {
  readonly triangles: number;
  readonly images: readonly { readonly mime: string; readonly width: number; readonly height: number }[];
  readonly extensionsRequired: readonly string[];
}

const MODEL_PATH = /^figures\/[a-z0-9_-]+\.glb$/;
const MASK_PATH = /^figures\/[a-z0-9_.-]+\.png$/;

type Obj = { [key: string]: JsonValue };
const isObj = (v: JsonValue | undefined): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: JsonValue | undefined): JsonValue[] => (Array.isArray(v) ? v : []);
const num = (v: JsonValue | undefined, fallback: number): number => (typeof v === 'number' ? v : fallback);

/**
 * Reads the figures of a pack and checks their models. Every problem goes to `problems`;
 * the figures returned are the ones that passed, in the file's order.
 */
export function readFigures(
  docs: ReadonlyMap<string, JsonValue>, files: PackFiles, readable: ReadonlySet<string>,
  lang: string, problems: ProblemList,
  parseItem: (value: JsonValue, path: string) => (PackFigure & { readonly tint_mask?: string }) | null,
): PackFigure[] {
  const doc = docs.get(FIGURES_FILE);
  if (doc === undefined) return [];
  if (!Array.isArray(doc)) { problems.error(FIGURES_FILE, '', 'wrong_type', { expected: 'array' }); return []; }
  const out: PackFigure[] = [];
  const ids = new Set<string>();
  doc.forEach((item, i) => {
    const at = joinPath('', i);
    const f = parseItem(item, at);
    if (!f) return;
    if (ids.has(f.id)) { problems.error(FIGURES_FILE, joinPath(at, 'id'), 'duplicate_id', { id: f.id }); return; }
    ids.add(f.id);
    const code = textProblem(f.name, lang, true);
    if (code) { problems.error(FIGURES_FILE, joinPath(at, 'name'), code, { language: lang }); return; }
    if (!MODEL_PATH.test(f.model)) { problems.error(FIGURES_FILE, joinPath(at, 'model'), 'figure_model_path', { model: f.model }); return; }
    if (!files.has(f.model)) { problems.error(FIGURES_FILE, joinPath(at, 'model'), 'figure_model_missing', { model: f.model }); return; }
    if (!readable.has(f.model)) return; // the container already said what is wrong with it
    if (!checkFigureModel(f.model, bytesOf(files.get(f.model)), problems)) return;
    const tint = checkTint(f, at, files, readable, problems);
    if (tint === false) return;
    out.push({ id: f.id, name: f.name, model: f.model, ...tint });
  });
  return out;
}

/**
 * The tint of a figure (rule 13): `{tint, tintMask}` when both are there and the mask is a PNG
 * within the limits, `{}` when the figure has no tint, false after an error. A tint without its
 * mask is a warning: the figure keeps its colours (`npm run pack` makes the mask).
 */
function checkTint(
  f: PackFigure & { readonly tint_mask?: string }, at: string, files: PackFiles, readable: ReadonlySet<string>, problems: ProblemList,
): { tint?: string; tintMask?: string } | false {
  const mask = f.tint_mask;
  if (mask === undefined) {
    if (f.tint !== undefined) problems.warn(FIGURES_FILE, joinPath(at, 'tint'), 'figure_tint_no_mask', { id: f.id });
    return {};
  }
  const err = (code: string, params: Record<string, string | number> = {}): false => { problems.error(FIGURES_FILE, joinPath(at, 'tint_mask'), code, params); return false; };
  if (f.tint === undefined) return err('figure_mask_no_tint', { id: f.id });
  if (!MASK_PATH.test(mask)) return err('figure_mask_path', { mask });
  if (!files.has(mask)) return err('figure_mask_missing', { mask });
  if (!readable.has(mask)) return false;
  const size = imageSize(bytesOf(files.get(mask)));
  if (size?.mime !== 'image/png') return err('figure_mask_format', { mask });
  if (Math.max(size.width, size.height) > FIGURE_LIMITS.imageSide) return err('figure_mask_too_big', { mask, width: size.width, height: size.height, max: FIGURE_LIMITS.imageSide });
  return { tint: f.tint.toLowerCase(), tintMask: mask };
}

/** Checks one figure's model against the limits; true when it passes. */
export function checkFigureModel(path: string, bytes: Uint8Array, problems: ProblemList): boolean {
  const info = inspectGlb(bytes);
  if (!info) { problems.error(path, '', 'figure_unreadable'); return false; }
  let ok = true;
  const err = (code: string, params: Record<string, string | number> = {}): void => { problems.error(path, '', code, params); ok = false; };
  for (const ext of info.extensionsRequired) err('figure_extension', { extension: ext });
  if (info.triangles > FIGURE_LIMITS.triangles) err('figure_too_many_triangles', { triangles: info.triangles, max: FIGURE_LIMITS.triangles });
  if (info.images.length > FIGURE_LIMITS.images) err('figure_too_many_images', { count: info.images.length, max: FIGURE_LIMITS.images });
  for (const img of info.images) {
    if (img.mime !== 'image/png' && img.mime !== 'image/jpeg') err('figure_image_format', { format: img.mime });
    else if (Math.max(img.width, img.height) > FIGURE_LIMITS.imageSide) err('figure_image_too_big', { width: img.width, height: img.height, max: FIGURE_LIMITS.imageSide });
  }
  return ok;
}

/** The parts of a `.glb` the checks need, or null when it cannot be read as glTF 2.0 binary. */
export function inspectGlb(b: Uint8Array): GlbInfo | null {
  if (b.length < 20) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u32 = (at: number): number => view.getUint32(at, true);
  const tag = (at: number): string => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
  if (tag(0) !== 'glTF' || u32(4) !== 2 || tag(16) !== 'JSON') return null;
  const jsonEnd = 20 + u32(12);
  if (jsonEnd > b.length) return null;
  const { value: gltf } = readJson(b.subarray(20, jsonEnd));
  if (!isObj(gltf)) return null;
  // The binary chunk, when there is one, follows the JSON chunk (aligned to 4 bytes).
  let bin: Uint8Array | null = null;
  if (jsonEnd + 8 <= b.length && tag(jsonEnd + 4) === 'BIN\0') {
    const end = jsonEnd + 8 + u32(jsonEnd);
    if (end <= b.length) bin = b.subarray(jsonEnd + 8, end);
  }

  const accessors = list(gltf.accessors), meshes = list(gltf.meshes), views = list(gltf.bufferViews);
  const meshTriangles = meshes.map(m => list(isObj(m) ? m.primitives : undefined).reduce<number>((sum, p) => {
    if (!isObj(p)) return sum;
    const mode = num(p.mode, 4);
    const attrs = isObj(p.attributes) ? p.attributes : {};
    const acc = accessors[num(p.indices ?? attrs.POSITION, -1)];
    const count = isObj(acc) ? num(acc.count, 0) : 0;
    if (mode === 4) return sum + Math.floor(count / 3);
    if (mode === 5 || mode === 6) return sum + Math.max(0, count - 2);
    return sum; // points and lines draw no triangles
  }, 0));
  // A mesh counts once for every node that draws it; a file with meshes and no nodes, once each.
  const used = list(gltf.nodes).flatMap(n => (isObj(n) && typeof n.mesh === 'number' ? [n.mesh] : []));
  const triangles = (used.length > 0 ? used : meshTriangles.map((_, i) => i)).reduce((s, i) => s + (meshTriangles[i] ?? 0), 0);

  const images = list(gltf.images).map(img => {
    const declared = isObj(img) && typeof img.mimeType === 'string' ? img.mimeType : 'unknown';
    const v = isObj(img) ? views[num(img.bufferView, -1)] : undefined;
    const data = bin && isObj(v) ? bin.subarray(num(v.byteOffset, 0), num(v.byteOffset, 0) + num(v.byteLength, 0)) : null;
    const size = data ? imageSize(data) : null;
    // Bytes that are no PNG or JPEG: a format error, whatever the file declares.
    return size ?? { mime: declared === 'image/png' || declared === 'image/jpeg' ? `unreadable ${declared}` : declared, width: 0, height: 0 };
  });
  const extensionsRequired = list(gltf.extensionsRequired).filter((x): x is string => typeof x === 'string');
  return { triangles, images, extensionsRequired };
}

/** The format and size of a PNG or JPEG from its header, or null for anything else. */
export function imageSize(d: Uint8Array): { mime: string; width: number; height: number } | null {
  const be16 = (at: number): number => (d[at] << 8) | d[at + 1];
  const be32 = (at: number): number => ((d[at] << 24) | (d[at + 1] << 16) | (d[at + 2] << 8) | d[at + 3]) >>> 0;
  if (d.length >= 24 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) {
    return { mime: 'image/png', width: be32(16), height: be32(20) };
  }
  if (d.length >= 4 && d[0] === 0xff && d[1] === 0xd8) {
    // Walk the JPEG segments to the first frame header (SOF0–SOF15 but DHT, JPG and DAC).
    for (let at = 2; at + 9 < d.length;) {
      if (d[at] !== 0xff) return null;
      const marker = d[at + 1];
      if (marker === 0xff) { at++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { mime: 'image/jpeg', width: be16(at + 7), height: be16(at + 5) };
      }
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { at += 2; continue; }
      at += 2 + be16(at + 2);
    }
    return null;
  }
  return null;
}
