// The hand as the screen reads it (design/gdd/card-mode.md, GDD 36 rules 5, 9–11), and the pace of a
// turn with cards: the card is the decision, its die rolls by itself.
import { describe, expect, it } from 'vitest';
import type { AiTuning } from '../../../src/game/ai';
import { Director, type GameEvent } from '../../../src/game/director';
import { textIn, type Pack } from '../../../src/game/pack';
import { makeRng, type Rng } from '../../../src/game/rng';
import { handOf, rollsText, spanText } from '../../../src/play/hand';
import { MatchController, type Timing } from '../../../src/play/match-controller';
import { cardPack, die, makePack, scriptedRng, seats } from '../game/fixtures';

const DIG = 0, PECK = 1, CHARGE = 2;
const DT = 1 / 60;
const TIMING: Timing = {
  hopSeconds: 0.2, rollSeconds: 0.6, cardSeconds: 1, directorCardSeconds: 1.5, eventSeconds: 0.4,
  loopSeconds: 0.3, attributeSeconds: 0.3, thinkSeconds: 0.5, endSeconds: 1,
  readingWordsPerSecond: 3, readingExtraSeconds: 1.5, turboSpeed: 2, hyperSpeed: 4, aiChoiceSeconds: 2,
  tileWordsPerSecond: 2, tileMaxSeconds: 4,
  questionWordsPerSecond: 3, answerRevealSeconds: 1.5, aiAnswerSeconds: 3, handSeconds: 0.7, cardPlaySeconds: 1.1, strikeSeconds: 1.4,
};
const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75], quizHard: [70, 95] };

function deal(pack: Pack, rng: Rng, n = 1): Director {
  const d = new Director({ pack, players: seats(n), seed: 7, rng, matchId: 'hand' });
  d.start();
  return d;
}
function turn(d: Director, option: number): void {
  expect(d.act({ type: 'choose', by: d.actor!.id, option })).toBe(true);
  expect(d.act({ type: 'roll', by: d.actor!.id })).toBe(true);
}

describe('handOf', () => {
  it('says what each card can deal and walk with this die', () => {
    const h = handOf(deal(cardPack(), scriptedRng([0])))!;
    expect(h.playerId).toBe('a');
    expect(h.fury).toBe(1);
    expect(h.cards.map(c => [c.damage, c.steps])).toEqual([
      [{ min: 1, max: 3 }, { min: 0, max: 0 }], [{ min: 1, max: 6 }, { min: 1, max: 6 }], [{ min: 2, max: 12 }, { min: 2, max: 12 }],
    ]);
    expect(h.cards.every(c => !c.resting && c.wins.length === 0 && c.loses.length === 0)).toBe(true);
  });

  it('the fury doubles the damage, never the steps', () => {
    const h = handOf(deal(cardPack({ rage: 3 }), scriptedRng([0])))!;
    expect(h.fury).toBe(2);
    expect(h.cards[CHARGE]).toMatchObject({ damage: { min: 4, max: 24 }, steps: { min: 2, max: 12 } });
  });

  it('a card that rests stays in the hand, face down', () => {
    const d = deal(cardPack(), scriptedRng([0, die(2), 0]));
    turn(d, PECK);
    expect(handOf(d)!.cards.map(c => c.resting)).toEqual([false, true, false]);
  });

  it('with a counted hand the used card is gone', () => {
    const d = deal(cardPack({ rest: 'until_empty' }), scriptedRng([0, die(2), 0]));
    turn(d, PECK);
    expect(handOf(d)!.cards.map(c => c.option)).toEqual([DIG, CHARGE]);
  });

  it('warns of the rolls that end the match, lowest first', () => {
    const h = handOf(deal(cardPack({ length: 8, life: 12 }), scriptedRng([0])))!;
    expect(h.cards[CHARGE].wins).toEqual([6]);
    expect(h.cards[CHARGE].loses).toEqual([4, 5]);
    expect(h.cards[DIG].loses).toEqual([]);
  });

  it('is null when nobody holds a hand', () => {
    expect(handOf(deal(makePack(), scriptedRng([])))).toBeNull();
  });
});

describe('what a card prints', () => {
  it('a span, or one number when both ends are the same', () => {
    expect(spanText({ min: 2, max: 12 })).toBe('2–12');
    expect(spanText({ min: 0, max: 0 })).toBe('0');
  });

  it('a run of three rolls or more as a span, the rest one by one', () => {
    expect(rollsText([4, 5, 6])).toBe('4–6');
    expect(rollsText([5, 6])).toBe('5, 6');
    expect(rollsText([1, 5, 6])).toBe('1, 5, 6');
    expect(rollsText([])).toBe('');
  });
});

