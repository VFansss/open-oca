// The packs of this machine that `py build.py dev|serve` serves under local-packs/ (request of
// 2026-12-20): the game fetches the list, then each zip in its order.
import { describe, expect, it } from 'vitest';
import { fetchLocalPacks, type Fetch } from '../../../src/play/local-packs';

/** A server holding `files`: url → JSON value or bytes; anything else is a 404. */
function server(files: Record<string, unknown>): { get: Fetch; asked: string[] } {
  const asked: string[] = [];
  const get: Fetch = async url => {
    asked.push(url);
    const body = files[url];
    return {
      ok: body !== undefined,
      json: async () => body,
      arrayBuffer: async () => (body instanceof Uint8Array ? body.slice().buffer : new ArrayBuffer(0)),
    };
  };
  return { get, asked };
}

describe('fetchLocalPacks', () => {
  it('fetches the zips of the list in its order', async () => {
    const { get, asked } = server({
      'local-packs/index.json': ['01-a.zip', '02-b c.zip'],
      'local-packs/01-a.zip': new Uint8Array([1, 2]),
      'local-packs/02-b%20c.zip': new Uint8Array([3]),
    });
    const r = await fetchLocalPacks(get);
    expect(r.packs.map(p => [p.name, [...p.bytes]])).toEqual([['01-a.zip', [1, 2]], ['02-b c.zip', [3]]]);
    expect(r.missing).toEqual([]);
    expect(asked).toEqual(['local-packs/index.json', 'local-packs/01-a.zip', 'local-packs/02-b%20c.zip']);
  });

  it('gives no pack when the server has no list, as the published game would', async () => {
    expect(await fetchLocalPacks(server({}).get)).toEqual({ packs: [], missing: [] });
  });

  it('gives no pack when the request itself fails', async () => {
    expect(await fetchLocalPacks(() => Promise.reject(new Error('offline')))).toEqual({ packs: [], missing: [] });
  });

  it('names a zip of the list that does not come, and keeps the others', async () => {
    const { get } = server({ 'local-packs/index.json': ['gone.zip', 'here.zip'], 'local-packs/here.zip': new Uint8Array([9]) });
    const r = await fetchLocalPacks(get);
    expect(r.packs.map(p => p.name)).toEqual(['here.zip']);
    expect(r.missing).toEqual(['gone.zip']);
  });
});
