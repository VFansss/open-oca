// GDD 6 (network) and ADR-0005: host-authoritative lockstep between a HostSession and
// GuestSessions over a loopback, with the real director and the shipped pack.
import { describe, expect, it } from 'vitest';
import { aiAction, type AiTuning } from '../../../../src/game/ai';
import { Director, replay, type MatchRecord, type PlayerSetup } from '../../../../src/game/director';
import { GuestSession, HostSession, PROTOCOL_VERSION, type GuestMessage, type HostMessage } from '../../../../src/game/net';
import { makeRng } from '../../../../src/game/rng';
import { classicPack } from '../fixtures';

const GAME = '0.1.0';
const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2 };
const pack = classicPack();

/** A host and its guests joined by in-memory queues: nothing arrives until `deliver()`. */
function room(players: PlayerSetup[], online: string[]) {
  const toGuest = new Map<string, unknown[]>(online.map(id => [id, []]));
  const toHost: { seat: string; msg: unknown }[] = [];
  const host = new HostSession(GAME, players.map(p => ({ id: p.id, name: p.name, online: online.includes(p.id) })), {
    // JSON both ways, as on the wire.
    send: (seat, msg: HostMessage) => toGuest.get(seat)!.push(JSON.parse(JSON.stringify(msg))),
  });
  const matches = new Map<string, Director[]>();
  const guests = new Map(online.map(id => {
    matches.set(id, []);
    const g = new GuestSession(GAME, (r: MatchRecord) => replay(pack, r), {
      send: (msg: GuestMessage) => toHost.push({ seat: id, msg: JSON.parse(JSON.stringify(msg)) }),
    }, d => matches.get(id)!.push(d));
    return [id, g] as const;
  }));
  const deliver = (): void => {
    while (toHost.length || [...toGuest.values()].some(q => q.length)) {
      for (const { seat, msg } of toHost.splice(0)) host.receive(seat, msg);
      for (const [id, q] of toGuest) for (const m of q.splice(0)) guests.get(id)!.receive(m);
    }
  };
  return { host, guests, matches, deliver, toHost, toGuest };
}

const PLAYERS: PlayerSetup[] = [
  { id: 'a', name: 'Host', controller: 'human' },
  { id: 'b', name: 'Seat 2', controller: 'human' },
  { id: 'c', name: 'Seat 3', controller: 'human' },
  { id: 'd', name: 'Bot', controller: 'ai', aiLevel: 'normal' },
];

function startedRoom(seed = 7) {
  const r = room(PLAYERS, ['b', 'c']);
  r.guests.get('b')!.hello('Bea');
  r.guests.get('c')!.hello('Carlo');
  r.deliver();
  const players = PLAYERS.map(p => ({ ...p, name: r.host.seats.find(s => s.id === p.id)!.name }));
  const director = new Director({ pack, players, seed, matchId: 'net' });
  director.start();
  r.host.start(director);
  r.deliver();
  return { ...r, director };
}

/** Plays the match: the host for 'a' and the AI, each guest for its own seat. */
function playOut(r: ReturnType<typeof startedRoom>, limit = 5000): void {
  const rng = makeRng(99);
  for (let i = 0; i < limit && r.director.phase !== 'over'; i++) {
    const actor = r.director.actor;
    if (!actor) break;
    const g = r.guests.get(actor.id);
    if (g) {
      const d = g.match!;
      const option = d.phase === 'await_choice' ? 0 : undefined;
      const type = d.phase === 'await_roll' ? 'roll' : d.phase === 'await_ack' ? 'ack' : 'choose';
      g.act(type === 'choose' ? { type, by: actor.id, option: option! } : { type, by: actor.id });
    } else if (actor.controller === 'ai') {
      r.director.act(aiAction(r.director, rng, AI)!);
    } else {
      const type = r.director.phase === 'await_roll' ? 'roll' : r.director.phase === 'await_ack' ? 'ack' : 'choose';
      r.director.act(type === 'choose' ? { type, by: actor.id, option: 0 } : { type, by: actor.id });
    }
    r.deliver();
    r.host.flush();
    r.deliver();
  }
}

