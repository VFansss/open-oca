// design/gdd/director.md (GDD 1), Acceptance Criteria AC-01..AC-32, with the trigger
// rules of design/gdd/event-triggers.md (GDD 10, T1–T4).
import { describe, expect, it } from 'vitest';
import { aiAction } from '../../../../src/game/ai';
import { Director, drawIndex, roundMatch, type Action, type GameEvent } from '../../../../src/game/director';
import type { Effect, Pack, TriggerRule } from '../../../../src/game/pack';
import { makeRng, type Rng } from '../../../../src/game/rng';
import { RNG_VECTORS } from '../../../shared/pinned';
import { choiceEvent, classicPack, die, makePack, scriptedRng, seats, textEvent, typesFrom } from '../fixtures';

/** A director with `n` seats; `setup` edits the players before the start. */
function play(pack: Pack, n: number, rng: Rng, setup?: (d: Director) => void): Director {
  const d = new Director({ pack, players: seats(n), seed: 7, rng, matchId: 'm1' });
  setup?.(d);
  d.start();
  return d;
}
const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const ack = (d: Director): boolean => d.act({ type: 'ack', by: d.actor!.id });
const host = (d: Director, command: Extract<Action, { type: 'command' }>['command']): boolean => d.act({ type: 'command', by: 'host', command });
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const empty = (id: string) => textEvent(id, [], 'all');
const rule = (r: Partial<TriggerRule> & Pick<TriggerRule, 'id' | 'at' | 'group'>): TriggerRule => r as TriggerRule;

describe('loops and rounds', () => {
  it('AC-01: the log opens with matchStarted (seed), roundStarted and three turns in seat order', () => {
    const d = play(makePack(), 3, scriptedRng([]));
    expect(typesFrom(d).slice(0, 3)).toEqual(['matchStarted', 'roundStarted', 'loopStarted']);
    expect(d.log[0]).toMatchObject({ type: 'matchStarted', seed: 7, players: ['a', 'b', 'c'], matchId: 'm1', seq: 0 });
    expect(d.current).toMatchObject({ kind: 'turn', subject: 'a' });
    expect(d.planned.map(l => l.subject)).toEqual(['b', 'c']);
  });

  it('AC-02: a trapped player is stuck, a skipping one skips, nobody else waits', () => {
    const d = play(makePack({ length: 30 }), 3, scriptedRng([die(1)]), d => {
      Object.assign(d.player('b'), { pos: 5, trapped: 5 });
      d.player('c').skip = 1;
    });
    roll(d);
    expect(of(d, 'stuck').map(e => e.playerId)).toEqual(['b']);
    expect(of(d, 'skipped')).toMatchObject([{ playerId: 'c', left: 0 }]);
    expect(d.player('c').skip).toBe(0);
    expect(d.round).toBe(2);
    expect(d.actor!.id).toBe('a');
  });

  it('AC-03: a reroll tile waits for a second roll in the same loop', () => {
    const d = play(makePack({ tiles: { 3: [{ type: 'reroll' }] } }), 2, scriptedRng([die(3)]));
    const loop = d.current!.id;
    roll(d);
    expect(d.phase).toBe('await_roll');
    expect(d.actor!.id).toBe('a');
    expect(d.current!.id).toBe(loop);
  });
});

describe('the four insertion moments', () => {
  it('AC-04: a "now" event during a choice plays, then the same choice comes back', () => {
    const pack = makePack({ tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [choiceEvent('fork')], storm: [textEvent('storm', [{ type: 'attribute', attribute: 'money', delta: -5 }], 'all')] } });
    const d = play(pack, 2, scriptedRng([die(2), 0, 0]));
    roll(d);
    expect(d.phase).toBe('await_choice');
    const waiting = d.current!.id;
    host(d, { kind: 'launch', group: 'storm', launch: 'now', subject: null });
    expect(d.phase).toBe('await_choice');
    expect(d.current!.id).toBe(waiting);
    expect(d.pendingEvent!.id).toBe('fork');
    expect(of(d, 'loopSuspended').map(e => e.suspended)).toContain(waiting);
    expect(of(d, 'loopResumed').map(e => e.resumed)).toContain(waiting);
    expect(d.player('a').attrs.get('money')).toBe(95);
  });

  it('AC-05: a "next" event enters right after the current loop', () => {
    const d = play(makePack({ events: { g: [empty('g')] } }), 3, scriptedRng([]));
    host(d, { kind: 'launch', group: 'g', launch: 'next', subject: null });
    expect(d.planned.map(l => l.kind === 'turn' ? l.subject : l.group)).toEqual(['g', 'b', 'c']);
  });

  it('AC-06: "at the start of round 4" is round 4\'s first loop; round 2 or 1 is refused', () => {
    const d = play(makePack({ length: 60, events: { g: [empty('g')] } }), 1, scriptedRng([die(1), die(1), 0, die(1)]));
    roll(d);
    expect(d.round).toBe(2);
    const before = d.log.length;
    expect(host(d, { kind: 'launch', group: 'g', launch: { round: 2 }, subject: null })).toBe(false);
    expect(host(d, { kind: 'launch', group: 'g', launch: { round: 1 }, subject: null })).toBe(false);
    expect(d.log.length).toBe(before);
    expect(host(d, { kind: 'launch', group: 'g', launch: { round: 4 }, subject: null })).toBe(true);
    roll(d); roll(d);
    const r4 = d.log.findIndex(e => e.type === 'roundStarted' && e.round === 4);
    expect(d.log.slice(r4).find(e => e.type === 'loopStarted')).toMatchObject({ kind: 'event', group: 'g' });
  });

  it('AC-07: "in 3 loops" from the last loop lands third in the next round; drops and "next" move it', () => {
    const triggers = [rule({ id: 'later', at: 'round_end', round: { to: 1 }, group: 'g', launch: { in_loops: 3 } })];
    const d = play(makePack({ length: 60, triggers, rules: { min_lead_loops: 0 }, events: { g: [empty('g')], m: [empty('m')] } }), 4, scriptedRng(Array(4).fill(die(1))));
    for (let i = 0; i < 4; i++) roll(d);
    expect(d.round).toBe(2);
    const label = (l: { kind: string; subject: string | null; group?: string }) => (l.kind === 'turn' ? l.subject : l.group);
    expect([d.current, ...d.planned].map(l => label(l!))).toEqual(['a', 'b', 'g', 'c', 'd']);
    host(d, { kind: 'launch', group: 'm', launch: 'next', subject: null });
    expect(d.planned.map(label)).toEqual(['m', 'b', 'g', 'c', 'd']);
    host(d, { kind: 'kick', playerId: 'b' });
    expect(d.planned.map(label)).toEqual(['m', 'b', 'g', 'c', 'd']); // b falls only when it reaches the head
  });

  it('AC-08: nested "now" loops resume in reverse order; past max_chain the last becomes "next"', () => {
    const events = {
      e1: [textEvent('e1', [{ type: 'event', group: 'e2' }])],
      e2: [textEvent('e2', [{ type: 'event', group: 'e3' }])],
      e3: [textEvent('e3')],
    };
    const pack = makePack({ tiles: { 2: [{ type: 'event', group: 'e1' }] }, events, rules: { max_chain: 2 } });
    const d = play(pack, 2, scriptedRng([die(2), 0, 0, 0]));
    const turn = d.current!.id;
    roll(d);
    const e1 = d.current!.id;
    ack(d);
    const e2 = d.current!.id;
    ack(d);
    expect(of(d, 'launchDemoted')).toHaveLength(1);
    expect(of(d, 'loopResumed').map(e => e.resumed)).toEqual([e1, turn]);
    expect(e2).not.toBe(e1);
    // The demoted e3 plays right after the turn, before b.
    expect(d.current).toMatchObject({ kind: 'event', group: 'e3' });
  });
});

