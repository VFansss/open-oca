// The packs shipped with the game, as the validator receives them: path → bytes
// (design/gdd/pack-format.md, rule 1; ADR-0002, Decision 1). Vite reads the files
// at build time; opening zips and downloads is GDD 3's and not here yet.

const encoder = new TextEncoder();

// Every text file of the bundled packs.
const TEXT_FILES = import.meta.glob('../../assets/openoca/packs/*/**/*.{json,svg}', {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

// The soundtracks (design/gdd/audio.md, rule 2): inlined as data URLs in every build, so the
// one-file build plays them from disk too (decision 2026-12-07: one file for now; GDD 27).
const AUDIO_FILES = import.meta.glob('../../assets/openoca/packs/*/**/*.{mp3,ogg}', {
  query: '?inline', import: 'default', eager: true,
}) as Record<string, string>;
/** Each track's bytes, decoded once on first use: a pack is validated more than once. */
const audioBytes = new Map<string, Uint8Array>();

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
  for (const [path, url] of Object.entries(AUDIO_FILES)) {
    const [pack, inner] = folderOf(path);
    if (pack !== id) continue;
    if (!audioBytes.has(path)) audioBytes.set(path, dataUrlBytes(url));
    files.set(inner, audioBytes.get(path)!);
  }
  return files;
}

/** The bytes of a base64 data URL. */
export function dataUrlBytes(url: string): Uint8Array {
  const text = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

function folderOf(globPath: string): [string, string] {
  const rest = globPath.slice(globPath.indexOf('/packs/') + '/packs/'.length);
  const slash = rest.indexOf('/');
  return [rest.slice(0, slash), rest.slice(slash + 1)];
}
