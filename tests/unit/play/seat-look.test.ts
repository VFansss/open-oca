// design/gdd/lobby.md rule 6b (AC-27, AC-28) and design/gdd/players.md rules 6–7: each seat's
// colour and figure, never one another occupied seat holds.
import { describe, expect, it } from 'vitest';
import { addSeat, defaultSetup, restoreSetup, seatGuest, settleNames, type MatchSetup, type SetupLimits } from '../../../src/play/match-setup';
import { assignRandomPackFigures, defaultLook, lookChoices, lookOf, packFigureOf, parseLook, pickRandomPackFigure, setLook, setSoloLook, settleLooks, takenFor } from '../../../src/play/seat-look';

const LIMITS: SetupLimits = { names: ['Ada', 'Bruna', 'Carlo', 'Dora', 'Elio', 'Fede'], minPlayers: 2 };
const ONE_FIGURE = lookChoices(['stick-1'], 12);
const NO_FIGURES = lookChoices([], 12);
/** Seats 0 human and 1 AI, the rest empty. */
const two = (): MatchSetup => defaultSetup(LIMITS, 1, 'openoca');
const looks = (s: MatchSetup, c = ONE_FIGURE) => s.seats.map((_, i) => lookOf(s, i, c));

describe('the default look of a seat (GDD 31 rule 6b)', () => {
  it('AC-27: with one pack figure, seat 0 has colour 0 and the figure, seat 1 colour 1 and archetype 1', () => {
    expect(looks(two()).slice(0, 2)).toEqual([{ color: 0, figure: 'pack:stick-1' }, { color: 1, figure: 'arch:1' }]);
  });

  it('GDD 13 AC-08: with 2 figures and 4 seats, seats 0 and 1 take the figures, 2 and 3 archetypes 2 and 3', () => {
    const c = lookChoices(['a', 'b'], 12);
    expect([0, 1, 2, 3].map(i => defaultLook(i, c).figure)).toEqual(['pack:a', 'pack:b', 'arch:2', 'arch:3']);
  });

  it('without pack figures every seat has its archetype', () => {
    expect([0, 1, 5].map(i => defaultLook(i, NO_FIGURES).figure)).toEqual(['arch:0', 'arch:1', 'arch:5']);
  });

  it('lists the pack figures first, then the archetypes', () => {
    expect(ONE_FIGURE.figures).toEqual(['pack:stick-1', 'arch:0', 'arch:1', 'arch:2', 'arch:3', 'arch:4', 'arch:5', 'arch:6', 'arch:7']);
  });
});

describe('choosing a look (GDD 31 rule 6b)', () => {
  it('AC-27: for seat 1 colour 0 and the pack figure are taken; seat 1 can take colour 5 and archetype 3', () => {
    const s = two();
    const taken = takenFor(s, 1, ONE_FIGURE);
    expect([...taken.colors]).toEqual([0]);
    expect([...taken.figures]).toEqual(['pack:stick-1']);
    expect(setLook(s, 1, { color: 0 }, ONE_FIGURE)).toBe(s);
    expect(setLook(s, 1, { figure: 'pack:stick-1' }, ONE_FIGURE)).toBe(s);
    const chosen = setLook(setLook(s, 1, { color: 5 }, ONE_FIGURE), 1, { figure: 'arch:3' }, ONE_FIGURE);
    expect(lookOf(chosen, 1, ONE_FIGURE)).toEqual({ color: 5, figure: 'arch:3' });
  });

  it('an empty seat holds nothing: its colour can be chosen by another', () => {
    const s = two();
    expect(takenFor(s, 1, ONE_FIGURE).colors.has(2)).toBe(false);
    expect(lookOf(setLook(s, 1, { color: 2 }, ONE_FIGURE), 1, ONE_FIGURE).color).toBe(2);
  });

  it('a change that names only the colour keeps the figure, even with the figure key left undefined', () => {
    const s = setLook(two(), 1, { color: 5, figure: undefined }, ONE_FIGURE);
    expect(lookOf(s, 1, ONE_FIGURE)).toEqual({ color: 5, figure: 'arch:1' });
  });

  it('refuses a colour or a figure the choices do not have', () => {
    const s = two();
    expect(setLook(s, 1, { color: 12 }, ONE_FIGURE)).toBe(s);
    expect(setLook(s, 1, { figure: 'pack:nobody' }, ONE_FIGURE)).toBe(s);
  });
});

