// Stage 1 of the validator: the container (design/gdd/pack-format.md, rule 1;
// ADR-0002, Implementation Guidelines). Paths, extensions and the bytes of every
// asset are checked before any JSON is read.

import { readJson, type JsonValue } from './json';
import type { ProblemList } from './problems';
import { checkSvg } from './svg';

/**
 * A track the game ships beside its page instead of inside it (GDD 23 rule 2): its address and its
 * length in bytes, the only thing of a track that counts in the pack's hash.
 */
export interface RemoteFile {
  readonly url: string;
  readonly length: number;
}

/** One file of a pack: its bytes, or where they are. Only audio may be remote. */
export type PackFile = Uint8Array | RemoteFile;

/** The files of a pack as GDD 3 hands them over: path → bytes, or the address of a track. */
export type PackFiles = ReadonlyMap<string, PackFile>;

/** The bytes of a file that is not a track; a remote one has none, and `checkContainer` refuses it. */
export function bytesOf(file: PackFile | undefined): Uint8Array {
  return file instanceof Uint8Array ? file : new Uint8Array(0);
}

/** The extensions a pack may contain; the list grows only when a GDD adds a format. */
export const ALLOWED_EXTENSIONS = ['.json', '.glb', '.png', '.svg', '.woff2', '.mp3', '.ogg'] as const;

/** The audio formats (GDD 23 rule 2): every browser plays both. */
export const AUDIO_FILE = /\.(mp3|ogg)$/;

const PATH_CHARS = /^[a-z0-9_\-./]+$/;

/**
 * Finds the pack root: the files themselves when `pack.json` is at the top, or
 * the content of the only top-level folder that holds one (a zip of `mio_pack/`).
 * Returns null, with one `pack_json_missing` error, when there is none.
 */
export function findRoot(files: PackFiles, problems: ProblemList): Map<string, PackFile> | null {
  if (files.has('pack.json')) return new Map(files);
  const tops = new Set([...files.keys()].map(p => p.split('/')[0]));
  if (tops.size === 1) {
    const [top] = tops;
    if (files.has(`${top}/pack.json`)) {
      const prefix = `${top}/`;
      return new Map([...files].filter(([p]) => p.startsWith(prefix)).map(([p, b]) => [p.slice(prefix.length), b]));
    }
  }
  problems.error('pack.json', '', 'pack_json_missing');
  return null;
}

/** Checks every path and every asset's bytes. Returns the paths that are safe to read further. */
export function checkContainer(files: PackFiles, problems: ProblemList): Set<string> {
  const ok = new Set<string>();
  const lower = new Map<string, string>();
  for (const [path, bytes] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (!pathIsSafe(path)) { problems.error(path, '', 'bad_path'); continue; }
    const folded = path.toLowerCase();
    if (lower.has(folded)) { problems.error(path, '', 'path_case_clash', { other: lower.get(folded)! }); continue; }
    lower.set(folded, path);
    const ext = ALLOWED_EXTENSIONS.find(e => path.endsWith(e));
    if (!ext) { problems.error(path, '', 'bad_extension', { allowed: ALLOWED_EXTENSIONS.join(', ') }); continue; }
    // The game's own track, not downloaded yet: there are no bytes to look at.
    if (!(bytes instanceof Uint8Array)) { if (AUDIO_FILE.test(path)) ok.add(path); else problems.error(path, '', 'bad_signature'); continue; }
    const signatureCode = checkSignature(ext, bytes);
    if (signatureCode) { problems.error(path, '', signatureCode); continue; }
    if (ext === '.svg') {
      for (const p of checkSvg(bytes)) problems.error(path, p.path, p.code, p.params);
      if (problems.hasErrors(path)) continue;
    }
    ok.add(path);
  }
  return ok;
}

/** Only lowercase letters, digits, `_ - . /`; no `..`, no absolute path, no hidden file, NFC. */
export function pathIsSafe(path: string): boolean {
  if (!PATH_CHARS.test(path) || path.normalize('NFC') !== path) return false;
  if (path.startsWith('/') || path.endsWith('/')) return false;
  return path.split('/').every(seg => seg !== '' && seg !== '.' && seg !== '..' && !seg.startsWith('.'));
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The problem code when the bytes do not match the extension, or null. */
function checkSignature(ext: string, b: Uint8Array): string | null {
  const ascii = (at: number, n: number): string => String.fromCharCode(...b.subarray(at, at + n));
  switch (ext) {
    case '.png':
      return b.length >= 16 && PNG_SIGNATURE.every((v, i) => b[i] === v) && ascii(12, 4) === 'IHDR' ? null : 'bad_signature';
    case '.woff2':
      return b.length >= 4 && ascii(0, 4) === 'wOF2' ? null : 'bad_signature';
    case '.glb':
      return checkGlb(b);
    case '.ogg':
      return b.length >= 4 && ascii(0, 4) === 'OggS' ? null : 'bad_signature';
    case '.mp3':
      // An ID3 tag first, or straight an MPEG audio frame (11 sync bits).
      return b.length >= 3 && (ascii(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) ? null : 'bad_signature';
    default:
      return null;
  }
}

/** A GLB: `glTF`, version 2, declared length = real length, a JSON chunk with no external or data URI. */
function checkGlb(b: Uint8Array): string | null {
  if (b.length < 20) return 'bad_signature';
  const u32 = (at: number): number => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'glTF' || u32(4) !== 2 || u32(8) !== b.length) return 'bad_signature';
  const chunkLength = u32(12);
  if (String.fromCharCode(b[16], b[17], b[18], b[19]) !== 'JSON' || 20 + chunkLength > b.length) return 'bad_signature';
  const { value } = readJson(b.subarray(20, 20 + chunkLength));
  if (value === undefined || value === null || typeof value !== 'object' || Array.isArray(value)) return 'bad_signature';
  const hasUri = (list: JsonValue | undefined): boolean =>
    Array.isArray(list) && list.some(x => x !== null && typeof x === 'object' && !Array.isArray(x) && Object.hasOwn(x, 'uri'));
  return hasUri(value.buffers) || hasUri(value.images) ? 'glb_external_uri' : null;
}