describe('players leaving', () => {
  it('AC-09: a kicked current player\'s turn falls on return, and so do their planned turns', () => {
    const d = play(makePack(), 3, scriptedRng([die(1)]));
    host(d, { kind: 'kick', playerId: 'b' });
    expect(d.actor!.id).toBe('a');
    host(d, { kind: 'kick', playerId: 'a' });
    expect(of(d, 'loopDropped').map(e => e.reason)).toEqual(['actor_gone', 'actor_gone']);
    expect(d.actor!.id).toBe('c');
  });

  it('AC-10: when everybody has left the match is over with reason empty', () => {
    const d = play(makePack(), 2, scriptedRng([]));
    host(d, { kind: 'kick', playerId: 'a' });
    host(d, { kind: 'kick', playerId: 'b' });
    expect(d.phase).toBe('over');
    expect(of(d, 'matchOver')[0].reason).toBe('empty');
    expect(d.log.at(-1)!.type).toBe('matchOver');
  });
});

describe('actions and time', () => {
  it('AC-11: a roll from the wrong player or a choice while rolling is refused, nothing changes', () => {
    const d = play(makePack(), 2, scriptedRng([]));
    const before = JSON.stringify(d.snapshot());
    const length = d.log.length;
    expect(d.act({ type: 'roll', by: 'b' })).toBe(false);
    expect(d.act({ type: 'choose', by: 'a', option: 0 })).toBe(false);
    expect(d.log.length).toBe(length);
    expect(JSON.stringify(d.snapshot())).toBe(before);
  });

  it('AC-12: timeout applies the default option (1), else option 0; while rolling it rolls', () => {
    for (const [dflt, expected] of [[1, 1], [undefined, 0]] as const) {
      const pack = makePack({ tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [choiceEvent('fork', [], [], dflt)] } });
      const d = play(pack, 2, scriptedRng([die(2), 0]));
      expect(d.act({ type: 'timeout' })).toBe(true);
      expect(of(d, 'rolled')).toHaveLength(1);
      expect(d.phase).toBe('await_choice');
      d.act({ type: 'timeout' });
      expect(of(d, 'chose')[0].option).toBe(expected);
    }
  });

  it('AC-13: in pause a roll is refused; resume brings back await_roll', () => {
    const d = play(makePack(), 2, scriptedRng([]));
    host(d, { kind: 'pause' });
    expect(d.phase).toBe('paused');
    expect(d.act({ type: 'roll', by: 'a' })).toBe(false);
    host(d, { kind: 'resume' });
    expect(d.phase).toBe('await_roll');
  });
});

