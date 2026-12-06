// ADR-0003, Confine headless punto 3: the compiler does not stop `Date`,
// `Math.random` or async code in src/game/, so this test does.
import { describe, expect, it } from 'vitest';
import { findForbidden, loadSources, stripCommentsAndStrings } from './source';

const scan = (src: string): string[] => findForbidden('probe.ts', stripCommentsAndStrings(src)).map(v => v.name);

describe('forbidden API scan', () => {
  it('flags Date, Math.random and async in code', () => {
    // Arrange
    const src = [
      'export const now = Date.now();',
      'export const r = Math.random();',
      'export async function f() { await g(); }',
    ].join('\n');

    // Act
    const names = scan(src);

    // Assert
    expect(names).toEqual(['Date', 'Math.random', 'async', 'await']);
  });

  it('flags the browser globals and timers', () => {
    const src = 'document.title; setTimeout(f, 1); performance.now(); console.log(1); new Promise(r => r(1)); window.x; fetch(u);';
    expect(scan(src).sort()).toEqual(['Promise', 'console', 'document', 'fetch', 'performance', 'setTimeout', 'window']);
  });

  it('ignores names in comments, strings and template text', () => {
    const src = [
      '// Date and Math.random are banned here',
      '/* console.log(window) */',
      "const a = 'Date';",
      'const b = "await performance";',
      'const c = `setTimeout ${n} document`;',
    ].join('\n');
    expect(scan(src)).toEqual([]);
  });

  it('still flags code inside a template expression', () => {
    expect(scan('const s = `t=${Date.now()} done`;')).toEqual(['Date']);
  });

  it('ignores property accesses and longer identifiers', () => {
    const src = 'state.date; board.window; x.console; const updated = 1; const asyncSafe = 2; obj.Math.random; const Dated = 3;';
    expect(scan(src)).toEqual([]);
  });

  // Code review 2026-12-06: a quote inside a regular-expression literal opened a
  // "string" that blanked the rest of the line (src/game/pack/svg.ts has three).
  it('reads a regular-expression literal as a regex, not as a string', () => {
    expect(scan('const re = /"/; const t = Date.now();')).toEqual(['Date']);
    expect(scan("u.matchAll(/url\(['\"]?([^'\")]*)/gi); x.push(Date.now());")).toEqual(['Date']);
    expect(scan("const re = /[/'`]/g; console.log(re);")).toEqual(['console']);
  });

  it('still reads a slash after a value as a division', () => {
    expect(scan('const q = a / b; const r = (c) / 2 / Date.now();')).toEqual(['Date']);
    expect(scan("const s = x[1] / 2; const t = 'Date';")).toEqual([]);
  });

  it('ignores a forbidden name inside a regex', () => {
    expect(scan('const re = /Date|console/;')).toEqual([]);
  });

  it('reports the line of each use', () => {
    const v = findForbidden('probe.ts', stripCommentsAndStrings('const a = 1;\n\nconst b = Date.now();'));
    expect(v).toEqual([{ file: 'probe.ts', line: 3, name: 'Date' }]);
  });
});

describe('src/game', () => {
  it('reads the game sources', () => {
    const files = [...loadSources().keys()].filter(f => f.startsWith('src/game/'));
    expect(files.length).toBeGreaterThan(0);
  });

  it('uses no forbidden API', () => {
    // Arrange
    const game = [...loadSources()].filter(([f]) => f.startsWith('src/game/'));

    // Act
    const violations = game.flatMap(([file, src]) => findForbidden(file, stripCommentsAndStrings(src)));

    // Assert
    expect(violations).toEqual([]);
  });
});
