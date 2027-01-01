// The cards on screen (design/gdd/card-mode.md, GDD 36 rules 9–11): the fan that opens from the
// bottom for the player who must choose, the card played on the table beside its die and what it
// did, and the enemy's life over the first player's distance from the end. Display only: a pick
// goes out through `onPick`, as an option button's does.

import type { Translator } from '../game/i18n';
import type { CardArt } from '../game/pack';
import { blowSvg, cardArtSvg, cardBackSvg, stepsSvg } from './card-art';
import { attributeSvg, flagSvg, groupSvg } from './icons';
import { optionHint, padText } from './pad-glyphs';
import { html, setHtml, type SafeHtml } from './safe-html';

/** One card of the fan, in words. */
export interface FanCard {
  readonly option: number;
  readonly name: string;
  readonly art: CardArt | null;
  /** The span this turn's die can give: "2–12". */
  readonly damage: string;
  readonly steps: string;
  /** Face down: it cannot be played this turn. */
  readonly resting: boolean;
  /** The rolls that end the match, as the card says them ("4–6: you win"). */
  readonly wins: string | null;
  readonly loses: string | null;
}

/** The fan of the player who must choose. */
export interface FanView {
  readonly cards: readonly FanCard[];
  /** The player's colours: the backs and the edge of the raised card. */
  readonly color: string;
  readonly dark: string;
  /** How many times harder the blow hits: above 1 the cards burn. */
  readonly fury: number;
}

/** The enemy and the danger, over the table (GDD 36 rule 11). */
export interface EnemyView {
  readonly portrait?: string;
  readonly name: string;
  readonly icon: string;
  readonly color: string;
  readonly value: number;
  readonly max: number;
  /** It misses its next move (GDD 35 rule 6b). */
  readonly held: boolean;
  /** The player nearest the end: their name (null while all are at the start), tile and the last tile. */
  readonly lead: { readonly name: string | null; readonly at: number; readonly of: number; readonly danger: boolean };
}

const el = (cls: string, parent: HTMLElement): HTMLElement => {
  const e = document.createElement('div');
  e.className = cls;
  parent.appendChild(e);
  return e;
};

/** How long after a key played a focused card its click still counts as the same press, in ms. */
const SAME_PRESS_MS = 400;

/** The fan, the played card and the enemy's bars. */
export class HandView {
  private readonly fan: HTMLElement;
  private readonly table: HTMLElement;
  private readonly enemy: HTMLElement;
  private view: FanView | null = null;
  private playedArt: CardArt | null = null;
  /** The option of the card raised, waiting for the second tap. */
  private raised: number | null = null;
  /** When a key last tapped the focused card, and when a key last clicked one: the same press never counts twice. */
  private keyAt = -Infinity;
  private clickAt = -Infinity;
  private enemyKey = '';

  constructor(root: HTMLElement, private readonly tr: Translator, private readonly onPick: (option: number) => void) {
    this.enemy = el('enemy hidden', root);
    this.enemy.setAttribute('role', 'group');
    this.table = el('played hidden', root);
    this.table.setAttribute('role', 'status');
    this.fan = el('hand hidden', root);
    this.fan.setAttribute('role', 'group');
    this.relabel();
  }

  /** The fan's name in the current language; what it holds is drawn again by its owner (GDD 5, rule 1). */
  relabel(): void { this.fan.setAttribute('aria-label', this.tr.t('hand_title')); }

  /** True while a card lies on the table, face down or played. */
  get tableShown(): boolean { return !this.table.classList.contains('hidden'); }

  /** True while the fan is open. */
  get open(): boolean { return this.view !== null; }

  /** The option raised, or null: for the checks. */
  get up(): number | null { return this.raised; }

  /** Opens the fan. */
  show(view: FanView): void {
    this.view = view;
    this.raised = null;
    const t = this.tr.t.bind(this.tr);
    const mid = (view.cards.length - 1) / 2;
    this.fan.style.setProperty('--c', view.color);
    this.fan.style.setProperty('--d', view.dark);
    this.fan.classList.toggle('fury', view.fury > 1);
    setHtml(this.fan, html`<p class="say"></p><div class="fan">${view.cards.map((c, i) => html`<button class="pcard${c.resting ? ' rests' : ''}" data-k="${c.option}" aria-pressed="false"
      aria-label="${c.resting ? t('card_label_rests', { name: c.name }) : [t('card_label', { name: c.name, damage: c.damage, steps: c.steps }), c.wins, c.loses].filter(Boolean).join(' ')}"
      style="--i:${i - mid};--n:${i}"${c.resting ? html` disabled` : ''}>${c.resting ? this.back(c.name, t('card_rests')) : this.face(c, view.fury)}</button>`)}</div>`);
    this.fan.querySelectorAll<HTMLButtonElement>('.pcard:not([disabled])').forEach(b => b.addEventListener('click', e => {
      if (e.detail === 0) {
        if (performance.now() - this.keyAt < SAME_PRESS_MS) return;
        this.clickAt = performance.now();
      }
      this.tap(Number(b.dataset.k));
    }));
    this.say();
    this.fan.classList.remove('hidden');
  }

