// ADR-0013 decisions 1–4 and GDD 6 rules 1, 3, 13: a room forwards between the host and each
// guest without reading the game's messages, refuses who breaks a limit, ends when the host
// leaves or when idle or too old, and reports counts and events with no IP or content.
import { describe, expect, it } from 'vitest';
import type { RoomReport } from '../../src/core/events';
import { Room, type ConnInfo, type RoomPort, type RoomState, type Socket } from '../../src/core/room';
import type { Listing } from '../../src/core/protocol';
import { CONFIG, Clock, FakeSocket } from './fixtures';

const KEY = 'secret-host-key';
const V = CONFIG.relayVersion;

function setup(cfg = CONFIG) {
  const clock = new Clock();
  const reports: RoomReport[] = [];
  const saved: RoomState[] = [];
  const tags = new Map<Socket, ConnInfo>();
  const lists: (Listing | null)[] = [];
  let ended = false;
  const port: RoomPort = {
    now: clock.now,
    report: r => reports.push(r),
    save: s => saved.push(s),
    tag: (s, info) => tags.set(s, info),
    ended: () => { ended = true; },
    list: l => lists.push(l),
  };
  const room = Room.open({ code: 'K7Q2MF', hostKey: KEY, createdAt: clock.t, nextLink: 1 }, cfg, port);
  const host = new FakeSocket();
  room.connect(host, KEY, V);
  const guest = (): FakeSocket => { const g = new FakeSocket(); room.connect(g, null, V); return g; };
  const events = (): string[] => reports.flatMap(r => r.events.map(e => e.detail ? `${e.kind}.${e.detail}` : e.kind));
  return { clock, room, host, guest, reports, saved, tags, lists, events, ended: () => ended };
}

