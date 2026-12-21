// design/gdd/pack-loading.md, rules 2 and 3 (AC-01 to AC-03): opening a pack zip within its limits.
import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { openZip } from '../../../src/play/zip';
import { loadPack } from '../../../src/game/pack';
import { config } from '../../../src/config';
import { fixture, files } from '../game/pack/fixture';

const L = config.packLimits;
const MB = 1024 * 1024;
const zip = (entries: Record<string, Uint8Array>, level: 0 | 9 = 9): Uint8Array => zipSync(entries, { level });

describe('openZip', () => {
  it('AC-01: a pack zipped (in a top folder, with macOS junk) gives the same pack hash as its folder', () => {
    const folder = files(fixture());
    const zipped = zip({
      ...Object.fromEntries([...folder].map(([p, b]) => [`mio-pack/${p}`, b])),
      '__MACOSX/mio-pack/._pack.json': new Uint8Array([1, 2]),
      'mio-pack/.DS_Store': new Uint8Array([0]),
    });
    const opened = openZip(zipped, L);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const a = loadPack(folder, { gameVersion: '0.1.0', language: 'it' });
    const b = loadPack(opened.files, { gameVersion: '0.1.0', language: 'it' });
    expect(a.ok && b.ok && a.hash === b.hash).toBe(true);
  });

  it('AC-02: a file that expands past 8 MB is one file_too_big, found before decompressing', () => {
    const r = openZip(zip({ 'pack/models/big.glb': new Uint8Array(L.fileMb * MB + 1) }), L);
    expect(r).toEqual({ ok: false, problem: { code: 'file_too_big', file: 'pack/models/big.glb', params: { max_mb: L.fileMb } } });
  });

  it('a JSON file has the lower 1 MB limit', () => {
    const r = openZip(zip({ 'events.json': new Uint8Array(L.jsonMb * MB + 1).fill(32) }, 0), L);
    expect(r.ok === false && r.problem.code).toBe('file_too_big');
  });

  it('AC-03: a zip over the zip limit (64 MB) is one pack_too_big', () => {
    const r = openZip(new Uint8Array(L.zipMb * MB + 1), L);
    expect(r).toEqual({ ok: false, problem: { code: 'pack_too_big', file: '', params: { max_mb: L.zipMb } } });
  });

  it('too many files, a suspicious compression and a broken zip each stop with their problem', () => {
    const many = Object.fromEntries(Array.from({ length: L.files + 1 }, (_, i) => [`f${i}.png`, new Uint8Array(1)]));
    expect(openZip(zip(many), L)).toMatchObject({ ok: false, problem: { code: 'too_many_files' } });
    expect(openZip(zip({ 'zeros.png': new Uint8Array(4 * MB) }), L)).toMatchObject({ ok: false, problem: { code: 'suspicious_compression', file: 'zeros.png' } });
    expect(openZip(new Uint8Array([1, 2, 3, 4]), L)).toMatchObject({ ok: false, problem: { code: 'bad_zip' } });
  });
});
