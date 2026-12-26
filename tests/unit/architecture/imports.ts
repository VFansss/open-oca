/**
 * The import rules of ADR-0003 as one pure function over a map of sources
 * (path relative to the project root → text). It reads every edge — `import`,
 * `import type`, `export … from`, `export * from` and `import()` with a literal
 * string — and checks the area table, the `index.ts` door of each `game/`
 * system, side-effect imports in `game/` and cycles between `game/` systems.
 *
 * `.json` files are leaves and `.d.ts` files are not nodes. A dynamic
 * `import(variable)` is invisible: a limit ADR-0003 accepts.
 */
import { AREA_IMPORTS, AREA_PACKAGES, type Area } from './rules';
import { stripComments } from './source';

/** One import as written in a file. */
export interface ImportEdge {
  specifier: string;
  /** `import './x'`: runs the module for its effects, binds nothing. */
  sideEffect: boolean;
}

/** One broken rule: the file, the specifier and which rule. */
export interface ImportViolation {
  file: string;
  specifier: string;
  rule: 'area' | 'package' | 'internal-path' | 'side-effect' | 'unresolved' | 'cycle' | 'system-folder';
  detail: string;
}

const FROM = /\b(?:import|export)\b[^;'"`]*?\bfrom\s*(['"])([^'"]+)\1/g;
const BARE = /\bimport\s*(['"])([^'"]+)\1/g;
const DYNAMIC = /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g;

/** Every import specifier in a file, read before strings are blanked so none is lost. */
export function extractImports(src: string): ImportEdge[] {
  const code = stripComments(src);
  const edges: ImportEdge[] = [];
  for (const m of code.matchAll(FROM)) edges.push({ specifier: m[2], sideEffect: false });
  for (const m of code.matchAll(BARE)) edges.push({ specifier: m[2], sideEffect: true });
  for (const m of code.matchAll(DYNAMIC)) edges.push({ specifier: m[2], sideEffect: false });
  return edges;
}

/** The room server's protocols, outside src/: the rooms' (ADR-0013) and the ghosts' (ADR-0015); play/ may import them. */
export const SERVER_PROTOCOLS: readonly string[] = ['server/src/core/protocol', 'server/src/core/ghost-protocol'];

/** Joins a relative specifier onto the importing file's folder (`src/ui/hud.ts` + `../game/pack` → `src/game/pack`). */
function join(fromFile: string, spec: string): string {
  const parts = fromFile.split('/').slice(0, -1);
  for (const seg of spec.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}

/** The source file a relative specifier names, `'json'` for a data leaf, or `null` when none exists. */
export function resolve(fromFile: string, spec: string, files: ReadonlySet<string>): string | 'json' | null {
  if (spec.endsWith('.json')) return 'json';
  const base = join(fromFile, spec.replace(/\.(js|ts)$/, ''));
  for (const candidate of [`${base}.ts`, `${base}/index.ts`]) if (files.has(candidate)) return candidate;
  return null;
}

/** The area of a source file (`src/ui/hud.ts` → `ui`); `null` outside `src/`. */
export function areaOf(file: string): Area | null {
  const parts = file.split('/');
  if (parts[0] !== 'src') return null;
  if (parts.length === 2) return 'root';
  const folder = parts[1];
  return (['game', 'play', 'ui', 'world', 'utils'] as const).find(a => a === folder) ?? null;
}

/** The `game/` system a file belongs to: its folder under `src/game/`; `null` for anything else. */
export function systemOf(file: string): string | null {
  const parts = file.split('/');
  if (parts[0] !== 'src' || parts[1] !== 'game' || parts.length < 4) return null;
  return parts[2];
}

/** True when `target` is the public door of its system: `game/<s>/index.ts`. */
function isSystemDoor(target: string): boolean {
  const parts = target.split('/');
  return parts.length === 4 && parts[3] === 'index.ts';
}

/** True for a source file directly in `src/game/`: every system has its own folder (ADR-0003). */
function isFlatGameFile(file: string): boolean {
  const parts = file.split('/');
  return parts.length === 3 && parts[0] === 'src' && parts[1] === 'game';
}

const packageName = (spec: string): string =>
  spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];

/** Checks every import of every source against the ADR-0003 rules. */
export function checkImports(sources: ReadonlyMap<string, string>): ImportViolation[] {
  const files = new Set([...sources.keys()].filter(f => !f.endsWith('.d.ts')));
  const violations: ImportViolation[] = [];
  const systemEdges = new Map<string, Set<string>>();

  for (const file of [...files].sort()) {
    const area = areaOf(file);
    if (area === null) continue;
    if (isFlatGameFile(file)) violations.push({ file, specifier: '', rule: 'system-folder', detail: 'a game/ file belongs in its system folder, game/<system>/' });
    const system = systemOf(file);
    for (const { specifier, sideEffect } of extractImports(sources.get(file) ?? '')) {
      const v = (rule: ImportViolation['rule'], detail: string): void => {
        violations.push({ file, specifier, rule, detail });
      };
      if (sideEffect && area === 'game') v('side-effect', 'side-effect imports are not allowed in game/');

      if (!specifier.startsWith('.')) {
        if (area === 'root') continue;
        const allowedPackages: readonly string[] = AREA_PACKAGES[area];
        const pkg = packageName(specifier);
        if (!allowedPackages.includes(specifier) && !allowedPackages.includes(pkg)) v('package', `${area}/ may not import the package '${specifier}'`);
        continue;
      }

      // The room server's protocols (ADR-0013, ADR-0015): files with no imports, shared with the
      // server so both speak the same frames; only play/'s relay and ghost clients read them.
      if (SERVER_PROTOCOLS.includes(join(file, specifier.replace(/\.(js|ts)$/, '')))) {
        if (area !== 'play') v('area', `${area}/ may not import the server's protocol: play/ only`);
        continue;
      }
      const target = resolve(file, specifier, files);
      if (target === 'json') continue;
      if (target === null) {
        v('unresolved', 'no source file at this path');
        continue;
      }
      const targetArea = areaOf(target);
      const isConfig = target === 'src/config.ts';
      const allowedAreas: readonly (Area | 'config')[] = AREA_IMPORTS[area];
      if (targetArea === null || !(allowedAreas.includes(targetArea) || (isConfig && allowedAreas.includes('config')) || (targetArea === area && area !== 'game'))) {
        v('area', `${area}/ may not import ${isConfig ? 'config' : targetArea}/`);
        continue;
      }
      const targetSystem = systemOf(target);
      if (targetSystem !== null && targetSystem !== system) {
        if (!isSystemDoor(target)) v('internal-path', `import game/${targetSystem} only through its index.ts`);
        if (system !== null) {
          const set = systemEdges.get(system) ?? new Set<string>();
          set.add(targetSystem);
          systemEdges.set(system, set);
        }
      }
    }
  }

  for (const cycle of findCycles(systemEdges)) {
    violations.push({ file: `src/game/${cycle[0]}`, specifier: '', rule: 'cycle', detail: cycle.join(' → ') });
  }
  return violations;
}

/** Every cycle in a directed graph, each listed once from its smallest node (depth-first search). */
export function findCycles(edges: ReadonlyMap<string, ReadonlySet<string>>): string[][] {
  const cycles = new Map<string, string[]>();
  const nodes = [...new Set([...edges.keys(), ...[...edges.values()].flatMap(s => [...s])])].sort();
  const visit = (node: string, path: string[]): void => {
    for (const next of [...(edges.get(node) ?? [])].sort()) {
      const at = path.indexOf(next);
      if (at !== -1) {
        const loop = path.slice(at);
        const start = loop.indexOf([...loop].sort()[0]);
        const canonical = [...loop.slice(start), ...loop.slice(0, start)];
        cycles.set(canonical.join('>'), [...canonical, canonical[0]]);
      } else {
        visit(next, [...path, next]);
      }
    }
  };
  for (const n of nodes) visit(n, [n]);
  return [...cycles.values()];
}
