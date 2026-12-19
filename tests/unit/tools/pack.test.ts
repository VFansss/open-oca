// design/gdd/asset-pipeline.md, rule 11 (AC-08, AC-09): npm run pack prepares the figures, keeps
// only the colour texture at 1024 px at most, and refuses a pack the game would refuse.
import { NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import { inspectGlb, loadPack, type PackFiles } from '../../../src/game/pack';
import { bundledPackFiles } from '../../../src/play/bundled-pack';
import { openZip } from '../../../src/play/zip';
import { buildPack, prepareFigure } from '../../../tools/pack/build';
import { checkerPng, stickFigureGlb, stickPackFiles } from '../../shared/stick-figure';

const load = { gameVersion: config.gameVersion, language: 'en', bases: (id: string): PackFiles | undefined => (id === 'openoca' ? bundledPackFiles('openoca') : undefined) } as const;
const opts = { load, limits: config.packLimits };

/** A stick figure with a 2048 px colour texture plus a normal and a metal-roughness one of 2048 px. */
async function threeTextureFigure(): Promise<Uint8Array> {
  const io = new NodeIO();
  const doc = await io.readBinary(stickFigureGlb({ texture: 2048 }));
  const material = doc.getRoot().listMaterials()[0];
  const extra = (name: string) => doc.createTexture(name).setImage(checkerPng(2048)).setMimeType('image/png');
  material.setNormalTexture(extra('normal')).setMetallicRoughnessTexture(extra('metal-roughness'));
  return io.writeBinary(doc);
}

describe('npm run pack (GDD 26 rule 11)', () => {
  it('keeps only the colour texture of a figure, brought to 1024 px', async () => {
    const before = await threeTextureFigure();
    expect(inspectGlb(before)?.images).toHaveLength(3);
    const after = inspectGlb(await prepareFigure(before))!;
    expect(after.images).toEqual([{ mime: 'image/png', width: 1024, height: 1024 }]);
  });

  it('AC-08: a pack with that figure zips into a valid pack, with the hash the game computes from the zip', async () => {
    const folder = stickPackFiles(1);
    folder.set('figures/stick-1.glb', await threeTextureFigure());
    folder.set('.DS_Store', new Uint8Array([0]));
    const r = await buildPack(folder, opts);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect([r.id, r.version]).toEqual(['stick-figures', '1.0.0']);
    const opened = openZip(r.zip, config.packLimits);
    expect(opened.ok && [...opened.files.keys()].sort()).toEqual(['figures.json', 'figures/stick-1.glb', 'pack.json']);
    const game = opened.ok ? loadPack(opened.files, load) : null;
    expect(game?.ok && game.hash).toBe(r.hash);
    expect(game?.ok && game.pack.figures.map(f => f.id)).toEqual(['stick-1']);
  });

  it('AC-09: a figure of 3,001 triangles is an error with its path, and there is no zip', async () => {
    const folder = stickPackFiles(1);
    folder.set('figures/stick-1.glb', stickFigureGlb({ triangles: 3001 }));
    const r = await buildPack(folder, opts);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.problems.filter(p => p.severity === 'error').map(p => [p.file, p.code])).toEqual([['figures/stick-1.glb', 'figure_too_many_triangles']]);
    expect('zip' in r).toBe(false);
  });
});
