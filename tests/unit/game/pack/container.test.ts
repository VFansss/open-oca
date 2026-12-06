// design/gdd/pack-format.md, rule 1; AC-02, AC-03, AC-04.
import { describe, expect, it } from 'vitest';
import { checkContainer, findRoot } from '../../../../src/game/pack/container';
import { ProblemList } from '../../../../src/game/pack/problems';
import { checkSvg } from '../../../../src/game/pack/svg';

const text = (s: string): Uint8Array => new TextEncoder().encode(s);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);

function codes(files: Record<string, Uint8Array>): Array<[string, string]> {
  const problems = new ProblemList('it');
  checkContainer(new Map(Object.entries(files)), problems);
  return problems.list.map(p => [p.file, p.code]);
}

describe('pack container', () => {
  it('AC-02: rejects a script, a parent path and an uppercase name, each by path', () => {
    const found = codes({ 'x.js': text(''), '../a.json': text('{}'), 'models/Pozzo.glb': text(''), 'pack.json': text('{}') });
    expect(found).toEqual(expect.arrayContaining([
      ['x.js', 'bad_extension'], ['../a.json', 'bad_path'], ['models/Pozzo.glb', 'bad_path'],
    ]));
    expect(found).toHaveLength(3);
  });

  it('AC-03: rejects text named .png and an svg with a script or an onload', () => {
    expect(codes({ 'a.png': text('not a png at all') })).toEqual([['a.png', 'bad_signature']]);
    expect(codes({ 'ok.png': PNG })).toEqual([]);
    const script = codes({ 'i.svg': text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') });
    expect(script).toContainEqual(['i.svg', 'svg_element']);
    const onload = codes({ 'j.svg': text('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><path d="M0 0"/></svg>') });
    expect(onload).toEqual([['j.svg', 'svg_attribute']]);
  });

  it('AC-04: a single top folder is the root; two folders give one pack_json_missing', () => {
    const one = new ProblemList('it');
    const root = findRoot(new Map([['mio_pack/pack.json', text('{}')], ['mio_pack/rules.json', text('{}')]]), one);
    expect([...root!.keys()].sort()).toEqual(['pack.json', 'rules.json']);
    expect(one.list).toEqual([]);

    const two = new ProblemList('it');
    expect(findRoot(new Map([['a/pack.json', text('{}')], ['b/pack.json', text('{}')]]), two)).toBeNull();
    expect(two.list.map(p => p.code)).toEqual(['pack_json_missing']);
  });

  it('two paths differing only by case clash', () => {
    expect(codes({ 'a.json': text('{}'), 'a.JSON': text('{}') }).map(c => c[1])).toContain('bad_path');
  });
});

describe('svg allowlist', () => {
  it('accepts a plain icon with an internal gradient reference', () => {
    const svg = '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/></svg>';
    expect(checkSvg(text(svg))).toEqual([]);
  });

  it('rejects external references, javascript links, doctypes and custom entities', () => {
    const svg = '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg"><use href="http://x/y.svg#a"/><rect fill="url(http://x)"/><a href="javascript:x"/>&custom;</svg>';
    const found = checkSvg(text(svg)).map(p => p.code);
    expect(found).toContain('svg_doctype');
    expect(found.filter(c => c === 'svg_reference').length).toBeGreaterThanOrEqual(3);
  });

  it('reports a tag left open', () => {
    expect(checkSvg(text('<svg xmlns="http://www.w3.org/2000/svg"><g>')).map(p => p.code)).toEqual(['svg_syntax']);
  });
});

/** A minimal GLB: header, a JSON chunk with `json`, the declared total length; `patch` changes one thing. */
function glb(json: object, patch: { version?: number; length?: number } = {}): Uint8Array {
  let body = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (body.length % 4)) % 4;
  body = new Uint8Array([...body, ...new Array(pad).fill(0x20)]);
  const total = 12 + 8 + body.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  out.set([0x67, 0x6c, 0x54, 0x46], 0); // glTF
  view.setUint32(4, patch.version ?? 2, true);
  view.setUint32(8, patch.length ?? total, true);
  view.setUint32(12, body.length, true);
  out.set([0x4a, 0x53, 0x4f, 0x4e], 16); // JSON
  out.set(body, 20);
  return out;
}

describe('pack container: paths and signatures (story pack-format 001)', () => {
  it('a backslash, a NUL, a name not in NFC and .. are each bad_path on that path', () => {
    for (const path of ['models\\pozzo.glb', 'a' + String.fromCharCode(0) + '.json', 'caffe' + String.fromCharCode(0x301) + '.png', 'themes/../pack.json']) {
      expect(codes({ [path]: PNG }), JSON.stringify(path)).toEqual([[path, 'bad_path']]);
    }
  });

  it('a PNG without IHDR, a WOFF2 without wOF2 and a GLB with the wrong version or length are bad_signature', () => {
    const noIhdr = PNG.slice(); noIhdr.set([0x49, 0x44, 0x41, 0x54], 12); // IDAT where IHDR must be
    expect(codes({ 'a.png': noIhdr })).toEqual([['a.png', 'bad_signature']]);
    expect(codes({ 'f.woff2': text('wOFF....') })).toEqual([['f.woff2', 'bad_signature']]);
    expect(codes({ 'f.woff2': text('wOF2....') })).toEqual([]);
    expect(codes({ 'v.glb': glb({ asset: { version: '2.0' } }, { version: 1 }) })).toEqual([['v.glb', 'bad_signature']]);
    expect(codes({ 'l.glb': glb({ asset: { version: '2.0' } }, { length: 999 }) })).toEqual([['l.glb', 'bad_signature']]);
  });

  it('a GLB with a uri in buffers or images, data: too, is glb_external_uri; one all inside is fine', () => {
    expect(codes({ 'b.glb': glb({ asset: { version: '2.0' }, buffers: [{ uri: 'x.bin', byteLength: 4 }] }) })).toEqual([['b.glb', 'glb_external_uri']]);
    expect(codes({ 'i.glb': glb({ asset: { version: '2.0' }, images: [{ uri: 'data:image/png;base64,AAAA' }] }) })).toEqual([['i.glb', 'glb_external_uri']]);
    expect(codes({ 'ok.glb': glb({ asset: { version: '2.0' }, buffers: [{ byteLength: 4 }] }) })).toEqual([]);
  });
});
