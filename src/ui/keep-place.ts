// A screen redrawn after each change keeps the player's place (request of 2026-12-13): the
// scroll of the screen and of its panels, and the focused control. Implements design/gdd/hud.md
// rule 10d.

/** A key for an element that a redraw makes again: its tag, classes and `data-i`. */
function keyOf(e: Element): string {
  const i = (e as HTMLElement).dataset?.i;
  return `${e.tagName.toLowerCase()}${[...e.classList].map(c => `.${CSS.escape(c)}`).join('')}${i !== undefined ? `[data-i="${CSS.escape(i)}"]` : ''}`;
}

/**
 * Runs `redraw` on `root`, then puts back the scroll of `root` and of its panels (by order),
 * and a visible focus on the control made again in place of the focused one.
 */
export function keepPlace(root: HTMLElement, redraw: () => void): void {
  const panels = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('.panel')];
  const top = root.scrollTop;
  const tops = panels().map(p => p.scrollTop);
  const active = document.activeElement;
  // Only a focus the player sees (keyboard, gamepad) comes back: after a mouse click the page's
  // Enter goes on starting the match, as before the redraw kept anything.
  const focused = active && active !== document.body && root.contains(active) && active.matches(':focus-visible') ? keyOf(active) : null;
  redraw();
  root.scrollTop = top;
  panels().forEach((p, k) => { if (tops[k] !== undefined) p.scrollTop = tops[k]; });
  if (focused) root.querySelector<HTMLElement>(focused)?.focus({ preventScroll: true });
}
