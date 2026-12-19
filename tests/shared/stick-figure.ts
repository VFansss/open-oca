// The test figure (design/gdd/asset-pipeline.md, rule 12): a black stick man built in
// memory as a `.glb`. Only this script is in the repository; the model and the test
// packs made with it are written to temporary folders when a test needs them, never
// stored. Options make the broken variants the validator's tests need.

import { strToU8, zipSync, zlibSync } from 'fflate';

/** How to build the stick man; every option has a default that gives a valid figure. */
export interface StickOptions {
  /** Height of the figure in the model's own units (default 1.8, like a person in metres). */
  readonly height?: number;
  /** Moves the whole model, to test centring on the base (default none). */
  readonly offset?: readonly [number, number, number];
  /** Adds a square colour texture of this side, in pixels (default none: plain black). */
  readonly texture?: number;
  /** Adds this many more images that nothing uses (to break the one-image limit). */
  readonly extraImages?: number;
  /** Pads the model with hidden triangles up to this total (to break the triangle limit). */
  readonly triangles?: number;
  /** Extensions the file says it requires. */
  readonly extensionsRequired?: readonly string[];
  /** The colour of the body, linear RGB (default near black). */
  readonly color?: readonly [number, number, number];
}

type V3 = [number, number, number];

/** A box from `a` to `b` (a limb): 12 triangles, an axis-aligned box rotated to point from a to b. */
function limb(a: V3, b: V3, thick: number, pos: number[], idx: number[]): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d) || 1;
  const u: V3 = [d[0] / len, d[1] / len, d[2] / len];
  // Two directions across the limb.
  const ref: V3 = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const n1 = cross(u, ref), l1 = Math.hypot(...n1); const v: V3 = [n1[0] / l1, n1[1] / l1, n1[2] / l1];
  const w = cross(u, v);
  const h = thick / 2;
  const base = pos.length / 3;
  for (const end of [a, b]) {
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(end[0] + (v[0] * s + w[0] * t) * h, end[1] + (v[1] * s + w[1] * t) * h, end[2] + (v[2] * s + w[2] * t) * h);
    }
  }
  const quads = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
  for (const [p, q, r, s] of quads) idx.push(base + p, base + q, base + r, base + p, base + r, base + s);
}

/** A low sphere for the head: 8 × 6 segments. */
function head(c: V3, r: number, pos: number[], idx: number[]): void {
  const base = pos.length / 3, segs = 8, rings = 6;
  for (let i = 0; i <= rings; i++) {
    const phi = (i / rings) * Math.PI;
    for (let j = 0; j < segs; j++) {
      const th = (j / segs) * Math.PI * 2;
      pos.push(c[0] + r * Math.sin(phi) * Math.cos(th), c[1] + r * Math.cos(phi), c[2] + r * Math.sin(phi) * Math.sin(th));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = base + i * segs + j, b = base + i * segs + ((j + 1) % segs);
      const c2 = a + segs, d = b + segs;
      idx.push(a, c2, b, b, c2, d);
    }
  }
}

/** A PNG of `side` × `side` pixels in four coloured squares (RGB, no filter). */
export function checkerPng(side: number): Uint8Array {
  const raw = new Uint8Array(side * (side * 3 + 1));
  const colours = [[230, 90, 90], [90, 140, 230], [240, 200, 80], [90, 190, 120]];
  for (let y = 0; y < side; y++) {
    raw[y * (side * 3 + 1)] = 0;
    for (let x = 0; x < side; x++) {
      const c = colours[(y < side / 2 ? 0 : 2) + (x < side / 2 ? 0 : 1)];
      raw.set(c, y * (side * 3 + 1) + 1 + x * 3);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Uint8Array): number => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
    dv.setUint32(0, data.length); out.set(strToU8(type), 4); out.set(data, 8);
    dv.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, side); dv.setUint32(4, side); ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(raw)), chunk('IEND', new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0; for (const p of parts) { png.set(p, at); at += p.length; }
  return png;
}

