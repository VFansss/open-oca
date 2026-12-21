// The asset pipeline check (design/gdd/asset-pipeline.md, rule 8): what the repository
// may hold under assets/openoca/. A pure function over the packs' licences, the file
// list and the provenance entries, so the test runs it on the real repository and on
// made-up cases alike.

/** One entry of assets/provenance.yaml, as parsed. */
export type ProvenanceEntry = Record<string, string | boolean | Record<string, string>>;

/**
 * The free licences of rule 4, and the file licences each pack licence admits. CC-BY-3.0 is a
 * file licence only (the Marina track, 2026-12-21): attribution only, like CC-BY-4.0.
 */
export const PACK_LICENCES: Readonly<Record<string, readonly string[]>> = {
  'CC0-1.0': ['CC0-1.0'],
  'CC-BY-4.0': ['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0'],
  'CC-BY-SA-4.0': ['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0', 'CC-BY-SA-4.0'],
};

const PUBLIC = 'assets/openoca/';

/** The repository as the check sees it: paths from the project root, with `/`. */
export interface Repo {
  /** Pack folder (assets/<zone>/packs/<id>/) → its pack.json `license`. */
  readonly packs: ReadonlyMap<string, string>;
  /** Every file under assets/. */
  readonly files: readonly string[];
  readonly provenance: readonly ProvenanceEntry[];
}

/** The SPDX id of an entry's licence, written as a string or as `{ id }`. */
export const licenceOf = (e: ProvenanceEntry): string | undefined => {
  const l = e.licence;
  return typeof l === 'string' ? l : typeof l === 'object' ? l.id : undefined;
};

/** The problems of the repository, one line each naming the file or entry; empty when it passes. */
export function checkPipeline(repo: Repo): string[] {
  const out: string[] = [];
  for (const [dir, licence] of repo.packs) {
    if (dir.startsWith(PUBLIC) && !(licence in PACK_LICENCES)) out.push(`${dir}pack.json: licence ${licence} is not one of ${Object.keys(PACK_LICENCES).join(', ')}`);
  }
  const byPath = new Map(repo.provenance.map(e => [String(e.path), e]));
  for (const f of repo.files) {
    if (!f.startsWith(PUBLIC) || f.toLowerCase().endsWith('.json')) continue;
    const e = byPath.get(f);
    if (!e) { out.push(`${f}: no entry in assets/provenance.yaml`); continue; }
    const pack = [...repo.packs.keys()].find(dir => f.startsWith(dir));
    const fileLicence = licenceOf(e);
    if (pack) {
      const packLicence = repo.packs.get(pack)!;
      if (!(PACK_LICENCES[packLicence] ?? []).includes(fileLicence ?? '')) out.push(`${f}: licence ${fileLicence ?? 'none'} does not fit the pack's ${packLicence}`);
    }
  }
  const present = new Set(repo.files);
  for (const e of repo.provenance) {
    const path = String(e.path);
    for (const field of ['path', 'origin', 'licence', 'date', 'ships']) if (e[field] === undefined) out.push(`${path}: entry without ${field}`);
    if (e.origin === 'ai' && (e.tool === undefined || e.model === undefined)) out.push(`${path}: origin ai needs tool and model`);
    if (e.ships === true && e.placeholder === true) out.push(`${path}: a placeholder cannot ship`);
    if (e.ships === true && (licenceOf(e) ?? 'unknown') === 'unknown') out.push(`${path}: an unknown licence cannot ship`);
    if (e.placeholder === true && !/_ph\.[^./]+$/.test(path)) out.push(`${path}: a placeholder's name ends in _ph`);
    if (!present.has(path)) out.push(`${path}: the entry points to a file that does not exist`);
  }
  return out;
}

/**
 * Reads assets/provenance.yaml: a list of flat maps (`- key: value`), where a value is
 * a string, a boolean, or a one-line map `{a: b, c: d}`. Comments and blank lines are
 * skipped. Enough for the format described at the head of the file; anything else throws.
 */
export function parseProvenance(text: string): ProvenanceEntry[] {
  const entries: ProvenanceEntry[] = [];
  let cur: ProvenanceEntry | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, '').replace(/^#.*$/, '');
    if (!line.trim()) continue;
    const m = /^(\s*)(- )?([a-z_]+):\s*(.*)$/.exec(line);
    if (!m) throw new Error(`provenance.yaml: cannot read "${raw}"`);
    if (m[2]) { cur = {}; entries.push(cur); }
    if (!cur) throw new Error(`provenance.yaml: a field before the first entry: "${raw}"`);
    cur[m[3]] = value(m[4]);
  }
  return entries;
}

function value(v: string): string | boolean | Record<string, string> {
  const s = v.trim();
  if (s === 'true' || s === 'false') return s === 'true';
  if (s.startsWith('{') && s.endsWith('}')) {
    return Object.fromEntries(s.slice(1, -1).split(',').map(kv => kv.split(':')).map(([k, ...x]) => [k.trim(), unquote(x.join(':').trim())]));
  }
  return unquote(s);
}

const unquote = (s: string): string => (/^".*"$/.test(s) ? s.slice(1, -1) : s);
