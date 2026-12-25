// design/gdd/coop-mode.md (GDD 35) rule 7b — a card for nobody in particular says what it did, in numbers.
import { describe, expect, it } from 'vitest';
import type { GameEvent, LogBody } from '../../../src/game/director';
import { cardEntries, cardOutcome, MAX_OUTCOME_LINES, type OutcomeContext } from '../../../src/play/card-outcome';

/** A log of these bodies, each in loop `loop` unless it says otherwise, numbered in order. */
function log(...bodies: (LogBody & { loop?: number })[]): GameEvent[] {
  return bodies.map(({ loop, ...b }, seq) => ({ matchId: 'm', seq, round: 1, loopId: loop ?? 1, h: '', ...b }) as GameEvent);
}

const shown: LogBody = { type: 'eventShown', eventId: 'storm', targets: [] };
const water = (value: number, applied = 1): LogBody => ({ type: 'attribute', entity: 'actor:flood', attribute: 'level', requested: applied, applied, value, cause: 'event' });

/** The keys with their parameters, so a test reads what the line says without a language. */
function ctx(o: Partial<OutcomeContext> = {}): OutcomeContext {
  return {
    lose: { actor: 'flood', attribute: 'level', atLeast: 8 }, actor: 'flood', loseValue: null, warnSteps: 2,
    attributeLabel: a => (a === 'level' ? 'Water' : a), attributeMax: a => (a === 'level' ? 8 : null),
    name: id => id.toUpperCase(),
    t: (k, p) => (p ? `${k}(${Object.entries(p).map(([x, v]) => `${x}=${v}`).join(',')})` : k),
    ...o,
  };
}

describe('the entries of a card', () => {
  it('are its loop\'s after it, up to the loop\'s end; another loop\'s in between are not', () => {
    const l = log(shown, water(2), { type: 'tileState', tile: 4, state: 'at_risk', loop: 2 }, { type: 'tileState', tile: 5, state: 'gone' }, { type: 'loopEnded' }, water(3));
    expect(cardEntries(l, 0).map(e => e.seq)).toEqual([1, 3]);
  });

  it('stop at the loop\'s next card', () => {
    const l = log(shown, water(2), shown, water(3));
    expect(cardEntries(l, 0).map(e => e.seq)).toEqual([1]);
  });
});

describe('the lines of a card', () => {
  it('say where the water went, of the value that loses', () => {
    const [line] = cardOutcome(cardEntries(log(shown, water(4)), 0), ctx());
    expect(line).toEqual({ text: 'card_outcome_up(attribute=Water,value=4,max=8)', danger: 'none' });
  });

  it('warn from lose_warning_steps away, and say so one step away and at the limit', () => {
    const at = (v: number) => cardOutcome(cardEntries(log(shown, water(v)), 0), ctx())[0];
    expect(at(5).danger).toBe('none');
    expect(at(6).danger).toBe('near');
    expect(at(6).text).toBe('card_outcome_danger(line=card_outcome_up(attribute=Water,value=6,max=8),warning=card_outcome_near)');
    expect(at(7).danger).toBe('last');
    expect(at(8).danger).toBe('lost');
  });

  it('count to the Ruleset\'s limit, not to the attribute\'s max (Goose for all: 5)', () => {
    const [line] = cardOutcome(cardEntries(log(shown, water(4)), 0), ctx({ lose: { actor: 'flood', attribute: 'level', atLeast: 5 } }));
    expect(line).toEqual({ text: expect.stringContaining('max=5') as string, danger: 'last' });
  });

  it('say the water went down, by the farmer\'s sluice', () => {
    const [line] = cardOutcome(cardEntries(log(shown, water(3, -1)), 0), ctx());
    expect(line.text).toContain('card_outcome_down(');
  });

  it('remind where the water stands when the flood\'s card left it there', () => {
    const lines = cardOutcome(cardEntries(log(shown, { type: 'tileState', tile: 9, state: 'at_risk' }), 0), ctx({ loseValue: 7 }));
    expect(lines[0]).toEqual({ text: expect.stringContaining('card_outcome_still(attribute=Water,value=7,max=8)') as string, danger: 'last' });
  });

  it('remind nothing on another actor\'s card, or without a defeat', () => {
    const l = cardEntries(log(shown, { type: 'moved', playerId: 'p1', from: 9, to: 6, path: [8, 7, 6], bounced: false, cause: 'event' }), 0);
    expect(cardOutcome(l, ctx({ actor: 'fox', loseValue: 7 })).map(x => x.text)).toEqual(['card_outcome_back(name=P1,from=9,to=6)']);
    expect(cardOutcome(l, ctx({ lose: null, actor: 'director', loseValue: null }))).toHaveLength(1);
  });

  it('list the tiles by their last state, in board order', () => {
    const l = log(shown, { type: 'tileState', tile: 12, state: 'at_risk' }, { type: 'tileState', tile: 4, state: 'at_risk' },
      { type: 'tileState', tile: 7, state: 'at_risk' }, { type: 'tileState', tile: 7, state: 'gone' }, { type: 'tileState', tile: 3, state: 'ok' });
    expect(cardOutcome(cardEntries(l, 0), ctx({ actor: 'farmer' })).map(x => x.text)).toEqual([
      'card_outcome_tiles_at_risk(n=2,tiles=4, 12)', 'card_outcome_tiles_gone(n=1,tiles=7)', 'card_outcome_tiles_ok(n=1,tiles=3)',
    ]);
  });

  it('give a player\'s whole move once, and who fell in or came out', () => {
    const l = log(shown, { type: 'moved', playerId: 'p2', from: 10, to: 8, path: [9, 8], bounced: false, cause: 'event' },
      { type: 'moved', playerId: 'p2', from: 8, to: 7, path: [7], bounced: false, cause: 'event' },
      { type: 'trapped', playerId: 'p2', index: 7 }, { type: 'released', playerId: 'p1', by: 'p2' });
    expect(cardOutcome(cardEntries(l, 0), ctx({ actor: 'fox' })).map(x => x.text)).toEqual([
      'card_outcome_back(name=P2,from=10,to=7)', 'card_outcome_trapped(name=P2,tile=7)', 'card_outcome_freed(name=P1)',
    ]);
  });

  it('say nothing of a player attribute, and no more lines than a phone holds', () => {
    const coins: LogBody = { type: 'attribute', entity: 'p1', attribute: 'money', requested: 20, applied: 20, value: 120, cause: 'event' };
    expect(cardOutcome(cardEntries(log(shown, coins), 0), ctx({ lose: null, actor: 'director' }))).toEqual([]);
    const many = log(shown, ...Array.from({ length: 9 }, (_, i): LogBody => ({ type: 'moved', playerId: `p${i}`, from: 5, to: 3, path: [4, 3], bounced: false, cause: 'event' })));
    expect(cardOutcome(cardEntries(many, 0), ctx({ lose: null, actor: 'director' }))).toHaveLength(MAX_OUTCOME_LINES);
  });
});
