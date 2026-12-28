// Loading a pack that may derive from others (design/gdd/pack-loading.md, rules 4–9):
// find the chain of bases, check each version, merge from the full pack upward, then
// validate the result like any pack. Pure: the bases come from a lookup the caller gives.

import { bytesOf, findRoot, type PackFile, type PackFiles } from './container';
import { readJson, type JsonValue } from './json';
import { mergeFile } from './merge';
import { ProblemList, type Problem } from './problems';
import { compareSemver, parseSemver, validatePack, type Pack, type ValidateOptions } from './validate';

/** At most this many derived packs over a full one (rule 5). */
export const MAX_DERIVED_LEVELS = 3;

/** The data files merged by meaning (rule 6); every other file is replaced by path. */
const MERGED = new Set(['rules.json', 'attributes.json', 'tile_types.json', 'board.json', 'events.json', 'figures.json']);

/** A translation of `pack.json` (GDD 2 rule 3b): it belongs to the pack whose manifest it translates. */
const MANIFEST_TRANSLATION = /^pack\.[a-z]{2,3}(-[A-Za-z0-9]{2,8})*\.json$/;

/** A base pack in the chain under the loaded one: what a match record names (rule 9). */
export interface BaseRef {
  readonly id: string;
  readonly version: string;
}

/** Options: the validator's, and where to find a base pack by id (bundled or loaded this visit). */
export interface LoadOptions extends ValidateOptions {
  readonly bases?: (id: string) => PackFiles | undefined;
}

/** A loaded pack with its chain of bases (nearest first), or the problems that stop it. */
export type LoadResult =
  | { readonly ok: true; readonly pack: Pack; readonly hash: string; readonly problems: readonly Problem[]; readonly bases: readonly BaseRef[] }
  | { readonly ok: false; readonly problems: readonly Problem[] };

type Obj = { [key: string]: JsonValue };
const isObj = (v: JsonValue | undefined): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** One pack of the chain: its root files and parsed manifest. */
interface Link { readonly root: Map<string, PackFile>; readonly manifest: Obj }

/** Loads a pack: a full one is only validated; a derived one is merged over its bases first. */
export function loadPack(files: PackFiles, opts: LoadOptions): LoadResult {
  const problems = new ProblemList(opts.language);
  const fail = (): LoadResult => ({ ok: false, problems: problems.list });
  const top = link(files, problems);
  if (!top) return { ok: false, problems: [...problems.list, ...validatePack(files, opts).problems] };
  if (!isObj(top.manifest.base)) {
    const r = validatePack(files, opts);
    return r.ok ? { ...r, bases: [] } : r;
  }

  // The chain, from the loaded pack down to a full one (rules 4 and 5).
  const chain: Link[] = [top];
  const seen = new Set([String(top.manifest.id)]);
  for (let cur = top; isObj(cur.manifest.base);) {
    const want = cur.manifest.base;
    const id = String(want.id);
    if (seen.has(id) || chain.length > MAX_DERIVED_LEVELS) {
      problems.error('pack.json', 'base', 'base_chain', { id: String(top.manifest.id), max: MAX_DERIVED_LEVELS });
      return fail();
    }
    seen.add(id);
    const found = opts.bases?.(id);
    const next = found ? link(found, problems) : null;
    if (!next) { problems.error('pack.json', 'base.id', 'base_missing', { id }); return fail(); }
    const needed = parseSemver(String(want.min_version)), has = parseSemver(String(next.manifest.version));
    if (!needed || !has || has[0] !== needed[0] || compareSemver(has, needed) < 0) {
      problems.error('pack.json', 'base.min_version', 'base_incompatible', { id, needed: String(want.min_version), found: String(next.manifest.version) });
      return fail();
    }
    chain.push(next);
    cur = next;
  }

  // Merge from the full pack upward (rule 5); the result carries the loaded pack's manifest.
  const full = chain[chain.length - 1];
  const lang = typeof full.manifest.default_language === 'string' ? full.manifest.default_language : 'en';
  const merged = new Map(full.root);
  for (const derived of chain.slice(0, -1).reverse()) {
    for (const [path, bytes] of derived.root) {
      if (path === 'pack.json') continue;
      if (!MERGED.has(path)) { merged.set(path, bytes); continue; }
      const over = readJson(bytesOf(bytes)), under = merged.has(path) ? readJson(bytesOf(merged.get(path))) : { value: undefined, problems: [] };
      for (const p of over.problems) problems.error(path, p.path, p.code, p.params);
      if (over.value === undefined || over.problems.length > 0) return fail();
      merged.set(path, encode(mergeFile(path, under.value, over.value, lang)));
    }
  }
  // A derived pack is written in its master's language (decision of 2026-12-20): it may leave
  // `default_language` out, and one that names another language is an error.
  const own = top.manifest.default_language;
  if (top !== full && own !== undefined && own !== lang) {
    problems.error('pack.json', 'default_language', 'derived_language', { lang: String(own), base: String(full.manifest.id), base_lang: lang });
    return fail();
  }
  const { base: _base, ...manifest } = top.manifest;
  merged.set('pack.json', encode({ ...manifest, default_language: lang }));
  // The manifest is the loaded pack's: a base's translations of its own manifest (`pack.it.json`)
  // would translate another pack's name, and their ids would not match (GDD 2 rule 3b).
  for (const path of [...merged.keys()]) if (MANIFEST_TRANSLATION.test(path) && !top.root.has(path)) merged.delete(path);

  const r = validatePack(merged, opts);
  if (!r.ok) return r;
  const bases = chain.slice(1).map(l => ({ id: String(l.manifest.id), version: String(l.manifest.version) }));
  return { ...r, bases };
}

/** The root files and manifest of a pack, or null when it has no readable `pack.json` object. */
function link(files: PackFiles, problems: ProblemList): Link | null {
  const root = findRoot(files, new ProblemList('en'));
  if (!root) return null;
  const read = readJson(bytesOf(root.get('pack.json')));
  if (!isObj(read.value)) { if (read.problems.length === 0) problems.error('pack.json', '', 'wrong_type', {}); return null; }
  return { root, manifest: read.value };
}

const encoder = new TextEncoder();
function encode(v: JsonValue): Uint8Array {
  return encoder.encode(JSON.stringify(v, null, 2));
}
