// Opening a pack zip chosen by the player (design/gdd/pack-loading.md, rules 2 and 3).
// The sizes the zip declares are checked before anything is decompressed, and the real
// sizes after: the first limit passed stops the opening with one problem, so a zip bomb
// never fills the memory. Folders, hidden files and macOS metadata are skipped.

import { unzipSync, type UnzipFileInfo } from 'fflate';
import type { PackLimits } from '../config';

/** Why a zip was refused: one problem code with its params (GDD 2's format). */
export interface ZipProblem {
  readonly code: 'bad_zip' | 'pack_too_big' | 'file_too_big' | 'too_many_files' | 'suspicious_compression';
  readonly file: string;
  readonly params: Readonly<Record<string, string | number>>;
}

/** The files of the zip, path → bytes, or the one problem that stopped it. */
export type ZipResult = { readonly ok: true; readonly files: Map<string, Uint8Array> } | { readonly ok: false; readonly problem: ZipProblem };

const MB = 1024 * 1024;

/** True for an entry that is not a pack file: a folder, a hidden file or macOS metadata. */
const skipped = (name: string): boolean => name.endsWith('/') || name.split('/').some(part => part.startsWith('.') || part === '__MACOSX');

/** The most a file may weigh decompressed: JSON files have their own, lower limit. */
const fileLimit = (name: string, l: PackLimits): number => (name.toLowerCase().endsWith('.json') ? l.jsonMb : l.fileMb);

/** Opens a zip within the limits. */
export function openZip(bytes: Uint8Array, limits: PackLimits): ZipResult {
  const fail = (code: ZipProblem['code'], file: string, params: ZipProblem['params']): ZipResult => ({ ok: false, problem: { code, file, params } });
  if (bytes.length > limits.zipMb * MB) return fail('pack_too_big', '', { max_mb: limits.zipMb });

  // First pass: the declared sizes only; nothing is decompressed.
  const entries: UnzipFileInfo[] = [];
  try {
    unzipSync(bytes, { filter: f => { if (!skipped(f.name)) entries.push(f); return false; } });
  } catch {
    return fail('bad_zip', '', {});
  }
  if (entries.length > limits.files) return fail('too_many_files', '', { max: limits.files });
  let total = 0;
  for (const f of entries) {
    const max = fileLimit(f.name, limits);
    if (f.originalSize > max * MB) return fail('file_too_big', f.name, { max_mb: max });
    if (f.originalSize > limits.ratioFromKb * 1024 && f.originalSize > f.size * limits.compressionRatio) {
      return fail('suspicious_compression', f.name, { max: limits.compressionRatio });
    }
    total += f.originalSize;
    if (total > limits.totalMb * MB) return fail('pack_too_big', '', { max_mb: limits.totalMb });
  }

  // Second pass: decompress, and check that the real sizes keep to the declared ones.
  let out: Record<string, Uint8Array>;
  try {
    out = unzipSync(bytes, { filter: f => !skipped(f.name) });
  } catch {
    return fail('bad_zip', '', {});
  }
  const files = new Map<string, Uint8Array>();
  for (const [name, data] of Object.entries(out)) {
    const max = fileLimit(name, limits);
    if (data.length > max * MB) return fail('file_too_big', name, { max_mb: max });
    files.set(name, data);
  }
  return { ok: true, files };
}
