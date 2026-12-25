// The lobby's settings (systems-index, system 31 and request 7; first cut 2026-12-06).
import { describe, expect, it } from 'vitest';
import { addSeat, canAddSeat, canStart, clearSeat, toggleSeatKind, withoutOnline, defaultSetup, freeGuest, isOnline, matchClock, matchSeed, restoreSetup, onlineIds, nextSpeed, pickTheme, playersOf, RANDOM_THEME, renameSeat, seatGuest, setAiLevel, settleNames, themeOrder, upgradeLobby, type SetupLimits } from '../../../src/play/match-setup';

const LIMITS: SetupLimits = { names: ['Tu', 'Bruna', 'Ottavio', 'Gemma'], minPlayers: 2 };

describe('match setup', () => {
  it('starts with one human, then the asked AIs, the other seats empty', () => {
    const s = defaultSetup(LIMITS, 2, 'openoca');
    expect(s.seats.map(x => x.kind)).toEqual(['human', 'ai', 'ai', 'empty']);
    expect(s).toMatchObject({ turbo: 'off', theme: 'openoca' });
  });

  it('the turbo button goes off → turbo → Turbo 2 → off (decision 2026-12-07)', () => {
    expect([nextSpeed('off'), nextSpeed('turbo'), nextSpeed('hyper')]).toEqual(['turbo', 'hyper', 'off']);
  });

  it('never asks for more AIs than there are seats after the first', () => {
    expect(defaultSetup(LIMITS, 9, 't').seats.map(x => x.kind)).toEqual(['human', 'ai', 'ai', 'ai']);
  });

  it('a taken seat switches human ↔ AI; an empty one does not switch (GDD 31 rule 3)', () => {
    let s = defaultSetup(LIMITS, 1, 't');
    s = toggleSeatKind(s, 1);
    expect(s.seats[1].kind).toBe('human');
    s = toggleSeatKind(s, 1);
    expect(s.seats[1].kind).toBe('ai');
    s = toggleSeatKind(s, 0);
    expect(s.seats[0].kind).toBe('ai');
    expect(toggleSeatKind(s, 2)).toBe(s);
  });

  it('✕ empties a seat, never the first; "add a player" takes the first empty seat as an AI', () => {
    let s = defaultSetup(LIMITS, 2, 't'); // human, ai, ai, empty
    expect(clearSeat(s, 0)).toBe(s);
    s = clearSeat(s, 1);
    expect(s.seats.map(x => x.kind)).toEqual(['human', 'empty', 'ai', 'empty']);
    s = addSeat(s, LIMITS);
    expect(s.seats[1]).toMatchObject({ kind: 'ai', name: 'Bruna' });
    s = addSeat(s, LIMITS);
    expect(s.seats.map(x => x.kind)).toEqual(['human', 'ai', 'ai', 'ai']);
    expect(canAddSeat(s, LIMITS)).toBe(false);
    expect(addSeat(s, LIMITS)).toBe(s);
  });

  it('adding a player stops at the most players the Ruleset allows (GDD 14 rule 28)', () => {
    const s = defaultSetup(LIMITS, 1, 't');
    expect(canAddSeat(s, { ...LIMITS, maxPlayers: 2 })).toBe(false);
    expect(canAddSeat(s, { ...LIMITS, maxPlayers: 3 })).toBe(true);
  });

  it('a seat becomes online only when a guest of the room takes it, and the host cannot cycle it (GDD 6 rule 4b)', () => {
    const s = seatGuest(defaultSetup(LIMITS, 0, 't'), LIMITS, 2, 'g1', 'Zia');
    expect(s.seats[2]).toMatchObject({ kind: 'online', name: 'Zia', guest: 'g1' });
    expect(toggleSeatKind(s, 2)).toBe(s);
    expect(clearSeat(s, 2)).toBe(s);
    expect(isOnline(s)).toBe(true);
    expect(onlineIds(s)).toEqual(['p2']);
  });

  it('a guest who takes another seat leaves the first one empty, with its lobby name', () => {
    let s = seatGuest(defaultSetup(LIMITS, 0, 't'), LIMITS, 2, 'g1', 'Zia');
    s = seatGuest(s, LIMITS, 3, 'g1', 'Zia');
    expect(s.seats[2]).toMatchObject({ kind: 'empty', name: 'Ottavio' });
    expect(s.seats[2].guest).toBeUndefined();
    expect(s.seats[3]).toMatchObject({ kind: 'online', guest: 'g1' });
  });

  it('freeing a guest empties its seat, except a seat in the match that waits for it (GDD 6 rule 8)', () => {
    const s = seatGuest(defaultSetup(LIMITS, 0, 't'), LIMITS, 1, 'g1', 'Zia');
    expect(freeGuest(s, LIMITS, 'g1').seats[1]).toMatchObject({ kind: 'empty', name: 'Bruna' });
    expect(freeGuest(s, LIMITS, 'g1', i => i === 1).seats[1]).toMatchObject({ kind: 'online', guest: 'g1' });
    expect(freeGuest(s, LIMITS, 'g2')).toEqual(s);
  });

  it('in a local lobby saved online seats become empty (GDD 31 rule 1b)', () => {
    const s = seatGuest(defaultSetup(LIMITS, 1, 't'), LIMITS, 1, 'g1', 'Zia');
    expect(withoutOnline(s).seats[1].kind).toBe('empty');
    expect(withoutOnline(s).seats[1].guest).toBeUndefined();
    expect(withoutOnline(s).seats[0].kind).toBe('human');
  });

  it('an online seat plays as a human and counts as one', () => {
    const s = seatGuest(defaultSetup(LIMITS, 0, 't'), LIMITS, 1, 'g1', 'Zia');
    expect(playersOf(s)[1]).toMatchObject({ id: 'p1', name: 'Zia', controller: 'human' });
    expect(canStart(s, LIMITS)).toBe(true);
    expect(canStart(s, { ...LIMITS, humans: [2, 2] })).toBe(true);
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
    expect(canStart(toggleSeatKind(addSeat(one, LIMITS), 1), LIMITS)).toBe(true); // two humans on one device
    const aisOnly = toggleSeatKind(toggleSeatKind(defaultSetup(LIMITS, 2, 't'), 0), 0); // seat 0: human → ai → human
    expect(canStart(aisOnly, LIMITS)).toBe(true);
    const noHuman = { ...aisOnly, seats: aisOnly.seats.map(x => ({ ...x, kind: x.kind === 'human' ? 'ai' as const : x.kind })) };
    expect(canStart(noHuman, LIMITS)).toBe(false);
  });

  it('gives the director the taken seats in order, ids by seat, with controller and AI level', () => {
    let s = defaultSetup(LIMITS, 3, 't');
    s = clearSeat(s, 2); // Ottavio: ai → empty
    s = setAiLevel(s, 3, 'hard');
    expect(playersOf(s)).toEqual([
      { id: 'p0', name: 'Tu', controller: 'human', aiLevel: 'normal', seat: 0 },
      { id: 'p1', name: 'Bruna', controller: 'ai', aiLevel: 'normal', seat: 1 },
      { id: 'p3', name: 'Gemma', controller: 'ai', aiLevel: 'hard', seat: 3 },
    ]);
  });

  it('changes never touch the setup they start from', () => {
    const s = defaultSetup(LIMITS, 1, 't');
    toggleSeatKind(s, 1);
    renameSeat(s, LIMITS, 1, 'X');
    expect(s.seats[1]).toEqual({ kind: 'ai', name: 'Bruna', aiLevel: 'normal' });
  });
});

