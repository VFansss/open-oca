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