/** The stick man as `.glb` bytes. */
export function stickFigureGlb(o: StickOptions = {}): Uint8Array {
  const H = o.height ?? 1.8, k = H / 1.8;
  const P = (x: number, y: number, z = 0): V3 => [x * k, y * k, z * k];
  const pos: number[] = [], idx: number[] = [];
  const t = 0.07 * k;
  head(P(0, 1.62), 0.18 * k, pos, idx);
  limb(P(0, 1.44), P(0, 0.9), t, pos, idx); // body
  limb(P(0, 1.36), P(-0.42, 1.0), t, pos, idx); // arms
  limb(P(0, 1.36), P(0.42, 1.0), t, pos, idx);
  limb(P(0, 0.9), P(-0.26, 0), t, pos, idx); // legs
  limb(P(0, 0.9), P(0.26, 0), t, pos, idx);
  // Padding: degenerate triangles at the feet, counted but never seen.
  const want = o.triangles ?? 0;
  if (want > idx.length / 3) {
    const v = pos.length / 3; pos.push(0, 0, 0);
    while (idx.length / 3 < want) idx.push(v, v, v);
  }
  const [ox, oy, oz] = o.offset ?? [0, 0, 0];
  for (let i = 0; i < pos.length; i += 3) { pos[i] += ox; pos[i + 1] += oy; pos[i + 2] += oz; }
  const vertices = pos.length / 3;
  const uv: number[] = [];
  if (o.texture) {
    const min = Math.min(...pos.filter((_, i) => i % 3 === 1)), max = Math.max(...pos.filter((_, i) => i % 3 === 1));
    for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / H + 0.5, 1 - (pos[i + 1] - min) / (max - min || 1));
  }

  // The binary chunk: positions, (uvs), indices, images; each part 4-byte aligned.
  const parts: Uint8Array[] = [];
  const views: { byteOffset: number; byteLength: number; target?: number }[] = [];
  let length = 0;
  const put = (bytes: Uint8Array, target?: number): number => {
    views.push({ byteOffset: length, byteLength: bytes.length, ...(target ? { target } : {}) });
    parts.push(bytes); length += bytes.length;
    const pad = (4 - (length % 4)) % 4; if (pad) { parts.push(new Uint8Array(pad)); length += pad; }
    return views.length - 1;
  };
  const f32 = (a: number[]): Uint8Array => new Uint8Array(new Float32Array(a).buffer);
  const posView = put(f32(pos), 34962);
  const uvView = o.texture ? put(f32(uv), 34962) : -1;
  const idxView = put(new Uint8Array(new Uint32Array(idx).buffer), 34963);
  const images: { bufferView: number; mimeType: string }[] = [];
  if (o.texture) images.push({ bufferView: put(checkerPng(o.texture)), mimeType: 'image/png' });
  for (let i = 0; i < (o.extraImages ?? 0); i++) images.push({ bufferView: put(checkerPng(8)), mimeType: 'image/png' });

  const mins = [0, 1, 2].map(a => Math.min(...pos.filter((_, i) => i % 3 === a)));
  const maxs = [0, 1, 2].map(a => Math.max(...pos.filter((_, i) => i % 3 === a)));
  const accessors: object[] = [
    { bufferView: posView, componentType: 5126, count: vertices, type: 'VEC3', min: mins, max: maxs },
    { bufferView: idxView, componentType: 5125, count: idx.length, type: 'SCALAR' },
  ];
  const attributes: Record<string, number> = { POSITION: 0 };
  if (o.texture) { accessors.push({ bufferView: uvView, componentType: 5126, count: vertices, type: 'VEC2' }); attributes.TEXCOORD_0 = 2; }
  const [r, g, b] = o.color ?? [0.02, 0.02, 0.02];
  const gltf = {
    asset: { version: '2.0', generator: 'open-oca test stick figure' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'stick' }],
    meshes: [{ primitives: [{ attributes, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [r, g, b, 1], metallicFactor: 0, roughnessFactor: 1, ...(o.texture ? { baseColorTexture: { index: 0 } } : {}) } }],
    ...(o.texture ? { textures: [{ source: 0 }] } : {}),
    ...(images.length ? { images } : {}),
    accessors, bufferViews: views.map(v => ({ buffer: 0, ...v })), buffers: [{ byteLength: length }],
    ...(o.extensionsRequired?.length ? { extensionsUsed: [...o.extensionsRequired], extensionsRequired: [...o.extensionsRequired] } : {}),
  };
  let json = strToU8(JSON.stringify(gltf));
  const jsonPad = (4 - (json.length % 4)) % 4;
  if (jsonPad) { const p = new Uint8Array(json.length + jsonPad).fill(0x20); p.set(json); json = p; }
  const total = 12 + 8 + json.length + 8 + length;
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  out.set(strToU8('glTF'), 0); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, json.length, true); out.set(strToU8('JSON'), 16); out.set(json, 20);
  let at = 20 + json.length;
  dv.setUint32(at, length, true); out.set(strToU8('BIN\0'), at + 4); at += 8;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** The triangles of the plain stick man (head 96, five limbs of 12). */
export const STICK_TRIANGLES = 96 + 5 * 12;

/**
 * The files of a pack derived from `openoca` with `count` stick men (ids `stick-1`…),
 * path → bytes, as a test hands them to `loadPack`.
 */
export function stickPackFiles(count = 2, o: StickOptions = {}, id = 'stick-figures'): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  files.set('pack.json', strToU8(JSON.stringify({
    game_version: '0.1.0', id, version: '1.0.0', name: 'Stick figures', license: 'CC0-1.0',
    default_language: 'en', base: { id: 'openoca', min_version: '1.0.0' },
  }, null, 2)));
  const list = Array.from({ length: count }, (_, i) => ({ id: `stick-${i + 1}`, name: `Stick ${i + 1}`, model: `figures/stick-${i + 1}.glb` }));
  files.set('figures.json', strToU8(JSON.stringify(list, null, 2)));
  for (const f of list) files.set(f.model, stickFigureGlb(o));
  return files;
}

/** The same pack as zip bytes, for the screens that load a file. */
export function stickPackZip(count = 2, o: StickOptions = {}, id = 'stick-figures'): Uint8Array {
  return zipSync(Object.fromEntries(stickPackFiles(count, o, id)));
}
