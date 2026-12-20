// design/gdd/pack-format.md, rule 13 (AC-31, AC-32): figures in a pack and the checks on their models.
import { describe, expect, it } from 'vitest';
import { imageSize, inspectGlb, loadPack, type PackFiles } from '../../../../src/game/pack';
import { bundledPackFiles } from '../../../../src/play/bundled-pack';
import { checkerPng, STICK_TRIANGLES, stickFigureGlb, stickPackFiles } from '../../../shared/stick-figure';

const OPTS = { gameVersion: '1.1.1', language: 'en', bases: (id: string): PackFiles | undefined => (id === 'openoca' ? bundledPackFiles('openoca') : undefined) } as const;
const enc = (v: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(v));
const errorsOf = (r: ReturnType<typeof loadPack>) => r.problems.filter(p => p.severity === 'error').map(p => [p.file, p.code]);

describe('the stick figure the tests use', () => {
  it('reads back with its triangles, no image and no required extension', () => {
    expect(inspectGlb(stickFigureGlb())).toEqual({ triangles: STICK_TRIANGLES, images: [], extensionsRequired: [] });
  });

  it('reads back its texture size when it has one', () => {
    expect(inspectGlb(stickFigureGlb({ texture: 64 }))?.images).toEqual([{ mime: 'image/png', width: 64, height: 64 }]);
  });
});

describe('imageSize reads the size from the header', () => {
  it('gives a PNG its width and height', () => {
    expect(imageSize(checkerPng(16))).toEqual({ mime: 'image/png', width: 16, height: 16 });
  });

  it('gives a JPEG the size of its first frame header', () => {
    // SOI, an APP0 segment of 4 bytes, SOF0 with height 300 and width 500.
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x01, 0xf4, 0x03]);
    expect(imageSize(jpeg)).toEqual({ mime: 'image/jpeg', width: 500, height: 300 });
  });

  it('gives null for bytes that are neither', () => {
    expect(imageSize(new Uint8Array([1, 2, 3, 4, 5]))).toBeNull();
  });
});