describe('hooks', () => {
  it('AC-14: one rule per trigger point fires at its point, in order', () => {
    const at = (id: string, point: TriggerRule['at'], extra: Partial<TriggerRule> = {}) => rule({ id, at: point, group: 'g', launch: { round: 99 }, ...extra });
    const triggers = [
      at('r_end', 'round_end'), at('l_end', 'loop_end'), at('thr', 'attribute_threshold', { attribute: 'money', at_most: 50 }),
      at('tile', 'tile_landed'), at('l_start', 'loop_start'), at('r_start', 'round_start'), at('m_start', 'match_start'),
    ];
    const d = play(makePack({ triggers, tiles: { 2: [{ type: 'attribute', attribute: 'money', delta: -60 }] }, events: { g: [empty('g')] } }), 1, scriptedRng([die(2)]));
    roll(d);
    expect(of(d, 'triggerFired').map(e => e.rule).slice(0, 7)).toEqual(['m_start', 'r_start', 'l_start', 'tile', 'thr', 'l_end', 'r_end']);
  });

  it('GDD 11 rule 9: two players on the same tile rank by seat, never by money', () => {
    // a rolls 2 onto an empty tile; b rolls 1 onto +50 money and one step on: same tile, more money.
    const pack = makePack({ length: 60, rules: { max_rounds: 1 }, tiles: { 1: [{ type: 'attribute', attribute: 'money', delta: 50 }, { type: 'move', by: 1 }] } });
    const d = play(pack, 2, scriptedRng([die(2), die(1)]));
    roll(d); roll(d);
    expect(d.player('a').pos).toBe(2);
    expect(d.player('b').pos).toBe(2);
    expect(of(d, 'matchOver')[0].ranking).toEqual(['a', 'b']);
  });

  it('AC-15: with max_rounds 3 the match closes before round 4 and planned loops fall', () => {
    const triggers = [rule({ id: 'late', at: 'round_end', round: { from: 3 }, group: 'g', launch: { in_loops: 1 } })];
    const d = play(makePack({ length: 60, triggers, rules: { max_rounds: 3 }, events: { g: [empty('g')] } }), 1, scriptedRng([die(1), die(1), die(1)]));
    roll(d); roll(d); roll(d);
    const over = of(d, 'matchOver')[0];
    expect(over.reason).toBe('rounds');
    expect(over.dropped).toEqual([of(d, 'triggerFired')[0].launched]);
    expect(of(d, 'roundStarted').map(e => e.round)).toEqual([1, 2, 3]);
  });

  it('AC-30: a trap opens when nobody free is behind; it holds when someone is', () => {
    const trapped = (other: number) => play(makePack({ length: 30 }), 2, scriptedRng([]), d => {
      Object.assign(d.player('a'), { pos: 20, trapped: 20 });
      d.player('b').pos = other;
    });
    const ahead = trapped(25);
    expect(of(ahead, 'trapReleased')).toMatchObject([{ playerId: 'a', reason: 'unreachable' }]);
    expect(ahead.actor!.id).toBe('a');
    const behind = trapped(15);
    expect(of(behind, 'stuck').map(e => e.playerId)).toEqual(['a']);
    const alone = play(makePack({ length: 30 }), 1, scriptedRng([]), d => Object.assign(d.player('a'), { pos: 20, trapped: 20 }));
    expect(of(alone, 'trapReleased')).toHaveLength(1);
    expect(alone.phase).toBe('await_roll');
  });

  // Requests of 2026-12-06: a trap with `escape: even` lets its player out on an even
  // roll; an effect's move never pulls a trapped pawn out (a director event did).
  const well = { well: { name: 'Pozzo', effects: [{ type: 'trap' as const, escape: 'even' as const }], look: 'well', relief: 'blocking' as const } };

  it('trap escape: an odd roll keeps the player in, without moving; an even roll lets them out and moves them', () => {
    const d = play(makePack({ length: 30, tileTypes: well, tiles: { 20: 'well' } }), 2, scriptedRng([die(3), die(1), die(4)]), x => {
      Object.assign(x.player('a'), { pos: 20, trapped: 20 });
      x.player('b').pos = 5; // someone free behind: no automatic release
    });
    expect(d.phase).toBe('await_roll'); // the trapped player rolls
    roll(d);
    expect(of(d, 'stuck')).toMatchObject([{ playerId: 'a', index: 20, total: 3 }]);
    expect(d.player('a')).toMatchObject({ pos: 20, trapped: 20 });
    roll(d); // b
    roll(d); // a rolls 4
    expect(of(d, 'trapEscaped')).toMatchObject([{ playerId: 'a', index: 20, total: 4 }]);
    expect(d.player('a')).toMatchObject({ pos: 24, trapped: null });
  });

  it('trap escape: nobody behind does not open it; the roll still decides', () => {
    const d = play(makePack({ length: 30, tileTypes: well, tiles: { 20: 'well' } }), 2, scriptedRng([die(5)]), x => {
      Object.assign(x.player('a'), { pos: 20, trapped: 20 });
      x.player('b').pos = 25;
    });
    expect(of(d, 'trapReleased')).toEqual([]);
    roll(d);
    expect(d.player('a')).toMatchObject({ pos: 20, trapped: 20 });
  });

  it('a trapped pawn stays put when an event moves everyone; the others move', () => {
    const pack = makePack({
      length: 30, tileTypes: well, tiles: { 20: 'well', 3: [{ type: 'event', group: 'wind' }] },
      events: { wind: [textEvent('wind', [{ type: 'move', by: -2 }, { type: 'move_to', to: 1 }], 'all')] },
    });
    const d = play(pack, 2, scriptedRng([die(3), 0]), x => Object.assign(x.player('b'), { pos: 20, trapped: 20 }));
    roll(d);
    expect(d.player('b')).toMatchObject({ pos: 20, trapped: 20 });
    expect(d.player('a').pos).toBe(1);
    expect(of(d, 'moved').filter(e => e.playerId === 'b')).toEqual([]);
    expect(of(d, 'stuck').map(e => e.playerId)).toEqual(['b', 'b']);
  });

  it('a release effect frees the trapped pawn, so the move after it takes it out (S-1, bankruptcy in the well)', () => {
    const pack = makePack({
      length: 30, tileTypes: well, tiles: { 20: 'well', 3: [{ type: 'event', group: 'ruin' }] },
      events: { ruin: [textEvent('ruin', [{ type: 'release' }, { type: 'move_to', to: 0 }], 'all')] },
    });
    const d = play(pack, 2, scriptedRng([die(3), 0]), x => Object.assign(x.player('b'), { pos: 20, trapped: 20 }));
    roll(d);
    expect(d.player('b')).toMatchObject({ pos: 0, trapped: null });
    expect(of(d, 'trapReleased')).toMatchObject([{ playerId: 'b', reason: 'effect' }]);
    expect(of(d, 'stuck').filter(e => e.playerId === 'b')).toEqual([]);
  });

  it('a release effect on a free pawn does nothing and logs nothing', () => {
    const pack = makePack({ length: 30, tiles: { 3: [{ type: 'release' }] } });
    const d = play(pack, 2, scriptedRng([die(3)]));
    roll(d);
    expect(of(d, 'trapReleased')).toEqual([]);
    expect(d.player('a').pos).toBe(3);
  });

  // Cross-review S2-2 (user, 2026-12-06): a director move onto "tira ancora" must not be lost.
  const wind = (tile2: Effect[]) => makePack({
    length: 30, tiles: { 3: [{ type: 'event', group: 'wind' }], 2: tile2 },
    events: { wind: [textEvent('wind', [{ type: 'move', by: 2 }], 'all')] },
  });

  it('S2-2: a reroll outside a turn of that player gives them an extra turn right after the current loop', () => {
    const d = play(wind([{ type: 'reroll' }]), 3, scriptedRng([die(3), 0, die(2)]), x => { x.player('b').skip = 1; });
    roll(d); // a → 3, wind: a → 5, b → 2 (reroll, not b's turn), c → 2 (same)
    expect(of(d, 'reroll').map(e => e.playerId)).toEqual(['b', 'c']);
    expect(d.planned.map(l => `${l.kind}:${l.subject}`)).toEqual(['turn:c', 'turn:b', 'turn:c']);
    expect(d.actor!.id).toBe('b');
    roll(d); // b's extra turn: it does not use up b's skip
    expect(d.player('b').skip).toBe(1);
    expect(d.actor!.id).toBe('c');
  });

  it('S2-2: move_again outside a turn repeats the move that brought the pawn there', () => {
    const d = play(wind([{ type: 'move_again' }]), 2, scriptedRng([die(3), 0]));
    roll(d); // a → 3, wind: a → 5, b → 2 (goose) → 4
    expect(d.player('b').pos).toBe(4);
  });

  // Cross-review S2-1 (user, 2026-12-07): a pawn freed inside an `all` move moves in that same
  // event, whatever the seat order: its held move plays as soon as it is freed.
  const windWell = makePack({
    length: 30, tileTypes: well, tiles: { 3: [{ type: 'event', group: 'wind' }], 10: 'well' },
    events: { wind: [textEvent('wind', [{ type: 'move', by: 2 }], 'all')] },
  });

  it('S2-1: freed by a later seat in the same all move, the trapped pawn still makes that move', () => {
    const d = play(windWell, 3, scriptedRng([die(3), 0]), x => {
      Object.assign(x.player('b'), { pos: 10, trapped: 10 });
      x.player('c').pos = 8;
    });
    roll(d); // a → 3, wind: a → 5; b held in the well; c → 10 frees b, b → 12
    expect(of(d, 'released')).toMatchObject([{ playerId: 'b', by: 'c' }]);
    expect([d.player('b').pos, d.player('b').trapped]).toEqual([12, null]);
    expect([d.player('c').pos, d.player('c').trapped]).toEqual([10, 10]);
  });

  it('S2-1: freed by an earlier seat, the pawn makes the same move once: the seat order changes nothing', () => {
    const d = play(windWell, 3, scriptedRng([die(3), 0]), x => {
      x.player('b').pos = 8;
      Object.assign(x.player('c'), { pos: 10, trapped: 10 });
    });
    roll(d); // a → 3, wind: a → 5; b → 10 frees c; c → 12
    expect(of(d, 'released')).toMatchObject([{ playerId: 'c', by: 'b' }]);
    expect([d.player('c').pos, d.player('c').trapped]).toEqual([12, null]);
    expect(of(d, 'moved').filter(e => e.playerId === 'c')).toHaveLength(1);
  });

  it('another player landing on the trap still frees the one inside', () => {
    const d = play(makePack({ length: 30, tileTypes: well, tiles: { 4: 'well' } }), 2, scriptedRng([die(4)]), x => Object.assign(x.player('b'), { pos: 4, trapped: 4 }));
    roll(d);
    expect(of(d, 'released')).toMatchObject([{ playerId: 'b', by: 'a' }]);
    expect(d.player('a').trapped).toBe(4);
  });
});