describe('HostSession and GuestSession', () => {
  it('the room takes each guest name and is ready once every online seat is connected', () => {
    const r = room(PLAYERS, ['b', 'c']);
    r.guests.get('b')!.hello('  Bea\u0007 ');
    r.deliver();
    expect(r.host.ready).toBe(false);
    expect(r.guests.get('b')!.state).toBe('room');
    r.guests.get('c')!.hello('');
    r.deliver();
    expect(r.host.ready).toBe(true);
    expect(r.host.seats.map(s => s.name)).toEqual(['Host', 'Bea', 'Seat 3', 'Bot']);
    expect(r.guests.get('b')!.seats.every(s => s.connected)).toBe(true);
  });

  it('a host and two guests play a whole match and end on the same chain hash', () => {
    const r = startedRoom();
    expect([...r.guests.values()].map(g => g.state)).toEqual(['playing', 'playing']);
    playOut(r);
    expect(r.director.phase).toBe('over');
    for (const g of r.guests.values()) {
      expect(g.state).toBe('playing');
      expect(g.match!.hash).toBe(r.director.hash);
      expect(g.match!.log.length).toBe(r.director.log.length);
    }
  });

  it('refuses an action a guest signs for another seat, and the match does not change', () => {
    const r = startedRoom();
    const before = r.director.log.length;
    r.host.receive('b', { t: 'act', action: { type: 'roll', by: 'a' } });
    expect(r.director.log.length).toBe(before);
    expect(r.toGuest.get('b')!.at(-1)).toEqual({ t: 'refused', reason: 'not_your_turn' });
  });

  it('refuses a malformed message and a command from a guest', () => {
    const r = startedRoom();
    const before = r.director.log.length;
    r.host.receive('b', { t: 'act', action: { type: 'command', by: 'b', command: { kind: 'pause' } } });
    r.host.receive('b', 'not json at all');
    expect(r.director.log.length).toBe(before);
    expect(r.toGuest.get('b')!.slice(-2)).toEqual([{ t: 'refused', reason: 'bad_message' }, { t: 'refused', reason: 'bad_message' }]);
  });

  it('turns away a guest with another protocol or game version', () => {
    const r = room(PLAYERS, ['b', 'c']);
    r.host.receive('b', { t: 'hello', v: PROTOCOL_VERSION + 1, gameVersion: GAME, name: 'x' });
    r.host.receive('c', { t: 'hello', v: PROTOCOL_VERSION, gameVersion: '9.9.9', name: 'y' });
    r.deliver();
    expect(r.guests.get('b')!).toMatchObject({ state: 'refused', reason: 'version' });
    expect(r.guests.get('c')!).toMatchObject({ state: 'refused', reason: 'game_version' });
    expect(r.host.ready).toBe(false);
  });

  it('flags a desync when a batch does not reach the host hash', () => {
    const r = startedRoom();
    const g = r.guests.get('b')!;
    g.receive({ t: 'actions', actions: [{ atSeq: g.match!.log.length, action: { type: 'roll', by: r.director.actor!.id } }], hash: 'not-the-hash' });
    expect(g.state).toBe('desync');
  });

  it('flags a desync when an action comes at another seq than the host logged it', () => {
    const r = startedRoom();
    const g = r.guests.get('c')!;
    g.receive({ t: 'actions', actions: [{ atSeq: g.match!.log.length + 3, action: { type: 'roll', by: 'a' } }], hash: r.director.hash });
    expect(g.state).toBe('desync');
  });

  it('a guest who leaves mid-match comes back on the same seat and catches up to the host', () => {
    const r = startedRoom();
    playOut(r, 40);
    r.host.left('b');
    expect(r.host.seats.find(s => s.id === 'b')!.state).toBe('away');
    playOut(r, 40); // the match goes on without b's messages... until b must act
    // A new channel: a fresh guest on seat b says hello and is welcomed with the record so far.
    r.guests.get('b')!.hello('Bea');
    r.deliver();
    const g = r.guests.get('b')!;
    expect(g.state).toBe('playing');
    expect(g.match!.hash).toBe(r.director.hash);
    expect(r.matches.get('b')!.length).toBe(2); // a second replica
    playOut(r);
    expect(r.director.phase).toBe('over');
    expect(g.match!.hash).toBe(r.director.hash);
  });

  it('a guest sends one input at a time and none out of turn', () => {
    const r = startedRoom();
    playOut(r, 0);
    const g = r.guests.get('b')!;
    // Bring the match to b's turn.
    const rng = makeRng(1);
    while (r.director.actor?.id !== 'b' && r.director.phase !== 'over') {
      const a = r.director.actor!;
      if (a.id === 'c') { r.guests.get('c')!.act({ type: r.director.phase === 'await_roll' ? 'roll' : 'ack', by: 'c' } as never); r.deliver(); }
      else if (a.controller === 'ai') r.director.act(aiAction(r.director, rng, AI)!);
      else r.director.act({ type: r.director.phase === 'await_roll' ? 'roll' : 'ack', by: a.id } as never);
      r.host.flush(); r.deliver();
    }
    expect(g.act({ type: 'roll', by: 'c' })).toBe(false); // not its seat
    expect(g.act({ type: 'roll', by: 'b' })).toBe(true);
    expect(g.act({ type: 'roll', by: 'b' })).toBe(false); // already on its way
    expect(r.toHost.length).toBe(1);
  });

  it('closing the room tells every guest', () => {
    const r = startedRoom();
    r.host.close();
    r.deliver();
    expect([...r.guests.values()].map(g => [g.state, g.reason])).toEqual([['closed', 'room_closed'], ['closed', 'room_closed']]);
  });
});
