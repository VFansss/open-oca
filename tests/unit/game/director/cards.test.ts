// The hand of cards against an enemy (design/gdd/card-mode.md, GDD 36): the strike of a card's roll,
// the card at rest, the fury, and the win that is the enemy down before anybody arrives.
import { describe, expect, it } from 'vitest';
import { Director, replay, strikeDamage, verify, type GameEvent } from '../../../../src/game/director';
import { aiAction, defeatScore, offers, standInAction, strikeOdds, type AiTuning } from '../../../../src/game/ai';
import { resolveSetup, type Pack } from '../../../../src/game/pack';
import { makeRng, type Rng } from '../../../../src/game/rng';
import { cardPack, classicPack, die, scriptedRng, seats } from '../fixtures';

const T: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75], quizHard: [70, 95] };
const DIG = 0, PECK = 1, CHARGE = 2;

function play(pack: Pack, n: number, rng: Rng): Director {
  const d = new Director({ pack, players: seats(n), seed: 7, rng, matchId: 'cards' });
  d.start();
  return d;
}
const card = (d: Director, option: number): boolean => d.act({ type: 'choose', by: d.actor!.id, option });
const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const turn = (d: Director, option: number): void => { expect(card(d, option)).toBe(true); expect(roll(d)).toBe(true); };
const of = <K extends GameEvent['type']>(d: Director, type: K) => d.log.filter((e): e is Extract<GameEvent, { type: K }> => e.type === type);

describe('a card and its roll (GDD 36 rules 3–4, K1–K2)', () => {
  it.each([
    [DIG, 5, 3, 0], [DIG, 1, 1, 0], [DIG, 6, 3, 0], [PECK, 5, 5, 5], [CHARGE, 5, 10, 10],
  ])('card %i with a %i takes %i and walks %i', (option, face, damage, steps) => {
    const d = play(cardPack(), 1, scriptedRng([0, die(face), 0]));
    turn(d, option);
    expect(d.enemy!.left).toBe(30 - damage);
    expect(d.player('a').pos).toBe(steps);
    expect(of(d, 'strike')[0]).toMatchObject({ total: face, damage, steps, fury: false });
  });

  it('a planted pawn does not land again on its tile', () => {
    const d = play(cardPack({ tiles: { 3: [{ type: 'attribute', attribute: 'rage', delta: 1 }] } }), 1, scriptedRng([0, die(3), 0, die(6), 0]));
    turn(d, PECK);
    expect(d.player('a').attrs.get('rage')).toBe(1);
    turn(d, DIG);
    expect(d.player('a').attrs.get('rage')).toBe(1);
    expect(of(d, 'landed')).toHaveLength(1);
  });

  it('the damage rounds up before the fury doubles it', () => {
    expect(strikeDamage(5, 0.5, 1)).toBe(3);
    expect(strikeDamage(5, 0.5, 2)).toBe(6);
  });
});

describe('the card at rest (GDD 36 rules 5–6)', () => {
  it('rest 1: the used card sits out the next hand, then is back; the hand says so', () => {
    const d = play(cardPack(), 1, scriptedRng([0, die(1), 0, die(1), 0, die(1), 0]));
    turn(d, DIG);
    expect(of(d, 'eventShown').at(-1)!.resting).toEqual([DIG]);
    expect(d.optionReady(DIG)).toBe(false);
    const before = d.log.length;
    expect(card(d, DIG)).toBe(false);
    expect(d.log.length).toBe(before);
    turn(d, PECK);
    expect(of(d, 'eventShown').at(-1)!.resting).toEqual([PECK]);
    expect(d.optionReady(DIG)).toBe(true);
  });

  it('until_empty: used cards stay out until the third, then all are back', () => {
    const d = play(cardPack({ rest: 'until_empty' }), 1, scriptedRng([0, die(1), 0, die(1), 0, die(1), 0]));
    turn(d, DIG);
    turn(d, PECK);
    expect(of(d, 'eventShown').at(-1)!.resting).toEqual([DIG, PECK]);
    turn(d, CHARGE);
    expect(of(d, 'dealt')).toHaveLength(1);
    expect(of(d, 'eventShown').at(-1)!.resting).toBeUndefined();
  });

  it('a deal tile gives every used card back', () => {
    const d = play(cardPack({ rest: 'until_empty', tiles: { 2: [{ type: 'deal' }] } }), 1, scriptedRng([0, die(2), 0]));
    turn(d, PECK);
    expect(d.optionReady(PECK)).toBe(true);
    expect(of(d, 'dealt')).toHaveLength(1);
  });

  it('each player has their own hand', () => {
    const d = play(cardPack(), 2, scriptedRng([0, die(1), 0, die(1), 0]));
    turn(d, DIG);
    expect(d.actor!.id).toBe('b');
    expect(d.optionReady(DIG)).toBe(true);
  });

  it('a timeout never plays a card at rest', () => {
    const d = play(cardPack(), 1, scriptedRng([0, die(1), 0, die(1), 0]));
    turn(d, PECK);
    expect(d.act({ type: 'timeout' })).toBe(true);
    expect(of(d, 'chose').at(-1)!.option).toBe(DIG);
  });
});