  /** Closes the fan. */
  hide(): void {
    this.view = null;
    this.raised = null;
    this.fan.classList.add('hidden');
  }

  /**
   * One tap on a card (GDD 36 rule 9): the first raises it, the second plays it; another card
   * raises that one instead. A resting card does nothing.
   */
  tap(option: number): void {
    const card = this.view?.cards.find(c => c.option === option);
    if (!card || card.resting) return;
    if (this.raised === option) { this.onPick(option); return; }
    this.raised = option;
    this.fan.querySelectorAll<HTMLElement>('.pcard').forEach(b => {
      const up = Number(b.dataset.k) === option;
      b.classList.toggle('up', up);
      b.setAttribute('aria-pressed', String(up));
    });
    this.say();
  }

  /**
   * Enter, Space or A: plays the raised card, or raises the first one that can be played; with a
   * card under the keyboard's focus, it is that card's tap.
   */
  confirm(): void {
    if (!this.view || performance.now() - this.clickAt < SAME_PRESS_MS) return;
    const on = document.activeElement instanceof HTMLElement && this.fan.contains(document.activeElement) ? Number(document.activeElement.dataset.k) : null;
    if (on !== null) this.keyAt = performance.now();
    const first = this.view.cards.find(c => !c.resting)?.option;
    const target = on ?? this.raised ?? first;
    if (target !== undefined) this.tap(target);
  }

  /** Lowers the raised card (Escape): true when there was one. */
  lower(): boolean {
    if (this.raised === null) return false;
    this.raised = null;
    this.fan.querySelectorAll<HTMLElement>('.pcard').forEach(b => { b.classList.remove('up'); b.setAttribute('aria-pressed', 'false'); });
    this.say();
    return true;
  }

  /**
   * The card on the table: face down while its player still chooses (`card` null), then the one
   * played, in the player's colours.
   */
  play(who: { readonly name: string; readonly color: string; readonly dark: string }, card: { readonly name: string; readonly art: CardArt | null } | null): void {
    const t = this.tr.t.bind(this.tr);
    this.playedArt = card?.art ?? null;
    this.table.style.setProperty('--c', who.color);
    this.table.style.setProperty('--d', who.dark);
    this.table.classList.toggle('down', card === null);
    setHtml(this.table, html`<div class="pcard">${card ? html`<b class="nm">${card.name}</b>${cardArtSvg(card.art)}` : cardBackSvg()}</div>
      <span class="by">${card ? who.name : t('card_picking', { name: who.name })}</span><div class="did"></div>`);
    this.table.classList.remove('hidden');
  }

  /** What the played card's roll did: the damage and the steps, and the fury spent on it. */
  strike(damage: number, steps: number, fury: number): void {
    const did = this.table.querySelector('.did');
    if (!did) return;
    const t = this.tr.t.bind(this.tr);
    setHtml(did as HTMLElement, html`${fury > 1 ? html`<span class="fire">${attributeSvg('flame')}${t('strike_fury', { times: fury })}</span>` : ''}
      <span class="dmg">${blowSvg()}${t(damage === 1 ? 'strike_damage_one' : 'strike_damage', { n: damage })}</span><span class="stp">${stepsSvg(this.playedArt)}${steps === 0 ? t('strike_steps_none') : t(steps === 1 ? 'strike_steps_one' : 'strike_steps', { n: steps })}</span>`);
    did.classList.add('in');
  }

  /** Clears the card on the table. */
  clear(): void { this.table.classList.add('hidden'); }