describe('Room', () => {
  it('greets the host, gives each guest a link id and tells the host who came', () => {
    const s = setup();
    expect(s.host.sent[0]).toEqual({ r: 'hello', v: V, role: 'host' });
    const a = s.guest(), b = s.guest();
    expect(a.sent[0]).toEqual({ r: 'hello', v: V, role: 'guest', link: 'g1' });
    expect(b.sent[0]).toMatchObject({ link: 'g2' });
    expect(s.host.sent.filter(f => f.r === 'join')).toEqual([{ r: 'join', link: 'g1' }, { r: 'join', link: 'g2' }]);
    expect(s.saved.at(-1)!.nextLink).toBe(3);
  });

  it('forwards a guest message to the host with its link, and a host message to that guest only', () => {
    const s = setup();
    const a = s.guest(), b = s.guest();
    s.room.message(a, JSON.stringify({ r: 'm', m: { t: 'hello', name: 'Bea' } }));
    expect(s.host.last('m')).toEqual({ r: 'm', link: 'g1', m: { t: 'hello', name: 'Bea' } });
    s.room.message(s.host, JSON.stringify({ r: 'm', link: 'g2', m: { t: 'room' } }));
    expect(b.last('m')).toEqual({ r: 'm', m: { t: 'room' } });
    expect(a.last('m')).toBeUndefined();
  });

  it('carries the WebRTC signals and the switch both ways', () => {
    const s = setup();
    const a = s.guest();
    s.room.message(s.host, JSON.stringify({ r: 'sig', link: 'g1', s: { offer: 1 } }));
    s.room.message(a, JSON.stringify({ r: 'sig', s: { answer: 1 } }));
    s.room.message(a, JSON.stringify({ r: 'direct' }));
    expect(a.last('sig')).toEqual({ r: 'sig', s: { offer: 1 } });
    expect(s.host.last('sig')).toEqual({ r: 'sig', link: 'g1', s: { answer: 1 } });
    expect(s.host.last('direct')).toEqual({ r: 'direct', link: 'g1' });
  });

  it('refuses a guest before the host, a second host, a wrong key and another relay version', () => {
    const s = setup();
    const again = new FakeSocket(), wrong = new FakeSocket(), old = new FakeSocket();
    s.room.connect(again, KEY, V);
    s.room.connect(wrong, 'nope', V);
    s.room.connect(old, null, V + 1);
    expect([again, wrong, old].map(x => x.last('closed')?.reason)).toEqual(['not_found', 'not_found', 'version']);
    const lonely = Room.open({ code: 'AAAAAA', hostKey: KEY, createdAt: s.clock.t, nextLink: 1 }, CONFIG, { now: s.clock.now, report: () => {}, save: () => {}, tag: () => {}, ended: () => {}, list: () => {} });
    const early = new FakeSocket();
    lonely.connect(early, null, V);
    expect(early.last('closed')).toEqual({ r: 'closed', reason: 'not_found' });
  });

  it('refuses a guest past guests_per_room with full, and counts the limit', () => {
    const s = setup({ ...CONFIG, limits: { ...CONFIG.limits, guestsPerRoom: 2 } });
    s.guest(); s.guest();
    const third = s.guest();
    expect(third.last('closed')).toEqual({ r: 'closed', reason: 'full' });
    s.room.flush();
    expect(s.events()).toContain('limit.guests');
  });

  it('closes a link that sends a message over message_max_kb', () => {
    const s = setup();
    const a = s.guest();
    s.room.message(a, JSON.stringify({ r: 'm', m: 'x'.repeat(CONFIG.limits.messageMaxBytes) }));
    expect(a.closed?.reason).toBe('limit');
    expect(s.host.last('gone')).toEqual({ r: 'gone', link: 'g1' });
  });

  it('drops messages over the rate after the burst, and closes a link that keeps at it', () => {
    const s = setup();
    const a = s.guest();
    const send = (): void => s.room.message(a, JSON.stringify({ r: 'm', m: 1 }));
    for (let i = 0; i < CONFIG.limits.burst; i++) send();
    const before = s.host.sent.filter(f => f.r === 'm').length;
    send();
    expect(s.host.sent.filter(f => f.r === 'm').length).toBe(before);
    expect(a.closed).toBeNull();
    for (let i = 0; i < 30; i++) send();
    expect(a.closed?.reason).toBe('limit');
  });

  it('lets a link that keeps to the rate go on for ever', () => {
    const s = setup();
    const a = s.guest();
    for (let i = 0; i < 500; i++) { s.room.message(a, JSON.stringify({ r: 'm', m: i })); s.clock.advance(1000 / CONFIG.limits.messagesPerSecond); }
    expect(a.closed).toBeNull();
    expect(s.host.sent.filter(f => f.r === 'm')).toHaveLength(500);
  });

  it('closes a link whose frame is not one, counted as an error', () => {
    const s = setup();
    const a = s.guest();
    s.room.message(a, '{"r":"drop","link":"g1"}');
    expect(a.closed?.reason).toBe('bad_frame');
    s.room.flush();
    expect(s.events()).toContain('error.bad_frame');
  });

  it('ends for everyone when the host leaves', () => {
    const s = setup();
    const a = s.guest();
    s.room.disconnect(s.host);
    expect(a.last('closed')).toEqual({ r: 'closed', reason: 'host_left' });
    expect(s.ended()).toBe(true);
    expect(s.reports.at(-1)!.live).toBeNull();
    expect(s.events()).toContain('room_close.host_left');
  });

  it('closed from the monitor, everyone is told why and the room is gone (ADR-0015 decision 17)', () => {
    const s = setup();
    const a = s.guest();
    s.room.remove();
    for (const x of [s.host, a]) expect([x.last('closed'), x.closed]).toEqual([{ r: 'closed', reason: 'removed' }, { code: 1000, reason: 'removed' }]);
    expect(s.ended()).toBe(true);
    expect(s.events()).toContain('room_close.removed');
  });

  it('a guest who leaves is gone for the host; the host can drop a guest', () => {
    const s = setup();
    const a = s.guest(), b = s.guest();
    s.room.disconnect(a);
    expect(s.host.last('gone')).toEqual({ r: 'gone', link: 'g1' });
    s.room.message(s.host, JSON.stringify({ r: 'drop', link: 'g2' }));
    expect(b.closed?.reason).toBe('dropped');
    expect(s.host.last('gone')).toEqual({ r: 'gone', link: 'g2' });
  });

  it('closes when idle past room_idle_minutes, and when older than room_max_hours', () => {
    const idle = setup();
    idle.clock.advance(CONFIG.limits.roomIdleMs);
    idle.room.tick();
    expect(idle.host.last('closed')).toEqual({ r: 'closed', reason: 'idle' });
    const old = setup();
    const a = old.guest();
    for (let t = 0; t < CONFIG.limits.roomMaxMs; t += CONFIG.limits.roomIdleMs / 2) {
      old.clock.advance(CONFIG.limits.roomIdleMs / 2);
      old.room.message(a, JSON.stringify({ r: 'm', m: 'still here' }));
    }
    old.room.tick();
    expect(old.host.last('closed')).toEqual({ r: 'closed', reason: 'expired' });
  });

  it('counts each path once: direct, relay, and a fall back from direct', () => {
    const s = setup();
    s.guest(); s.guest(); s.guest();
    const path = (link: string, p: string): void => s.room.message(s.host, JSON.stringify({ r: 'path', link, path: p }));
    path('g1', 'direct'); path('g1', 'direct');
    path('g2', 'relay');
    path('g3', 'direct'); path('g3', 'relay');
    s.room.flush();
    expect(s.events().filter(e => e.startsWith('path_'))).toEqual(['path_direct', 'path_relay', 'path_direct', 'path_fallback']);
    expect(s.reports.at(-1)!.live).toEqual({ guests: 3, direct: 1, relay: 2 });
  });

  it('reports the host notes, the frames in and the bytes relayed, then starts over', () => {
    const s = setup();
    const a = s.guest();
    s.room.message(s.host, JSON.stringify({ r: 'note', kind: 'match_start', players: 4 }));
    s.room.message(a, JSON.stringify({ r: 'm', m: { t: 'act' } }));
    s.room.flush();
    // The host's connection went in the report made as it came in (GDD 6 rule 3c); summed, nothing is lost.
    const sum = (k: 'requests' | 'relayed' | 'bytes'): number => s.reports.reduce((n, r) => n + r.counts[k], 0);
    expect(sum('requests')).toBe(4); // two connections, two frames
    expect(sum('relayed')).toBe(1);
    expect(sum('bytes')).toBe(JSON.stringify({ r: 'm', link: 'g1', m: { t: 'act' } }).length);
    expect(s.events()).toEqual(['room_open', 'guest_join', 'match_start.4']);
    s.room.flush();
    expect(s.reports.at(-1)!.counts.requests).toBe(0);
  });

  it('never puts a message or a name in a report', () => {
    const s = setup();
    const a = s.guest();
    s.room.message(a, JSON.stringify({ r: 'm', m: { t: 'hello', name: 'Bea Secret' } }));
    s.room.disconnect(s.host);
    expect(JSON.stringify(s.reports)).not.toContain('Bea Secret');
  });

  it('comes back with its sockets after the adapter dropped it from memory', () => {
    const s = setup();
    const a = s.guest();
    const back = new Room(s.saved.at(-1)!, CONFIG, { now: s.clock.now, report: () => {}, save: () => {}, tag: () => {}, ended: () => {}, list: () => {} },
      [[s.host, s.tags.get(s.host)!], [a, s.tags.get(a)!]]);
    back.message(a, JSON.stringify({ r: 'm', m: 'after' }));
    expect(s.host.last('m')).toEqual({ r: 'm', link: 'g1', m: 'after' });
    const b = new FakeSocket();
    back.connect(b, null, V);
    expect(b.sent[0]).toMatchObject({ link: 'g2' });
  });

  it('reports as soon as its host is in, so the server counts the room at once (GDD 6 rule 3c)', () => {
    const s = setup();
    expect(s.reports.at(-1)).toMatchObject({ room: 'K7Q2MF', live: { guests: 0 } });
  });

  describe('the public listing (GDD 6 rule 3c)', () => {
    const listing: Listing = { host: 'Bea', ruleset: 'classic', title: 'Classic · With the director', free: 2, players: 2, inMatch: false };

    it("passes the host's listing to the hub at once, and null when the room goes private", () => {
      const s = setup();
      s.room.message(s.host, JSON.stringify({ r: 'list', listing }));
      expect(s.lists).toEqual([listing]);
      s.clock.advance(CONFIG.lobby.listMinMs);
      s.room.message(s.host, JSON.stringify({ r: 'list', listing: null }));
      expect(s.lists).toEqual([listing, null]);
    });

    it('passes at most one listing every list_min_seconds: the latest, on the next tick', () => {
      const s = setup();
      s.room.message(s.host, JSON.stringify({ r: 'list', listing }));
      s.room.message(s.host, JSON.stringify({ r: 'list', listing: { ...listing, free: 1 } }));
      s.room.message(s.host, JSON.stringify({ r: 'list', listing: { ...listing, free: 0 } }));
      expect(s.lists).toHaveLength(1);
      expect(s.room.nextTick()).toBeLessThanOrEqual(s.clock.t + CONFIG.lobby.listMinMs);
      s.clock.advance(CONFIG.lobby.listMinMs);
      s.room.tick();
      expect(s.lists).toEqual([listing, { ...listing, free: 0 }]);
      s.room.tick();
      expect(s.lists).toHaveLength(2);
    });

    it('a guest cannot list the room: the frame is refused', () => {
      const s = setup();
      const a = s.guest();
      s.room.message(a, JSON.stringify({ r: 'list', listing }));
      expect(s.lists).toEqual([]);
      expect(a.closed?.reason).toBe('bad_frame');
    });
  });
});