describe('the fury (GDD 36 rule 7)', () => {
  it('at 3 Rage the hit doubles, the steps do not, and the Rage is spent', () => {
    const d = play(cardPack({ rage: 3, life: 60 }), 1, scriptedRng([0, die(4), 0]));
    expect(d.furyOf('a')).toBe(2);
    turn(d, CHARGE);
    expect(d.enemy!.left).toBe(60 - 16);
    expect(d.player('a').pos).toBe(8);
    expect(d.player('a').attrs.get('rage')).toBe(0);
    expect(of(d, 'strike')[0].fury).toBe(true);
    expect(d.furyOf('a')).toBe(1);
  });
});

describe('a held actor (GDD 35 rule 6b)', () => {
  const ROUNDS = 5;
  /** How many times the fox attacks in each round of three players who walk 1 a turn, but `seat` in round 2, who walks 5 onto a tile that holds her `times` moves. */
  const attacks = (seat: number | null, times = 1): { d: Director; heard: number[] } => {
    let face = 1;
    const d = play(cardPack({ hunts: true, life: 900, length: 60, rest: 0, tiles: { 6: [{ type: 'hold', actor: 'fox', times }] } }), 3, () => die(face));
    const round = (): number => d.log.at(-1)!.round;
    while (round() <= ROUNDS) {
      face = round() === 2 && seat !== null && d.actor!.id === seats(3)[seat].id ? 5 : 1;
      turn(d, PECK);
    }
    const heard = new Array<number>(ROUNDS).fill(0);
    for (const e of of(d, 'eventShown')) if (e.eventId === 'growl' && e.round <= ROUNDS) heard[e.round - 1]++;
    return { d, heard };
  };

  it('attacks every round from the second when nobody holds her', () => {
    expect(attacks(null).heard).toEqual([0, 1, 1, 1, 1]);
  });

  it('held by the first player, the attack already planned for the round falls', () => {
    const { d, heard } = attacks(0);
    expect(heard).toEqual([0, 0, 1, 1, 1]);
    expect(of(d, 'actorHeld')).toMatchObject([{ round: 2, actor: 'fox', left: 1 }]);
    expect(of(d, 'actorMissed')).toMatchObject([{ round: 2, actor: 'fox', left: 0 }]);
  });

  it.each([1, 2])('held by player %i after her attack, she misses the whole next round', seat => {
    const { d, heard } = attacks(seat);
    expect(heard).toEqual([0, 1, 0, 1, 1]);
    expect(of(d, 'actorMissed')).toMatchObject([{ round: 3, actor: 'fox', left: 0 }]);
  });

  it('two moves missed: the planned one, then the next', () => {
    expect(attacks(0, 2).heard).toEqual([0, 0, 0, 1, 1]);
  });

  it('the missed move is drawn all the same, so the luck of the match does not change (ADR-0015)', () => {
    const drawn = (seat: number | null): number => of(attacks(seat).d, 'eventDrawn').filter(e => e.group === 'hunt' && e.round <= ROUNDS).length;
    expect(drawn(0)).toBe(drawn(null));
  });
});

describe('the enemy down, or somebody home (GDD 36 rule 1)', () => {
  it('the team wins when the enemy falls', () => {
    const d = play(cardPack({ life: 5 }), 2, scriptedRng([0, die(5)]));
    turn(d, PECK);
    expect(d.phase).toBe('over');
    expect(d.teamWon).toBe(true);
  });

  it('one arrival loses for everybody', () => {
    const d = play(cardPack({ length: 8, life: 30 }), 2, scriptedRng([0, die(4)]));
    turn(d, CHARGE);
    expect(d.teamWon).toBe(false);
    expect(of(d, 'matchOver')[0].reason).toBe('lost');
  });

  it('the roll that does both wins: the hit comes before the steps', () => {
    const d = play(cardPack({ length: 8, life: 8 }), 1, scriptedRng([0, die(4)]));
    turn(d, CHARGE);
    expect(d.player('a').pos).toBe(8);
    expect(d.teamWon).toBe(true);
  });

  it('the last round loses with the enemy still up', () => {
    const d = play(cardPack({ rounds: 1 }), 1, scriptedRng([0, die(1)]));
    turn(d, DIG);
    expect(d.teamWon).toBe(false);
    expect(of(d, 'matchOver')[0].reason).toBe('rounds');
  });
});