describe('actor presence (GDD 35 rules 2–4; before, the director presence of GDD 10 rule 11)', () => {
  const actor = (id: string, group: string, min: number, max: number, every: number, more: object = {}) =>
    ({ id, name: id, icon: 'director', presence: { chance: { min, max }, every }, group, ...more });
  const presence = (min: number, max: number, every: number) => makePack({
    length: 30, rules: { actors: [actor('director', 'dir', min, max, every)] },
    events: { dir: [empty('gust')] },
  });
  const planned = (d: Director) => d.planned.map(l => `${l.kind}:${l.subject ?? l.group}`);

  it('every player loop, a sure presence plans a director event right after the next loop', () => {
    const d = play(presence(100, 100, 1), 3, scriptedRng([die(1), 0.5, 0.5]));
    roll(d); // a's turn ends: draw; b's turn starts
    expect(of(d, 'actorPresence')).toMatchObject([{ presence: 100, fired: true }]);
    expect(planned(d)).toEqual(['event:dir', 'turn:c']);
  });

  it('a presence of 0 never plans anything, and the draw happens only every n player loops', () => {
    const d = play(presence(0, 0, 2), 3, scriptedRng([die(1), die(1), 0.3, 0, die(1)]));
    roll(d);
    expect(of(d, 'actorPresence')).toEqual([]);
    roll(d); // second player loop: draw
    expect(of(d, 'actorPresence')).toMatchObject([{ presence: 0, fired: false }]);
    expect(planned(d)).toEqual([]);
  });

  it('planned at the end of a round, the event shows on the timeline after the first turn of the next round', () => {
    // A round_end card for each player holds the director at the end of round 1, with the next round not planned yet.
    const pack = makePack({
      length: 30, rules: { actors: [actor('director', 'dir', 100, 100, 2)] },
      triggers: [rule({ id: 'tea', at: 'round_end', for_each: 'each', group: 'tea', launch: 'now' })],
      events: { dir: [empty('gust')], tea: [textEvent('tea')] },
    });
    const d = play(pack, 2, scriptedRng([die(1), die(1), 0.5, 0.5, 0]));
    roll(d); // a
    roll(d); // b: draw → after the first turn of round 2; then the round_end card waits
    expect(d.phase).toBe('await_ack');
    const items = d.timeline(0).filter(i => i.status !== 'past' && i.status !== 'current' && i.kind !== 'end');
    expect(items.map(i => `${i.kind}:${i.subject ?? i.group}`).slice(0, 4)).toEqual(['event:b', 'turn:a', 'event:dir', 'turn:b']);
  });

  it('the presence is drawn inside the window', () => {
    const d = play(presence(20, 40, 1), 2, scriptedRng([die(1), 0.5, 0.99]));
    roll(d);
    expect(of(d, 'actorPresence')).toMatchObject([{ presence: 30, fired: false }]);
  });

  it('two sure actors draw in list order and both events wait after the next loop, the first one first', () => {
    const pack = makePack({
      length: 30, rules: { actors: [actor('flood', 'wet', 100, 100, 1), actor('fox', 'bite', 100, 100, 1)] },
      events: { wet: [empty('splash')], bite: [empty('snap')] },
    });
    const d = play(pack, 3, scriptedRng([die(1), 0.5, 0.5, 0.5, 0.5]));
    roll(d);
    expect(of(d, 'actorPresence').map(e => e.actor)).toEqual(['flood', 'fox']);
    expect(planned(d)).toEqual(['event:wet', 'event:bite', 'turn:c']);
  });

  it('an actor with from_round 2 does not draw in round 1', () => {
    const pack = makePack({ length: 30, rules: { actors: [actor('fox', 'dir', 100, 100, 1, { from_round: 2 })] }, events: { dir: [empty('gust')] } });
    const d = play(pack, 2, scriptedRng([die(1), die(1), 0.5, 0.5]));
    roll(d);
    roll(d);
    expect(of(d, 'actorPresence')).toEqual([]);
  });

  it('an actor counted per round draws once at the end of each round, not after each turn', () => {
    const pack = makePack({ length: 30, rules: { actors: [actor('fox', 'dir', 100, 100, 1, { presence: { chance: { min: 100, max: 100 }, every: 1, per: 'round' } })] }, events: { dir: [empty('gust')] } });
    const d = play(pack, 2, scriptedRng([die(1), die(1), 0.5, 0.5]));
    roll(d);
    expect(of(d, 'actorPresence')).toEqual([]);
    roll(d); // b ends round 1: round_end draws once
    expect(of(d, 'actorPresence')).toMatchObject([{ actor: 'fox', fired: true }]);
  });
});

