// What a match is, explained: its playlist, its Mode and its Ruleset, each with the pack's
// description. The guest's room shows it live (GDD 6 rule 4c), the start countdown beside its
// number with the rules first (GDD 22 rule 5g), and the "i" during the match (GDD 22 rule 8c).

import type { Translator } from '../game/i18n';
import { html, type SafeHtml } from './safe-html';

/** A Mode or a Ruleset: its name and its description (empty when the pack gives none). */
export interface Explained {
  readonly name: string;
  readonly text: string;
}

/** One paragraph of "How to play" (GDD 14 rule 20b), in the player's language. */
export interface HowToPlayItem {
  readonly title: string;
  readonly text: string;
}

/** A Mode's "How to play": its name and its paragraphs (GDD 31 rule 1c, GDD 22 rule 8c). */
export interface HowToPlayView {
  readonly name: string;
  readonly items: readonly HowToPlayItem[];
}

/** The match's choice, in the player's language. */
export interface SetupInfo {
  /** The playlist's name, or null for a single match. */
  readonly playlist: string | null;
  readonly mode: Explained;
  readonly ruleset: Explained;
  /** The Mode's "How to play"; empty when the pack gives none. */
  readonly how: readonly HowToPlayItem[];
}

/** The paragraphs of a "How to play", each under its title. */
export function howToPlayList(items: readonly HowToPlayItem[]): SafeHtml {
  return html`<div class="howto">${items.map(i => html`<section><h3>${i.title}</h3><p>${i.text}</p></section>`)}</div>`;
}

/** A Mode or a Ruleset under its label, with its description. */
const part = (label: string, x: Explained, cls: string): SafeHtml =>
  html`<div class="part ${cls}"><small>${label}</small><b>${x.name}</b>${x.text ? html`<p>${x.text}</p>` : ''}</div>`;

/** What to read before a match: how to play its Mode, then its Ruleset; without a "How to play", the Mode's description. */
export function startRules(info: SetupInfo, t: Translator['t']): SafeHtml {
  if (!info.how.length) return setupExplain(info, t);
  return html`<h2>${t('howto_title', { mode: info.mode.name })}</h2>${howToPlayList(info.how)}
    <div class="explain">${info.playlist ? html`<div class="part playlist"><small>${t('pick_playlist')}</small><b>${info.playlist}</b></div>` : ''}${part(t('lobby_ruleset'), info.ruleset, 'ruleset')}</div>`;
}

/**
 * The playlist (if any), the Mode and the Ruleset, each under its label with its description;
 * with `how`, the Mode's "How to play" under them, folded until opened (GDD 6 rule 4c).
 */
export function setupExplain(info: SetupInfo, t: Translator['t'], how = false): SafeHtml {
  return html`<div class="explain">
    ${info.playlist ? html`<div class="part playlist"><small>${t('pick_playlist')}</small><b>${info.playlist}</b></div>` : ''}
    ${part(t('lobby_mode'), info.mode, 'mode')}
    ${part(t('lobby_ruleset'), info.ruleset, 'ruleset')}
    ${how && info.how.length ? html`<details class="part howtofold"><summary>${t('howto_open')}</summary>${howToPlayList(info.how)}</details>` : ''}
  </div>`;
}