describe('the AI with a hand (GDD 36, K4)', () => {
  it('is offered only the cards in hand', () => {
    const d = play(cardPack(), 1, scriptedRng([0, die(1), 0]));
    turn(d, CHARGE);
    expect(offers(d).map(o => o.option)).toEqual([DIG, PECK]);
  });

  it('says which rolls end the match', () => {
    const d = play(cardPack({ length: 8, life: 10 }), 1, scriptedRng([0]));
    expect(strikeOdds(d, 'a', CHARGE)).toEqual({ wins: [5, 6], loses: [4] });
    expect(strikeOdds(d, 'a', DIG)).toEqual({ wins: [], loses: [] });
  });

  it('plants its feet a step from the end, and charges when that wins for sure', () => {
    const near = play(cardPack({ length: 2, life: 200 }), 1, scriptedRng([0]));
    expect(standInAction(near, T)).toMatchObject({ option: DIG });
    const sure = play(cardPack({ length: 30, life: 2 }), 1, scriptedRng([0]));
    expect(defeatScore(sure, 'a', CHARGE, T)).toBe(1);
    expect(standInAction(sure, T)).toMatchObject({ option: CHARGE });
  });
});

/** Plays a whole match of AIs; `pick` replaces the first seat's card. */
function match(pack: Pack, n: number, level: 'easy' | 'normal' | 'hard', seed: number, pick?: (d: Director) => number): Director {
  const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, controller: 'ai' as const, aiLevel: level }));
  const d = new Director({ pack, players, seed, matchId: 'den' });
  const rng = makeRng(seed + 5);
  d.start();
  for (let i = 0; i < 20000 && d.phase !== 'over'; i++) {
    let a = aiAction(d, rng, T)!;
    if (pick && a.type === 'choose') a = { ...a, option: pick(d) };
    expect(d.act(a)).toBe(true);
  }
  expect(d.phase).toBe('over');
  return d;
}

describe('the den in the openoca pack (GDD 36 AC-10, AC-11)', () => {
  const pack = classicPack();
  const wins = (ruleset: string, n: number, level: 'easy' | 'normal' | 'hard', pick?: (d: Director) => number): number => {
    const played = resolveSetup(pack, { ruleset, theme: 'openoca', players: n }).pack;
    return Array.from({ length: 100 }, (_, k) => match(played, n, level, k + 1, pick)).filter(d => d.teamWon).length;
  };

  it('the fox has more life with more players', () => {
    const life = (players: number): number => resolveSetup(pack, { ruleset: 'den', theme: 'openoca', players }).pack.attributes.get('life')!.max!;
    const all = [1, 2, 3, 4, 5, 6].map(life);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(new Set(all).size).toBe(6);
  });

  for (const n of [1, 3, 6]) {
    it(`playing well is what wins, with ${n}`, () => {
      const easy = wins('den', n, 'easy'), hard = wins('den', n, 'hard');
      const charge = wins('den', n, 'normal', d => offers(d).at(-1)!.option);
      expect(hard).toBeGreaterThanOrEqual(55);
      expect(hard).toBeLessThanOrEqual(85);
      expect(easy).toBeLessThanOrEqual(40);
      expect(hard - easy).toBeGreaterThanOrEqual(30);
      expect(charge).toBeLessThan(hard);
    }, 60_000);
  }

  it('the counted hand is won and lost too', () => {
    const w = wins('den-count', 3, 'normal');
    expect(w).toBeGreaterThan(5);
    expect(w).toBeLessThan(70);
  }, 60_000);

  it('a match replays to the same hash (ADR-0001)', () => {
    const setup = resolveSetup(pack, { ruleset: 'den', theme: 'openoca', players: 3 });
    const players = seats(3).map(p => ({ ...p, controller: 'ai' as const }));
    const d = new Director({ pack: setup.pack, players, seed: 11, matchId: 'r', setup: setup.code });
    const rng = makeRng(3);
    d.start();
    while (d.phase !== 'over') d.act(aiAction(d, rng, T)!);
    const record = d.record('1.3.0');
    expect(replay(pack, record).hash).toBe(d.hash);
    expect(verify(pack, record, d.log)).toEqual({ ok: true });
  });
});
