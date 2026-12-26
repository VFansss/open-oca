// GDD 6 (network) and ADR-0009: host-authoritative lockstep between a HostSession and
// GuestSessions over a loopback, with the real director and the shipped pack. Since protocol 2
// (rule 4b) guests join the room, not a seat, and sit on one themselves or are seated.
import { describe, expect, it } from 'vitest';
import { aiAction, standInAction, type AiTuning } from '../../../../src/game/ai';
import { Director, replay, type MatchRecord, type PlayerSetup } from '../../../../src/game/director';
import { GuestSession, HostSession, PROTOCOL_VERSION, type GuestMessage, type HostMessage, type RoomHooks, type RoomLook, type RoomPack, type RoomSeat, type RoomSetup } from '../../../../src/game/net';
import { makeRng } from '../../../../src/game/rng';
import { classicPack } from '../fixtures';

const GAME = '0.1.0';
const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
const pack = classicPack();

/** A seat of the fake lobby the room reads (the page keeps the real one, GDD 31). */
interface FakeSeat { id: string; name: string; kind: RoomSeat['kind']; guest: string | null; playing: boolean; look: RoomLook | null }

/** The pack the fake room plays (protocol 5). */
const PACK: RoomPack = { id: 'openoca', version: '1.0.0', hash: '0123456789abcdef', name: 'Open Oca' };

/**
 * A host and its guests joined by in-memory queues: nothing arrives until `deliver()`. The
 * guests are known by their link ids (`g1`, `g2`, …); seat `a` is the host's, `d` an AI, `b`
 * and `c` start free.
 */
function room(linkIds: string[]) {
  const seats: FakeSeat[] = [
    { id: 'a', name: 'Host', kind: 'local', guest: null, playing: false, look: { color: 0, figure: 'arch:0' } },
    { id: 'b', name: 'Seat 2', kind: 'empty', guest: null, playing: false, look: null },
    { id: 'c', name: 'Seat 3', kind: 'empty', guest: null, playing: false, look: null },
    { id: 'd', name: 'Bot', kind: 'ai', guest: null, playing: false, look: { color: 3, figure: 'arch:3' } },
  ];
  const toGuest = new Map<string, unknown[]>(linkIds.map(id => [id, []]));
  const toHost: { from: string; msg: unknown }[] = [];
  let host!: HostSession;
  /** The lobby's choice the room tells the guests (protocol 4). */
  const choice: { setup: RoomSetup | null } = { setup: null };
  const away = (guest: string | null): boolean => guest !== null && host.guests.find(g => g.id === guest)?.state === 'away';
  const hooks: RoomHooks = {
    seats: () => seats.map(x => ({ ...x, away: away(x.guest), wins: 0, open: x.kind === 'empty' || (x.playing && away(x.guest)) })),
    sit: (guest, seat) => {
      const to = seats.find(x => x.id === seat);
      if (!to || !(to.kind === 'empty' || away(to.guest))) return false;
      for (const x of seats) if (x.guest === guest) Object.assign(x, { kind: 'empty', guest: null, look: null });
      const name = host.guests.find(g => g.id === guest)!.name;
      // Mid-match a free seat is a late join (GDD 1 rule 18): the page adds the player first.
      const d = host.match;
      if (d && to.kind === 'empty') {
        if (!d.act({ type: 'command', by: 'host', command: { kind: 'join', player: { id: to.id, name, controller: 'human' } } })) return false;
        to.playing = true;
      }
      // A guest's seat gets the first colour no other seat holds, as the lobby does (GDD 31 rule 6b).
      const held = seats.filter(x => x !== to && x.look).map(x => x.look!.color);
      const c = [0, 1, 2, 3, 4, 5].find(n => !held.includes(n))!;
      Object.assign(to, { kind: 'guest', guest, name, look: to.look ?? { color: c, figure: `arch:${c}` } });
      return true;
    },
    stand: guest => { for (const x of seats) if (x.guest === guest && !x.playing) Object.assign(x, { kind: 'empty', guest: null, look: null }); },
    release: seat => { const x = seats.find(y => y.id === seat); if (x) Object.assign(x, { kind: 'empty', guest: null, playing: false, look: null }); },
    wins: () => 0,
    defaultName: n => `Guest ${n}`,
    setup: () => choice.setup,
    pack: () => PACK,
    // As the page's setLook: only the guest's own seat, never another seat's colour or figure.
    look: (guest, change) => {
      const mine = seats.find(x => x.guest === guest);
      if (!mine?.look) return false;
      const others = seats.filter(x => x !== mine && x.look).map(x => x.look!);
      const next = { color: change.color ?? mine.look.color, figure: change.figure ?? mine.look.figure };
      if (others.some(l => l.color === next.color || l.figure === next.figure)) return false;
      if (next.color === mine.look.color && next.figure === mine.look.figure) return false;
      mine.look = next;
      return true;
    },
  };
  // JSON both ways, as on the wire.
  /** The links the host closed (GDD 28 rule 11). */
  const dropped: string[] = [];
  host = new HostSession(GAME, { send: (to, msg: HostMessage) => toGuest.get(to)!.push(JSON.parse(JSON.stringify(msg))), drop: id => { dropped.push(id); } }, hooks);
  const guests = new Map<string, GuestSession>();
  /** A guest on a new link `id`. */
  const link = (id: string): GuestSession => {
    toGuest.set(id, []);
    const g = new GuestSession(GAME, (r: MatchRecord) => replay(pack, r), {
      send: (msg: GuestMessage) => toHost.push({ from: id, msg: JSON.parse(JSON.stringify(msg)) }),
    }, () => {});
    guests.set(id, g);
    return g;
  };
  for (const id of linkIds) link(id);
  const deliver = (): void => {
    while (toHost.length || [...toGuest.values()].some(q => q.length)) {
      for (const { from, msg } of toHost.splice(0)) host.receive(from, msg);
      for (const [id, q] of toGuest) for (const m of q.splice(0)) guests.get(id)!.receive(m);
    }
  };
  /** Starts the match with every seat that is not empty, as the page does. */
  const start = (seed = 7): Director => {
    const players: PlayerSetup[] = seats.filter(x => x.kind !== 'empty').map(x => x.kind === 'ai'
      ? { id: x.id, name: x.name, controller: 'ai', aiLevel: 'normal' } : { id: x.id, name: x.name, controller: 'human' });
    for (const x of seats) x.playing = x.kind !== 'empty';
    const director = new Director({ pack, players, seed, matchId: 'net' });
    director.start();
    host.start(director);
    deliver();
    return director;
  };
  return { host, guests, link, deliver, toHost, toGuest, seats, start, choice, dropped };
}