describe('figures in a pack (GDD 2 rule 13)', () => {
  it('AC-31: a derived pack with only pack.json, figures.json and two models is valid, with the figures in list order', () => {
    const r = loadPack(stickPackFiles(2), OPTS);
    expect(errorsOf(r)).toEqual([]);
    expect(r.ok && r.pack.figures.map(f => [f.id, f.model])).toEqual([['stick-1', 'figures/stick-1.glb'], ['stick-2', 'figures/stick-2.glb']]);
    expect(r.ok && r.pack.file('figures/stick-1.glb')?.length).toBeGreaterThan(0);
  });

  it('the openoca pack itself has no figures', () => {
    const r = loadPack(bundledPackFiles('openoca'), OPTS);
    expect(r.ok && r.pack.figures).toEqual([]);
  });

  it('AC-32: each broken model gives its own error with its path', () => {
    const files = stickPackFiles(0);
    const bad: Record<string, Uint8Array> = {
      'figures/dense.glb': stickFigureGlb({ triangles: 3001 }),
      'figures/two-images.glb': stickFigureGlb({ texture: 16, extraImages: 1 }),
      'figures/big-image.glb': stickFigureGlb({ texture: 2048 }),
      'figures/draco.glb': stickFigureGlb({ extensionsRequired: ['KHR_draco_mesh_compression'] }),
    };
    for (const [path, bytes] of Object.entries(bad)) files.set(path, bytes);
    files.set('figures.json', enc(Object.keys(bad).map(model => ({ id: model.slice(8, -4), name: 'x', model }))));
    files.set('figures/nobody.glb', stickFigureGlb());
    const r = loadPack(files, OPTS);
    expect(errorsOf(r).sort()).toEqual([
      ['figures/big-image.glb', 'figure_image_too_big'],
      ['figures/dense.glb', 'figure_too_many_triangles'],
      ['figures/draco.glb', 'figure_extension'],
      ['figures/two-images.glb', 'figure_too_many_images'],
    ]);
    expect(r.problems.filter(p => p.severity === 'warning').map(p => [p.file, p.code])).toContainEqual(['figures/nobody.glb', 'unused_asset']);
  });

  it('a model at the limit passes: 3,000 triangles and a 1024 px texture', () => {
    const files = stickPackFiles(1);
    files.set('figures/stick-1.glb', stickFigureGlb({ triangles: 3000, texture: 1024 }));
    expect(errorsOf(loadPack(files, OPTS))).toEqual([]);
  });

  it('a model outside figures/, a missing one and an unknown key are errors in figures.json', () => {
    const files = stickPackFiles(1);
    files.set('figures.json', enc([
      { id: 'stick-1', name: 'One', model: 'figures/stick-1.glb' },
      { id: 'far', name: 'Far', model: 'themes/far.glb' },
      { id: 'gone', name: 'Gone', model: 'figures/gone.glb' },
      { id: 'odd', name: 'Odd', model: 'figures/stick-1.glb', scale: 2 },
    ]));
    expect(errorsOf(loadPack(files, OPTS))).toEqual([
      ['figures.json', 'figure_model_path'],
      ['figures.json', 'figure_model_missing'],
      ['figures.json', 'unknown_key'],
    ]);
  });

  it('a model whose bytes are not glTF is refused by the container', () => {
    const files = stickPackFiles(1);
    files.set('figures/stick-1.glb', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]));
    expect(errorsOf(loadPack(files, OPTS))).toEqual([['figures/stick-1.glb', 'bad_signature']]);
  });

  it('a derived pack over a derived pack merges the figures by id: same id merges, a new one goes at the end', () => {
    const middle = stickPackFiles(2, {}, 'middle');
    const top = new Map<string, Uint8Array>([
      ['pack.json', enc({ game_version: '0.1.0', id: 'top', version: '1.0.0', name: 'Top', license: 'CC0-1.0', default_language: 'en', base: { id: 'middle', min_version: '1.0.0' } })],
      ['figures.json', enc([{ id: 'stick-2', name: 'Renamed' }, { id: 'extra', name: 'Extra', model: 'figures/extra.glb' }])],
      ['figures/extra.glb', stickFigureGlb({ height: 1 })],
    ]);
    const r = loadPack(top, { ...OPTS, bases: id => (id === 'middle' ? middle : OPTS.bases(id)) });
    expect(errorsOf(r)).toEqual([]);
    expect(r.ok && r.pack.figures.map(f => [f.id, f.name])).toEqual([['stick-1', 'Stick 1'], ['stick-2', 'Renamed'], ['extra', 'Extra']]);
  });

  it('a figure name has an Italian translation in figures.it.json', () => {
    const files = stickPackFiles(1);
    files.set('figures.it.json', enc([{ id: 'stick-1', name: 'Omino 1' }]));
    const r = loadPack(files, OPTS);
    expect(errorsOf(r)).toEqual([]);
    expect(r.ok && r.pack.figures[0].name).toEqual({ en: 'Stick 1', it: 'Omino 1' });
  });

  it('a figure with a tint and its mask carries both; the mask is no unused asset', () => {
    const files = stickPackFiles(1, { texture: 16 });
    files.set('figures.json', enc([{ id: 'stick-1', name: 'One', model: 'figures/stick-1.glb', tint: '#5A8CE6', tint_mask: 'figures/stick-1.tint.png' }]));
    files.set('figures/stick-1.tint.png', checkerPng(16));
    const r = loadPack(files, OPTS);
    expect(r.problems.map(p => p.code)).toEqual([]);
    expect(r.ok && r.pack.figures[0]).toMatchObject({ tint: '#5a8ce6', tintMask: 'figures/stick-1.tint.png' });
  });

  it('a tint without a mask is a warning and the figure keeps its colours', () => {
    const files = stickPackFiles(1);
    files.set('figures.json', enc([{ id: 'stick-1', name: 'One', model: 'figures/stick-1.glb', tint: '#5a8ce6' }]));
    const r = loadPack(files, OPTS);
    expect(r.problems.map(p => [p.severity, p.code])).toEqual([['warning', 'figure_tint_no_mask']]);
    expect(r.ok && r.pack.figures[0].tintMask).toBeUndefined();
  });

  it('a broken tint is an error: a mask without tint, outside figures/, missing, not a PNG, too big; a bad colour or tolerance', () => {
    const files = stickPackFiles(1);
    const fig = (id: string, extra: object) => ({ id, name: id, model: 'figures/stick-1.glb', ...extra });
    files.set('figures.json', enc([
      fig('a', { tint_mask: 'figures/a.png' }),
      fig('b', { tint: '#5a8ce6', tint_mask: 'themes/b.png' }),
      fig('c', { tint: '#5a8ce6', tint_mask: 'figures/gone.png' }),
      fig('d', { tint: '#5a8ce6', tint_mask: 'figures/d.png' }),
      fig('e', { tint: '#5a8ce6', tint_mask: 'figures/e.png' }),
      fig('f', { tint: 'blue', tint_tolerance: 0 }),
    ]));
    files.set('figures/a.png', checkerPng(8));
    files.set('figures/d.png', stickFigureGlb()); // a .png path with glTF bytes inside
    files.set('figures/e.png', checkerPng(2048));
    const r = loadPack(files, OPTS);
    expect(r.problems.map(p => [p.file, p.path, p.code])).toEqual([
      ['figures/d.png', '', 'bad_signature'], // the container refuses the bytes before the figure looks at them
      ['figures.json', '[0].tint_mask', 'figure_mask_no_tint'],
      ['figures.json', '[1].tint_mask', 'figure_mask_path'],
      ['figures.json', '[2].tint_mask', 'figure_mask_missing'],
      ['figures.json', '[4].tint_mask', 'figure_mask_too_big'],
      ['figures.json', '[5].tint', 'bad_format'],
      ['figures.json', '[5].tint_tolerance', 'too_small'],
    ]);
  });
});