  /** The enemy's life and the first player's way to the end; null hides them. */
  setEnemy(view: EnemyView | null): void {
    this.enemy.classList.toggle('hidden', view === null);
    if (!view) { this.enemyKey = ''; return; }
    const t = this.tr.t.bind(this.tr);
    // The bars are made once and then only move, so that their width glides.
    const made = `${view.name}|${view.icon}|${view.portrait ?? ''}|${view.color}|${view.max}|${view.lead.of}`;
    if (this.enemyKey !== made) {
      this.enemyKey = made;
      this.enemy.style.setProperty('--e', view.color);
      setHtml(this.enemy, html`<div class="life" role="meter" aria-valuemin="0"><span class="ic">${groupSvg(view.icon, view.color, view.portrait)}</span><b>${view.name}</b><span class="gauge"><i class="lost"></i><i class="fill"></i></span><span class="n"></span></div>
        <div class="lead" role="meter" aria-valuemin="0"><span class="ic">${flagSvg('#c0392b')}</span><b></b><span class="gauge"><i class="fill"></i></span><span class="n"></span></div><p class="held hidden" role="status"></p>`);
    }
    const held = this.enemy.querySelector<HTMLElement>('.held')!;
    if (held.classList.toggle('hidden', !view.held) === false) held.textContent = t('enemy_held');
    const value = Math.max(0, Math.min(view.max, view.value));
    this.row('.life', value, view.max, t('enemy_life', { name: view.name, value, max: view.max }));
    const lead = this.enemy.querySelector<HTMLElement>('.lead')!;
    lead.querySelector('b')!.textContent = view.lead.name === null ? t('enemy_lead_none') : t('enemy_lead', { name: view.lead.name });
    lead.classList.toggle('danger', view.lead.danger);
    this.row('.lead', view.lead.at, view.lead.of, t('enemy_lead_label', { value: view.lead.at, max: view.lead.of }));
  }

  /** The enemy reels: its bar shakes once. */
  hit(): void {
    const life = this.enemy.querySelector<HTMLElement>('.life');
    if (!life) return;
    life.classList.remove('hit');
    void life.offsetWidth; // the same animation again needs a fresh start
    life.classList.add('hit');
  }

  private row(sel: string, value: number, max: number, label: string): void {
    const row = this.enemy.querySelector<HTMLElement>(sel)!;
    row.querySelectorAll<HTMLElement>('.gauge i').forEach(i => { i.style.width = `${max > 0 ? value / max * 100 : 0}%`; });
    row.querySelector('.n')!.textContent = `${value}/${max}`;
    row.setAttribute('aria-valuemax', String(max));
    row.setAttribute('aria-valuenow', String(value));
    row.setAttribute('aria-label', label);
  }

  /** The line over the fan: what to do now, and the fury when there is one. */
  private say(): void {
    const p = this.fan.querySelector<HTMLElement>('.say');
    if (!p || !this.view) return;
    const t = this.tr.t.bind(this.tr);
    setHtml(p, html`${this.view.fury > 1 ? html`<b class="fire">${attributeSvg('flame')}${t('hand_fury', { times: this.view.fury })}</b> ` : ''}<span class="tapsay">${t(this.raised === null ? 'hand_pick' : 'hand_again')}</span><span class="keysay">${t(this.raised === null ? 'hand_pick' : 'hand_again_key')}</span><span class="padsay">${padText(t(this.raised === null ? 'hand_pick' : 'hand_again_pad'))}</span>`);
  }

  private face(c: FanCard, fury: number): SafeHtml {
    const t = this.tr.t.bind(this.tr);
    return html`${optionHint(c.option)}<b class="nm">${c.name}</b>${cardArtSvg(c.art)}
      <span class="stats"><span class="dmg">${blowSvg()}<b>${c.damage}</b><small>${t('card_damage')}${fury > 1 ? ` ×${fury}` : ''}</small></span><span class="stp">${stepsSvg(c.art)}<b>${c.steps}</b><small>${t('card_steps')}</small></span></span>
      ${c.wins || c.loses ? html`<span class="odds">${c.wins ? html`<i class="win">${c.wins}</i>` : ''}${c.loses ? html`<i class="lose">${c.loses}</i>` : ''}</span>` : ''}<span class="go">${t('card_play')}</span>`;
  }

  private back(name: string, why: string): SafeHtml {
    return html`${cardBackSvg()}<span class="zz"><b>${name}</b>${why}</span>`;
  }
}

