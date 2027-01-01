// The drawings of a hand of cards (design/gdd/card-mode.md, GDD 36 rules 9–10): a picture per card
// art, the back every resting card shows, and the two signs of what a card does: the blow and the
// steps. Drawn in code, on the card's cream, the same in the light and the dark interface.

import type { CardArt } from '../game/pack';
import { html, type SafeHtml } from './safe-html';

const INK = '#3a2c25', FEATHER = '#fffdf7', SHADE = '#d9cdb8', BEAK = '#e88a2a', BEAK_DARK = '#b9631a', DUST = '#cdb893';

/** The picture of a card; a card without an art has a plain egg. */
export function cardArtSvg(art: CardArt | null): SafeHtml {
  switch (art) {
    case 'pending_order': return frame(html`
      <path d="M18 12h48l13 13v49H18z" fill="#ffe5ab" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M66 12v13h13M29 32h24m-24 10h19m-19 10h14" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="70" cy="59" r="20" fill="#d0e5ec" stroke="${INK}" stroke-width="2.6"/>
      <path d="M70 46v13l8 5" fill="none" stroke="${INK}" stroke-width="3.3" stroke-linecap="round"/>`);
    case 'false_lead': return frame(html`
      <path d="M12 61V23l38-10 38 10v38z" fill="#e0e9ce" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="m12 26 38 25 38-25M13 60l24-18m50 18L63 42" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
      <circle cx="71" cy="58" r="18" fill="#f3b39e" stroke="${INK}" stroke-width="2.6"/>
      <path d="m64 51 14 14m0-14L64 65" stroke="#87392e" stroke-width="4" stroke-linecap="round"/>`);
    case 'loss_project': return frame(html`
      <path d="M12 71V14h76v57z" fill="#ffead0" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M24 24v35h53M24 35h53m-53 12h53" fill="none" stroke="#bca495" stroke-width="2" stroke-linecap="round"/>
      <path d="m28 30 19 10 12-5 18 21m-13-2 13 3-1-12" fill="none" stroke="#aa3b33" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`);
    case 'feet': return frame(html`
      <path d="M4 74 H96" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M14 74 l6 6 M34 75 l-4 7 M66 75 l5 7 M87 74 l-6 6 M50 75 v6" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M22 22 C24 4 76 4 78 22 C80 36 66 42 50 42 C34 42 20 36 22 22Z" fill="${FEATHER}" stroke="${INK}" stroke-width="2.5"/>
      <path d="M32 27 q6 6 12 0 M56 27 q6 6 12 0 M44 34 q6 5 12 0" fill="none" stroke="${SHADE}" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M37 41 V60 M63 41 V60" stroke="${INK}" stroke-width="10"/><path d="M37 41 V61 M63 41 V61" stroke="${BEAK}" stroke-width="5.5"/>
      <path d="M37 57 L18 72 L28 71 L35 74 L42 71 L49 73Z M63 57 L51 73 L58 71 L65 74 L72 71 L82 72Z" fill="${BEAK}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M37 60 L35 72 M63 60 L65 72" stroke="${BEAK_DARK}" stroke-width="1.8"/>`);
    case 'beak': return frame(html`
      <path d="M0 78 C4 48 14 44 24 30 C32 14 54 12 60 26 C65 38 54 44 46 48 C36 54 34 66 34 78Z" fill="${FEATHER}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M10 70 C14 54 22 50 30 42" fill="none" stroke="${SHADE}" stroke-width="3" stroke-linecap="round"/>
      <path d="M59 24 L83 33 L60 36Z" fill="${BEAK}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M58 37 L79 46 L52 44Z" fill="${BEAK_DARK}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="46" cy="27" r="3.6" fill="${INK}"/><path d="M38 18 L52 23" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M90 18 L86 27 M98 30 L89 34 M97 50 L88 45 M86 60 L82 51" stroke="#c0392b" stroke-width="3.4" stroke-linecap="round"/>`);
    case 'charge': return frame(html`
      <path d="M2 24 H20 M0 38 H13 M3 53 H18" stroke="#c0392b" stroke-width="3.4" stroke-linecap="round"/>
      <ellipse cx="17" cy="73" rx="10" ry="5" fill="${DUST}"/><ellipse cx="33" cy="77" rx="7" ry="4" fill="${DUST}"/>
      <path d="M42 58 L30 74 M56 60 L64 75" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M42 58 L30 74 M56 60 L64 75" stroke="${BEAK}" stroke-width="4" stroke-linecap="round"/>
      <path d="M20 44 C28 26 52 30 62 34 C70 36 74 28 80 27 C89 26 91 37 83 41 C74 46 72 58 56 62 C40 65 26 58 20 44Z" fill="${FEATHER}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M56 40 C44 22 30 14 16 12 C22 18 22 22 20 25 C26 26 27 30 26 33 C32 34 34 38 34 42 C42 48 52 48 56 40Z" fill="${FEATHER}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M86 30 L99 36 L85 39Z" fill="${BEAK}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="81" cy="32" r="2.6" fill="${INK}"/><path d="M75 26 L85 29" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`);
    default: return frame(html`<path d="M50 10 C66 10 76 36 76 52 C76 68 64 76 50 76 C36 76 24 68 24 52 C24 36 34 10 50 10Z" fill="${FEATHER}" stroke="${INK}" stroke-width="2.6"/>`);
  }
}

function frame(body: SafeHtml): SafeHtml {
  return html`<svg viewBox="0 0 100 84" class="art" aria-hidden="true">${body}</svg>`;
}

/** A card's back: a web print on the player's dark colour, repeated. */
export function cardBackSvg(): SafeHtml {
  const prints = [[28, 34, -18], [66, 58, 14], [30, 88, 10], [70, 112, -14]].map(([x, y, a]) =>
    html`<path d="M0 10 L-13 -8 L-5 -6 L0 -13 L5 -6 L13 -8Z" transform="translate(${x} ${y}) rotate(${a})" fill="rgba(255,255,255,.34)"/>`);
  return html`<svg viewBox="0 0 100 142" class="back" preserveAspectRatio="none" aria-hidden="true"><rect x="7" y="7" width="86" height="128" rx="8" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.5"/>${prints}</svg>`;
}

/** The sign of the damage: a burst. */
export function blowSvg(): SafeHtml {
  return html`<svg viewBox="0 0 32 32" class="sign" aria-hidden="true"><path d="M16 1.5 L19.6 10 L28.5 6 L24.2 14.6 L31 19 L22.6 20.6 L23.5 30 L16 24 L8.5 30 L9.4 20.6 L1 19 L7.8 14.6 L3.5 6 L12.4 10Z"
    fill="#d8432f" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
}

/** The sign of the steps: a goose's print. */
export function stepsSvg(art?: CardArt | null): SafeHtml {
  if (art === 'pending_order' || art === 'false_lead' || art === 'loss_project') {
    return html`<svg viewBox="0 0 32 32" class="sign" aria-hidden="true"><path d="M3 12h14V5l12 11-12 11v-7H3z"
      fill="#d89a4e" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  return html`<svg viewBox="0 0 32 32" class="sign" aria-hidden="true"><path d="M16 29 L3 8 L10.5 11 L16 2 L21.5 11 L29 8Z" fill="${BEAK}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M16 27 V8 M15 26 L8 13 M17 26 L24 13" stroke="${BEAK_DARK}" stroke-width="1.6"/></svg>`;
}