type Room = ReturnType<typeof room> & { director: Director };

/** Bea on seat b and Carlo on seat c, the match started. */
function startedRoom(seed = 7): Room {
  const r = room(['g1', 'g2']);
  r.guests.get('g1')!.hello('Bea');
  r.guests.get('g2')!.hello('Carlo');
  r.deliver();
  r.guests.get('g1')!.sit('b');
  r.guests.get('g2')!.sit('c');
  r.deliver();
  return { ...r, director: r.start(seed) };
}

/** The guest playing seat `seat`. */
const on = (r: Room, seat: string): GuestSession => [...r.guests.values()].find(g => g.seat === seat)!;

/** Plays the match: the host for 'a' and the AI, each guest for its own seat. */
function playOut(r: Room, limit = 5000): void {
  const rng = makeRng(99);
  for (let i = 0; i < limit && r.director.phase !== 'over'; i++) {
    const actor = r.director.actor;
    if (!actor) break;
    const g = on(r, actor.id);
    if (g) {
      const d = g.match!;
      const type = d.phase === 'await_roll' ? 'roll' : d.phase === 'await_ack' ? 'ack' : 'choose';
      g.act(type === 'choose' ? { type, by: actor.id, option: 0 } : { type, by: actor.id });
    } else if (r.host.standingIn.has(actor.id)) {
      // The host's stand-in plays a seat whose guest left (GDD 6 rule 8d).
      r.director.act(standInAction(r.director, AI)!);
    } else if (actor.controller === 'ai') {
      r.director.act(aiAction(r.director, rng, AI)!);
    } else if (actor.id === 'a') {
      const type = r.director.phase === 'await_roll' ? 'roll' : r.director.phase === 'await_ack' ? 'ack' : 'choose';
      r.director.act(type === 'choose' ? { type, by: actor.id, option: 0 } : { type, by: actor.id });
    } else break; // a guest's seat with nobody on it: the match waits
    r.deliver();
    r.host.flush();
    r.deliver();
  }
}

