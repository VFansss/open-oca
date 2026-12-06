// The packs shipped with the game, as the validator receives them: path → bytes
// (design/gdd/pack-format.md, rule 1; ADR-0002, Decision 1). Vite reads the files
// at build time; opening zips and downloads is GDD 3's and not here yet.

const encoder = new TextEncoder();

// Every text file of the bundled packs; binary assets join when a pack ships one.
const TEXT_FILES = import.meta.glob('../../assets/openoca/packs/*/**/*.{json,svg}', {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

/** The ids of the packs shipped with the game (their folder names). */
export function bundledPackIds(): string[] {
  return [...new Set(Object.keys(TEXT_FILES).map(p => folderOf(p)[0]))].sort();
}

/** The files of one bundled pack, keyed by their path inside the pack. */
export function bundledPackFiles(id: string): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  for (const [path, text] of Object.entries(TEXT_FILES)) {
    const [pack, inner] = folderOf(path);
    if (pack === id) files.set(inner, encoder.encode(text));
  }
  return files;
}

function folderOf(globPath: string): [string, string] {
  const rest = globPath.slice(globPath.indexOf('/packs/') + '/packs/'.length);
  const slash = rest.indexOf('/');
  return [rest.slice(0, slash), rest.slice(slash + 1)];
}