describe('settling the looks after a change of seats or pack', () => {
  it('AC-28: seat 2 empty with colour 2; seat 1 takes colour 2; seat 2 back takes the first free colour', () => {
    let s = setLook(two(), 1, { color: 2 }, ONE_FIGURE);
    s = settleLooks(addSeat(s, LIMITS), ONE_FIGURE); // seat 2: empty → AI
    expect(lookOf(s, 1, ONE_FIGURE).color).toBe(2);
    expect(lookOf(s, 2, ONE_FIGURE).color).toBe(1);
    const colors = s.seats.flatMap((x, i) => (x.kind === 'empty' ? [] : [lookOf(s, i, ONE_FIGURE).color]));
    expect(new Set(colors).size).toBe(colors.length);
  });

  it('a figure the new pack lacks goes back to the default, and no two seats share one', () => {
    let s = setLook(two(), 1, { figure: 'arch:0' }, ONE_FIGURE);
    s = settleLooks(s, lookChoices(['other'], 12));
    expect(looks(s, lookChoices(['other'], 12)).slice(0, 2).map(l => l.figure)).toEqual(['pack:other', 'arch:0']);
    s = settleLooks(s, NO_FIGURES); // seat 0 back to archetype 0, which seat 1 holds
    const figures = [lookOf(s, 0, NO_FIGURES).figure, lookOf(s, 1, NO_FIGURES).figure];
    expect(new Set(figures).size).toBe(2);
    expect(figures[1]).toBe('arch:0'); // seat 1's own choice stays; seat 0, which lost its pack figure, takes another
  });

  it('changes nothing when every look is already its own', () => {
    const s = settleLooks(two(), ONE_FIGURE);
    expect(settleLooks(s, ONE_FIGURE)).toBe(s);
  });

  it('setSoloLook lets seat 0 pick a colour or figure held by a hidden seat, and re-settles the hidden seat', () => {
    const s = settleLooks(two(), ONE_FIGURE); // seat 0: color 0, pack:stick-1; seat 1: color 1, arch:0
    const next = setSoloLook(s, { color: 1, figure: 'arch:0' }, ONE_FIGURE);
    expect(lookOf(next, 0, ONE_FIGURE)).toEqual({ color: 1, figure: 'arch:0' });
    expect(lookOf(next, 1, ONE_FIGURE).color).not.toBe(1);
    expect(lookOf(next, 1, ONE_FIGURE).figure).not.toBe('arch:0');
  });
});

describe('a look in the saved lobby', () => {
  it('comes back with the lobby, and a broken one is dropped', () => {
    const base = two();
    const saved = { seats: [{ kind: 'human', name: 'Ada', aiLevel: 'normal', look: { color: 7, figure: 'arch:4' } }, { kind: 'ai', name: 'Bruna', aiLevel: 'normal', look: { color: 'red' } }] };
    const s = restoreSetup(saved, base, LIMITS, ['openoca']);
    expect(s.seats[0].look).toEqual({ color: 7, figure: 'arch:4' });
    expect(s.seats[1].look).toBeUndefined();
  });

  it('parseLook accepts only a colour index and a figure reference', () => {
    expect(parseLook({ color: 3, figure: 'pack:stick-1' })).toEqual({ color: 3, figure: 'pack:stick-1' });
    expect(parseLook({ color: 3, figure: 'arch:x' })).toBeUndefined();
    expect(parseLook({ color: 1.5, figure: 'arch:1' })).toBeUndefined();
    expect(parseLook(null)).toBeUndefined();
  });
});

describe('random pack figure on new seats', () => {
  const PACK = lookChoices(['alpha', 'beta', 'gamma', 'delta'], 12);

  it('picks a random unused pack figure for an added local seat and inherits its name', () => {
    let s = settleLooks(two(), PACK); // seat 0: pack:alpha, seat 1: pack:beta
    s = addSeat(s, LIMITS); // seat 2 added as AI
    s = pickRandomPackFigure(s, 2, PACK, () => 0.9); // free: ['pack:gamma', 'pack:delta'] -> 'pack:delta'
    s = settleLooks(s, PACK);
    s = settleNames(s, i => packFigureOf(lookOf(s, i, PACK).figure) ?? `pawn_${i}`);
    expect(lookOf(s, 2, PACK).figure).toBe('pack:delta');
    expect(s.seats[2].name).toBe('delta');
  });

  it('picks a random unused pack figure for an online guest while keeping the guest name', () => {
    let s = settleLooks(two(), PACK);
    s = seatGuest(s, LIMITS, 2, 'g1', 'Marco');
    s = pickRandomPackFigure(s, 2, PACK, () => 0.0); // free: ['pack:gamma', 'pack:delta'] -> 'pack:gamma'
    s = settleLooks(s, PACK);
    s = settleNames(s, i => packFigureOf(lookOf(s, i, PACK).figure) ?? `pawn_${i}`);
    expect(lookOf(s, 2, PACK).figure).toBe('pack:gamma');
    expect(s.seats[2].name).toBe('Marco');
  });

  it('does nothing when the pack has no free pack figures', () => {
    const s = settleLooks(addSeat(two(), LIMITS), ONE_FIGURE);
    expect(pickRandomPackFigure(s, 2, ONE_FIGURE, () => 0.5)).toBe(s);
    expect(pickRandomPackFigure(s, 2, NO_FIGURES, () => 0.5)).toBe(s);
  });

  it('assignRandomPackFigures randomizes initial occupied seats without a pack figure and preserves existing pack picks', () => {
    const fresh = assignRandomPackFigures(two(), PACK, () => 0.99);
    // Seat 0 picks last free ('delta'), seat 1 picks last remaining ('gamma')
    expect(lookOf(fresh, 0, PACK).figure).toBe('pack:delta');
    expect(lookOf(fresh, 1, PACK).figure).toBe('pack:gamma');
    // Re-running keeps already-chosen valid pack figures intact
    const again = assignRandomPackFigures(fresh, PACK, () => 0.0);
    expect(lookOf(again, 0, PACK).figure).toBe('pack:delta');
    expect(lookOf(again, 1, PACK).figure).toBe('pack:gamma');
  });
});