describe('HostSession and GuestSession', () => {
  it('guests join the room, not a seat: they wait in the bar with their names until they sit (GDD 6 rule 4b)', () => {
    const r = room(['g1', 'g2']);
    r.guests.get('g1')!.hello('  Bea\u0007 ');
    r.guests.get('g2')!.hello('');
    r.deliver();
    expect(r.host.present().map(g => g.name)).toEqual(['Bea', 'Guest 2']);
    const g1 = r.guests.get('g1')!;
    expect(g1).toMatchObject({ state: 'room', you: 'g1' });
    expect(g1.present.map(g => g.name)).toEqual(['Bea', 'Guest 2']);
    g1.sit('b');
    r.deliver();
    expect(r.seats.find(x => x.id === 'b')).toMatchObject({ kind: 'guest', guest: 'g1', name: 'Bea' });
    expect(r.host.present().map(g => g.name)).toEqual(['Guest 2']);
    expect(r.guests.get('g2')!.seats.find(x => x.id === 'b')!.guest).toBe('g1'); // everyone hears it
    expect(g1.roomSeat?.id).toBe('b');
  });

  it('a seat already taken is refused; standing up frees it; the host can seat a guest itself', () => {
    const r = room(['g1', 'g2']);
    r.guests.get('g1')!.hello('Bea'); r.guests.get('g2')!.hello('Carlo'); r.deliver();
    r.guests.get('g1')!.sit('b'); r.deliver();
    r.guests.get('g2')!.sit('b'); r.deliver();
    expect(r.seats.find(x => x.id === 'b')!.guest).toBe('g1');
    expect(r.guests.get('g2')!.roomSeat).toBeNull();
    r.guests.get('g1')!.stand(); r.deliver();
    expect(r.seats.find(x => x.id === 'b')!.kind).toBe('empty');
    expect(r.host.seat('g2', 'c')).toBe(true);
    r.deliver();
    expect(r.guests.get('g2')!.roomSeat?.id).toBe('c');
  });

  it('a guest who leaves the room before the match frees its seat', () => {
    const r = room(['g1']);
    r.guests.get('g1')!.hello('Bea'); r.deliver();
    r.guests.get('g1')!.sit('b'); r.deliver();
    r.host.left('g1');
    expect(r.seats.find(x => x.id === 'b')!.kind).toBe('empty');
    expect(r.host.guests).toEqual([]);
  });

  it('a host and two seated guests play a whole match and end on the same chain hash', () => {
    const r = startedRoom();
    expect([...r.guests.values()].map(g => [g.state, g.seat])).toEqual([['playing', 'b'], ['playing', 'c']]);
    playOut(r);
    expect(r.director.phase).toBe('over');
    for (const g of r.guests.values()) {
      expect(g.state).toBe('playing');
      expect(g.match!.hash).toBe(r.director.hash);
      expect(g.match!.log.length).toBe(r.director.log.length);
    }
  });

  it('a guest without a seat watches the match: it follows the host and cannot act', () => {
    const r = room(['g1', 'g2']);
    r.guests.get('g1')!.hello('Bea'); r.guests.get('g2')!.hello('Carlo'); r.deliver();
    r.guests.get('g1')!.sit('b'); r.deliver();
    const started: Room = { ...r, director: r.start() };
    const watcher = r.guests.get('g2')!;
    expect(watcher).toMatchObject({ state: 'playing', seat: null });
    expect(watcher.act({ type: 'roll', by: 'c' })).toBe(false);
    playOut(started);
    expect(started.director.phase).toBe('over');
    expect(watcher.match!.hash).toBe(started.director.hash);
  });

  describe('the pause for everyone (GDD 28)', () => {
    const command = (d: Director, kind: 'pause' | 'resume'): boolean => d.act({ type: 'command', by: 'host', command: { kind } });

    it('reaches every guest, and the match ends on one hash once it goes on (rules 3 and 9)', () => {
      const r = startedRoom();
      expect(command(r.director, 'pause')).toBe(true);
      r.host.flush(); r.deliver();
      expect([...r.guests.values()].map(g => [g.match!.phase, g.match!.actor])).toEqual([['paused', null], ['paused', null]]);
      expect(command(r.director, 'resume')).toBe(true);
      r.host.flush(); r.deliver();
      playOut(r);
      expect(r.director.phase).toBe('over');
      expect([...r.guests.values()].map(g => g.match!.hash)).toEqual([r.director.hash, r.director.hash]);
    });

    it('refuses the move a guest sent while the pause was on its way, and lets it make it again (AC-07)', () => {
      const r = startedRoom();
      for (let i = 0; i < 100 && r.director.actor?.id !== 'b'; i++) playOut(r, 1);
      const bea = on(r, 'b'), move = standInAction(bea.match!, AI)!;
      expect(bea.act(move)).toBe(true); // sent, not arrived yet
      command(r.director, 'pause');
      const paused = r.director.log.length;
      r.host.flush(); r.deliver();
      expect(r.director.log.length).toBe(paused);
      expect(bea.act(move)).toBe(false); // the match is paused here too
      command(r.director, 'resume');
      r.host.flush(); r.deliver();
      expect(bea.act(move)).toBe(true);
      r.deliver(); r.host.flush(); r.deliver();
      expect(r.director.log.length).toBeGreaterThan(paused + 1);
      expect(bea.match!.hash).toBe(r.director.hash);
    });

    it('is there for who comes in meanwhile, who sits and goes on with the others (AC-06)', () => {
      const r = room(['g1', 'g2']);
      r.guests.get('g1')!.hello('Bea'); r.deliver();
      r.guests.get('g1')!.sit('b'); r.deliver();
      const started: Room = { ...r, director: r.start() };
      command(started.director, 'pause');
      r.host.flush(); r.deliver();
      const late = r.guests.get('g2')!;
      late.hello('Carlo'); r.deliver();
      expect(late.match!.phase).toBe('paused');
      expect(late.match!.hash).toBe(started.director.hash);
      late.sit('c'); r.host.flush(); r.deliver();
      expect(late.seat).toBe('c');
      expect(late.match!.phase).toBe('paused');
      command(started.director, 'resume');
      r.host.flush(); r.deliver();
      playOut(started);
      expect(started.director.phase).toBe('over');
      expect(late.match!.hash).toBe(started.director.hash);
    });
  });

  describe('a ban (GDD 28 rule 11)', () => {
    const TOKEN = 'a'.repeat(32);

    it('in the room takes the guest off its seat, tells it why, and its browser does not come back in', () => {
      const r = room(['g1', 'g2']);
      r.guests.get('g1')!.hello('Bea', TOKEN);
      r.guests.get('g2')!.hello('Carlo', 'c'.repeat(32));
      r.deliver();
      r.guests.get('g1')!.sit('b'); r.deliver();
      expect(r.host.ban('g1')).toBe(true);
      r.deliver();
      expect(r.guests.get('g1')!).toMatchObject({ state: 'closed', reason: 'banned' });
      expect(r.seats.find(s => s.id === 'b')).toMatchObject({ kind: 'empty', guest: null });
      expect(r.guests.get('g2')!.present.map(g => g.name)).toEqual(['Carlo']);
      const again = r.link('g3');
      again.hello('Not Bea', TOKEN); r.deliver();
      expect(again).toMatchObject({ state: 'refused', reason: 'banned' });
      expect(r.host.guests.map(g => g.name)).toEqual(['Carlo']);
      expect(r.dropped).toEqual(['g1', 'g3']);
    });

    it('mid-match removes its player for everyone, and the match ends on one hash', () => {
      const r = room(['g1', 'g2']);
      r.guests.get('g1')!.hello('Bea', TOKEN);
      r.guests.get('g2')!.hello('Carlo', 'c'.repeat(32));
      r.deliver();
      r.guests.get('g1')!.sit('b'); r.guests.get('g2')!.sit('c'); r.deliver();
      const started: Room = { ...r, director: r.start() };
      expect(r.host.ban('g1')).toBe(true);
      r.host.flush(); r.deliver();
      expect(r.guests.get('g1')!.state).toBe('closed');
      r.guests.delete('g1');
      playOut(started);
      expect(started.director.phase).toBe('over');
      expect(started.director.log.some(e => e.type === 'rolled' && e.playerId === 'b')).toBe(false);
      expect(r.guests.get('g2')!.match!.hash).toBe(started.director.hash);
    });

    it('reaches a guest who has already left its seat in play', () => {
      const r = room(['g1']);
      r.guests.get('g1')!.hello('Bea', TOKEN); r.deliver();
      r.guests.get('g1')!.sit('b'); r.deliver();
      r.start();
      r.host.left('g1');
      expect(r.host.ban('g1')).toBe(true);
      expect(r.dropped).toEqual([]);
      const again = r.link('g2');
      again.hello('Bea', TOKEN); r.deliver();
      expect(again).toMatchObject({ state: 'refused', reason: 'banned' });
      expect(r.host.ban('nobody')).toBe(false);
    });
  });

  it('refuses an action a guest signs for another seat, and the match does not change', () => {
    const r = startedRoom();
    const before = r.director.log.length;
    r.host.receive('g1', { t: 'act', action: { type: 'roll', by: 'a' } });
    expect(r.director.log.length).toBe(before);
    expect(r.toGuest.get('g1')!.at(-1)).toEqual({ t: 'refused', reason: 'not_your_turn' });
  });

  it('refuses a malformed message and a command from a guest', () => {
    const r = startedRoom();
    const before = r.director.log.length;
    r.host.receive('g1', { t: 'act', action: { type: 'command', by: 'b', command: { kind: 'pause' } } });
    r.host.receive('g1', 'not json at all');
    expect(r.director.log.length).toBe(before);
    expect(r.toGuest.get('g1')!.slice(-2)).toEqual([{ t: 'refused', reason: 'bad_message' }, { t: 'refused', reason: 'bad_message' }]);
  });

  it('turns away a guest with another protocol or game version', () => {
    const r = room(['g1', 'g2']);
    r.host.receive('g1', { t: 'hello', v: PROTOCOL_VERSION + 1, gameVersion: GAME, name: 'x' });
    r.host.receive('g2', { t: 'hello', v: PROTOCOL_VERSION, gameVersion: '9.9.9', name: 'y' });
    r.deliver();
    expect(r.guests.get('g1')!).toMatchObject({ state: 'refused', reason: 'version' });
    expect(r.guests.get('g2')!).toMatchObject({ state: 'refused', reason: 'game_version' });
    expect(r.host.guests).toEqual([]);
  });

  it('flags a desync when a batch does not reach the host hash', () => {
    const r = startedRoom();
    const g = on(r, 'b');
    g.receive({ t: 'actions', actions: [{ atSeq: g.match!.log.length, action: { type: 'roll', by: r.director.actor!.id } }], hash: 'not-the-hash' });
    expect(g.state).toBe('desync');
  });

  it('flags a desync when an action comes at another seq than the host logged it', () => {
    const r = startedRoom();
    const g = on(r, 'c');
    g.receive({ t: 'actions', actions: [{ atSeq: g.match!.log.length + 3, action: { type: 'roll', by: 'a' } }], hash: r.director.hash });
    expect(g.state).toBe('desync');
  });

  it('a guest who leaves mid-match leaves its seat waiting; a new guest takes it and catches up (GDD 6 rule 8)', () => {
    const r = startedRoom();
    playOut(r, 40);
    r.host.left('g1');
    expect(r.host.guests.find(g => g.id === 'g1')!.state).toBe('away');
    expect(r.seats.find(x => x.id === 'b')!.guest).toBe('g1'); // the seat waits
    r.guests.delete('g1');
    playOut(r, 40); // the match goes on without seat b... until b must act
    // A new link: the newcomer watches, then takes the waiting seat.
    const newcomer = r.link('g3');
    newcomer.hello('Bea again'); r.deliver();
    expect(newcomer).toMatchObject({ state: 'playing', seat: null });
    newcomer.sit('b'); r.deliver();
    expect(newcomer.seat).toBe('b');
    expect(newcomer.match!.hash).toBe(r.director.hash);
    expect(r.host.guests.map(g => g.id)).toEqual(['g2', 'g3']); // the one who left is gone for good
    playOut(r);
    expect(r.director.phase).toBe('over');
    expect(newcomer.match!.hash).toBe(r.director.hash);
  });

  it('mid-match a guest who sits on a free seat comes in late, from the start tile, and the match ends on one hash (GDD 1 rule 18)', () => {
    const r = room(['g1', 'g2']);
    r.guests.get('g1')!.hello('Bea'); r.guests.get('g2')!.hello('Carlo'); r.deliver();
    r.guests.get('g1')!.sit('b'); r.deliver();
    const director = r.start();
    const room2: Room = { ...r, director };
    playOut(room2, 30);
    const late = r.guests.get('g2')!;
    expect(late.seat).toBeNull(); // watching
    late.sit('c'); r.deliver();
    expect(late.seat).toBe('c');
    expect(director.player('c')).toMatchObject({ pos: 0, name: 'Carlo' });
    expect(director.log.filter(e => e.type === 'joined').map(e => (e as { playerId: string }).playerId)).toEqual(['c']);
    expect(late.match!.hash).toBe(director.hash);
    // The guest who was already playing gets the join in its next batch and stays in step.
    r.host.flush(); r.deliver();
    expect(r.guests.get('g1')!.state).toBe('playing');
    expect(r.guests.get('g1')!.match!.hash).toBe(director.hash);
    playOut(room2);
    expect(director.phase).toBe('over');
    expect(director.ranking).toContain('c');
    for (const g of r.guests.values()) expect(g.match!.hash).toBe(director.hash);
  });

  it('mid-match a seat on the host device cannot be taken, and a guest in play cannot change seat', () => {
    const r = startedRoom();
    r.guests.get('g1')!.sit('a'); r.deliver();
    expect(r.seats.find(x => x.id === 'a')!.kind).toBe('local');
    r.guests.get('g1')!.sit('c'); r.deliver();
    expect(r.guests.get('g1')!.seat).toBe('b');
    expect(r.director.players.map(p => p.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('back to the lobby after a match: every guest is in the room again, seats kept', () => {
    const r = startedRoom();
    playOut(r);
    r.host.endMatch();
    r.deliver();
    expect([...r.guests.values()].map(g => [g.state, g.roomSeat?.id])).toEqual([['room', 'b'], ['room', 'c']]);
  });

  // The playtest of 2026-12-14: a guest saw the host's Mode and Ruleset only when the match
  // started (BUG-010), had no countdown, and could press seats while the host was still on the
  // results of the last match, with nothing happening (BUG-009).
  it("the room tells the guests the lobby's choice as it changes (protocol 4, BUG-010)", () => {
    const r = room(['g1']);
    const g = r.guests.get('g1')!;
    r.choice.setup = { pack: 'openoca', ruleset: 'classic', theme: 'diorama', playlist: null };
    g.hello('Bea');
    r.deliver();
    expect(g.setup).toEqual({ pack: 'openoca', ruleset: 'classic', theme: 'diorama', playlist: null });
    r.choice.setup = { pack: 'openoca', ruleset: 'sprint', theme: 'diorama', playlist: null };
    r.host.roomChanged();
    r.deliver();
    expect(g.setup?.ruleset).toBe('sprint');
  });

  it('the room tells the guests its pack and every seat its look (protocol 5)', () => {
    const r = room(['g1']);
    const g = r.guests.get('g1')!;
    g.hello('Bea');
    r.deliver();
    expect(g.pack).toEqual(PACK);
    expect(g.seats.map(s => s.look)).toEqual([{ color: 0, figure: 'arch:0' }, null, null, { color: 3, figure: 'arch:3' }]);
  });

  it('a seated guest changes its own look in the room; every guest sees it', () => {
    const r = room(['g1', 'g2']);
    const [bea, carlo] = [r.guests.get('g1')!, r.guests.get('g2')!];
    bea.hello('Bea'); carlo.hello('Carlo');
    r.deliver();
    bea.sit('b');
    r.deliver();
    bea.look({ color: 5, figure: 'arch:5' });
    r.deliver();
    expect(carlo.seats.find(s => s.id === 'b')!.look).toEqual({ color: 5, figure: 'arch:5' });
    expect(bea.seats.find(s => s.id === 'b')!.look).toEqual({ color: 5, figure: 'arch:5' });
  });

  it("a look another seat holds is refused, and a guest without a seat changes nothing", () => {
    const r = room(['g1', 'g2']);
    const [bea, carlo] = [r.guests.get('g1')!, r.guests.get('g2')!];
    bea.hello('Bea'); carlo.hello('Carlo');
    r.deliver();
    bea.sit('b');
    r.deliver();
    const before = r.seats.map(x => x.look);
    bea.look({ color: 0 }); // the host's colour
    r.host.receive('g2', { t: 'look', color: 4 }); // Carlo has no seat
    r.deliver();
    expect(r.seats.map(x => x.look)).toEqual(before);
    expect(bea.state).toBe('room');
  });

  it('mid-match a look message changes nothing: the table keeps the looks it started with', () => {
    const r = startedRoom();
    const before = r.seats.map(x => x.look);
    r.host.receive('g1', { t: 'look', color: 5 });
    r.deliver();
    expect(r.seats.map(x => x.look)).toEqual(before);
  });

  it('a look out of range or naming no figure is a malformed message', () => {
    const r = room(['g1']);
    const g = r.guests.get('g1')!;
    g.hello('Bea');
    r.deliver();
    r.host.receive('g1', { t: 'look', figure: '../x' });
    r.deliver();
    expect(g).toMatchObject({ state: 'refused', reason: 'bad_message' });
  });

  it("the host's countdown reaches every guest, and its end too", () => {
    const r = room(['g1']);
    const g = r.guests.get('g1')!;
    g.hello('Bea');
    r.deliver();
    expect(g.starting).toBe(null);
    r.host.countdown(7);
    r.deliver();
    expect(g.starting).toBe(7);
    r.host.countdown(null);
    r.deliver();
    expect(g.starting).toBe(null);
  });

  it('a guest knows the host is still on the last match until it goes back to the lobby (BUG-009)', () => {
    const r = startedRoom();
    const g = r.guests.get('g1')!;
    expect(g.hostInMatch).toBe(true);
    r.host.endMatch();
    r.deliver();
    expect([g.hostInMatch, g.state]).toEqual([false, 'room']);
  });

  it('a guest sends one input at a time and none out of turn', () => {
    const r = startedRoom();
    const g = on(r, 'b');
    // Bring the match to b's turn.
    const rng = makeRng(1);
    while (r.director.actor?.id !== 'b' && r.director.phase !== 'over') {
      const a = r.director.actor!;
      if (a.id === 'c') { on(r, 'c').act({ type: r.director.phase === 'await_roll' ? 'roll' : 'ack', by: 'c' } as never); r.deliver(); }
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

  describe('a seat whose guest left: the AI plays it, the host removes it, or its guest comes back (GDD 6 rule 8d)', () => {
    /** Bea (token tok-bea) on b and Carlo on c, the match started and a little played. */
    function withTokens(): Room {
      const r = room(['g1', 'g2']);
      r.guests.get('g1')!.hello('Bea', 'tok-bea-0123456789');
      r.guests.get('g2')!.hello('Carlo', 'tok-carlo-012345678');
      r.deliver();
      r.guests.get('g1')!.sit('b'); r.guests.get('g2')!.sit('c'); r.deliver();
      const room2: Room = { ...r, director: r.start() };
      playOut(room2, 30);
      return room2;
    }

    it('the AI stands in only for a seat whose guest left; every guest sees it, and the match ends on one hash', () => {
      const r = withTokens();
      expect(r.host.standIn('b', true)).toBe(false); // Bea is still here
      r.host.left('g1'); r.guests.delete('g1'); r.deliver();
      expect(r.host.standIn('a', true)).toBe(false); // the host's own seat
      expect(r.host.standIn('b', true)).toBe(true);
      r.deliver();
      expect(r.guests.get('g2')!.seats.find(x => x.id === 'b')).toMatchObject({ away: true, standIn: true });
      playOut(r);
      expect(r.director.phase).toBe('over');
      expect(r.guests.get('g2')!.match!.hash).toBe(r.director.hash);
    });

    it('a seat taken back is no longer played by the AI; back in the lobby no seat is', () => {
      const r = withTokens();
      r.host.left('g1'); r.guests.delete('g1');
      r.host.standIn('b', true);
      const back = r.link('g3');
      back.hello('Bea', 'tok-bea-0123456789'); r.deliver();
      expect(r.host.standingIn.has('b')).toBe(false);
      r.host.left('g3'); r.host.standIn('b', true);
      r.host.endMatch();
      expect(r.host.standingIn.size).toBe(0);
    });

    it('removing a seat whose guest left: its turns are skipped, the guest is gone, the seat is free', () => {
      const r = withTokens();
      r.host.left('g1'); r.guests.delete('g1');
      expect(r.host.kick('b')).toBe(true);
      r.host.flush(); r.deliver();
      expect(r.director.player('b').left).toBe(true);
      expect(r.host.guests.map(g => g.id)).toEqual(['g2']);
      expect(r.seats.find(x => x.id === 'b')).toMatchObject({ kind: 'empty', guest: null });
      expect(r.guests.get('g2')!.match!.hash).toBe(r.director.hash);
      playOut(r);
      expect(r.director.phase).toBe('over');
      expect(r.guests.get('g2')!.match!.hash).toBe(r.director.hash);
    });

    it('removing a guest still here: it watches from then on and cannot act; seats of this device and AIs cannot be removed', () => {
      const r = withTokens();
      expect(r.host.kick('a')).toBe(false);
      expect(r.host.kick('d')).toBe(false);
      expect(r.host.kick('b')).toBe(true);
      r.deliver();
      const bea = r.guests.get('g1')!;
      expect(bea).toMatchObject({ state: 'playing', seat: null });
      expect(bea.match!.hash).toBe(r.director.hash);
      expect(r.host.present().map(g => g.name)).toEqual(['Bea']);
      expect(r.host.kick('b')).toBe(false); // once
      playOut(r);
      expect(bea.match!.hash).toBe(r.director.hash);
    });

    it('a guest who comes back with its token sits again on the seat it left, at once', () => {
      const r = withTokens();
      r.host.left('g1'); r.guests.delete('g1');
      playOut(r, 20);
      const back = r.link('g3');
      back.hello('Bea', 'tok-bea-0123456789'); r.deliver();
      expect(back).toMatchObject({ state: 'playing', seat: 'b' });
      expect(back.match!.hash).toBe(r.director.hash);
      expect(r.host.guests.map(g => g.id)).toEqual(['g2', 'g3']);
      expect(r.host.present()).toEqual([]);
      playOut(r);
      expect(r.director.phase).toBe('over');
      expect(back.match!.hash).toBe(r.director.hash);
    });

    it('a link that comes back while the old one still looks open takes the seat over; another token, or a removed seat, does not', () => {
      const r = withTokens();
      const again = r.link('g3');
      again.hello('Bea', 'tok-bea-0123456789'); r.deliver();
      expect(again.seat).toBe('b');
      expect(r.host.guests.map(g => g.id)).toEqual(['g2', 'g3']);
      const stranger = r.link('g4');
      stranger.hello('Mallory', 'tok-carlo-xxxxxxxxx'); r.deliver();
      expect(stranger.seat).toBeNull();
      r.host.left('g3'); r.host.kick('b');
      const late = r.link('g5');
      late.hello('Bea', 'tok-bea-0123456789'); r.deliver();
      expect(late.seat).toBeNull(); // removed for good: it watches
    });

    it('refuses a token that is too short or too long', () => {
      const r = room(['g1']);
      r.toHost.push({ from: 'g1', msg: { t: 'hello', v: PROTOCOL_VERSION, gameVersion: GAME, name: 'Bea', token: 'short' } });
      r.deliver();
      expect(r.guests.get('g1')!.state).toBe('refused');
    });
  });
});
