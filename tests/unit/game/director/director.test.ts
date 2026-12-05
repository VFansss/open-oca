import { describe, expect, it } from 'vitest';
import { aiAction, type AiTuning } from '../../../../src/game/ai';
import { Director, type GameEvent } from '../../../../src/game/director';
import { makeRng } from '../../../../src/game/rng';
import { choiceCard, classicPack, die, makePack, scriptedRng, seats, started, textCard } from '../fixtures';

const types = (d: Director): string[] => d.events.map(e => e.type);
const last = <T extends GameEvent['type']>(d: Director, type: T): Extract<GameEvent, { type: T }> =>
  [...d.events].reverse().find(e => e.type === type) as Extract<GameEvent, { type: T }>;

const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2 };

/** Plays every seat as an AI until the match ends; returns the number of actions. */
function autoPlay(d: Director, rng = makeRng(99), limit = 5000): number {
  let n = 0;
  while (d.phase !== 'over') {
    const p = d.actor!;
    const action = aiAction(d, rng, AI) ?? (d.phase === 'awaitRoll' ? { type: 'roll' as const }
      : d.phase === 'awaitAck' ? { type: 'ack' as const } : { type: 'choose' as const, option: 0 });
    void p;
    d.act(action);
    if (++n > limit) throw new Error('autoPlay: match did not end');
  }
  return n;
}

describe('Director start', () => {
  it('opens round 1 and waits for the first player to roll', () => {
    const d = started(makePack(), 2, scriptedRng([]));
    expect(d.phase).toBe('awaitRoll');
    expect(d.actor!.id).toBe('a');
    expect(d.round).toBe(1);
    expect(types(d)).toEqual(['matchStarted', 'roundStarted', 'loopStarted']);
  });

  it('refuses to start twice and refuses an action that does not match the phase', () => {
    const d = started(makePack(), 2, scriptedRng([]));
    expect(() => d.start()).toThrow();
    expect(() => d.act({ type: 'ack' })).toThrow();
  });

  it('numbers events from zero, one by one, with the match id', () => {
    const d = started(makePack(), 2, scriptedRng([die(2), die(3)]));
    d.act({ type: 'roll' });
    d.act({ type: 'roll' });
    expect(d.events.map(e => e.seq)).toEqual(d.events.map((_, i) => i));
    expect(d.events[0]).toMatchObject({ type: 'matchStarted', matchId: '202612051306' });
  });
});

describe('Director turns and movement', () => {
  it('moves the player by the roll and passes the turn', () => {
    const d = started(makePack(), 2, scriptedRng([die(4)]));
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(4);
    expect(d.actor!.id).toBe('b');
    expect(last(d, 'rolled').total).toBe(4);
  });

  it('starts a new round after every player has played', () => {
    const d = started(makePack({ length: 30 }), 2, scriptedRng([die(1), die(1)]));
    d.act({ type: 'roll' });
    d.act({ type: 'roll' });
    expect(d.round).toBe(2);
    expect(d.actor!.id).toBe('a');
  });

  it('bounces back from the finish on an overshoot', () => {
    const d = started(makePack({ length: 10 }), 2, scriptedRng([die(4)]));
    d.player('a').pos = 8;
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(8);
    expect(last(d, 'moved').bounced).toBe(true);
  });

  it('ends the match when the first player lands exactly on the finish', () => {
    const d = started(makePack({ length: 10 }), 2, scriptedRng([die(2)]));
    d.player('a').pos = 8;
    d.act({ type: 'roll' });
    expect(d.phase).toBe('over');
    expect(d.ranking![0]).toBe('a');
    expect(last(d, 'matchOver').reason).toBe('win');
  });
});

