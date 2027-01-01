// Each seat's colour and figure (design/gdd/lobby.md rule 6b; design/gdd/players.md rules 6–7,
// decisions of 2026-12-20): one of the theme's colours and one figure, a pack's or an
// archetype, never one another occupied seat already has. Plain data and pure functions.

import type { MatchSetup, SeatSetup } from './match-setup';

/** A figure: a pack figure by id (`pack:<id>`) or an archetype by index (`arch:<n>`). */
export type FigureRef = `pack:${string}` | `arch:${number}`;

/** What a seat looks like: the index of its colour in the theme's list, and its figure. */
export interface SeatLook {
  readonly color: number;
  readonly figure: FigureRef;
}

/** What a seat may choose from, in the order of the lobby's grids. */
export interface LookChoices {
  /** How many colours the theme has (GDD 32: 12). */
  readonly colors: number;
  /** The pack's figures in pack order, then the archetypes. */
  readonly figures: readonly FigureRef[];
}

/** The archetype pawns the game draws (figures.ts, PAWN_NAMES). */
export const ARCHETYPE_COUNT = 8;

/** The choices of a pack with `packFigures` (ids, in pack order). */
export function lookChoices(packFigures: readonly string[], colors: number, archetypes = ARCHETYPE_COUNT): LookChoices {
  return {
    colors,
    figures: [
      ...packFigures.map(id => `pack:${id}` as const),
      ...Array.from({ length: archetypes }, (_, n) => `arch:${n}` as const),
    ],
  };
}

/** The archetype index of a figure, or null for a pack figure. */
export function archetypeOf(f: FigureRef): number | null {
  return f.startsWith('arch:') ? Number(f.slice(5)) : null;
}

/** The pack figure id of a figure, or null for an archetype. */
export function packFigureOf(f: FigureRef): string | null {
  return f.startsWith('pack:') ? f.slice(5) : null;
}

/**
 * The default look of seat `i` (GDD 31 rule 6b): colour `i`; the pack's figure `i` when there
 * is one, else the archetype `i mod archetypes`.
 */
export function defaultLook(i: number, c: LookChoices): SeatLook {
  const pack = c.figures.filter(f => f.startsWith('pack:'));
  const archetypes = c.figures.length - pack.length;
  return { color: i % c.colors, figure: i < pack.length ? pack[i] : `arch:${i % Math.max(1, archetypes)}` };
}

/** True when `look` is one of the choices. */
function valid(look: SeatLook | undefined, c: LookChoices): look is SeatLook {
  return !!look && Number.isInteger(look.color) && look.color >= 0 && look.color < c.colors && c.figures.includes(look.figure);
}

/** The look seat `i` has: its own when the choices hold it, else its default. */
export function lookOf(s: MatchSetup, i: number, c: LookChoices): SeatLook {
  const own = s.seats[i]?.look;
  return valid(own, c) ? own : defaultLook(i, c);
}

/** The colours and figures the other occupied seats hold: greyed out for seat `i` (rule 6b). */
export function takenFor(s: MatchSetup, i: number, c: LookChoices): { colors: Set<number>; figures: Set<FigureRef> } {
  const colors = new Set<number>(), figures = new Set<FigureRef>();
  s.seats.forEach((x, k) => {
    if (k === i || x.kind === 'empty') return;
    const l = lookOf(s, k, c);
    colors.add(l.color);
    figures.add(l.figure);
  });
  return { colors, figures };
}

/**
 * Seat `i` with a new colour and/or figure. A choice another occupied seat holds, or one the
 * pack does not offer, is refused: the setup comes back unchanged.
 */
export function setLook(s: MatchSetup, i: number, change: Partial<SeatLook>, c: LookChoices): MatchSetup {
  const now = lookOf(s, i, c);
  const next: SeatLook = { color: change.color ?? now.color, figure: change.figure ?? now.figure };
  const taken = takenFor(s, i, c);
  if (!valid(next, c)) return s;
  if (change.color !== undefined && taken.colors.has(next.color)) return s;
  if (change.figure !== undefined && taken.figures.has(next.figure)) return s;
  return withLook(s, i, next);
}

/**
 * Seat 0's look in a solo lobby (ghost challenge): no other seat is at the table, so every valid
 * colour and figure is free. Any hidden seat in `s` that held the same one is settled onto a free
 * one so switching back to a multi-seat mode keeps every seat distinct.
 */