describe('the pace of a card (GDD 36 rule 10)', () => {
  function paced(d: Director): { c: MatchController; shown: GameEvent[] } {
    const shown: GameEvent[] = [];
    return { shown, c: new MatchController(d, TIMING, t => textIn(t, 'en', 'en'), AI, makeRng(5), { show: e => shown.push(e) }) };
  }
  const until = (c: MatchController, done: () => boolean): number => {
    let n = 0;
    while (!done() && n < 60 * 60) { c.step(DT); n++; }
    expect(done()).toBe(true);
    return n * DT;
  };

  it('the die rolls by itself once the card played has been seen', () => {
    const d = deal(cardPack(), scriptedRng([0, die(4), 0]));
    const { c, shown } = paced(d);
    until(c, () => c.humanTurn && d.pendingEvent !== null);
    expect(c.humanAct({ type: 'choose', by: 'a', option: PECK })).toBe(true);
    expect(d.cardPlayed).toBe(true);
    const waited = until(c, () => shown.some(e => e.type === 'rolled'));
    expect(waited).toBeGreaterThanOrEqual(TIMING.cardPlaySeconds);
    expect(d.log.filter(e => e.type === 'rolled')).toHaveLength(1);
    expect(d.player('a').pos).toBe(4);
  });

  it('a guest sends the roll once, and again only when the host stays silent', () => {
    const d = deal(cardPack(), scriptedRng([0]));
    const sent: string[] = [];
    const c = new MatchController(d, TIMING, t => textIn(t, 'en', 'en'), AI, makeRng(5), { show: () => undefined }, { ai: false, act: a => { sent.push(a.type); return true; } });
    until(c, () => c.humanTurn);
    d.act({ type: 'choose', by: 'a', option: PECK }); // the host's word, applied here
    until(c, () => sent.length === 1);
    for (let n = 0; n < 60; n++) c.step(DT);
    expect(sent).toEqual(['roll']);
    for (let n = 0; n < 60 * 3; n++) c.step(DT);
    expect(sent).toEqual(['roll', 'roll']);
  });

  it('the strike holds the screen; the life and the fury it moves do not', () => {
    const { c } = paced(deal(cardPack(), scriptedRng([0])));
    const ev = (e: object): GameEvent => ({ seq: 0, round: 1, loopId: 0, ...e }) as GameEvent;
    expect(c.duration(ev({ type: 'strike', playerId: 'a', option: PECK, total: 4, damage: 4, steps: 4, fury: false }))).toBe(TIMING.strikeSeconds);
    for (const cause of ['strike', 'fury']) expect(c.duration(ev({ type: 'attribute', entity: 'a', attribute: 'rage', requested: -3, applied: -3, value: 0, cause }))).toBe(0);
    expect(c.duration(ev({ type: 'attribute', entity: 'a', attribute: 'rage', requested: 1, applied: 1, value: 1, cause: 'tile' }))).toBe(TIMING.attributeSeconds);
  });
});

describe('the timeline of a card match (GDD 36 rule 10)', () => {
  it('a hand is a part of its turn, never a stop of its own', () => {
    const d = deal(cardPack(), scriptedRng([0, die(2), 0, die(3), 0, 0]), 2);
    const kinds = (): string[] => d.timeline().map(i => `${i.kind}:${i.subject ?? ''}`);
    expect(d.timeline().find(i => i.status === 'current')).toMatchObject({ kind: 'turn', subject: 'a' });
    expect(kinds().filter(k => k === 'turn:a').length).toBeGreaterThan(0);
    turn(d, PECK);
    expect(d.timeline().find(i => i.status === 'current')).toMatchObject({ kind: 'turn', subject: 'b' });
    expect(d.timeline().filter(i => i.kind === 'event' && (i.status === 'past' || i.status === 'current'))).toEqual([]);
  });

  it("the screen still on a hand's loop stands on that player's turn", () => {
    const d = deal(cardPack(), scriptedRng([0, die(2), 0]), 2);
    const hand = d.log.find(e => e.type === 'eventShown')!.loopId!;
    const turnOf = (id: string): number => d.log.find(e => e.type === 'loopStarted' && e.kind === 'turn' && e.subject === id)!.loopId!;
    expect(d.turnLoop(hand)).toBe(turnOf('a'));
    turn(d, PECK);
    expect(d.turnLoop(hand)).toBe(turnOf('a'));
    expect(d.turnLoop(turnOf('b'))).toBe(turnOf('b'));
    expect(d.timeline(undefined, undefined, hand).find(i => i.status === 'current')).toMatchObject({ kind: 'turn', subject: 'a' });
  });
});
