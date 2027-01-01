// Small inline SVG icons for the HUD, drawn to match the 3D figures. No emoji,
// no font symbols: each pawn's icon has the same silhouette as its 3D pawn.

import { html, type SafeHtml } from './safe-html';

const SKIN = '#f3d3b8';

/** A pawn's icon for seat style `index` (see src/world/components/figures.ts, PAWN_NAMES). */
export function pawnSvg(index: number, color: string, dark: string): SafeHtml {
  const base = html`<ellipse cx="16" cy="29" rx="9" ry="2.5" fill="${dark}"/>`;
  let body: SafeHtml;
  switch (index % 8) {
    case 0: body = html`<path d="M10 28 L12 14 H20 L22 28Z" fill="${color}"/><circle cx="16" cy="10" r="5" fill="#c9cdd6"/>
      <rect x="15" y="2" width="2" height="5" fill="${dark}"/><rect x="21" y="15" width="4" height="8" rx="1" fill="${dark}"/>`; break;
    case 1: body = html`<path d="M9 28 L16 12 L23 28Z" fill="${color}"/><circle cx="16" cy="11" r="4" fill="${SKIN}"/>
      <rect x="10" y="8" width="12" height="2" fill="${dark}"/><path d="M12 8 L16 0 L20 8Z" fill="${dark}"/>`; break;
    case 2: body = html`<ellipse cx="16" cy="21" rx="7" ry="7" fill="${color}"/><circle cx="16" cy="11" r="4" fill="${SKIN}"/>
      <ellipse cx="16" cy="8" rx="9" ry="2" fill="#e9d48f"/><rect x="13" y="4" width="6" height="4" rx="1" fill="#e9d48f"/>`; break;
    case 3: body = html`<path d="M9 28 L12 14 H20 L23 28Z" fill="${color}"/><circle cx="16" cy="11" r="4.5" fill="${SKIN}"/>
      <path d="M11 7 L11 3 L13.5 5 L16 2 L18.5 5 L21 3 L21 7Z" fill="#e8c14d"/>`; break;
    case 4: body = html`<rect x="10" y="14" width="12" height="14" rx="2" fill="${color}"/><rect x="21" y="15" width="4" height="10" rx="1" fill="${dark}"/>
      <circle cx="16" cy="10" r="4.5" fill="${SKIN}"/><path d="M11 7 Q16 2 21 7 L24 8 H11Z" fill="${dark}"/>`; break;
    case 5: body = html`<path d="M7 28 L16 12 L25 28Z" fill="${color}"/><path d="M10 12 Q16 1 22 12Z" fill="${dark}"/>
      <circle cx="16" cy="11" r="3.5" fill="${SKIN}"/>`; break;
    case 6: body = html`<path d="M10 28 L12 14 H20 L22 28Z" fill="${color}"/><circle cx="16" cy="11" r="4" fill="${SKIN}"/>
      <ellipse cx="16" cy="7" rx="6" ry="2.5" fill="${dark}"/><path d="M20 7 L25 1 L22 7Z" fill="#f2d36b"/>
      <circle cx="21" cy="21" r="3.2" fill="#9e6234"/><rect x="20.2" y="13" width="1.6" height="6" fill="#6e4020"/>`; break;
    default: body = html`<path d="M9 28 L12 14 H20 L23 28Z" fill="${color}"/><circle cx="16" cy="11" r="4.2" fill="${SKIN}"/>
      <circle cx="14" cy="8.2" r="2" fill="#d4a64a"/><circle cx="18" cy="8.2" r="2" fill="#d4a64a"/>
      <circle cx="22.5" cy="21" r="3" fill="#4ad87a"/><rect x="21.5" y="16.5" width="2" height="2" fill="#c9cdd6"/>`;
  }
  return html`<svg viewBox="0 0 32 32" class="pawn" aria-hidden="true">${base}${body}</svg>`;
}

/**
 * A player's icon: the drawn archetype `index`, or with `photo` (a pack figure's, GDD 13
 * rule 7) that photo on a disc of the player's colour, ringed in the dark one. Same box and
 * class as `pawnSvg`, so it sits wherever that does.
 */
export function pawnIcon(index: number, color: string, dark: string, photo?: string): SafeHtml {
  if (!photo) return pawnSvg(index, color, dark);
  return html`<svg viewBox="0 0 32 32" class="pawn photo" aria-hidden="true"><circle cx="16" cy="16" r="14.5" fill="${color}" stroke="${dark}" stroke-width="2"/><image href="${photo}" x="2" y="1" width="28" height="28"/></svg>`;
}