describe('the seats have their characters\' names (GDD 31 rule 3b, playtest of 2026-12-25)', () => {
  const characters = ['Knight', 'Mage', 'Farmer', 'King'];
  const settle = (s: ReturnType<typeof defaultSetup>) => settleNames(s, i => characters[i]);
  const names = (s: ReturnType<typeof defaultSetup>) => s.seats.map(x => x.name);

  it('an AI and a second player on this device get it; the player keeps their own; an empty seat waits', () => {
    const s = toggleSeatKind(defaultSetup(LIMITS, 2, 't'), 2);
    expect(names(settle(s))).toEqual(['Tu', 'Mage', 'Farmer', 'Gemma']);
  });

  it('it follows the character when the seat changes figure', () => {
    const s = settle(defaultSetup(LIMITS, 1, 't'));
    expect(settleNames(s, () => 'Monk').seats[1].name).toBe('Monk');
  });

  it('a typed name stays; a blank one gives the character back', () => {
    const typed = settle(renameSeat(defaultSetup(LIMITS, 1, 't'), LIMITS, 1, 'Zia Carla'));
    expect(typed.seats[1].name).toBe('Zia Carla');
    expect(settle(renameSeat(typed, LIMITS, 1, ' ')).seats[1].name).toBe('Mage');
  });

  it("a guest's seat has the guest's name, and its character's once the guest leaves and an AI sits there", () => {
    const s = settle(seatGuest(defaultSetup(LIMITS, 0, 't'), LIMITS, 1, 'g1', 'Zia'));
    expect(s.seats[1].name).toBe('Zia');
    expect(settle(addSeat(freeGuest(s, LIMITS, 'g1'), LIMITS)).seats[1]).toMatchObject({ kind: 'ai', name: 'Mage' });
  });

  it('a long name keeps the whole words that fit 16 characters', () => {
    const s = defaultSetup(LIMITS, 1, 't');
    expect(settleNames(s, () => 'Ragionier Filippo Bianchi').seats[1].name).toBe('Ragionier');
    expect(settleNames(s, () => 'Supercalifragilistico').seats[1].name).toBe('Supercalifragili');
  });

  it('nothing to change gives the same setup back', () => {
    const s = settle(defaultSetup(LIMITS, 2, 't'));
    expect(settle(s)).toBe(s);
  });
});

