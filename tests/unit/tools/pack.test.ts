// design/gdd/asset-pipeline.md, rule 11 (AC-08, AC-09): npm run pack prepares the figures, keeps
// only the colour texture at 1024 px at most, and refuses a pack the game would refuse.
import { NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import { inspectGlb, loadPack, type PackFiles } from '../../../src/game/pack';
import { bundledPackFiles } from '../../../src/play/bundled-pack';
import { openZip } from '../../../src/play/zip';
import { buildPack, makeTintMask, prepareFigure } from '../../../tools/pack/build';
import sharp from 'sharp';
import { strToU8, unzipSync } from 'fflate';
import { checkerPng, stickFigureGlb, stickPackFiles } from '../../shared/stick-figure';

const load = { gameVersion: config.gameVersion, language: 'en', bases: (id: string): PackFiles | undefined => (id === 'openoca' ? bundledPackFiles('openoca') : undefined) } as const;
const opts = { load, limits: config.packLimits, ghost: { tuning: config.ai, limits: config.ghost.limits } };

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

  it('moves the mean of the dropped metal-roughness texture into the factors, so a cloth does not turn to metal', async () => {
    const io = new NodeIO();
    const doc = await io.readBinary(stickFigureGlb({ texture: 64 }));
    // glTF: roughness in green, metal in blue. A matte cloth: rough 0.8, no metal.
    const mr = new Uint8Array(await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 0, g: 204, b: 0 } } }).png().toBuffer());
    const material = doc.getRoot().listMaterials()[0];
    material.setMetallicFactor(1).setRoughnessFactor(1).setMetallicRoughnessTexture(doc.createTexture('mr').setImage(mr).setMimeType('image/png'));
    const after = (await io.readBinary(await prepareFigure(await io.writeBinary(doc)))).getRoot().listMaterials()[0];
    expect(after.getMetallicRoughnessTexture()).toBeNull();
    expect([after.getMetallicFactor(), after.getRoughnessFactor()]).toEqual([0, 0.8]);
  });

  it('keeps a JPEG colour texture as JPEG, brought to 1024 px', async () => {
    const io = new NodeIO();
    const doc = await io.readBinary(stickFigureGlb({ texture: 2048 }));
    const jpeg = new Uint8Array(await sharp(checkerPng(2048)).jpeg().toBuffer());
    doc.getRoot().listMaterials()[0].getBaseColorTexture()!.setImage(jpeg).setMimeType('image/jpeg');
    const after = inspectGlb(await prepareFigure(await io.writeBinary(doc)))!;
    expect(after.images).toEqual([{ mime: 'image/jpeg', width: 1024, height: 1024 }]);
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

  it('a figure with a tint gets its mask: white on the blue square of the texture, named in figures.json', async () => {
    const folder = stickPackFiles(1, { texture: 64, color: [1, 1, 1] });
    folder.set('figures.json', strToU8(JSON.stringify([{ id: 'stick-1', name: 'Stick 1', model: 'figures/stick-1.glb', tint: '#5a8ce6' }])));
    const r = await buildPack(folder, opts);
    expect(r.ok && r.warnings).toEqual([]);
    if (!r.ok) return;
    expect([...r.masks.keys()]).toEqual(['figures/stick-1.tint.png']);
    const zipped = unzipSync(r.zip);
    expect(JSON.parse(new TextDecoder().decode(zipped['figures.json']))[0].tint_mask).toBe('figures/stick-1.tint.png');
    // The checker: red top left, blue top right, yellow and green below; only blue is the tint.
    const { data, info } = await sharp(zipped['figures/stick-1.tint.png']).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([64, 64, 1]);
    const at = (x: number, y: number) => data[y * 64 + x];
    expect([at(48, 16), at(16, 16), at(16, 48), at(48, 48)]).toEqual([255, 0, 0, 0]);
  });

  it('ADR-0015 decision 3: a Ruleset that asks for a ghost challenge and does not suit one gets the game\'s own warning', async () => {
    // A small pack over openoca, so nothing big is zipped: only one of its Rulesets is its own.
    const folder = stickPackFiles(1, { texture: 16 });
    const own = JSON.parse(new TextDecoder().decode(bundledPackFiles('openoca')!.get('rulesets/coop-all.json')));
    folder.set('rulesets/coop-all.json', strToU8(JSON.stringify({ ...own, ghost_challenge: true })));
    const r = await buildPack(folder, { ...opts, ghost: { ...opts.ghost, limits: { ...opts.ghost.limits, pairs: 50 } } });
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    // The pack's own challenge suits: only the one asked for here is warned about.
    expect(r.warnings.filter(w => w.path === 'ghost_challenge').map(w => [w.code, w.file, w.params.reason])).toEqual([['ghost_challenge_unsuitable', 'rulesets/coop-all.json', 'luck_differs']]);
    expect(r.warnings.at(-1)!.message).toMatch(/the same in \d+% of the simulated pairs, 95% are needed/);
  });

  it('a mask already named in figures.json is kept as it is', async () => {
    const folder = stickPackFiles(1, { texture: 16 });
    const own = await makeTintMask(checkerPng(16), '#e65a5a');
    folder.set('figures.json', strToU8(JSON.stringify([{ id: 'stick-1', name: 'Stick 1', model: 'figures/stick-1.glb', tint: '#5a8ce6', tint_mask: 'figures/own.png' }])));
    folder.set('figures/own.png', own);
    const r = await buildPack(folder, opts);
    expect(r.ok && r.masks.size).toBe(0);
    expect(r.ok && unzipSync(r.zip)['figures/own.png']).toEqual(own);
  });
});