/** The styles of the cards and of the enemy's bars. */
export const HAND_CSS = `
.hand { --h: clamp(150px, 25vh, 230px); --w: calc(var(--h) * .7); position: absolute; left: 50%; bottom: calc(var(--tlh, 98px) + 16px); transform: translateX(-50%); z-index: 3;
  display: flex; flex-direction: column; align-items: center; pointer-events: none; }
.hand .say { box-sizing: border-box; position: absolute; right: calc(100% + 26px); top: 42%; width: 172px; margin: 0; padding: 9px 12px; border-radius: 14px; background: rgba(40,32,45,.88); color: #fff; font-weight: 700; font-size: 14px; text-align: center; }
.hand .say::after { content: ""; position: absolute; left: 100%; top: 50%; margin-top: -8px; border: 8px solid transparent; border-left-color: rgba(40,32,45,.88); border-right-width: 0; }
.hand .say .fire { display: flex; align-items: center; justify-content: center; gap: 4px; margin-bottom: 3px; color: #ffc46b; }
.hand .say .fire svg { flex: none; width: 18px; height: 18px; }
.hand .say .tapsay, .hand .say .padsay { display: none; }
@media (pointer: coarse) { .hand .say .tapsay { display: inline; } .hand .say .keysay { display: none; } .hand .pcard kbd { display: none; } }
.hud[data-pad] .hand .say .padsay { display: inline; }
.hud[data-pad] .hand .say .tapsay, .hud[data-pad] .hand .say .keysay { display: none; }
.hand .fan { display: flex; justify-content: center; }
.pcard { position: relative; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; width: var(--w); height: var(--h); padding: 8px 7px 7px;
  border: 3px solid #3a2c25; border-radius: 13px; color: #2f2320; background: radial-gradient(circle at 50% 38%, #fff8e6 30%, #f0dfbd 100%); box-shadow: 0 6px 14px rgba(40,28,24,.35); }
.hand .pcard { margin: 0 -7px; color: #2f2320; transform-origin: 50% 130%; cursor: pointer;
  transform: translateY(calc(max(var(--i), -1 * var(--i)) * 11px)) rotate(calc(var(--i) * 6deg));
  transition: transform .18s ease-out, box-shadow .18s; animation: deal .34s cubic-bezier(.2,.9,.3,1.1) backwards; animation-delay: calc(var(--n) * 70ms); }
@keyframes deal { from { transform: translateY(130%) rotate(0); } }
.hand .pcard:hover:not(:disabled), .hand .pcard:focus-visible { transform: translateY(-9px) rotate(calc(var(--i) * 4deg)); z-index: 1; }
.hand .fan .pcard.up:not(:disabled) { transform: translateY(-26px) scale(1.12); z-index: 2; border-color: var(--c); box-shadow: 0 0 0 3px var(--c), 0 14px 26px rgba(40,28,24,.45); }
.hand .pcard:disabled { cursor: default; }
.pcard kbd { position: absolute; left: 5px; top: 5px; margin: 0; background: #3a2c25; color: #fff8e6; border-color: #3a2c25; font-weight: 700; }
.pcard .nm { font-size: calc(var(--h) * .084); line-height: 1.1; text-align: center; max-width: 100%; }
.hand .pcard .nm { padding: 0 14px; min-height: 2.2em; display: grid; place-items: center; }
.pcard .art { flex: 1 1 0; min-height: 0; width: 100%; }
/* Two halves of one width; where a sign and its number do not fit side by side (a wide font, a
   furious card on a phone) the sign goes over the number, and nothing leaves the card. */
.pcard .stats { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); width: 100%; border-top: 2px solid rgba(58,44,37,.35); padding-top: 4px; }
.pcard .stats > span { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; align-content: end; column-gap: 3px; }
.pcard .stats .stp { border-left: 2px solid rgba(58,44,37,.35); }
.pcard .stats b { font-size: calc(var(--h) * .086); line-height: 1; white-space: nowrap; letter-spacing: -.2px; font-variant-numeric: tabular-nums; }
.pcard .stats small { flex: 1 0 100%; text-align: center; font-size: 12px; line-height: 1.2; color: #5a4a40; }
.pcard .sign { width: calc(var(--h) * .072); height: calc(var(--h) * .072); }
/* The rolls that end the match, over the card's top edge: seen before choosing (GDD 36 rule 11). */
.pcard .odds { position: absolute; left: -4px; right: -4px; bottom: calc(100% - 12px); display: flex; flex-direction: column; gap: 2px; align-items: center; }
.pcard .odds i { font: 800 12px/1.25 var(--font); font-style: normal; padding: 2px 8px; border-radius: 8px; border: 2px solid #fff; color: #fff; text-align: center; }
.pcard .odds .win { background: #23703f; }
.pcard .odds .lose { background: #b02a1c; }
.hand .pcard .go { position: absolute; left: 50%; bottom: -27px; transform: translateX(-50%); padding: 4px 16px; border-radius: 999px; background: var(--d); color: #fff; font-weight: 800; border: 2px solid #fff; opacity: 0; }
.hand .pcard.up .go { opacity: 1; }
.hand .pcard.rests, .played.down .pcard { background: var(--d); padding: 0; overflow: hidden; }
.pcard .back { position: absolute; inset: 0; width: 100%; height: 100%; }
.pcard .zz { position: relative; margin: auto; padding: 4px 8px; border-radius: 9px; background: rgba(20,14,18,.78); color: #fff; font-size: 12px; line-height: 1.25; text-align: center; max-width: 84%; }
.pcard .zz b { display: block; }
/* A furious player's cards burn at the edges (GDD 36 rule 7). */
.hand.fury .pcard:not(.rests) { border-color: #d2491c; box-shadow: 0 0 0 2px #ffb545, 0 0 22px 5px rgba(255,120,30,.75); }
.hand.fury .pcard .dmg b { color: #b3260f; }

/* The card on the table, left of its die; what it did, right of it: at the bottom, where the fan was,
   so the enemy who takes the blow is in full view. */
.played { --h: 118px; --w: 84px; position: absolute; left: 50%; bottom: calc(var(--tlh, 98px) + 126px); width: 0; height: 0; z-index: 1; pointer-events: none; }
.played .pcard { position: absolute; right: 56px; top: -18px; border-color: var(--c); animation: put .28s cubic-bezier(.2,.9,.3,1.1) backwards; }
@keyframes put { from { transform: translateY(60vh) scale(1.5) rotate(9deg); } }
.played .pcard .nm { font-size: 12px; }
.played .by { position: absolute; right: 56px; width: 84px; top: 104px; box-sizing: border-box; padding: 2px 6px; border-radius: 9px; text-align: center; font-size: 12px; font-weight: 700; line-height: 1.2; background: var(--d); color: #fff; overflow-wrap: anywhere; }
.played .did { position: absolute; left: 56px; top: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 5px; }
.played .did span { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px 4px 7px; border-radius: 999px; background: #fff8e6; border: 2px solid #3a2c25; color: #2f2320; font-weight: 800; font-size: 17px; white-space: nowrap; box-shadow: 0 3px 8px rgba(40,28,24,.3); }
.played .did svg { width: 21px; height: 21px; }
.played .did .fire { background: #7a1c0c; border-color: #ffb545; color: #ffe2b0; }
.played .did.in span { animation: pop .22s ease-out backwards; }
@keyframes pop { from { transform: scale(.4); opacity: 0; } }

/* The enemy's life, and how near the first player is to the end nobody must reach. */
/* Beside the pause button's row, off the centre: the enemy stands there. */
.enemy { position: absolute; top: 5px; left: 184px; width: min(400px, calc(50vw / var(--text-scale, 1) - 290px)); min-width: 250px; box-sizing: border-box; padding: 4px 12px 5px;
  border-radius: 14px; background: var(--panel); border: 2px solid var(--line); box-shadow: 0 3px 10px rgba(70,55,60,.22); display: flex; flex-direction: column; gap: 1px; }
.enemy > div { display: grid; grid-template-columns: 22px minmax(0, 7.2em) 1fr 4.2em; align-items: center; gap: 7px; font-size: 13px; }
.enemy .ic { line-height: 0; }
.enemy .ic svg { width: 22px !important; height: 22px !important; }
.enemy b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.enemy .n { text-align: right; font-weight: 800; font-variant-numeric: tabular-nums; }
.enemy .gauge { position: relative; height: 14px; border-radius: 999px; background: var(--chip); border: 1.5px solid var(--ink2); overflow: hidden; }
.enemy .gauge i { position: absolute; inset: 0 auto 0 0; }
.enemy .life .fill { background: linear-gradient(#e8604d, #b52a1b); transition: width .25s ease-out; }
.enemy .life .lost { background: #f7c948; transition: width .7s ease-out .35s; }
.enemy .lead .gauge { height: 9px; }
.enemy .lead .fill { background: #4a84c4; transition: width .4s; }
.enemy .lead.danger .fill { background: #d2331f; }
.enemy .lead.danger .n { color: #b02a1c; }
.hud[data-ui="dark"] .enemy .lead.danger .n { color: #ff9c8a; }
.enemy .held { position: absolute; top: calc(100% - 7px); left: 10px; margin: 0; padding: 2px 10px; border-radius: 999px; background: #2f7a43; color: #fff; font-size: 12px; font-weight: 700; white-space: nowrap; box-shadow: 0 2px 6px rgba(70,55,60,.25); }
.enemy .life.hit { animation: hit .32s linear; }
@keyframes hit { 20% { transform: translateX(-6px); } 45% { transform: translateX(5px); } 70% { transform: translateX(-3px); } }
/* The die is thrown beside the card. */
.hud:has(.enemy:not(.hidden)) .die { top: auto; bottom: calc(var(--tlh, 98px) + 42px); }

@media (max-width: 1100px) {
  .enemy > div { grid-template-columns: 22px 1fr auto; }
  .enemy b { display: none; }
  /* No room beside the fan: the line over it. */
  .hand .say { position: static; width: auto; max-width: calc(var(--vw) - 32px); margin: 0 0 48px; padding: 4px 14px; border-radius: 999px; }
  .hand .say::after { display: none; }
}
@media (max-width: 700px) {
  .hand { --h: clamp(150px, 23vh, 200px); --w: min(calc(var(--h) * .7), calc((var(--vw) - 22px) / 3)); bottom: 24px; }
  /* Turned less than on a wide screen: at 6 degrees the outer corners leave a phone's side. */
  .hand .pcard { margin: 0 -4px; transform: translateY(calc(max(var(--i), -1 * var(--i)) * 11px)) rotate(calc(var(--i) * 4deg)); }
  .hand .say { font-size: 13px; }
  /* The whole width under the pause button's row; the players start under it. */
  .enemy { top: 52px; left: 6px; right: 6px; width: auto; min-width: 0; padding: 3px 9px 4px; }
  .enemy > div { grid-template-columns: 18px 7.4em 1fr auto; gap: 5px; font-size: 12px; }
  .hud:has(.enemy:not(.hidden)) .side { top: calc(52px + 60px); }
  .enemy .ic svg { width: 18px !important; height: 18px !important; }
  .enemy b { display: block; }
  .hud:has(.enemy:not(.hidden)) .die { bottom: 118px; }
  .played { bottom: 202px; }
  .hud:has(.enemy:not(.hidden)) .timeline { top: 58%; height: 60vh; }
  .hud:has(.hand:not(.hidden)) .toast { bottom: calc(clamp(150px, 23vh, 200px) + 134px); }
  .hud:has(.hand:not(.hidden)) .focus { bottom: calc(clamp(150px, 23vh, 200px) + 96px); }
}
/* A phone: the played card, its die and what it did are smaller and a little to the left, or the words leave the screen. */
@media (max-width: 430px) {
  .hud:has(.enemy:not(.hidden)) .die { left: calc(50% - 30px); width: 66px; height: 66px; bottom: 127px; }
  .played { --h: 92px; --w: 66px; left: calc(50% - 30px); }
  .played .pcard { right: 42px; top: -9px; }
  .played .by { right: 42px; width: 66px; top: 86px; padding: 2px; font-size: 11px; }
  .played .did { left: 40px; }
  .played .did span { font-size: 14px; padding: 3px 9px 3px 5px; gap: 5px; }
  .played .did svg { width: 18px; height: 18px; }
}
/* A short wide screen (a handheld, a phone on its side): the fan over the timeline, everything smaller. */
@media (min-width: 701px) and (max-height: 480px) {
  .hand { --h: 150px; bottom: 16px; }
  .hand .say { margin-bottom: 38px; font-size: 13px; padding: 3px 12px; }
  .hand .fan .pcard.up:not(:disabled) { transform: translateY(-10px) scale(1.06); }
  .hand .pcard .go { bottom: -23px; }
  .played { --h: 92px; --w: 66px; }
  .played .by { top: 80px; width: 66px; }
  .enemy { width: 290px; min-width: 0; padding: 3px 10px 4px; }
  .hud:has(.enemy:not(.hidden)) .die { bottom: calc(var(--tlh, 98px) + 12px); }
  .played { bottom: calc(var(--tlh, 98px) + 88px); }
}
.hud[data-contrast] .enemy { border: 3px solid var(--ink); }
`;
