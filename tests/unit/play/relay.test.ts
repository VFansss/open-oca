import { describe, expect, it } from 'vitest';
import english from '../../../data/ui_strings_en.json';
import { createRoom, RELAY_ERRORS, relayBase, relayError, RelayGuest, RelayHost, roomSocketUrl, type SocketLike } from '../../../src/play/relay';

/** A socket the test drives: what was sent, and the server's side by hand. */
class FakeSocket implements SocketLike {
  sent: unknown[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(text: string): void { this.sent.push(JSON.parse(text)); }
  close(): void { this.closed = true; }
  /** The server sends a frame. */
  frame(f: unknown): void { this.onmessage?.({ data: JSON.stringify(f) }); }
  /** The server says why, then closes. */
  shut(reason?: string, code = 1000): void {
    if (reason) this.frame({ r: 'closed', reason });
    this.onclose?.({ code, reason: reason ?? '' });
  }
}

function socket(): { open: (url: string) => SocketLike; last: () => FakeSocket } {
  let s: FakeSocket | null = null;
  return { open: url => (s = new FakeSocket(url)), last: () => s! };
}

const BASE = 'https://relay.example';
const clock = () => 0;

describe('roomSocketUrl', () => {
  it('turns the server address into the room socket, with the key for the host', () => {
    expect(roomSocketUrl('https://relay.example/', 'K7Q2MF', 'k/1')).toBe('wss://relay.example/rooms/K7Q2MF?v=1&key=k%2F1');
    expect(roomSocketUrl('http://127.0.0.1:8787', 'K7Q2MF')).toBe('ws://127.0.0.1:8787/rooms/K7Q2MF?v=1');
  });
});

describe('relayBase', () => {
  const page = (protocol: string, hostname = 'nome-pc') => ({ protocol, hostname });

  it('takes ?relay= first, then the configured server', () => {
    expect(relayBase('http://10.0.0.2:9000', 'https://relay.example', page('https:'))).toBe('http://10.0.0.2:9000');
    expect(relayBase(null, 'https://relay.example', page('http:'))).toBe('https://relay.example');
  });

  it('finds the server on the same host at 8787 for a page served over plain http', () => {
    expect(relayBase(null, '', page('http:', 'nome-pc'))).toBe('http://nome-pc:8787');
  });

  it('has no server over https or from a file when none is set', () => {
    expect(relayBase(null, '', page('https:', 'vfansss.github.io'))).toBe('');
    expect(relayBase(null, '', page('file:', ''))).toBe('');
  });
});

describe('createRoom', () => {
  const answer = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it('gives the code and the key of a new room', async () => {
    expect(await createRoom(BASE, answer(201, { code: 'K7Q2MF', hostKey: 'abc' }))).toEqual({ code: 'K7Q2MF', hostKey: 'abc' });
  });

  it('says why the server refused', async () => {
    expect(await createRoom(BASE, answer(429, { refused: 'limit' }))).toEqual({ error: 'online_limit' });
    expect(await createRoom(BASE, answer(503, { refused: 'daily' }))).toEqual({ error: 'online_busy' });
    expect(await createRoom(BASE, answer(404, {}))).toEqual({ error: 'online_unreachable' });
    expect(await createRoom(BASE, answer(201, { nope: 1 }))).toEqual({ error: 'online_error' });
  });

  it('says the server is unreachable when the request fails', async () => {
    const down = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
    expect(await createRoom(BASE, down)).toEqual({ error: 'online_unreachable' });
  });
});

describe('relayError', () => {
  it('names only reasons the strings table has', () => {
    expect(RELAY_ERRORS.filter(k => !(k in english))).toEqual([]);
  });

  it('maps each close reason to what the screen says', () => {
    expect(relayError('host_left', true)).toBe('join_closed');
    expect(relayError('idle', true)).toBe('online_expired');
    expect(relayError('removed', true)).toBe('online_removed');
    expect(relayError('full', false)).toBe('join_full');
    expect(relayError('not_found', false)).toBe('join_not_found');
    expect(relayError('', true)).toBe('join_lost');
    expect(relayError('', false)).toBe('online_unreachable');
  });
});

describe('RelayHost', () => {
  it('opens at hello, and gives one link per guest that comes', () => {
    const s = socket();
    const host = new RelayHost(BASE, 'K7Q2MF', 'key', s.open, clock);
    let opened = false;
    const guests: string[] = [];
    host.onOpen = () => { opened = true; };
    host.onGuest = link => guests.push(link);
    s.last().onopen?.();
    s.last().frame({ r: 'hello', v: 1, role: 'host' });
    s.last().frame({ r: 'join', link: 'g1' });
    s.last().frame({ r: 'join', link: 'g2' });
    expect(opened).toBe(true);
    expect(guests).toEqual(['g1', 'g2']);
  });

  it('carries messages each way in the relay envelope', () => {
    const s = socket();
    const host = new RelayHost(BASE, 'K7Q2MF', 'key', s.open, clock);
    const got: unknown[] = [];
    host.onGuest = (_, peer) => { peer.onMessage = m => got.push(m); peer.send({ t: 'welcome' }); };
    s.last().frame({ r: 'join', link: 'g1' });
    s.last().frame({ r: 'm', link: 'g1', m: { t: 'hi' } });
    expect(got).toEqual([{ t: 'hi' }]);
    expect(s.last().sent).toEqual([{ r: 'm', link: 'g1', m: { t: 'welcome' } }]);
  });

  it('closes a guest\'s link when it leaves, and drops it when the host closes it', () => {
    const s = socket();
    const host = new RelayHost(BASE, 'K7Q2MF', 'key', s.open, clock);
    const closed: string[] = [];
    const peers = new Map<string, { close(): void; open: boolean }>();
    host.onGuest = (link, peer) => { peers.set(link, peer); peer.onClose = () => closed.push(link); };
    s.last().frame({ r: 'join', link: 'g1' });
    s.last().frame({ r: 'join', link: 'g2' });
    s.last().frame({ r: 'gone', link: 'g1' });
    peers.get('g2')!.close();
    expect(closed).toEqual(['g1', 'g2']);
    expect(peers.get('g1')!.open).toBe(false);
    expect(s.last().sent).toEqual([{ r: 'drop', link: 'g2' }]);
  });

  it('closes every link when the room is gone, and says why', () => {
    const s = socket();
    const host = new RelayHost(BASE, 'K7Q2MF', 'key', s.open, clock);
    let closed = 0, ended = false;
    host.onGuest = (_, peer) => { peer.onClose = () => closed++; };
    host.onClosed = () => { ended = true; };
    s.last().onopen?.();
    s.last().frame({ r: 'join', link: 'g1' });
    s.last().shut('idle');
    expect(closed).toBe(1);
    expect(ended).toBe(true);
    expect(host.error).toBe('online_expired');
  });

  it('tells the server about the match and the paths', () => {
    const s = socket();
    const host = new RelayHost(BASE, 'K7Q2MF', 'key', s.open, clock);
    host.note('match_start', 4);
    host.note('match_end');
    host.path('g1', 'relay');
    expect(s.last().sent).toEqual([
      { r: 'note', kind: 'match_start', players: 4 },
      { r: 'note', kind: 'match_end' },
      { r: 'path', link: 'g1', path: 'relay' },
    ]);
  });

  it('keeps the host key out of its diary', () => {
    const s = socket();
    const host = new RelayHost(BASE, 'K7Q2MF', 'secret', s.open, clock);
    expect(host.log.text()).not.toContain('secret');
  });
});

describe('RelayGuest', () => {
  it('opens at hello with its link id, and carries messages', () => {
    const s = socket();
    const guest = new RelayGuest(BASE, 'K7Q2MF', s.open, clock);
    const got: unknown[] = [];
    let opened = false;
    guest.onOpen = () => { opened = true; };
    guest.onMessage = m => got.push(m);
    guest.send({ t: 'early' }); // not open yet: dropped
    s.last().onopen?.();
    s.last().frame({ r: 'hello', v: 1, role: 'guest', link: 'g3' });
    s.last().frame({ r: 'm', m: { t: 'state' } });
    guest.send({ t: 'join' });
    expect(opened).toBe(true);
    expect(guest.open).toBe(true);
    expect(guest.link).toBe('g3');
    expect(got).toEqual([{ t: 'state' }]);
    expect(s.last().sent).toEqual([{ r: 'm', m: { t: 'join' } }]);
  });

  it('closes with the server\'s reason', () => {
    const s = socket();
    const guest = new RelayGuest(BASE, 'NOPE22', s.open, clock);
    let closed = false;
    guest.onClose = () => { closed = true; };
    s.last().onopen?.();
    s.last().shut('not_found', 1008);
    expect(closed).toBe(true);
    expect(guest.open).toBe(false);
    expect(guest.error).toBe('join_not_found');
  });

  it('says the room was lost when the socket drops after it opened', () => {
    const s = socket();
    const guest = new RelayGuest(BASE, 'K7Q2MF', s.open, clock);
    s.last().onopen?.();
    s.last().frame({ r: 'hello', v: 1, role: 'guest', link: 'g1' });
    s.last().shut(undefined, 1006);
    expect(guest.error).toBe('join_lost');
  });
});
