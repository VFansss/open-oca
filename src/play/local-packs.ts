// This machine's packs during development: `py build.py dev|serve` lists them in local-packs.txt
// and serves them under local-packs/; the game, built with VITE_LOCAL_PACKS=1, fetches them at
// start and loads each as a pack chosen from a file (GDD 3). The published game never asks.

/** A zip fetched from local-packs/: the name it is served by and its bytes. */
export interface LocalPack {
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** What this module needs of `fetch`: a response with ok, json and arrayBuffer. */
export type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown>; arrayBuffer(): Promise<ArrayBuffer> }>;

/**
 * The local packs in the order of local-packs.txt. No list (the server has none) gives none;
 * a zip that does not come is left out and said in `missing`.
 */
export async function fetchLocalPacks(get: Fetch, base = 'local-packs/'): Promise<{ packs: LocalPack[]; missing: string[] }> {
  const index = await get(`${base}index.json`).catch(() => null);
  if (!index?.ok) return { packs: [], missing: [] };
  const names = await index.json().catch(() => null);
  if (!Array.isArray(names)) return { packs: [], missing: [] };
  const packs: LocalPack[] = [], missing: string[] = [];
  for (const name of names.filter((n): n is string => typeof n === 'string')) {
    const r = await get(`${base}${encodeURIComponent(name)}`).catch(() => null);
    if (r?.ok) packs.push({ name, bytes: new Uint8Array(await r.arrayBuffer()) });
    else missing.push(name);
  }
  return { packs, missing };
}
