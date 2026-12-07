// The lobby's settings (systems-index, system 31 and request 7; first cut 2026-12-06).
import { describe, expect, it } from 'vitest';
import { canStart, cycleSeat, defaultSetup, matchSeed, nextSpeed, playersOf, renameSeat, setAiLevel, themeOrder, type SetupLimits } from '../../../src/play/match-setup';

const LIMITS: SetupLimits = { names: ['Tu', 'Bruna', 'Ottavio', 'Gemma'], minPlayers: 2 };

describe('match setup', () => {
  it('starts with one human, then the asked AIs, the other seats empty', () => {
    const s = defaultSetup(LIMITS, 2, 'openoca');
    expect(s.seats.map(x => x.kind)).toEqual(['human', 'ai', 'ai', 'empty']);
    expect(s).toMatchObject({ turbo: 'off', theme: 'openoca' });
  });

  it('the turbo button goes off → turbo → hyperturbo → off (decision 2026-12-07)', () => {
    expect([nextSpeed('off'), nextSpeed('turbo'), nextSpeed('hyper')]).toEqual(['turbo', 'hyper', 'off']);
  });

  it('never asks for more AIs than there are seats after the first', () => {
    expect(defaultSetup(LIMITS, 9, 't').seats.map(x => x.kind)).toEqual(['human', 'ai', 'ai', 'ai']);
  });

  it('a seat cycles human → AI → empty → human; the first seat is never empty', () => {
    let s = defaultSetup(LIMITS, 0, 't');
    s = cycleSeat(s, 1);
    expect(s.seats[1].kind).toBe('human');
    s = cycleSeat(s, 1);
    expect(s.seats[1].kind).toBe('ai');
    s = cycleSeat(s, 1);
    expect(s.seats[1].kind).toBe('empty');
    s = cycleSeat(cycleSeat(s, 0), 0);
    expect(s.seats[0].kind).toBe('human');
  });

  it('a blank name falls back to the seat default; a long one is cut to 16 characters', () => {
    const s = defaultSetup(LIMITS, 1, 't');
    expect(renameSeat(s, LIMITS, 1, '   ').seats[1].name).toBe('Bruna');
    expect(renameSeat(s, LIMITS, 1, '  Zia Carla  ').seats[1].name).toBe('Zia Carla');
    expect(renameSeat(s, LIMITS, 1, 'x'.repeat(30)).seats[1].name).toHaveLength(16);
  });

  it('needs at least the minimum players and one human to start', () => {
    const one = defaultSetup(LIMITS, 0, 't');
    expect(canStart(one, LIMITS)).toBe(false);
    expect(canStart(cycleSeat(one, 1), LIMITS)).toBe(true); // two humans on one device
    const aisOnly = cycleSeat(cycleSeat(defaultSetup(LIMITS, 2, 't'), 0), 0); // seat 0: human → ai → human
    expect(canStart(aisOnly, LIMITS)).toBe(true);
    const noHuman = { ...aisOnly, seats: aisOnly.seats.map(x => ({ ...x, kind: x.kind === 'human' ? 'ai' as const : x.kind })) };
    expect(canStart(noHuman, LIMITS)).toBe(false);
  });

  it('gives the director the taken seats in order, ids by seat, with controller and AI level', () => {
    let s = defaultSetup(LIMITS, 3, 't');
    s = cycleSeat(s, 2); // Ottavio: ai → empty
    s = setAiLevel(s, 3, 'hard');
    expect(playersOf(s)).toEqual([
      { id: 'p0', name: 'Tu', controller: 'human', aiLevel: 'normal', seat: 0 },
      { id: 'p1', name: 'Bruna', controller: 'ai', aiLevel: 'normal', seat: 1 },
      { id: 'p3', name: 'Gemma', controller: 'ai', aiLevel: 'hard', seat: 3 },
    ]);
  });

  it('changes never touch the setup they start from', () => {
    const s = defaultSetup(LIMITS, 1, 't');
    cycleSeat(s, 1);
    renameSeat(s, LIMITS, 1, 'X');
    expect(s.seats[1]).toEqual({ kind: 'ai', name: 'Bruna', aiLevel: 'normal' });
  });
});

describe('match seed (GDD 31, rule 10)', () => {
  const random = (): number => 123456789;

  it('is random for a real match', () => {
    expect(matchSeed(null, false, 1, random)).toBe(123456789);
  });

  it('is the asked one when a check passes ?seed=', () => {
    expect(matchSeed(42, false, 1, random)).toBe(42);
    expect(matchSeed(42, true, 1, random)).toBe(42);
  });

  it('is the fixed config seed in a manual check without ?seed=', () => {
    expect(matchSeed(null, true, 1, random)).toBe(1);
  });

  it('GDD 32 rule 1: the theme named like the pack comes first, as the default; the others by id', () => {
    expect(themeOrder(['spazio', 'cyberpunk', 'openoca', 'giappone'], 'openoca')).toEqual(['openoca', 'cyberpunk', 'giappone', 'spazio']);
    expect(themeOrder(['mare', 'bosco'], 'openoca')).toEqual(['bosco', 'mare']);
    expect(themeOrder([], 'openoca')).toEqual([]);
  });
});