/** The director's icon: a clapper-like star. */
export function starSvg(color: string): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 L19.5 12 L29 12.5 L21.5 18.5 L24 28 L16 22.5 L8 28 L10.5 18.5 L3 12.5 L12.5 12Z"
    fill="${color}" stroke="#4a4458" stroke-width="1.2"/></svg>`;
}

/** An imprevisto: a question mark on a round card. */
export function chanceSvg(color: string): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="${color}" stroke="#4a4458" stroke-width="1.2"/>
    <path d="M11.5 12.5 C11.5 8.5 20.5 8.5 20.5 12.5 C20.5 15.5 16 15.5 16 19" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    <circle cx="16" cy="23.5" r="1.9" fill="#fff"/></svg>`;
}

/** A bankruptcy: a coin split in two. */
export function bankruptSvg(color: string): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M15 3.5 A12.5 12.5 0 0 0 15 28.5 L12.5 21 L16.5 16 L13 10Z" fill="${color}" stroke="#4a4458" stroke-width="1.2"/>
    <path d="M18 3.5 A12.5 12.5 0 0 1 18 28.5 L15.5 21 L19.5 16 L16 10Z" fill="${color}" stroke="#4a4458" stroke-width="1.2" transform="translate(1.5 0.8) rotate(6 16 16)"/></svg>`;
}

/** A fox's face: the enemy of a card match and her moves (GDD 36). */
export function foxSvg(color: string): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 3 L11.5 9 H20.5 L28 3 L28.5 16 L16 29.5 L3.5 16Z" fill="${color}" stroke="#4a4458" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M3.8 16.3 L12.5 18 L16 29 Z M28.2 16.3 L19.5 18 L16 29Z" fill="#fff6e6"/><path d="M9 13.5 L13.6 15.8 M23 13.5 L18.4 15.8" stroke="#2a1d1a" stroke-width="2.3" stroke-linecap="round"/><circle cx="16" cy="27" r="2.2" fill="#2a1d1a"/></svg>`;
}

/** The icon of an event group by name (GDD 32 rule 2b); an unknown name falls back to the star. */
export function groupSvg(icon: string, color: string, portrait?: string): SafeHtml {
  if (portrait) return html`<svg viewBox="0 0 32 32" aria-hidden="true"><image href="${portrait}" width="32" height="32"/></svg>`;
  if (icon === 'chance') return chanceSvg(color);
  if (icon === 'bankrupt') return bankruptSvg(color);
  if (icon === 'fox') return foxSvg(color);
  return starSvg(color);
}

/** The end-of-match icon: a flag. */
export function flagSvg(color: string): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="8" y="4" width="2.5" height="25" rx="1" fill="#6b5844"/>
    <path d="M10.5 5 H25 L21 10.5 L25 16 H10.5Z" fill="${color}"/></svg>`;
}

/** The pause sign: two bars. */
export function pauseSvg(): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="9" y="7" width="5" height="18" rx="1.5" fill="currentColor"/>
    <rect x="18" y="7" width="5" height="18" rx="1.5" fill="currentColor"/></svg>`;
}

/** An "i" in a circle: what this match is (its mode, theme, clock). */
export function infoSvg(): SafeHtml {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="12" cy="7.6" r="1.4" fill="currentColor"/><rect x="10.8" y="10.4" width="2.4" height="7" rx="1.1" fill="currentColor"/></svg>`;
}

/** Lines of text with a dot each: the event log's switch (GDD 21 rule 7b). */
export function logSvg(): SafeHtml {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="5" cy="7" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="5" cy="17" r="1.6"/>
    <rect x="9" y="6" width="11" height="2" rx="1"/><rect x="9" y="11" width="11" height="2" rx="1"/><rect x="9" y="16" width="8" height="2" rx="1"/></g></svg>`;
}

/** Three short lines and a dot each: the event log's switch to its short lines (playtest of 2026-12-15). */
export function shortLinesSvg(): SafeHtml {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><rect x="4" y="6" width="7" height="2.4" rx="1.2"/><rect x="4" y="11" width="7" height="2.4" rx="1.2"/><rect x="4" y="16" width="7" height="2.4" rx="1.2"/>
    <path d="M14.5 9.5 19 12l-4.5 2.5z"/></g></svg>`;
}

/** Two arrows, up and down, with a grip between: the event log's handle to move it (GDD 21 rule 7b). */
export function moveVerticalSvg(): SafeHtml {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><path d="M12 2.5 7.5 7.5h9z"/><path d="M12 21.5 7.5 16.5h9z"/>
    <rect x="6" y="10" width="12" height="1.6" rx=".8"/><rect x="6" y="12.6" width="12" height="1.6" rx=".8"/></g></svg>`;
}