/** The styles of the explanation and of the start countdown. */
export const SETUP_CSS = `
.explain { display: flex; flex-direction: column; gap: 10px; text-align: left; }
.explain .part { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 8px 12px; }
.explain small { display: block; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.explain b { display: block; font-size: 18px; color: var(--ink); }
.explain p { margin: 4px 0 0; font-size: 14px; line-height: 1.4; color: var(--ink2); }
/* The flex row drops the browser's own triangle: a chevron says it opens, and turns when it is open (GDD 22 rule 8c). */
.explain .howtofold summary { cursor: pointer; font-weight: 700; color: var(--ink); min-height: 32px; display: flex; align-items: center; justify-content: space-between; gap: 12px; list-style: none; }
.explain .howtofold summary::-webkit-details-marker { display: none; }
.explain .howtofold summary::after { content: ''; flex: none; width: 9px; height: 9px; margin: -5px 5px 0 0; border: solid var(--ink2); border-width: 0 3px 3px 0; transform: rotate(45deg); transition: transform .2s; }
.explain .howtofold[open] summary::after { transform: rotate(225deg); margin-top: 6px; }
.howto { display: flex; flex-direction: column; gap: 10px; text-align: left; }
.howto section { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 8px 12px; }
.explain .howto section { border: none; padding: 4px 0 0; background: none; }
.howto h3 { margin: 0; font-size: 16px; color: var(--ink); }
.howto p { margin: 4px 0 0; font-size: 14px; line-height: 1.45; color: var(--ink2); }
.howtopanel { max-height: calc(100dvh - 32px); overflow-y: auto; }
.countdown { overflow: hidden; }
.countdown .panel { width: min(860px, calc(var(--vw) - 32px)); max-height: calc(100dvh / var(--text-scale, 1) - 24px); box-sizing: border-box; display: grid; grid-template: minmax(0, 1fr) auto / minmax(150px, 1fr) 3fr; gap: 14px 28px; }
.countdown .count { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; }
.countdown .num { font: 800 120px/1 var(--font); color: var(--ink); font-variant-numeric: tabular-nums; }
.countdown .count small { font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.countdown .bar { width: 100%; height: 10px; border-radius: 999px; background: var(--field); border: 1px solid var(--line2); overflow: hidden; }
.countdown .bar span { display: block; height: 100%; width: 0; background: var(--accent-edge); }
.countdown .rules { padding-bottom: 14px; -webkit-mask-image: linear-gradient(#000 calc(100% - 18px), transparent); mask-image: linear-gradient(#000 calc(100% - 18px), transparent); min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; text-align: left; outline: none; }
.countdown .rules > * { flex: none; }
.countdown .rules h2 { margin: 0; }
/* The one thing to take away from this screen, whatever was read of the rules. */
.countdown .hint { grid-column: 1 / -1; margin: 0; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 10px 16px; border: 2px solid var(--accent-edge); border-radius: 14px; background: var(--hover); font-size: 17px; font-weight: 700; line-height: 1.35; text-align: left; color: var(--ink); }
.countdown .hint i { flex: none; width: 34px; height: 34px; box-sizing: border-box; border: 3px solid currentColor; border-radius: 50%; font: 800 20px/28px Georgia, serif; text-align: center; }
.countdown .hint kbd { font: 700 13px ui-monospace, monospace; border: 1px solid var(--line2); border-radius: 6px; padding: 0 6px; background: var(--field); }
/* A phone upright: the count is one line at the top, the rules take the rest. */
@media (max-width: 700px) {
  .countdown .panel { grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); gap: 12px; padding: 14px 16px; }
  .countdown .count { flex-direction: row; gap: 10px; }
  .countdown .count small { font-size: 12px; white-space: nowrap; }
  .countdown .bar { order: 1; flex: 1; width: auto; min-width: 0; }
  .countdown .num { order: 2; font-size: 34px; min-width: 1ch; }
  .countdown .rules h2 { font-size: 20px; }
  .countdown .hint { font-size: 14px; padding: 8px 12px; gap: 10px; }
}
/* A short wide screen (a handheld, a phone on its side): the rules have the height. */
@media (min-width: 701px) and (max-height: 480px) {
  .countdown .panel { padding: 12px 18px; gap: 8px 20px; }
  .countdown .num { font-size: 84px; }
  .countdown .rules h2 { font-size: 20px; }
  .countdown .hint { font-size: 14px; padding: 8px 12px; gap: 10px; }
}
.join .explain { margin: 0 0 8px; }
.join .waithost { color: var(--ink); font-weight: 700; }
.matchinfo .panel { width: min(600px, calc(var(--vw) - 32px)); }
.matchinfo .explain { margin-bottom: 12px; }
.matchinfo .elapsed { font-variant-numeric: tabular-nums; }
`;