describe('the "Random" theme (GDD 31 rule 8, playtest of 2026-12-25)', () => {
  it('draws one of the themes, never the last one while there is another', () => {
    const ids = ['a', 'b', 'c'];
    expect([0, 0.49, 0.5, 0.999].map(r => pickTheme(ids, 'b', () => r))).toEqual(['a', 'a', 'c', 'c']);
    expect(pickTheme(ids, 'z', () => 0.4)).toBe('b');
    expect(pickTheme(['a'], 'a', () => 0.7)).toBe('a');
    expect(pickTheme([], 'a', () => 0.7)).toBe('a');
  });

  it('is kept when saved; a theme the pack lacks becomes the lobby\'s default', () => {
    const base = defaultSetup(LIMITS, 1, RANDOM_THEME);
    expect(restoreSetup({ theme: RANDOM_THEME }, base, LIMITS, ['t', 'u']).theme).toBe(RANDOM_THEME);
    expect(restoreSetup({ theme: 'u' }, base, LIMITS, ['t', 'u']).theme).toBe('u');
    expect(restoreSetup({ theme: 'gone' }, base, LIMITS, ['t', 'u']).theme).toBe(RANDOM_THEME);
  });
});

describe('a lobby saved before version 2 (2026-12-25)', () => {
  const cycle = { type: 'cycle', from: '08:00', minutes: 6 } as const;
  const old = { theme: 'japan', ruleset: 'den', clock: { type: 'cycle', from: '08:00', minutes: 24 }, seats: [{ kind: 'human', name: 'Zia' }, { kind: 'ai', name: 'Bruna' }, { kind: 'ai', name: 'Robo' }] };

  it('takes the new defaults for the theme, the cycle and the seats\' names; what a player typed stays', () => {
    const s = upgradeLobby(old, cycle) as typeof old & { seats: { name: string; named?: boolean }[] };
    expect(s).toMatchObject({ v: 2, theme: RANDOM_THEME, clock: cycle, ruleset: 'den' });
    expect(s.seats[1].named).toBeUndefined();
    expect(s.seats[2]).toMatchObject({ name: 'Robo', named: true });
    const back = settleNames(restoreSetup(s, defaultSetup(LIMITS, 2, RANDOM_THEME, 'den'), LIMITS, ['japan'], ['den']), i => `C${i}`);
    expect(back.seats.map(x => x.name)).toEqual(['Zia', 'C1', 'Robo', 'Gemma']);
  });

  it('a clock the player set stays, and a lobby of version 2 is not touched', () => {
    const own = { type: 'cycle', from: '08:00', minutes: 12 };
    expect(upgradeLobby({ ...old, clock: own }, cycle)).toMatchObject({ clock: own });
    const now = { ...old, v: 2 };
    expect(upgradeLobby(now, cycle)).toBe(now);
    expect(upgradeLobby(null, cycle)).toBeNull();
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
    expect(themeOrder(['space', 'cyberpunk', 'openoca', 'japan'], 'openoca')).toEqual(['openoca', 'cyberpunk', 'japan', 'space']);
    expect(themeOrder(['mare', 'bosco'], 'openoca')).toEqual(['bosco', 'mare']);
    expect(themeOrder([], 'openoca')).toEqual([]);
  });
});

describe('the lobby clock (GDD 19 rules 3–5)', () => {
  const base = () => defaultSetup(LIMITS, 1, 't', 'r');
  it('starts with no clock: the interface\'s sun and moon', () => {
    expect(base().clock).toBeNull();
  });

  it('a saved clock comes back; a broken one is dropped', () => {
    const cycle = { type: 'cycle', from: '08:00', minutes: 24 };
    expect(restoreSetup({ clock: cycle }, base(), LIMITS, ['t'], ['r']).clock).toEqual(cycle);
    expect(restoreSetup({ clock: { type: 'cycle', from: '25:00', minutes: 24 } }, base(), LIMITS, ['t'], ['r']).clock).toBeNull();
  });

  it('the Ruleset\'s clock wins over the lobby\'s', () => {
    const s = { ...base(), clock: { type: 'fixed', at: '12:00' } as const };
    expect(matchClock(s, { type: 'fixed', at: '21:00' })).toEqual({ type: 'fixed', at: '21:00' });
    expect(matchClock(s, null)).toEqual({ type: 'fixed', at: '12:00' });
    expect(matchClock(base(), null)).toBeNull();
  });
});