describe('threshold warning on a choice (user decision 2026-12-06, cross-review D2-1)', () => {
  it('names, per option, the groups whose threshold rule it would set off for that player', () => {
    const triggers = [rule({ id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bankruptcy', launch: 'now' })];
    const pack = makePack({ triggers, money: { initial: 30, min: 0 }, events: { bankruptcy: [empty('broke')] } });
    const d = play(pack, 2, scriptedRng([]));
    const options: Effect[][] = [
      [{ type: 'attribute', attribute: 'money', delta: -40 }, { type: 'move', by: 4 }],
      [],
      [{ type: 'attribute', attribute: 'money', delta: -20 }],
      [{ type: 'attribute', attribute: 'money', set: 0 }],
    ];
    const ev = { ...choiceEvent('peddler'), options: options.map((effects, k) => ({ label: `o${k}`, effects })) };
    expect(d.optionThresholds(ev, 'a')).toEqual([['bankruptcy'], [], [], ['bankruptcy']]);
    d.player('a').attrs.set('money', 0); // already at the threshold: nothing more to cross
    expect(d.optionThresholds(ev, 'a')).toEqual([[], [], [], []]);
  });
});

describe('formulas and determinism', () => {
  it('AC-16: with max_chain 6 a chain of 8 linked tiles fires 6 and stops', () => {
    const tiles = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i + 1, [{ type: 'move' as const, by: 1 }]]));
    const d = play(makePack({ length: 20, tiles }), 2, scriptedRng([die(1)]));
    roll(d);
    expect(of(d, 'landed').filter(e => e.playerId === 'a')).toHaveLength(6);
    expect(of(d, 'chainStopped')).toHaveLength(1);
    expect(d.player('a').pos).toBe(7);
  });

  it('AC-17: from a group of 12 with r = 0.5 the event at index 6 comes out', () => {
    expect(drawIndex(0.5, 12)).toBe(6);
  });

  it('AC-22: mulberry32 matches the test vectors of D1', () => {
    const first3 = (seed: number) => { const r = makeRng(seed); return [r(), r(), r()].map(v => v.toFixed(10)); };
    for (const [seed, values] of Object.entries(RNG_VECTORS)) expect(first3(Number(seed))).toEqual(values);
    expect(Object.keys(RNG_VECTORS)).toEqual(['0', '7', '4294967295']);
  });

  /** A whole AI match on the openoca pack, seed 7; returns the director. */
  function aiMatch(seed = 7, stopAt = Infinity): Director {
    const players = seats(4).map(p => ({ ...p, controller: 'ai' as const }));
    const d = new Director({ pack: classicPack(), players, seed, matchId: 'm7' });
    const ai = makeRng(99);
    d.start();
    const tuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
    for (let i = 0; i < 5000 && d.phase !== 'over' && d.log.length < stopAt; i++) {
      const a = aiAction(d, ai, tuning);
      if (!a || !d.act(a)) throw new Error(`stuck in ${d.phase}`);
    }
    return d;
  }

  it('AC-18 (and GDD 2 AC-27): the openoca pack with seed 7 ends, and the same seed gives the same log twice', () => {
    const one = aiMatch(), two = aiMatch();
    expect(one.phase).toBe('over');
    expect(JSON.stringify(two.log)).toBe(JSON.stringify(one.log));
    expect(one.log.every((e, i) => e.seq === i)).toBe(true);
  });

  it('AC-19: replaying a half match\'s actions from zero gives the same state at the same seq', () => {
    const half = aiMatch(7, 300);
    const actions = half.log.filter((e): e is Extract<GameEvent, { type: 'action' }> => e.type === 'action').map(e => e.action);
    const again = new Director({ pack: classicPack(), players: seats(4).map(p => ({ ...p, controller: 'ai' as const })), seed: 7, matchId: 'm7' });
    again.start();
    for (const a of actions) expect(again.act(a)).toBe(true);
    expect(JSON.stringify(again.log)).toBe(JSON.stringify(half.log));
    expect(JSON.stringify(again.snapshot())).toBe(JSON.stringify(half.snapshot()));
  });

  it('AC-21: [money −50, move_to 12] fires tile 12 entirely; bankruptcy enters only at the end of the list', () => {
    const triggers = [rule({ id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bankruptcy', launch: 'now' })];
    const pack = makePack({
      length: 20, triggers, money: { initial: 20, min: 0 },
      tiles: { 3: [{ type: 'attribute', attribute: 'money', delta: -50 }, { type: 'move_to', to: 12 }], 12: [{ type: 'skip', turns: 1 }] },
      events: { bankruptcy: [textEvent('broke', [{ type: 'move_to', to: 0 }, { type: 'attribute', attribute: 'money', set: 100 }])] },
    });
    const d = play(pack, 2, scriptedRng([die(3), 0]));
    roll(d);
    const order = typesFrom(d).filter(t => ['attribute', 'moved', 'landed', 'skipNext', 'triggerFired', 'loopSuspended'].includes(t));
    expect(order).toEqual(['moved', 'landed', 'attribute', 'moved', 'landed', 'skipNext', 'triggerFired', 'loopSuspended']);
    expect(d.pendingEvent!.id).toBe('broke');
    ack(d);
    expect(d.player('a')).toMatchObject({ pos: 0, skip: 1 });
    expect(d.player('a').attrs.get('money')).toBe(100);
    expect(d.actor!.id).toBe('b');
  });

  it('S2-3: arriving wins over bankruptcy in the same list; a threshold never fires on a pawn at the finish', () => {
    const triggers = [rule({ id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bankruptcy', launch: 'now' })];
    const pack = makePack({
      length: 20, triggers, money: { initial: 10, min: 0 },
      tiles: { 3: [{ type: 'attribute', attribute: 'money', delta: -10 }, { type: 'move_to', to: 20 }] },
      events: { bankruptcy: [textEvent('broke', [{ type: 'release' }, { type: 'move_to', to: 0 }, { type: 'attribute', attribute: 'money', set: 100 }])] },
    });
    const d = play(pack, 2, scriptedRng([die(3)]));
    roll(d);
    expect(of(d, 'triggerFired')).toEqual([]);
    expect(of(d, 'finished')).toMatchObject([{ playerId: 'a', rank: 1 }]);
    expect(d.player('a').pos).toBe(20);
  });

  it('AC-23: the tile\'s event plays before bankruptcy, which plays before a tile_landed "now" rule', () => {
    const triggers = [
      rule({ id: 'here', at: 'tile_landed', tiles: [2], group: 'r', launch: 'now' }),
      rule({ id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bankruptcy', launch: 'now' }),
    ];
    const build = (gift: number) => makePack({
      triggers, money: { initial: 20, min: 0 },
      tiles: { 2: [{ type: 'attribute', attribute: 'money', delta: -50 }, { type: 'event', group: 'x' }] },
      events: {
        x: [textEvent('x', gift ? [{ type: 'attribute', attribute: 'money', delta: gift }] : [])],
        r: [empty('r')], bankruptcy: [empty('broke')],
      },
    });
    const groups = (d: Director) => of(d, 'eventDrawn').map(e => e.group);
    const saved = play(build(60), 2, scriptedRng([die(2), 0, 0]));
    roll(saved); ack(saved);
    expect(groups(saved)).toEqual(['x', 'r']);
    const broke = play(build(0), 2, scriptedRng([die(2), 0, 0, 0]));
    roll(broke); ack(broke);
    expect(groups(broke)).toEqual(['x', 'bankruptcy', 'r']);
  });
});

describe('queue and end decisions (2026-12-05)', () => {
  const label = (l: { kind: string; subject: string | null; group?: string }) => (l.kind === 'turn' ? l.subject : l.group);

  it('AC-24: launches of one point keep their order; a later "next" goes before', () => {
    const triggers = [rule({ id: 'rule_a', at: 'round_start', group: 'ga' }), rule({ id: 'rule_b', at: 'round_start', group: 'gb' })];
    const d = play(makePack({ triggers, events: { ga: [empty('ga')], gb: [empty('gb')], e: [empty('e')], m: [empty('m')] } }), 1, scriptedRng([]));
    expect(d.planned.map(label)).toEqual(['ga', 'gb']);
    const q = play(makePack({ events: { e: [empty('e')], m: [empty('m')] } }), 3, scriptedRng([]));
    host(q, { kind: 'launch', group: 'e', launch: 'next', subject: null });
    host(q, { kind: 'launch', group: 'm', launch: 'next', subject: null });
    expect(q.planned.map(label)).toEqual(['m', 'e', 'b', 'c']);
  });

  it('AC-25: a round_start "next" with lead 4 enters after the 4 turns; a "now" plays before T1', () => {
    const triggers = [rule({ id: 'late', at: 'round_start', group: 'g' }), rule({ id: 'first', at: 'round_start', group: 'n', launch: 'now' })];
    const d = play(makePack({ triggers, events: { g: [empty('g')], n: [empty('n')] } }), 4, scriptedRng([0]));
    expect(of(d, 'loopStarted')[0]).toMatchObject({ kind: 'event', group: 'n' });
    expect([d.current, ...d.planned].map(l => label(l!))).toEqual(['a', 'b', 'c', 'd', 'g']);
  });

  it('AC-26: N = 7 launched at round_end with 2-turn rounds is the last loop of the third round after', () => {
    const triggers = [rule({ id: 'far', at: 'round_end', round: { to: 1 }, group: 'g', launch: { in_loops: 7 } })];
    const d = play(makePack({ length: 60, triggers, events: { g: [empty('g')] } }), 2, scriptedRng([...Array(8).fill(die(1)), 0]));
    for (let i = 0; i < 8; i++) roll(d);
    const r4 = d.log.filter(e => e.round === 4 && e.type === 'loopStarted').map(e => (e as { kind: string }).kind);
    expect(r4).toEqual(['turn', 'turn', 'event']);
    const short = play(makePack({ length: 60, triggers, rules: { max_rounds: 3 }, events: { g: [empty('g')] } }), 2, scriptedRng(Array(6).fill(die(1))));
    for (let i = 0; i < 6; i++) roll(short);
    expect(of(short, 'matchOver')[0].dropped).toContain(of(short, 'triggerFired')[0].launched);
  });

  it('AC-27: the end comes after the round_end rules and their "now" loop', () => {
    const triggers = [rule({ id: 'last', at: 'round_end', round: { from: 3 }, group: 'g', launch: 'now' })];
    const d = play(makePack({ length: 60, triggers, rules: { max_rounds: 3 }, events: { g: [empty('g')] } }), 1, scriptedRng([die(1), die(1), die(1), 0]));
    roll(d); roll(d); roll(d);
    const tail = typesFrom(d).slice(typesFrom(d).lastIndexOf('rolled'));
    expect(tail.slice(tail.indexOf('loopEnded'))).toEqual(['loopEnded', 'triggerFired', 'loopStarted', 'eventDrawn', 'eventShown', 'loopEnded', 'matchOver']);
  });

  it('AC-28: a demoted "now" from a pack rule enters right after the current loop, not at the lead', () => {
    const triggers = [
      rule({ id: 'here', at: 'tile_landed', tiles: [2], group: 'g', launch: 'now' }),
      rule({ id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bk', launch: 'now' }),
    ];
    const pack = makePack({ triggers, rules: { max_chain: 1 }, events: { g: [textEvent('g', [{ type: 'attribute', attribute: 'money', delta: -200 }])], bk: [empty('bk')] } });
    const d = play(pack, 4, scriptedRng([die(2), 0, 0]));
    roll(d); ack(d);
    expect(of(d, 'launchDemoted')).toHaveLength(1);
    const afterTurn = d.log.slice(d.log.findIndex(e => e.type === 'launchDemoted'));
    const next = afterTurn.filter(e => e.type === 'loopStarted').map(e => (e as { kind: string; group?: string; subject: string | null }));
    expect(next.slice(0, 2)).toMatchObject([{ kind: 'event', group: 'bk' }, { kind: 'turn', subject: 'b' }]);
  });

  it('AC-29: an event whose subject has finished is drawn, then dropped', () => {
    const pack = makePack({ length: 3, rules: { win: { type: 'percent', value: 1 } }, events: { q: [textEvent('q')] } });
    const d = play(pack, 2, scriptedRng([die(1), die(1), 0.4]), d => { d.player('b').pos = 2; });
    host(d, { kind: 'launch', group: 'q', launch: { in_loops: 2 }, subject: 'b' });
    roll(d); roll(d);
    const drawn = of(d, 'eventDrawn');
    expect(drawn).toHaveLength(1);
    expect(of(d, 'loopDropped').at(-1)).toMatchObject({ dropped: drawn[0].loopId, reason: 'actor_gone' });
  });

  it('AC-31: a launch at round_end or match_start with N = 4 or 1, never before roundStarted', () => {
    for (const [at, n, expected] of [
      ['round_end', 4, ['a', 'b', 'c', 'g', 'd']], ['round_end', 1, ['g', 'a', 'b', 'c', 'd']],
      ['match_start', 4, ['a', 'b', 'c', 'g', 'd']], ['match_start', 1, ['g', 'a', 'b', 'c', 'd']],
    ] as const) {
      const triggers = [rule({ id: 'x', at, ...(at === 'round_end' ? { round: { to: 1 } } : {}), group: 'g', launch: { in_loops: n } })];
      const d = play(makePack({ length: 60, triggers, rules: { min_lead_loops: 0 }, events: { g: [empty('g')] } }), 4, scriptedRng([...Array(4).fill(die(1)), 0]));
      if (at === 'round_end') for (let i = 0; i < 4; i++) roll(d);
      const round = at === 'round_end' ? 2 : 1;
      const started = d.log.findIndex(e => e.type === 'roundStarted' && e.round === round);
      expect(d.log.slice(0, started).some(e => e.type === 'eventDrawn')).toBe(false);
      const begun = d.log.slice(started).filter(e => e.type === 'loopStarted').map(e => label(e as { kind: string; subject: string | null; group?: string }));
      expect([...begun, ...d.planned.map(label)]).toEqual(expected);
    }
  });

  it('AC-32: an `all` event with movement: everyone first, then the tile rule\'s loop, then bankruptcy', () => {
    const triggers = [
      rule({ id: 'here', at: 'tile_landed', tiles: [3], group: 'rx', launch: 'now' }),
      rule({ id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bk', launch: 'now' }),
    ];
    const storm = textEvent('storm', [{ type: 'attribute', attribute: 'money', delta: -50 }, { type: 'move', by: 3 }], 'all');
    const pack = makePack({ length: 40, triggers, money: { min: 0 }, events: { storm: [storm], rx: [empty('rx')], bk: [empty('bk')] } });
    const d = play(pack, 3, scriptedRng([0, 0, 0]), d => {
      d.player('b').attrs.set('money', 20);
      d.player('b').pos = 10;
      d.player('c').pos = 20;
    });
    host(d, { kind: 'launch', group: 'storm', launch: 'now', subject: null });
    const seq = d.log.filter(e => ['attribute', 'moved', 'eventDrawn'].includes(e.type))
      .map(e => (e.type === 'eventDrawn' ? e.group : e.type === 'attribute' ? `${e.entity}$` : `${(e as { playerId: string }).playerId}>`));
    expect(seq).toEqual(['storm', 'a$', 'a>', 'b$', 'b>', 'c$', 'c>', 'rx', 'bk']);
    expect(d.actor!.id).toBe('a');
  });

  it('AC-33: two threshold rules crossed by two players in one `all` event launch R1·P1, R1·P2, R2·P1, R2·P2, in pack order', () => {
    const run = (order: readonly string[]): string[] => {
      const rules = {
        r1: rule({ id: 'r1', at: 'attribute_threshold', attribute: 'money', at_most: 50, group: 'g1', launch: 'next' }),
        r2: rule({ id: 'r2', at: 'attribute_threshold', attribute: 'money', at_most: 10, group: 'g2', launch: 'next' }),
      } as Record<string, TriggerRule>;
      const hit = textEvent('hit', [{ type: 'attribute', attribute: 'money', delta: -95 }], 'all');
      const pack = makePack({ length: 40, triggers: order.map(id => rules[id]), events: { hit: [hit], g1: [empty('g1')], g2: [empty('g2')] } });
      const d = play(pack, 3, scriptedRng([0, 0, 0]), d => d.player('c').attrs.set('money', 200));
      host(d, { kind: 'launch', group: 'hit', launch: 'now', subject: null });
      return of(d, 'triggerFired').map(e => `${e.rule}·${e.subject}`);
    };
    expect(run(['r1', 'r2'])).toEqual(['r1·a', 'r1·b', 'r2·a', 'r2·b']);
    expect(run(['r2', 'r1'])).toEqual(['r2·a', 'r2·b', 'r1·a', 'r1·b']);
  });
});

describe('trigger rules (GDD 10)', () => {
  it('T2: { from: 2, every: 3 } matches rounds 2, 5, 8', () => {
    expect([1, 2, 3, 4, 5, 8].filter(r => roundMatch(r, { from: 2, every: 3 }))).toEqual([2, 5, 8]);
    expect(roundMatch(4, { from: 2, to: 3 })).toBe(false);
  });

  it('T1: chance 1 and 0 draw no random number; a chance in between draws one', () => {
    const at = (chance: number) => [rule({ id: 'x', at: 'round_start', group: 'g', chance, launch: { round: 99 } })];
    expect(of(play(makePack({ triggers: at(1), events: { g: [empty('g')] } }), 1, scriptedRng([])), 'triggerFired')).toHaveLength(1);
    expect(of(play(makePack({ triggers: at(0), events: { g: [empty('g')] } }), 1, scriptedRng([])), 'triggerFired')).toHaveLength(0);
    expect(of(play(makePack({ triggers: at(0.25), events: { g: [empty('g')] } }), 1, scriptedRng([0.18])), 'triggerFired')).toHaveLength(1);
    expect(of(play(makePack({ triggers: at(0.25), events: { g: [empty('g')] } }), 1, scriptedRng([0.31])), 'triggerFired')).toHaveLength(0);
  });

  it('T3: fired in round 1 with cooldown 2, blocked in round 2, ready in round 3', () => {
    const triggers = [rule({ id: 'x', at: 'round_start', group: 'g', cooldown_rounds: 2, launch: { round: 99 } })];
    const d = play(makePack({ length: 60, triggers, events: { g: [empty('g')] } }), 1, scriptedRng([die(1), die(1)]));
    roll(d); roll(d);
    expect(of(d, 'triggerFired').map(e => e.round)).toEqual([1, 3]);
  });

  it('T4: "next" with lead 1 counts only players still racing', () => {
    const triggers = [rule({ id: 'x', at: 'round_start', round: { from: 2 }, group: 'g' })];
    const d = play(makePack({ length: 60, triggers, events: { g: [empty('g')] } }), 4, scriptedRng(Array(4).fill(die(1))));
    host(d, { kind: 'kick', playerId: 'c' });
    host(d, { kind: 'kick', playerId: 'd' });
    roll(d); roll(d);
    expect([d.current, ...d.planned].map(l => label(l!))).toEqual(['a', 'b', 'g']);
    function label(l: { kind: string; subject: string | null; group?: string }) { return l.kind === 'turn' ? l.subject : l.group; }
  });

  it('for_each each evaluates once per racing player, in seat order', () => {
    const triggers = [rule({ id: 'x', at: 'round_start', group: 'g', for_each: 'each', launch: { round: 99 } })];
    const d = play(makePack({ triggers, events: { g: [empty('g')] } }), 3, scriptedRng([]));
    expect(of(d, 'triggerFired').map(e => e.subject)).toEqual(['a', 'b', 'c']);
  });
});
