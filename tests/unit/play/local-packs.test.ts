// The packs of this machine that `py build.py dev|serve` serves under local-packs/ (request of
// 2026-12-20): the game fetches the list, then each zip in its order.
import { describe, expect, it } from 'vitest';
import { fetchLocalPacks, fetchRemotePack, remotePackUrl, type Fetch } from '../../../src/play/local-packs';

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

  it('reports the byte progress of a streamed zip', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Uint8Array.of(1));
        controller.enqueue(Uint8Array.of(2, 3));
        controller.close();
      },
    });
    const progress: unknown[] = [];
    const r = await fetchLocalPacks(async url => url.endsWith('index.json')
      ? Response.json(['one.zip'])
      : new Response(body, { headers: { 'Content-Length': '3' } }),
    'local-packs/', (current, total, fraction, name) => progress.push([current, total, fraction, name]));
    expect(r.packs[0].bytes).toEqual(Uint8Array.of(1, 2, 3));
    expect(progress).toEqual([[1, 1, null, 'one.zip'], [1, 1, 1 / 3, 'one.zip'], [1, 1, 1, 'one.zip']]);
  });

  it('keeps downloading when reading a zip fails after the server has replied', async () => {
    const get: Fetch = async url => {
      if (url.endsWith('index.json')) return Response.json(['cut.zip', 'good.zip']);
      if (url.endsWith('good.zip')) return new Response(Uint8Array.of(7));
      return new Response(new ReadableStream({ start: controller => controller.error(new Error('disconnected')) }));
    };
    const r = await fetchLocalPacks(get);
    expect(r.missing).toEqual(['cut.zip']);
    expect(r.packs).toEqual([{ name: 'good.zip', bytes: Uint8Array.of(7) }]);
  });
});

describe('remotePackUrl & fetchRemotePack', () => {
  it('accepts https, same-origin http and localhost, and rejects other schemes', () => {
    expect(remotePackUrl('https://packs.example/a/my%20pack.zip', 'https://u.github.io/oca/')).toBe('https://packs.example/a/my%20pack.zip');
    expect(remotePackUrl('http://localhost:8080/p.zip', 'https://u.github.io/oca/')).toBe('http://localhost:8080/p.zip');
    expect(remotePackUrl('http://evil.example/p.zip', 'https://u.github.io/oca/')).toBeNull();
    expect(remotePackUrl('javascript:alert(1)', 'https://u.github.io/oca/')).toBeNull();
    expect(remotePackUrl(null, 'https://u.github.io/oca/')).toBeNull();
  });

  it('fetches a remote zip with its filename and progress, or null on error', async () => {
    const progress: unknown[] = [];
    const ok = await fetchRemotePack(
      async () => new Response(Uint8Array.of(4, 5), { headers: { 'Content-Length': '2' } }),
      'https://packs.example/secret/custom-pack.zip',
      (f, name) => progress.push([f, name]),
    );
    expect(ok).toEqual({ name: 'custom-pack.zip', bytes: Uint8Array.of(4, 5) });
    expect(progress[0]).toEqual([null, 'custom-pack.zip']);
    expect(progress[progress.length - 1]).toEqual([1, 'custom-pack.zip']);
    expect(await fetchRemotePack(async () => new Response(null, { status: 404 }), 'https://packs.example/missing.zip')).toBeNull();
  });
});