/** Four corners: pointing out to fill the screen, pointing in to leave it. */
export function fullscreenSvg(on: boolean): SafeHtml {
  const d = on
    ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'
    : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** A no-entry sign: a turn its player will not play. */
export function noEntrySvg(color: string): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12.5" fill="rgba(255,255,255,.55)" stroke="${color}" stroke-width="3.5"/>
    <path d="M7.5 24.5 L24.5 7.5" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/></svg>`;
}

/** An attribute's icon by name (`coin` for any name the engine does not draw). */
export function attributeSvg(name: string): SafeHtml {
  if (name === 'feather') return featherSvg('#e9e2d0', true);
  if (name === 'car') return tokenSvg('car', '#e9e2d0', true);
  if (name === 'cracked_building') {
    return html`<svg viewBox="0 0 32 32" class="aicon" aria-hidden="true">
      <path d="M3 28h26M6 28V8l14-4v24m0-16 7 3v13" fill="#e1ae78" stroke="#432e37" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M9 10h3m-3 5h3m-3 6h3m10-3h2m-2 5h2" stroke="#fff4dd" stroke-width="2.1" stroke-linecap="round"/>
      <path d="m18 5-4 9 4 3-4 5 2 6" fill="none" stroke="#8c392c" stroke-width="2.5" stroke-linejoin="round"/>
    </svg>`;
  }
  if (name === 'drop') {
    return html`<svg viewBox="0 0 32 32" class="aicon" aria-hidden="true"><path d="M16 4 C11 12 7 16.5 7 20.5 C7 25.5 11 28.5 16 28.5 C21 28.5 25 25.5 25 20.5 C25 16.5 21 12 16 4Z"
      fill="#4a90d9" stroke="#1f4f86" stroke-width="1.8"/><path d="M11.5 20 C11.5 22.5 13 24.5 15.5 25" fill="none" stroke="#cfe6ff" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  if (name === 'flame') {
    return html`<svg viewBox="0 0 32 32" class="aicon" aria-hidden="true"><path d="M17 2 C19 9 26 12 26 20 C26 26 21.5 30 16 30 C10.5 30 6 26 6 20 C6 15 9 13 10 8 C12.5 10 13.5 11.5 13.5 14 C16 11 17.5 7 17 2Z"
      fill="#e8602c" stroke="#7a2a12" stroke-width="1.8" stroke-linejoin="round"/><path d="M16.5 15 C17.5 19 21 20 21 24 C21 27 18.8 28.5 16 28.5 C13.2 28.5 11 27 11 24 C11 21 15 19.5 16.5 15Z" fill="#ffc94d"/></svg>`;
  }
  if (name === 'heart') {
    return html`<svg viewBox="0 0 32 32" class="aicon" aria-hidden="true"><path d="M16 27 C4 18 5 8 11 7 C14 6.5 15.5 8.5 16 10 C16.5 8.5 18 6.5 21 7 C27 8 28 18 16 27Z"
      fill="#e0606e" stroke="#4a4458" stroke-width="1.5"/></svg>`;
  }
  return html`<svg viewBox="0 0 32 32" class="aicon" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="#f2c94c" stroke="#b08a2e" stroke-width="2.5"/>
    <circle cx="16" cy="16" r="7.5" fill="none" stroke="#d9ad3c" stroke-width="2"/></svg>`;
}

/**
 * A feather (the quiz's token in openoca, GDD 34 rule 7): filled with `color` when held, a
 * dashed outline when `held` is false.
 */
export function featherSvg(color: string, held: boolean): SafeHtml {
  return html`<svg viewBox="0 0 32 32" class="aicon feather${held ? ' held' : ''}" aria-hidden="true">
    <path d="M25 4 C14 6 7 14 8 25 C17 25 25 17 25 4Z" fill="${held ? color : 'none'}" stroke="${held ? '#4a4458' : color}" stroke-width="${held ? 1.5 : 2}"${held ? '' : ' stroke-dasharray="3 2"'}/>
    <path d="M24 5 L6 27" stroke="${held ? '#4a4458' : color}" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>`;
}

export function tokenSvg(icon: 'car' | 'feather', color: string, held: boolean): SafeHtml {
  if (icon === 'feather') return featherSvg(color, held);
  return html`<svg viewBox="0 0 32 32" class="aicon car${held ? ' held' : ''}" aria-hidden="true">
    <path d="M3 16.5l4-1.6 3.5-6h10l4.8 6.4 3.3 1.4 1 4.2-2 2H4l-2-2z"
      fill="${held ? color : 'none'}" stroke="#382f39" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M9.8 14.8l2.2-4h3.7v4zm7.6-4h2.3l3.3 4h-5.6z" fill="#faf2db"/>
    <path d="M3.3 18.4H6m20.6 0h1.7" fill="none" stroke="#fff4d0" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="8.6" cy="22.6" r="3.15" fill="#382f39"/><circle cx="23.4" cy="22.6" r="3.15" fill="#382f39"/>
    <circle cx="8.6" cy="22.6" r="1.15" fill="#eee7d9"/><circle cx="23.4" cy="22.6" r="1.15" fill="#eee7d9"/>
  </svg>`;
}