describe('Director tiles', () => {
  it('a goose moves the player again by the same roll', () => {
    const d = started(makePack({ length: 20, tiles: { 3: { type: 'goose' } } }), 2, scriptedRng([die(3)]));
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(6);
  });

  it('a jump places the player on its target', () => {
    const d = started(makePack({ tiles: { 4: { type: 'jump', to: 9 } } }), 2, scriptedRng([die(4)]));
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(9);
  });

  it('a fixed move tile moves the player by its amount', () => {
    const d = started(makePack({ tiles: { 4: { type: 'move', by: -3 } } }), 2, scriptedRng([die(4)]));
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(1);
  });

  it('a ranged move tile moves the player within its range', () => {
    const d = started(makePack({ length: 20, tiles: { 4: { type: 'move', min: 1, max: 3 } } }), 2, scriptedRng([die(4), 0.99]));
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(7);
  });

  it('a skip tile makes the player lose the next turn', () => {
    const d = started(makePack({ length: 30, tiles: { 2: { type: 'skip', turns: 1 } } }), 2, scriptedRng([die(2), die(1), die(1)]));
    d.act({ type: 'roll' }); // a lands on the inn
    d.act({ type: 'roll' }); // b
    expect(last(d, 'skipped').playerId).toBe('a');
    expect(d.actor!.id).toBe('b'); // a's loop was skipped on its own
    d.act({ type: 'roll' });
    expect(d.actor!.id).toBe('a');
  });

  it('a trap holds the player until another player falls in and frees them', () => {
    const d = started(makePack({ length: 30, tiles: { 2: { type: 'trap' } } }), 2, scriptedRng([die(2), die(1), die(1)]));
    d.act({ type: 'roll' }); // a trapped on 2
    d.act({ type: 'roll' }); // b to 1
    expect(last(d, 'stuck').playerId).toBe('a');
    d.act({ type: 'roll' }); // b to 2: frees a, b trapped
    expect(d.player('a').trapped).toBeNull();
    expect(d.player('b').trapped).toBe(2);
    expect(d.actor!.id).toBe('a');
  });

  it('a reroll tile gives the same player another roll', () => {
    const d = started(makePack({ length: 30, tiles: { 2: { type: 'reroll' } } }), 2, scriptedRng([die(2), die(3)]));
    d.act({ type: 'roll' });
    expect(d.actor!.id).toBe('a');
    expect(d.phase).toBe('awaitRoll');
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(5);
    expect(d.actor!.id).toBe('b');
  });

  it('an attribute tile changes the attribute by its delta', () => {
    const d = started(makePack({ tiles: { 2: { type: 'attribute', attribute: 'money', delta: 50 } } }), 2, scriptedRng([die(2)]));
    d.act({ type: 'roll' });
    expect(d.player('a').attrs.get('money')).toBe(150);
  });

  it('stops a chain of tiles that would never end', () => {
    const pack = makePack({ length: 20, rules: { max_chain: 3 }, tiles: { 2: { type: 'jump', to: 4 }, 4: { type: 'jump', to: 2 } } });
    const d = started(pack, 2, scriptedRng([die(2)]));
    d.act({ type: 'roll' });
    expect(types(d)).toContain('chainStopped');
    expect(d.actor!.id).toBe('b');
  });
});

describe('Director cards', () => {
  it('a text card waits for an ack, then applies its effects', () => {
    const card = textCard('gift', [{ type: 'attribute', attribute: 'money', delta: 30 }]);
    const d = started(makePack({ tiles: { 2: { type: 'card', deck: 'imprevisti' } }, imprevisti: [card] }), 2, scriptedRng([die(2), 0]));
    d.act({ type: 'roll' });
    expect(d.phase).toBe('awaitAck');
    expect(d.pendingCard!.id).toBe('gift');
    expect(d.player('a').attrs.get('money')).toBe(100);
    d.act({ type: 'ack' });
    expect(d.player('a').attrs.get('money')).toBe(130);
    expect(d.actor!.id).toBe('b');
  });

  it('a choice card applies only the chosen option', () => {
    const card = choiceCard('pick', [{ type: 'attribute', attribute: 'money', delta: -40 }], [{ type: 'skip', turns: 1 }]);
    const d = started(makePack({ tiles: { 2: { type: 'card', deck: 'imprevisti' } }, imprevisti: [card] }), 2, scriptedRng([die(2), 0]));
    d.act({ type: 'roll' });
    expect(d.phase).toBe('awaitChoice');
    expect(() => d.act({ type: 'choose', option: 2 })).toThrow();
    d.act({ type: 'choose', option: 0 });
    expect(d.player('a').attrs.get('money')).toBe(60);
    expect(d.player('a').skip).toBe(0);
    expect(last(d, 'chose').option).toBe(0);
  });

  it('a card for everyone changes every racing player', () => {
    const card = textCard('feast', [{ type: 'attribute', attribute: 'money', delta: 20 }], 'all');
    const d = started(makePack({ tiles: { 2: { type: 'card', deck: 'imprevisti' } }, imprevisti: [card] }), 3, scriptedRng([die(2), 0]));
    d.act({ type: 'roll' });
    d.act({ type: 'ack' });
    expect(d.players.map(p => p.attrs.get('money'))).toEqual([120, 120, 120]);
  });

  it('a card move lands on the next tile and resolves it', () => {
    const card = textCard('push', [{ type: 'move', by: 2 }]);
    const pack = makePack({ length: 20, tiles: { 2: { type: 'card', deck: 'imprevisti' }, 4: { type: 'jump', to: 9 } }, imprevisti: [card] });
    const d = started(pack, 2, scriptedRng([die(2), 0]));
    d.act({ type: 'roll' });
    d.act({ type: 'ack' });
    expect(d.player('a').pos).toBe(9);
  });

  it('a reroll in a card gives another roll', () => {
    const card = choiceCard('bet', [{ type: 'reroll' }], []);
    const d = started(makePack({ length: 30, tiles: { 2: { type: 'card', deck: 'imprevisti' } }, imprevisti: [card] }), 2, scriptedRng([die(2), 0, die(1)]));
    d.act({ type: 'roll' });
    d.act({ type: 'choose', option: 0 });
    expect(d.actor!.id).toBe('a');
    d.act({ type: 'roll' });
    expect(d.player('a').pos).toBe(3);
  });
});