export function setSoloLook(s: MatchSetup, change: Partial<SeatLook>, c: LookChoices): MatchSetup {
  const now = lookOf(s, 0, c);
  const next: SeatLook = { color: change.color ?? now.color, figure: change.figure ?? now.figure };
  if (!valid(next, c)) return s;
  return settleLooks(withLook(s, 0, next), c);
}

/**
 * Every occupied seat with a look of its own, none shared (rule 6b). First the seats whose own
 * colour or figure is still valid keep it, in seat order; then each other seat takes its
 * default, or the first free one in grid order when the default is held. A seat that lost
 * its figure to a pack change never takes another seat's own choice. Empty seats keep what
 * they had and hold nothing. Call it after any change of seats or pack.
 */
export function settleLooks(s: MatchSetup, c: LookChoices): MatchSetup {
  const occupied = s.seats.flatMap((x, i) => (x.kind === 'empty' ? [] : [i]));
  const own = (i: number) => s.seats[i].look;
  const colorOrder = Array.from({ length: c.colors }, (_, k) => k);
  const pick = <T>(field: (l: SeatLook) => T, ok: (v: T) => boolean, order: readonly T[]): Map<number, T> => {
    const got = new Map<number, T>(), used = new Set<T>();
    for (const i of occupied) {
      const l = own(i);
      if (l && ok(field(l)) && !used.has(field(l))) { got.set(i, field(l)); used.add(field(l)); }
    }
    for (const i of occupied) {
      if (got.has(i)) continue;
      const def = field(defaultLook(i, c));
      const v = !used.has(def) ? def : firstFree(order, used);
      got.set(i, v);
      used.add(v);
    }
    return got;
  };
  const colors = pick(l => l.color, v => Number.isInteger(v) && v >= 0 && v < c.colors, colorOrder);
  const figures = pick(l => l.figure, v => c.figures.includes(v), c.figures);
  const seats = s.seats.map((x, i): SeatSetup => {
    if (x.kind === 'empty') return x;
    const color = colors.get(i)!, figure = figures.get(i)!;
    return x.look?.color === color && x.look.figure === figure ? x : { ...x, look: { color, figure } };
  });
  return seats.every((x, i) => x === s.seats[i]) ? s : { ...s, seats };
}

/**
 * Assigns seat `i` a random pack figure not currently held by any other occupied seat, when the
 * pack offers one; returns `s` unchanged when there are no free pack figures.
 */
export function pickRandomPackFigure(s: MatchSetup, i: number, c: LookChoices, random: () => number): MatchSetup {
  const taken = takenFor(s, i, c).figures;
  const free = c.figures.filter(f => f.startsWith('pack:') && !taken.has(f));
  if (free.length === 0) return s;
  const figure = free[Math.min(free.length - 1, Math.floor(random() * free.length))];
  return withLook(s, i, { color: lookOf(s, i, c).color, figure });
}

/**
 * Gives every occupied seat that does not already hold a valid pack figure of `c` a random
 * unused pack figure (while any remain). Seats that already hold a valid pack figure keep it.
 */
export function assignRandomPackFigures(s: MatchSetup, c: LookChoices, random: () => number): MatchSetup {
  const packSet = new Set(c.figures.filter(f => f.startsWith('pack:')));
  if (packSet.size === 0) return s;
  let next = s;
  for (let i = 0; i < next.seats.length; i++) {
    const seat = next.seats[i];
    if (seat.kind === 'empty') continue;
    if (seat.look && packSet.has(seat.look.figure)) continue;
    next = pickRandomPackFigure(next, i, c, random);
  }
  return next;
}

function firstFree<T>(order: readonly T[], used: Set<T>): T {
  return order.find(v => !used.has(v)) ?? order[0];
}

/** A look read back from the settings, or undefined when it is not one (checked later by `settleLooks`). */
export function parseLook(v: unknown): SeatLook | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { color, figure } = v as { color?: unknown; figure?: unknown };
  if (typeof color !== 'number' || !Number.isInteger(color) || typeof figure !== 'string') return undefined;
  if (!/^(pack:[a-z0-9_-]+|arch:\d+)$/.test(figure)) return undefined;
  return { color, figure: figure as FigureRef };
}

function withLook(s: MatchSetup, i: number, look: SeatLook): MatchSetup {
  return { ...s, seats: s.seats.map((x, k) => (k === i ? { ...x, look } : x)) };
}
