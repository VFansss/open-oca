// What a match is, explained: its playlist, its Mode and its Ruleset, each with the pack's
// description. The guest's room shows it live (GDD 6 rule 4c), the online start countdown
// beside its number (rule 5b), and the "i" during the match (GDD 22 rule 8c).

import type { Translator } from '../game/i18n';
import { html, type SafeHtml } from './safe-html';

/** A Mode or a Ruleset: its name and its description (empty when the pack gives none). */
export interface Explained {
  readonly name: string;
  readonly text: string;
}

/** The match's choice, in the player's language. */
export interface SetupInfo {
  /** The playlist's name, or null for a single match. */
  readonly playlist: string | null;
  readonly mode: Explained;
  readonly ruleset: Explained;
}

/** The playlist (if any), the Mode and the Ruleset, each under its label with its description. */
export function setupExplain(info: SetupInfo, t: Translator['t']): SafeHtml {
  const part = (label: string, x: Explained, cls: string): SafeHtml =>
    html`<div class="part ${cls}"><small>${label}</small><b>${x.name}</b>${x.text ? html`<p>${x.text}</p>` : ''}</div>`;
  return html`<div class="explain">
    ${info.playlist ? html`<div class="part playlist"><small>${t('pick_playlist')}</small><b>${info.playlist}</b></div>` : ''}
    ${part(t('lobby_mode'), info.mode, 'mode')}
    ${part(t('lobby_ruleset'), info.ruleset, 'ruleset')}
  </div>`;
}

/** The styles of the explanation and of the start countdown. */
export const SETUP_CSS = `
.explain { display: flex; flex-direction: column; gap: 10px; text-align: left; }
.explain .part { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 8px 12px; }
.explain small { display: block; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.explain b { display: block; font-size: 18px; color: var(--ink); }
.explain p { margin: 4px 0 0; font-size: 14px; line-height: 1.4; color: var(--ink2); }
.countdown .panel { width: min(720px, calc(100vw - 32px)); }
.countdown .cols { display: grid; grid-template-columns: minmax(140px, 1fr) 2fr; gap: 18px; align-items: center; }
.countdown .count { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.countdown .num { font: 800 96px/1 var(--font); color: var(--ink); font-variant-numeric: tabular-nums; }
.countdown .count small { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.countdown .bar { width: 100%; height: 10px; border-radius: 999px; background: var(--field); border: 1px solid var(--line2); overflow: hidden; }
.countdown .bar span { display: block; height: 100%; width: 0; background: var(--accent-edge); }
.countdown .hint { margin: 14px 0 0; font-size: 14px; color: var(--ink2); }
.countdown .hint kbd { font: 700 13px ui-monospace, monospace; border: 1px solid var(--line2); border-radius: 6px; padding: 0 6px; background: var(--field); }
@media (max-width: 560px) {
  .countdown .cols { grid-template-columns: 1fr; gap: 12px; }
  .countdown .num { font-size: 72px; }
}
.join .explain { margin: 0 0 8px; }
.join .waithost { color: var(--ink); font-weight: 700; }
.matchinfo .panel { width: min(600px, calc(100vw - 32px)); }
.matchinfo .explain { margin-bottom: 12px; }
.matchinfo .elapsed { font-variant-numeric: tabular-nums; }
`;
