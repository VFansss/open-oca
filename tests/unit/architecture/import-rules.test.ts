// ADR-0003, Regole di import: who may import whom, index.ts as the only door
// of a game/ system, no side-effect imports in game/, no cycles between systems.
import { describe, expect, it } from 'vitest';
import { checkImports, extractImports, findCycles } from './imports';
import { loadSources } from './source';

/** A small project: two game systems with their doors, plus the other areas. */
function project(extra: Record<string, string> = {}): Map<string, string> {
  return new Map(Object.entries({
    'src/game/rng/index.ts': 'export const rng = 1;',
    'src/game/rng/mulberry.ts': 'export const m = 1;',
    'src/game/pack/index.ts': "import { rng } from '../rng';\nexport const pack = rng;",
    'src/play/match.ts': "import { pack } from '../game/pack';",
    'src/ui/hud.ts': "import type { Config } from '../config';\nimport { pack } from '../game/pack/index';",
    'src/world/scene.ts': "import * as THREE from 'three';\nimport { pack } from '../game/pack';",
    'src/utils/sizes.ts': 'export const w = 1;',
    'src/config.ts': "import raw from '../data/config.json';",
    'src/main.ts': "import * as THREE from 'three';\nimport { hud } from './ui/hud';\nimport { scene } from './world/scene';",
    ...extra,
  }));
}

const rules = (extra: Record<string, string>): string[] => checkImports(project(extra)).map(v => `${v.rule} ${v.file}`);

describe('import extraction', () => {
  it('reads import, import type, export from, export * from and literal import()', () => {
    // Arrange
    const src = [
      "import { a } from './a';",
      "import type { B } from './b';",
      "export { c } from './c';",
      "export * from './d';",
      "const e = import('./e');",
      "import './f';",
      "import {\n  g,\n  h,\n} from './gh';",
      "// import { z } from './commented';",
    ].join('\n');

    // Act
    const edges = extractImports(src);

    // Assert
    expect(edges.map(e => `${e.specifier}${e.sideEffect ? ' (side effect)' : ''}`).sort()).toEqual(
      ['./a', './b', './c', './d', './e', './f (side effect)', './gh'],
    );
  });
});

describe('import rules', () => {
  it('passes a project that follows the table', () => {
    expect(checkImports(project())).toEqual([]);
  });

  it("lets play/ alone import the room server's protocols (ADR-0013, ADR-0015)", () => {
    expect(rules({ 'src/play/relay.ts': "import { RELAY_VERSION } from '../../server/src/core/protocol';" })).toEqual([]);
    expect(rules({ 'src/ui/bad.ts': "import { RELAY_VERSION } from '../../server/src/core/protocol';" })).toEqual(['area src/ui/bad.ts']);
    expect(rules({ 'src/play/bad.ts': "import { Room } from '../../server/src/core/room';" })).toEqual(['unresolved src/play/bad.ts']);
    expect(rules({ 'src/play/ghost-client.ts': "import { parseGhostView } from '../../server/src/core/ghost-protocol';" })).toEqual([]);
    expect(rules({ 'src/ui/bad.ts': "import { parseGhostView } from '../../server/src/core/ghost-protocol';" })).toEqual(['area src/ui/bad.ts']);
    expect(rules({ 'src/play/bad.ts': "import { Ghosts } from '../../server/src/core/ghosts';" })).toEqual(['unresolved src/play/bad.ts']);
  });

  it('flags three outside world/', () => {
    expect(rules({ 'src/ui/bad.ts': "import * as THREE from 'three';" })).toEqual(['package src/ui/bad.ts']);
  });

  it('flags game/ importing world/', () => {
    expect(rules({ 'src/game/rng/bad.ts': "import { scene } from '../../world/scene';" })).toEqual(['area src/game/rng/bad.ts']);
  });

  it('flags another system imported by its internal path', () => {
    expect(rules({ 'src/game/pack/bad.ts': "import { m } from '../rng/mulberry';" })).toEqual(['internal-path src/game/pack/bad.ts']);
  });

  it('flags a cycle between two systems', () => {
    expect(rules({ 'src/game/rng/back.ts': "import { pack } from '../pack';" })).toEqual(['cycle src/game/pack']);
  });

  it('counts type-only imports as edges for cycles', () => {
    expect(rules({ 'src/game/rng/back.ts': "import type { Pack } from '../pack';" })).toEqual(['cycle src/game/pack']);
  });

  it('flags a side-effect import in game/', () => {
    expect(rules({ 'src/game/rng/bad.ts': "import './mulberry';" })).toEqual(['side-effect src/game/rng/bad.ts']);
  });

  it('flags world/ and ui/ importing each other', () => {
    expect(rules({
      'src/ui/bad.ts': "import { scene } from '../world/scene';",
      'src/world/bad.ts': "import { hud } from '../ui/hud';",
    })).toEqual(['area src/ui/bad.ts', 'area src/world/bad.ts']);
  });

  it('flags a package in game/ outside the allowlist, and allows zod/mini', () => {
    expect(rules({
      'src/game/rng/ok.ts': "import { z } from 'zod/mini';",
      'src/game/rng/bad.ts': "import _ from 'lodash';",
    })).toEqual(['package src/game/rng/bad.ts']);
  });

  it('flags game/ importing config.ts', () => {
    expect(rules({ 'src/game/rng/bad.ts': "import { config } from '../../config';" })).toEqual(['area src/game/rng/bad.ts']);
  });

  // Code review 2026-12-06: a flat file in game/ passed as its own system's door.
  // Every system has its folder and its index.ts (ADR-0003, Implementation Guidelines).
  it('flags a file directly in game/, outside any system folder', () => {
    expect(rules({
      'src/game/util.ts': 'export const u = 1;',
      'src/game/rng/uses.ts': "import { u } from '../util';",
    })).toEqual(['system-folder src/game/util.ts']);
  });

  it('treats json files as leaves', () => {
    expect(rules({ 'src/game/rng/text.ts': "import t from '../../../data/strings.json';" })).toEqual([]);
  });
});

describe('cycle search', () => {
  it('finds each cycle once, from its smallest node', () => {
    const g = new Map([['b', new Set(['c'])], ['c', new Set(['a'])], ['a', new Set(['b'])], ['d', new Set(['a'])]]);
    expect(findCycles(g)).toEqual([['a', 'b', 'c', 'a']]);
  });
});

describe('src', () => {
  it('follows the import rules', () => {
    expect(checkImports(loadSources())).toEqual([]);
  });
});
