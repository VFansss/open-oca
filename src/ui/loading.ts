// The loading screen (design/gdd/screens.md rule 2). It is in index.html, so that it is there before
// the game is; the game only takes it away.

/** Takes the loading screen away, once the first picture of the game is behind it; `atOnce` without the fade. */
export function endLoading(atOnce: boolean): void {
  const screen = document.getElementById('loading');
  if (!screen) return;
  if (atOnce) { screen.remove(); return; }
  screen.classList.add('done');
  setTimeout(() => screen.remove(), 400); // the fade in index.html, and a little more
}
