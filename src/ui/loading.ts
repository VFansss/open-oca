// The loading screen (design/gdd/screens.md rule 2). It is in index.html, so that it is there before
// the game is; the game updates it during startup and takes it away when ready.

export function loadingStatus(message: string, percent: number, table = false): void {
  const screen = document.getElementById('loading');
  if (!screen) return;
  const bar = screen.querySelector('.bar')!;
  const fill = bar.querySelector('i')!;
  const line = screen.querySelector('p')!;
  fill.classList.toggle('table', table);
  fill.style.transform = `translateX(${percent - 100}%)`;
  bar.setAttribute('aria-valuenow', String(Math.round(percent)));
  if (line.textContent !== message) line.textContent = message;
}

/** Takes the loading screen away, once the first picture of the game is behind it; `atOnce` without the fade. */
export function endLoading(atOnce: boolean): void {
  const screen = document.getElementById('loading');
  if (!screen) return;
  if (atOnce) { screen.remove(); return; }
  screen.classList.add('done');
  setTimeout(() => screen.remove(), 400); // the fade in index.html, and a little more
}