describe('Director bankruptcy and winning', () => {
  it('a player below zero money goes back to the start with money reset', () => {
    const d = started(makePack({ tiles: { 3: { type: 'attribute', attribute: 'money', delta: -150 } } }), 2, scriptedRng([die(3)]));
    d.act({ type: 'roll' });
    const a = d.player('a');
    expect(a.pos).toBe(0);
    expect(a.attrs.get('money')).toBe(100);
    expect(last(d, 'bankrupt').playerId).toBe('a');
  });

  it('a percent win waits for enough finishers and skips those already home', () => {
    const d = started(makePack({ length: 10, rules: { win: { type: 'percent', value: 0.6 } } }), 3, scriptedRng([die(2), die(1), die(1), die(1), die(3)]));
    d.player('a').pos = 8;
    d.player('c').pos = 7;
    d.act({ type: 'roll' }); // a finishes: 1 of the 2 needed
    expect(d.phase).not.toBe('over');
    expect(d.player('a').finishedRank).toBe(1);
    d.act({ type: 'roll' }); // b
    d.act({ type: 'roll' }); // c to 8
    expect(d.actor!.id).toBe('b'); // a no longer plays
    d.act({ type: 'roll' }); // b
    d.act({ type: 'roll' }); // c lands... 8 + 3 bounces to 9; not home
    expect(d.phase).not.toBe('over');
  });

  it('a percent win ends the match once enough players are home', () => {
    const d = started(makePack({ length: 10, rules: { win: { type: 'percent', value: 0.6 } } }), 3, scriptedRng([die(2), die(1), die(2)]));
    d.player('a').pos = 8;
    d.player('c').pos = 8;
    d.act({ type: 'roll' });
    d.act({ type: 'roll' });
    d.act({ type: 'roll' });
    expect(d.phase).toBe('over');
    expect(d.ranking).toEqual(['a', 'c', 'b']);
  });

  it('a round limit ends the match and ranks by position', () => {
    const d = started(makePack({ length: 30, rules: { max_rounds: 1 } }), 2, scriptedRng([die(2), die(5)]));
    d.act({ type: 'roll' });
    d.act({ type: 'roll' });
    expect(d.phase).toBe('over');
    expect(last(d, 'matchOver').reason).toBe('rounds');
    expect(d.ranking).toEqual(['b', 'a']);
  });
});

describe('Director timeline', () => {
  it('shows the current loop, the planned ones and the next round projected', () => {
    const d = started(makePack({ length: 30 }), 3, scriptedRng([die(1)]));
    d.act({ type: 'roll' });
    const t = d.timeline(3, 8);
    expect(t.map(i => i.status)).toEqual(['past', 'current', 'future', 'projected', 'projected', 'projected']);
    expect(t.find(i => i.status === 'current')!.playerId).toBe('b');
  });

  it('can be viewed from an earlier loop than the director has reached', () => {
    const d = started(makePack({ length: 30 }), 3, scriptedRng([die(1), die(1)]));
    const firstLoop = d.current!.id;
    d.act({ type: 'roll' });
    d.act({ type: 'roll' }); // the director is now on c's loop
    const t = d.timeline(3, 8, firstLoop);
    expect(t.find(i => i.status === 'current')!.playerId).toBe('a');
    expect(t.filter(i => i.status === 'future').map(i => i.playerId)).toEqual(['b', 'c']);
  });

  it('shows a future end item when the match has a round limit', () => {
    const d = started(makePack({ length: 30, rules: { max_rounds: 5 } }), 2, scriptedRng([]));
    const end = d.timeline().at(-1)!;
    expect(end.kind).toBe('end');
    expect(end.attrs.roundsLeft).toBe(4);
  });

  it('plans director events into the timeline and hides their card until they run', () => {
    const gift = textCard('gift', [{ type: 'attribute', attribute: 'money', delta: 40 }]);
    // round 1: after a → event (target a, card gift); after b → none.
    const rng = scriptedRng([0, 0, 0, 0.99, die(1), die(1)]);
    const d = started(makePack({ length: 30, rules: { director_event_chance: 0.5 }, director: [gift] }), 2, rng);
    const future = d.timeline().filter(i => i.kind === 'director');
    expect(future).toHaveLength(1);
    expect(future[0].card).toBeUndefined();
    d.act({ type: 'roll' }); // a rolls; the director event runs on its own
    expect(d.player('a').attrs.get('money')).toBe(140);
    expect(d.timeline().some(i => i.kind === 'director' && i.status === 'past' && i.card?.id === 'gift')).toBe(true);
    expect(d.actor!.id).toBe('b');
  });
});

describe('Director full matches', () => {
  it('replays the same events for the same seed', () => {
    const run = (): GameEvent[] => {
      const d = new Director({ pack: classicPack(), players: seats(4).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(42), matchId: 'm' });
      d.start();
      autoPlay(d, makeRng(7));
      return d.events;
    };
    expect(run()).toEqual(run());
  });

  it('ends every classic match with a full ranking', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const d = new Director({ pack: classicPack(), players: seats(4).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(seed), matchId: 'm' });
      d.start();
      autoPlay(d, makeRng(seed + 1000));
      expect(d.ranking).toHaveLength(4);
      expect(d.player(d.ranking![0]).finishedRank).toBe(1);
    }
  });
});
