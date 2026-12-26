// An attribute drawn instead of written (design/gdd/attributes.md, `show`): notches filled up to
// the value (rage, a flood's water) or a bar toward the max (a life). Used in the players' rows.

import { html, type SafeHtml } from './safe-html';

/** How a gauge is drawn, and the value that fills it. */
export interface GaugeLook { readonly as: 'steps' | 'bar'; readonly max: number }

/** The gauge of `value`, read aloud as `label`. Full, it wears the `full` class. */
export function attributeGauge(value: number, look: GaugeLook, label: string): SafeHtml {
  const v = Math.max(0, Math.min(look.max, value));
  const full = look.max > 0 && v >= look.max ? ' full' : '';
  return look.as === 'steps'
    ? html`<span class="notches${full}" role="img" aria-label="${label}">${Array.from({ length: look.max }, (_, k) => html`<i class="${k < v ? 'on' : ''}"></i>`)}</span>`
    : html`<span class="minibar${full}" role="img" aria-label="${label}"><i style="width:${look.max > 0 ? Math.round(v / look.max * 100) : 0}%"></i></span>`;
}

/** The styles of the gauges. */
export const GAUGE_CSS = `
.notches { display: inline-flex; gap: 2px; }
.notches i { box-sizing: border-box; width: 7px; height: 15px; border-radius: 2px; border: 1.5px solid var(--ink2); background: transparent; }
.notches i.on { background: #e8602c; border-color: #7a2a12; }
.notches.full i.on { background: #ffc94d; border-color: #b3260f; box-shadow: 0 0 5px 1px rgba(255,120,30,.8); }
.minibar { display: inline-block; width: 52px; height: 10px; border-radius: 999px; border: 1.5px solid var(--ink2); overflow: hidden; background: var(--chip); }
.minibar i { display: block; height: 100%; background: #d8432f; }
`;
