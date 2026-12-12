// ADR-0002 (revised 2026-12-12): pack texts never become markup. Every write of markup in
// src/ goes through src/ui/safe-html.ts, whose `html` tag escapes what it is given; this
// test keeps any other innerHTML, outerHTML, insertAdjacentHTML or document.write out.
import { describe, expect, it } from 'vitest';
import { loadSources, stripCommentsAndStrings } from './source';

/** The markup sinks the browser offers, as they appear in code. */
const SINKS = /\.(innerHTML|outerHTML|insertAdjacentHTML)\b|\bdocument\.write(ln)?\b|\bcreateContextualFragment\b/g;
const ALLOWED = 'src/ui/safe-html.ts';

/** Each sink used in `src` as code (not in a comment or a string), with its line. */
function sinks(src: string): { line: number; name: string }[] {
  const code = stripCommentsAndStrings(src);
  return [...code.matchAll(SINKS)].map(m => ({ line: code.slice(0, m.index).split('\n').length, name: m[0] }));
}

describe('markup sinks', () => {
  it('finds a sink in code and ignores one in a comment or a string', () => {
    expect(sinks('el.innerHTML = x;\n// el.innerHTML\nconst s = ".outerHTML";\ndocument.write(1);').map(s => s.name))
      .toEqual(['.innerHTML', 'document.write']);
  });

  it('are used only by safe-html.ts in src/', () => {
    // Arrange
    const files = [...loadSources()].filter(([f]) => f !== ALLOWED);

    // Act
    const found = files.flatMap(([file, src]) => sinks(src).map(s => `${file}:${s.line} ${s.name}`));

    // Assert
    expect(found).toEqual([]);
  });

  it('safe-html.ts still holds the one innerHTML write', () => {
    expect(sinks(loadSources().get(ALLOWED)!).map(s => s.name)).toEqual(['.innerHTML']);
  });
});
