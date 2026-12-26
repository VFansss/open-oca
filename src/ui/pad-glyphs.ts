// The gamepad's symbols on the screen (design/gdd/accessibility.md, GDD 24 rule 7e). Every hint is
// written twice, the key's and the pad's; `data-pad` on the interface's root says which one shows
// and whose symbols, so nothing is drawn again when the player picks up the pad or puts it down.

import { html, type SafeHtml } from './safe-html';

/** The pad's buttons as the hints name them: by what they do, or by their place. */
export type PadButton = 'confirm' | 'back' | 'left' | 'top' | 'lb' | 'rb' | 'lt' | 'rt' | 'view' | 'start' | 'rs' | 'stick' | 'dpad';

/** The buttons of the first four options of a card, in order (rule 7b). */
const OPTION_BUTTONS: readonly PadButton[] = ['left', 'top', 'lb', 'rb'];

/** A button's symbol; its shape and letter are in the styles. */
export const padGlyph = (b: PadButton): SafeHtml => html`<i class="pad" data-b="${b}" aria-hidden="true"></i>`;

/** The hint on a button: its key, or the pad's button that does the same. */
export const keyHint = (key: string, b: PadButton): SafeHtml => html`<kbd>${key}</kbd>${padGlyph(b)}`;

/** The hint on option `k` (from 0): its number, or its button on the pad, which has four. */
export const optionHint = (k: number): SafeHtml => html`<kbd>${k + 1}</kbd>${OPTION_BUTTONS[k] ? padGlyph(OPTION_BUTTONS[k]) : ''}`;

/** A sentence with symbols in it, written `[confirm]` in the strings. */
export const padText = (text: string): SafeHtml =>
  html`${text.split(/\[([a-z]+)\]/).map((x, i) => (i % 2 ? padGlyph(x as PadButton) : html`${x}`))}`;

/** A sentence that names keys, and the same for who plays with a pad. */
export const keyText = (keys: string, pad: string): SafeHtml => html`<span class="bykeys">${keys}</span><span class="bypad">${padText(pad)}</span>`;

/** A picture for a symbol no font is sure to have, drawn in the text's colour. */
const mask = (svg: string): string => {
  const url = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'>${svg}</svg>`)}") center/contain no-repeat`;
  return `content: ''; width: 1.15em; height: 1.15em; background: currentColor; -webkit-mask: ${url}; mask: ${url};`;
};
const DPAD = mask("<path d='M6 1h4v5h5v4h-5v5H6v-5H1V6h5z'/>");
const VIEW = mask("<path fill='none' stroke='#000' stroke-width='1.8' d='M2 2h8v7H2zM6.5 11.5V14H14V6.5h-2'/>");
const MENU = mask("<path stroke='#000' stroke-width='2' d='M2 4h12M2 8h12M2 12h12'/>");
const STICK = mask("<circle cx='8' cy='8' r='3.4'/><path d='M8 0l2.6 3H5.4zM8 16l2.6-3H5.4zM0 8l3-2.6v5.2zM16 8l-3-2.6v5.2z'/>");
const CROSS = mask("<path stroke='#000' stroke-width='2.4' d='M3 3l10 10M13 3L3 13'/>");
const CIRCLE = mask("<circle cx='8' cy='8' r='5.6' fill='none' stroke='#000' stroke-width='2.3'/>");
const SQUARE = mask("<path fill='none' stroke='#000' stroke-width='2.2' d='M3 3h10v10H3z'/>");
const TRIANGLE = mask("<path fill='none' stroke='#000' stroke-width='2.2' d='M8 2.6L14 13H2z'/>");

/** One maker's letters and pictures: the text of `::before`, or its picture. */
const set = (style: string, marks: Readonly<Partial<Record<PadButton, string>>>): string => Object.entries(marks)
  .map(([b, m]) => `.hud[data-pad="${style}"] .pad[data-b="${b}"]::before { ${m.startsWith('content') ? m : `content: '${m}';`} }`).join('\n');

/** The styles of the symbols. A dark disc with the letter in its colour reads on any panel, light or dark. */
export const PAD_CSS = `
.pad { display: none; }
.hud[data-pad] .pad { display: inline-flex; align-items: center; justify-content: center; flex: none; box-sizing: border-box; min-width: 22px; height: 22px; padding: 0 5px; margin: 0; vertical-align: middle;
  border-radius: 999px; background: #26222e; color: #fff; box-shadow: 0 0 0 1.5px rgba(255,255,255,.7); font: 800 13px/1 system-ui, sans-serif; font-style: normal; font-variant: normal; letter-spacing: 0; text-shadow: none; text-transform: none; }
.hud[data-pad] .pad:is([data-b="lb"], [data-b="rb"], [data-b="lt"], [data-b="rt"]) { border-radius: 7px; font-size: 12px; }
.hud[data-pad] kbd { display: none !important; }
.bypad, .hud[data-pad] .bykeys { display: none; }
.hud[data-pad] .bypad { display: inline; }
.hud .help .bypad { line-height: 26px; }
.pad::before { content: ''; }
.hud .pad[data-b="dpad"]::before { ${DPAD} }
.hud .pad[data-b="stick"]::before { ${STICK} }
.hud .pad[data-b="start"]::before { ${MENU} }
${set('xbox', { confirm: 'A', back: 'B', left: 'X', top: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: VIEW, rs: 'RS' })}
${set('playstation', { confirm: CROSS, back: CIRCLE, left: SQUARE, top: TRIANGLE, lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', view: 'CREATE', start: 'OPTIONS', rs: 'R3' })}
${set('nintendo', { confirm: 'A', back: 'B', left: 'Y', top: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', view: '−', start: '+', rs: 'RS' })}
.hud[data-pad="playstation"] .pad:is([data-b="view"], [data-b="start"]) { font-size: 9px; }
.hud[data-pad="playstation"] .pad[data-b="start"]::before { width: auto; height: auto; background: none; -webkit-mask: none; mask: none; }
.hud[data-pad="nintendo"] .pad[data-b="start"]::before { width: auto; height: auto; background: none; -webkit-mask: none; mask: none; }
.hud[data-pad="xbox"] .pad[data-b="confirm"] { color: #9be87c; }
.hud[data-pad="xbox"] .pad[data-b="back"] { color: #ff9a92; }
.hud[data-pad="xbox"] .pad[data-b="left"] { color: #93c8ff; }
.hud[data-pad="xbox"] .pad[data-b="top"] { color: #ffdc5c; }
.hud[data-pad="playstation"] .pad[data-b="confirm"] { color: #a9c1ff; }
.hud[data-pad="playstation"] .pad[data-b="back"] { color: #ffa3a3; }
.hud[data-pad="playstation"] .pad[data-b="left"] { color: #f3b3e2; }
.hud[data-pad="playstation"] .pad[data-b="top"] { color: #8fe5cb; }
/* The focus is where the pad's button acts: always seen, also when the browser would not show it. */
.hud[data-pad] :focus { outline: 3px solid var(--accent-edge); outline-offset: 3px; }
.hud[data-pad][data-ui="dark"] :focus { outline-color: var(--ink); }
.hud[data-pad] .hand .pcard:focus { transform: translateY(-9px) rotate(calc(var(--i) * 4deg)); z-index: 1; }
.pcard .pad { position: absolute; left: 4px; top: 4px; z-index: 1; }
.infobtn { position: relative; }
.infobtn .pad { position: absolute; left: 50%; bottom: -13px; transform: translateX(-50%) scale(.8); }
@media (max-width: 700px) { .hud[data-pad] .pausebtn .pad, .hud[data-pad] .side .turbo .pad { display: none; } }
`;
