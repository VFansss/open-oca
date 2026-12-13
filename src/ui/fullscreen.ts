// The full-screen switch (request of 2026-12-13): on a small device the browser's bars take much
// of the screen. Offered only in a browser tab that can go full screen; an installed app (a PWA
// or a native wrapper) has no browser bars, so it gets no switch. Implements design/gdd/hud.md
// rule 10e.

/** What the switch needs from the page; the real `document` and `window` in the game. */
export interface FullscreenHost {
  readonly fullscreenEnabled: boolean;
  readonly fullscreenElement: Element | null;
  requestFullscreen(): Promise<void>;
  exitFullscreen(): Promise<void>;
  /** True when the game runs as an installed app (display mode standalone, or iOS's home screen). */
  installed(): boolean;
}

/** The page's own host. */
export function pageFullscreen(): FullscreenHost {
  return {
    get fullscreenEnabled() { return document.fullscreenEnabled === true; },
    get fullscreenElement() { return document.fullscreenElement; },
    requestFullscreen: () => document.documentElement.requestFullscreen(),
    exitFullscreen: () => document.exitFullscreen(),
    installed: () => matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true,
  };
}

/** True when the switch is shown: a browser that can go full screen, not an installed app. */
export function fullscreenOffered(h: FullscreenHost): boolean {
  return h.fullscreenEnabled && !h.installed();
}

/** True while the game fills the screen. */
export function isFullscreen(h: FullscreenHost): boolean {
  return h.fullscreenElement !== null;
}

/** Goes full screen, or leaves it; a refusal from the browser changes nothing. */
export async function toggleFullscreen(h: FullscreenHost): Promise<void> {
  try {
    if (isFullscreen(h)) await h.exitFullscreen(); else await h.requestFullscreen();
  } catch { /* the browser said no (no user gesture, a policy): the page stays as it is */ }
}
