// ADR-0013 decision 4 and GDD 6 AC-22: the front door counts rooms and connections per network,
// stops new rooms past the daily ceiling, and frees a creator's slot when the room closes.
import { describe, expect, it } from 'vitest';
import { Hub } from '../../src/core/hub';
import { Lobby } from '../../src/core/lobby';
import { Monitor } from '../../src/core/monitor';
import { CONFIG, Clock, counterBytes, memorySql } from './fixtures';

const HOUR = 3_600_000;

function setup(cfg = CONFIG) {
  const clock = new Clock();
  const monitor = new Monitor(memorySql(), cfg.monitor, clock.now);
  const lobby = new Lobby(memorySql(), cfg.lobby, clock.now);
  return { clock, monitor, lobby, hub: new Hub(cfg, monitor, counterBytes(), clock.now, lobby) };
}

describe('Hub', () => {
  it('creates a room with a code, a host key and no guests yet', () => {
    const { hub, clock } = setup();
    const r = hub.createRoom('1.2.3.4');
    expect(r).toMatchObject({ code: expect.stringMatching(/^[2-9A-HJKMNP-Z]{6}$/), hostKey: expect.stringMatching(/^[0-9a-f]{32}$/), createdAt: clock.t, nextLink: 1 });
  });

  it('draws again when a code is taken', () => {
    const { hub } = setup();
    const first = hub.createRoom('1.1.1.1') as { code: string };
    const second = hub.createRoom('2.2.2.2', c => c === first.code || c === 'never');
    expect((second as { code: string }).code).not.toBe(first.code);
  });

  it('stops a network past open_rooms_per_ip until one of its rooms closes', () => {
    const { hub } = setup();
    const codes = Array.from({ length: CONFIG.limits.openRoomsPerIp }, () => (hub.createRoom('9.9.9.9') as { code: string }).code);
    expect(hub.createRoom('9.9.9.9')).toEqual({ refused: 'open_rooms' });
    expect(hub.createRoom('8.8.8.8')).not.toHaveProperty('refused');
    hub.report({ room: codes[0], at: 0, counts: { requests: 0, relayed: 0, bytes: 0 }, events: [], live: null });
    expect(hub.createRoom('9.9.9.9')).not.toHaveProperty('refused');
  });

  it('stops a network past rooms_per_ip_per_hour, and lets it again an hour later', () => {
    const { hub, clock } = setup({ ...CONFIG, limits: { ...CONFIG.limits, openRoomsPerIp: 100 } });
    for (let i = 0; i < CONFIG.limits.roomsPerIpPerHour; i++) hub.createRoom('5.5.5.5');
    expect(hub.createRoom('5.5.5.5')).toEqual({ refused: 'rooms_per_hour' });
    clock.advance(HOUR);
    expect(hub.createRoom('5.5.5.5')).not.toHaveProperty('refused');
  });

  it('stops a network past connections_per_ip_per_minute', () => {
    const { hub, clock, monitor } = setup();
    for (let i = 0; i < CONFIG.limits.connectionsPerIpPerMinute; i++) expect(hub.connect('7.7.7.7')).toBeNull();
    expect(hub.connect('7.7.7.7')).toBe('connections');
    expect(hub.connect('6.6.6.6')).toBeNull();
    clock.advance(60_000);
    expect(hub.connect('7.7.7.7')).toBeNull();
    expect(monitor.summary('day').totals['limit.connections']).toBe(1);
  });

  it('creates no room past the daily ceiling, says busy, and records it without the IP', () => {
    const { hub, monitor } = setup({ ...CONFIG, monitor: { ...CONFIG.monitor, dailySoftLimit: 50 } });
    monitor.add({ requests: 50 });
    expect(hub.createRoom('3.3.3.3')).toEqual({ refused: 'daily' });
    expect(monitor.recent(1)).toEqual([expect.objectContaining({ kind: 'limit', detail: 'daily' })]);
    expect(JSON.stringify(monitor.recent(100))).not.toContain('3.3.3.3');
  });

  it('counts every room creation as a request', () => {
    const { hub, monitor } = setup();
    hub.createRoom('1.1.1.1');
    hub.createRoom('1.1.1.1');
    expect(monitor.requestsToday()).toBe(2);
  });

  it("keeps a room's listing, counts each read as a request, and drops the listing when the room closes (GDD 6 rule 3c)", () => {
    const s = setup();
    const room = s.hub.createRoom('1.1.1.1');
    if ('refused' in room) throw new Error('refused');
    const listing = { host: 'Bea', ruleset: 'classic', title: 'Classic', free: 2, players: 1, inMatch: false };
    s.hub.list(room.code, listing);
    const before = s.monitor.requestsToday();
    s.hub.report({ room: room.code, at: s.clock.t, counts: { requests: 0, relayed: 0, bytes: 0 }, events: [], live: { guests: 2, direct: 0, relay: 2 } });
    expect(s.hub.lobbies()).toEqual({ rooms: [{ ...listing, code: room.code, at: s.clock.t }], playing: { rooms: 1, players: 3 } });
    expect(s.monitor.requestsToday()).toBe(before + 1);
    s.hub.report({ room: room.code, at: s.clock.t, counts: { requests: 0, relayed: 0, bytes: 0 }, events: [], live: null });
    expect(s.hub.lobbies()).toEqual({ rooms: [], playing: { rooms: 0, players: 0 } });
  });
});
