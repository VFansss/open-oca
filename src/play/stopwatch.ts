// The question clock of a ghost challenge (design/gdd/ghost-challenge.md, GDD 33 rule 5): real
// time. Neither the pause, nor a hidden tab, nor a phone put to sleep stops it.

/** Starts measuring: the function it gives returns the milliseconds since then. */
export type StartWatch = () => () => number;

/**
 * A stopwatch on two clocks. `steady` never goes back but on some phones stands still while they
 * sleep; `wall` goes on, but whoever holds the device can move it back. The longer time counts,
 * so neither trick buys time to think.
 */
export function realWatch(steady: () => number, wall: () => number): StartWatch {
  return () => {
    const s = steady(), w = wall();
    return () => Math.max(0, steady() - s, wall() - w);
  };
}