const DIE_SPOTS: Record<number, [number, number][]> = {
  1: [[16, 16]], 2: [[10, 10], [22, 22]], 3: [[10, 10], [16, 16], [22, 22]],
  4: [[10, 10], [22, 10], [10, 22], [22, 22]], 5: [[10, 10], [22, 10], [16, 16], [10, 22], [22, 22]],
  6: [[10, 9], [22, 9], [10, 16], [22, 16], [10, 23], [22, 23]],
};

/** A die face with `face` pips (1-6); `edge` colours its border (the roller's colour, GDD 21 rule 4). */
export function dieSvg(face: number, pip: string, edge: string | null = null): SafeHtml {
  const dots = (DIE_SPOTS[face] ?? DIE_SPOTS[1]).map(([x, y]) => html`<circle cx="${x}" cy="${y}" r="2.6" fill="${pip}"/>`);
  return html`<svg viewBox="0 0 32 32" class="dice" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="6" fill="#fffaf0" stroke="${edge ?? '#d7c9ad'}" stroke-width="${edge ? 2.6 : 1.5}"/>${dots}</svg>`;
}

/** Face normals as pitch and yaw. Opposite faces add up to seven. */
const DIE_SIDES = [[0, 0], [0, 90], [90, 0], [-90, 0], [0, -90], [0, 180]] as const;

export function physicalDie(): SafeHtml {
  return html`<div class="die-cube" aria-hidden="true">${DIE_SIDES.map(([x, y], i) =>
    html`<div class="die-side" style="transform:rotateX(${x}deg) rotateY(${y}deg) translateZ(var(--die-half))">${DIE_SPOTS[i + 1].map(
      ([px, py]) => html`<i style="left:${px / 32 * 100}%;top:${py / 32 * 100}%"></i>`,
    )}</div>`,
  )}</div><span class="die-value" aria-hidden="true"></span>`;
}

/** Pitch and yaw ease to the rolled face, leaving a narrow view of two adjacent faces. */
export function dieRotation(face: number, progress: number): string {
  const [x, y] = DIE_SIDES[face - 1] ?? DIE_SIDES[0];
  const t = 1 - (1 - progress) ** 2;
  return `rotateX(-16deg) rotateY(23deg) rotateY(${145 + 575 * t - y}deg) rotateX(${100 + 620 * t - x}deg)`;
}

/** A sun: the light interface (the sun/moon switch, GDD 32 rule 8). */
export function sunSvg(): SafeHtml {
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map(a => html`<rect x="15" y="2" width="2" height="5" rx="1" fill="currentColor" transform="rotate(${a} 16 16)"/>`);
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6.5" fill="currentColor"/>${rays}</svg>`;
}

/** A globe: the language, found also by who cannot read the one on screen (GDD 5, rule 1b). */
export function globeSvg(): SafeHtml {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/></svg>`;
}

/** A crescent moon: the dark interface (the sun/moon switch, GDD 32 rule 8). */
export function moonSvg(): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M20.5 4.5a11.5 11.5 0 1 0 7 19.6A9.5 9.5 0 0 1 20.5 4.5z" fill="currentColor"/></svg>`;
}

/** A pair of eighth notes: the music (the soundtrack banner and the pause menu's music button, GDD 23). */
export function noteSvg(): SafeHtml {
  return html`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 6l14-3v18.5a4 4 0 1 1-2.5-3.7V9.2L14.5 11v13.5a4 4 0 1 1-2.5-3.7z" fill="currentColor"/></svg>`;
}

/** A speaker, crossed out when `off`: the music popover's mute button. */
export function speakerSvg(off: boolean): SafeHtml {
  return off
    ? html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`
    : html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`;
}

/** A pencil in a disc: what it lies on can be changed (the lobby's pawns, GDD 31 rule 6b). */
export function pencilSvg(): SafeHtml {
  return html`<svg class="pencil" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="var(--ink)"/><path d="M6.6 17.4l.9-3.7 7-7a1.6 1.6 0 0 1 2.3 0l.5.5a1.6 1.6 0 0 1 0 2.3l-7 7z" fill="var(--panel)"/></svg>`;
}

/** "Back" at the top left of a screen: an arrow and its word (on a phone the arrow alone). */
const backButton = (label: string): SafeHtml => html`<button class="entry back backbtn" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5 8 12l6.5 7"/></svg><span>${label}</span></button>`;

/** The bar at the top of a framed menu (GDD 22 rule 5h): "Back" at the left, then the screen's title. */
export const topBar = (back: string, title: string): SafeHtml => html`<header class="topbar pinned">${backButton(back)}<h1>${title}</h1></header>`;
