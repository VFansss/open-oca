// This machine's packs during development: `py build.py dev|serve` lists them in local-packs.txt
// and serves them under local-packs/; the game, built with VITE_LOCAL_PACKS=1, fetches them at
// start and loads each as a pack chosen from a file (GDD 3). The published game never asks.

/** A zip fetched from local-packs/: the name it is served by and its bytes. */
export interface LocalPack {
  readonly name: string;
  readonly bytes: Uint8Array;
}

type PackResponse = Pick<Response, 'ok' | 'json' | 'arrayBuffer'> & Partial<Pick<Response, 'headers' | 'body'>>;
export type Fetch = (url: string) => Promise<PackResponse>;
type PackProgress = (current: number, total: number, fraction: number | null, name: string) => void;

/** Count bytes when the server gives their size, and still report completion without it. */
async function zipBytes(response: PackResponse, progress?: (fraction: number) => void): Promise<Uint8Array> {
  const size = Number(response.headers?.get('Content-Length'));
  if (!progress || !response.body || !Number.isSafeInteger(size) || size <= 0 || response.headers?.get('Content-Encoding')) {
    return new Uint8Array(await response.arrayBuffer());
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      chunks.push(part.value);
      received += part.value.byteLength;
      if (received < size) progress(received / size);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * The local packs in the order of local-packs.txt. No list (the server has none) gives none;
 * a zip that does not come is left out and said in `missing`.
 */
export async function fetchLocalPacks(get: Fetch, base = 'local-packs/', progress?: PackProgress): Promise<{ packs: LocalPack[]; missing: string[] }> {
  const index = await get(`${base}index.json`).catch(() => null);
  if (!index?.ok) return { packs: [], missing: [] };
  const listed = await index.json().catch(() => null);
  if (!Array.isArray(listed)) return { packs: [], missing: [] };
  const names = listed.filter((n): n is string => typeof n === 'string');
  const packs: LocalPack[] = [], missing: string[] = [];
  for (const [i, name] of names.entries()) {
    const report = (fraction: number | null): void => progress?.(i + 1, names.length, fraction, name);
    report(null);
    const r = await get(`${base}${encodeURIComponent(name)}`).catch(() => null);
    const bytes = r?.ok ? await zipBytes(r, progress ? report : undefined).catch(() => null) : null;
    if (bytes) packs.push({ name, bytes });
    else missing.push(name);
    report(1);
  }
  return { packs, missing };
}

/** A remote pack URL from `?packUrl=…`: only https, or http on localhost / the same origin. */
export function remotePackUrl(raw: string | null, pageUrl: string): string | null {
  if (!raw) return null;
  let url: URL, page: URL;
  try { url = new URL(raw.trim(), pageUrl); page = new URL(pageUrl); } catch { return null; }
  if (url.protocol === 'https:') return url.href;
  if (url.protocol === 'http:' && (url.origin === page.origin || url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return url.href;
  return null;
}

/** One zip fetched from a URL (`?packUrl=…`), with byte progress; null when it does not come. */
export async function fetchRemotePack(get: Fetch, url: string, progress?: (fraction: number | null, name: string) => void): Promise<LocalPack | null> {
  const seg = new URL(url).pathname.split('/').filter(Boolean).pop() ?? '';
  let name = 'pack.zip';
  try { if (seg) name = decodeURIComponent(seg); } catch { name = seg || 'pack.zip'; }
  progress?.(null, name);
  const r = await get(url).catch(() => null);
  const bytes = r?.ok ? await zipBytes(r, progress ? f => progress(f, name) : undefined).catch(() => null) : null;
  progress?.(1, name);
  return bytes ? { name, bytes } : null;
}
