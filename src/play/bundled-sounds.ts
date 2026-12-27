// The sound effects shipped with the game (design/gdd/audio.md, rule 10): inlined as data URLs
// like the soundtracks, so the one-file build plays them from disk too.

import { dataUrlBytes } from './bundled-pack';

const FILES = import.meta.glob('../../assets/openoca/sounds/*.ogg', {
  query: '?inline', import: 'default', eager: true,
}) as Record<string, string>;

/** The bytes of a sound by its name (without `.ogg`), or null when the game has none. */
export function soundBytes(name: string): Uint8Array | null {
  const url = FILES[`../../assets/openoca/sounds/${name}.ogg`];
  return url === undefined ? null : dataUrlBytes(url);
}

/** The names of every sound shipped with the game. */
export function soundNames(): string[] {
  return Object.keys(FILES).map(p => p.slice(p.lastIndexOf('/') + 1, -'.ogg'.length)).sort();
}
