// design/gdd/asset-pipeline.md (GDD 26), rule 8 and AC-01..AC-07: the repository's
// public assets have a free licence and a provenance entry. Files are read through
// Vite's import.meta.glob (no node:fs in tests).
import { describe, expect, it } from 'vitest';
import { checkPipeline, licenceOf, parseProvenance, type ProvenanceEntry, type Repo } from './pipeline';

const ROOT = '../../../';
const ALL = Object.keys(import.meta.glob('../../../assets/**/*')).map(p => p.slice(ROOT.length));
const MANIFESTS = import.meta.glob('../../../assets/*/packs/*/pack.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const PROVENANCE = import.meta.glob('../../../assets/provenance.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const GITIGNORE = import.meta.glob('../../../.gitignore', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** The repository as it is. */
function repo(): Repo {
  const packs = new Map(Object.entries(MANIFESTS).map(([p, text]) => [p.slice(ROOT.length).replace(/pack\.json$/, ''), (JSON.parse(text) as { license: string }).license]));
  return { packs, files: ALL, provenance: parseProvenance(Object.values(PROVENANCE)[0]) };
}

const entry = (path: string, extra: Partial<ProvenanceEntry> = {}): ProvenanceEntry =>
  ({ path, origin: 'you', licence: { id: 'CC-BY-4.0' }, date: '2026-12-06', ships: true, ...extra });
const PACK = 'assets/openoca/packs/openoca/';
const COIN = `${PACK}themes/openoca/ui/icon_coin.svg`;

describe('the asset pipeline (GDD 26, rule 8)', () => {
  it('AC-01: the repository passes; openoca is CC-BY-4.0 and no file lacks an entry', () => {
    const r = repo();
    expect(r.packs.get(PACK)).toBe('CC-BY-4.0');
    expect(checkPipeline(r)).toEqual([]);
  });

  it('AC-02: a new icon_coin.svg with no entry fails, naming the file', () => {
    const r = repo();
    expect(checkPipeline({ ...r, files: [...r.files, COIN] })).toEqual([`${COIN}: no entry in assets/provenance.yaml`]);
  });

  it('AC-03: an entry that ships and is a placeholder fails', () => {
    const r = repo();
    const ph = `${PACK}themes/openoca/ui/icon_coin_ph.svg`;
    const out = checkPipeline({ ...r, files: [...r.files, ph], provenance: [...r.provenance, entry(ph, { placeholder: true })] });
    expect(out).toEqual([`${ph}: a placeholder cannot ship`]);
  });

  it('AC-04: openoca with license proprietary fails; the same pack under assets/privato/ is not checked', () => {
    const r = repo();
    // Every file the pack ships then fits no licence either: today the soundtrack (GDD 23).
    const shipped = r.files.filter(f => f.startsWith(PACK) && !f.endsWith('.json'));
    const licence = (f: string): string => licenceOf(r.provenance.find(e => e.path === f)!)!;
    expect(checkPipeline({ ...r, packs: new Map([...r.packs, [PACK, 'proprietary']]) })).toEqual([
      `${PACK}pack.json: licence proprietary is not one of CC0-1.0, CC-BY-4.0, CC-BY-SA-4.0`,
      ...shipped.map(f => `${f}: licence ${licence(f)} does not fit the pack's proprietary`),
    ]);
    const priv = 'assets/privato/packs/openoca/';
    expect(checkPipeline({ ...r, packs: new Map([...r.packs, [priv, 'proprietary']]), files: [...r.files, `${priv}themes/x/ui/icon_coin.svg`] })).toEqual([]);
  });

  it('AC-05: a CC0-1.0 pack with a CC-BY-4.0 file fails, naming both licences', () => {
    const r = repo();
    const out = checkPipeline({ packs: new Map([[PACK, 'CC0-1.0']]), files: [...r.files, COIN], provenance: [...r.provenance, entry(COIN)] });
    // The CC-BY files the repository already ships (Christmas 2026-12-12; Marina, CC-BY-3.0, and
    // Mountain city, 2026-12-21) fail the same way.
    const byFiles = r.provenance.filter(e => typeof e.path === 'string' && e.path.startsWith(PACK) && (licenceOf(e) ?? '').startsWith('CC-BY-')).map(e => `${e.path}: licence ${licenceOf(e)} does not fit the pack's CC0-1.0`);
    expect(byFiles.map(f => f.split(': licence ')[1].split(' ')[0])).toEqual(expect.arrayContaining(['CC-BY-3.0', 'CC-BY-4.0']));
    expect(out).toEqual([...byFiles, `${COIN}: licence CC-BY-4.0 does not fit the pack's CC0-1.0`]);
  });

  it('AC-06: an entry with origin ai and no model fails', () => {
    const r = repo();
    const out = checkPipeline({ ...r, files: [...r.files, COIN], provenance: [...r.provenance, entry(COIN, { origin: 'ai', tool: 'Meshy' })] });
    expect(out).toEqual([`${COIN}: origin ai needs tool and model`]);
  });

  it('AC-07: git ignores every assets/ folder but openoca/', () => {
    const lines = Object.values(GITIGNORE)[0].split(/\r?\n/).map(l => l.trim());
    expect(lines).toContain('assets/*');
    expect(lines).toContain('!assets/openoca/');
    expect(lines.filter(l => l.startsWith('!assets/'))).toEqual(['!assets/openoca/']);
  });

  it('an entry for a deleted file fails, naming the entry; a placeholder with an unknown licence outside any pack may stay while it does not ship', () => {
    const r = repo();
    expect(checkPipeline({ ...r, provenance: [...r.provenance, entry(COIN)] })).toEqual([`${COIN}: the entry points to a file that does not exist`]);
    const draft = 'assets/openoca/drafts/rock_ph.glb';
    expect(checkPipeline({ ...r, files: [...r.files, draft], provenance: [...r.provenance, entry(draft, { licence: 'unknown', ships: false, placeholder: true })] })).toEqual([]);
  });

  it('reads the provenance format of the file head: flat fields, booleans and one-line maps', () => {
    const e = parseProvenance(`# head\n- path: assets/x.glb   # a model\n  origin: ai\n  tool: "Meshy"\n  model: meshy-5\n  licence: {id: CC0-1.0}\n  date: 2026-01-31\n  ships: false\n`);
    expect(e).toEqual([{ path: 'assets/x.glb', origin: 'ai', tool: 'Meshy', model: 'meshy-5', licence: { id: 'CC0-1.0' }, date: '2026-01-31', ships: false }]);
  });
});
