// The screens of a ghost challenge (GDD 33 rules 6–12): the one received, the results with the
// leaderboard and the code to share, and "Your challenges". Display only: the handlers are
// main.ts's. Every name and text goes through `html`, so what others wrote reads as text.

import type { Translator } from '../game/i18n';
import type { BoardLine } from '../play/ghost-board';
import { answerTime } from '../play/ghost-board';
import { canShare, copy } from './online-screens';
import { html, setHtml, type SafeHtml } from './safe-html';

/** The code and the link of a challenge, to pass on. */
export interface GhostShare {
  /** As shown (`K7Q-2MF`). */
  readonly code: string;
  readonly link: string;
  /** What the phone's share sheet says before the link. */
  readonly text: string;
}

/** A challenge received, or reopened from "Your challenges". */
export type GhostView =
  | { readonly state: 'reading' }
  /** `error`: a ui_strings key. */
  | { readonly state: 'error'; readonly error: string }
  | {
    readonly state: 'ready';
    /** Who launched it; `yours` when it was this player. */
    readonly by: string;
    readonly yours: boolean;
    /** Ruleset and theme, in words. */
    readonly what: string;
    readonly questions: number;
    readonly days: number;
    readonly board: readonly BoardLine[];
    /**
     * `play`: the attempt is there; `starting`: the server is being told; `played` and `half`: it
     * is used, `unsent` with a result still on its way; `pack_missing` and `pack_changed`: here it
     * can only be read.
     */
    readonly turn: 'play' | 'starting' | 'played' | 'half' | 'unsent' | 'pack_missing' | 'pack_changed';
    /** The pack it needs. */
    readonly pack: { readonly id: string; readonly version: string };
    /** The name to play with. */
    readonly name: string;
    /** Why "Play" did not work, a ui_strings key. */
    readonly error: string | null;
    readonly share: GhostShare;
  };

export interface GhostHandlers {
  /** "Play" with the name typed; the screen asks for one when it is empty. */
  onPlay(name: string): void;
  onRetry(): void;
  onLoadPack(): void;
  onBack(): void;
}

/** The end of a challenge. */
export interface GhostResultsView {
  readonly score: number;
  readonly questions: number;
  readonly ms: number;
  /** Your place and how many finished; null while the leaderboard is not there. */
  readonly place: { readonly n: number; readonly of: number } | null;
  readonly board: readonly BoardLine[];
  /** What the server said of the result, a ui_strings key; null when all is well. */
  readonly note: string | null;
  /** True when "Try again" makes sense. */
  readonly retry: boolean;
  /** Null until the server gives the code. */
  readonly share: GhostShare | null;
}

export interface GhostResultsHandlers {
  onRetry(): void;
  onNew(): void;
  onLobby(): void;
}

/** A line of "Your challenges". */
export interface MyGhost {
  readonly id: string;
  /** Ruleset and theme, in words. */
  readonly what: string;
  readonly launched: boolean;
  readonly score: number;
  readonly questions: number;
  readonly days: number;
  /** Its place, "To send", "Not finished"…, in words. */
  readonly status: string;
}

export interface MyGhostsHandlers {
  onOpen(id: string): void;
  /** The code or link typed; false when it is not one. */
  onCode(text: string): boolean;
  onBack(): void;
}

/** The leaderboard: place, name, right answers, time; a row with its answers opens on a tap (rule 10). */
function board(lines: readonly BoardLine[], total: number, t: Translator['t']): SafeHtml {
  const rows = lines.map((l, i) => {
    const tags = html`${l.you ? html`<small class="tag me">${t('ghost_you')}</small>` : ''}${l.by ? html`<small class="tag">${t('ghost_by')}</small>` : ''}`;
    const line = html`<span class="pl">${l.place ?? '–'}</span><span class="nm"><b>${l.name}</b>${tags}</span>
      <span class="sc">${l.place === null ? html`<em>${t('ghost_not_finished')}</em>` : html`${l.score}<small>/${total}</small>`}</span><span class="tm">${l.place === null ? '' : answerTime(l.ms, t('decimal_mark'))}</span>`;
    const answers = l.answers?.map((a, k) => html`<li class="${a.ok ? 'ok' : 'no'}"><span class="n" aria-hidden="true">${a.ok ? '✓' : '✗'}</span><div><p>${k + 1}. ${a.question ?? t('ghost_question_gone')}</p>
        <p class="given">${a.timedOut ? t('ghost_no_answer') : a.given ?? ''}${a.right !== null ? html` <span class="was">${t('ghost_right_was', { answer: a.right })}</span>` : ''}</p></div><span class="tm">${answerTime(a.ms, t('decimal_mark'))}</span></li>`);
    return html`<li class="grow${l.you ? ' you' : ''}">${answers
      ? html`<button class="gline" aria-expanded="false" aria-controls="ghost-answers-${i}" aria-label="${t('ghost_answers_of', { name: l.name })}">${line}</button><ol class="ganswers" id="ghost-answers-${i}" hidden>${answers}</ol>`
      : html`<div class="gline">${line}</div>`}</li>`;
  });
  return html`<ol class="gboard" tabindex="0" aria-label="${t('ghost_board')}">${rows}</ol>${lines.some(l => l.answers) ? html`<p class="ghint">${t('ghost_answers_hint')}</p>` : ''}`;
}

/** The code with "Share" and "Copy link" (rule 6); a browser without a share sheet copies only. */
function shareRow(s: GhostShare, t: Translator['t']): SafeHtml {
  return html`<div class="gshare"><div><small>${t('ghost_code')}</small><b class="code">${s.code}</b></div>
    <div class="gbtns">${canShare() ? html`<button class="primary share">${t('ghost_share')}</button>` : ''}<button class="${canShare() ? 'entry' : 'primary'} copylink" data-toast="${t('ghost_link_copied', { link: s.link })}">${t('ghost_copy')}</button></div></div>`;
}

/** Wires the rows and the sharing drawn inside `root`; the own row is brought in view. */
function wire(root: HTMLElement, share: GhostShare | null): void {
  root.querySelectorAll<HTMLElement>('button.gline').forEach(b => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    root.querySelector<HTMLElement>(`#${b.getAttribute('aria-controls')}`)!.hidden = !open;
    b.closest('.grow')!.classList.toggle('open', open);
  }));
  const list = root.querySelector<HTMLElement>('.gboard'), you = root.querySelector<HTMLElement>('.grow.you');
  if (list && you) list.scrollTop = you.offsetTop - list.offsetTop - (list.clientHeight - you.offsetHeight) / 2;
  if (!share) return;
  const link = root.querySelector('.gshare .copylink');
  link?.addEventListener('click', () => copy(null, share.link, link));
  // Closing the share sheet without sharing is no error.
  root.querySelector('.gshare .share')?.addEventListener('click', () => { navigator.share({ title: 'Open Oca', text: share.text, url: share.link }).catch(() => {}); });
}

/** GDD 33 rule 7: a challenge received: who, what, the leaderboard, the days left, the name and "Play". */
export function showGhost(screen: HTMLElement, tr: Translator, view: GhostView, on: GhostHandlers): void {
  const t = tr.t.bind(tr);
  // A redraw (the server refused, or is being told) keeps the name being typed.
  const typed = screen.querySelector<HTMLInputElement>('.ghost .name')?.value;
  let title = t('ghost_heading'), body: SafeHtml, buttons: SafeHtml | '' = '';
  if (view.state === 'reading') body = html`<p class="sub" role="status">${t('ghost_reading')}</p>`;
  else if (view.state === 'error') {
    body = html`<p class="bad" role="alert">${t(view.error)}</p>`;
    buttons = html`<button class="primary retry">${t('ghost_retry')}</button>`;
  } else {
    title = view.yours ? t('ghost_title_yours') : t('ghost_title', { name: view.by });
    const facts = html`<p class="gfacts"><span>${view.what}</span><span>${t('ghost_questions', { n: view.questions })}</span><span>${t(view.days === 1 ? 'ghost_days_one' : 'ghost_days', { n: view.days })}</span></p>`;
    const turn = view.turn === 'play' || view.turn === 'starting'
      ? html`<div class="gplay"><label class="row"><span>${t('join_name')}</span><input class="name" maxlength="16" autocomplete="nickname" value="${typed ?? view.name}" placeholder="${t('join_name_hint')}"${view.turn === 'starting' ? html` disabled` : ''}></label>
          <p class="bad noname" role="alert" hidden>${t('ghost_name_needed')}</p>
          ${view.error ? html`<p class="bad" role="alert">${t(view.error)}</p>` : ''}
          <p class="gwarn">${t('ghost_one_try')}</p></div>`
      : html`${view.error ? html`<p class="bad" role="alert">${t(view.error)}</p>` : ''}<p class="gturn">${t(view.turn === 'played' ? 'ghost_played' : view.turn === 'half' ? 'ghost_played_half' : `ghost_${view.turn}`, view.pack)}</p>`;
    body = html`${facts}
      <div class="gcols"><section>${turn}${view.turn === 'played' ? shareRow(view.share, t) : ''}</section>
      <section><h3>${t('ghost_board')}</h3>${board(view.board, view.questions, t)}</section></div>`;
    if (view.turn === 'play' || view.turn === 'starting') buttons = html`<button class="primary play"${view.turn === 'starting' ? html` disabled aria-busy="true"` : ''}>${t(view.turn === 'starting' ? 'ghost_starting' : 'ghost_play')}</button>`;
    else if (view.turn === 'pack_missing') buttons = html`<button class="primary loadpack">${t('menu_load_pack')}</button>`;
  }
  setHtml(screen, html`<div class="panel lobby ghost${view.state === 'ready' ? ' wide' : ''}"><h1>${title}</h1>${body}
      <div class="startrow"><button class="entry back">${t('back')}</button>${buttons}</div>
      ${view.state === 'ready' && view.turn === 'play' ? html`<p class="help">${t('ghost_privacy', { days: view.days })}</p>` : ''}</div>`);
  wire(screen, view.state === 'ready' ? view.share : null);
  const name = screen.querySelector<HTMLInputElement>('.ghost .name');
  const play = (): void => {
    const n = name?.value.trim() ?? '';
    screen.querySelector<HTMLElement>('.ghost .noname')!.hidden = n !== '';
    if (n) on.onPlay(n); else name?.focus();
  };
  screen.querySelector('.ghost .play')?.addEventListener('click', play);
  name?.addEventListener('keydown', e => { if (e.key === 'Enter') play(); });
  screen.querySelector('.ghost .retry')?.addEventListener('click', () => on.onRetry());
  screen.querySelector('.ghost .loadpack')?.addEventListener('click', () => on.onLoadPack());
  screen.querySelector('.ghost .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** GDD 33 rules 6, 10, 11: your result, and beside it (under it on a phone) the code and the leaderboard. */
export function showGhostResults(screen: HTMLElement, tr: Translator, view: GhostResultsView, on: GhostResultsHandlers): void {
  const t = tr.t.bind(tr);
  const place = !view.place ? '' : html`<p class="gplace">${view.place.of === 1 ? t('ghost_result_first') : t('ghost_result_place', { place: view.place.n, n: view.place.of })}</p>`;
  setHtml(screen, html`<div class="panel lobby ghost wide ghostresults"><h1>${t('ghost_result', { score: view.score, n: view.questions })}</h1>
      <p class="gtime">${t('ghost_result_time', { time: answerTime(view.ms, t('decimal_mark')) })}</p>
      <div class="gcols"><section>${place}
        ${view.note ? html`<p class="gnote" role="status">${t(view.note)}</p>` : ''}${view.retry ? html`<button class="entry retry">${t('ghost_retry')}</button>` : ''}
        ${view.share ? shareRow(view.share, t) : ''}</section>
      <section><h3>${t('ghost_board')}</h3>${board(view.board, view.questions, t)}</section></div>
      <div class="startrow"><button class="entry tolobby">${t('results_lobby')}</button><button class="entry newghost">${t('ghost_new')}</button></div></div>`);
  wire(screen, view.share);
  screen.querySelector('.ghostresults .retry')?.addEventListener('click', () => on.onRetry());
  screen.querySelector('.ghostresults .newghost')!.addEventListener('click', () => on.onNew());
  screen.querySelector('.ghostresults .tolobby')!.addEventListener('click', () => on.onLobby());
  screen.classList.remove('hidden');
}

/** GDD 33 rule 12: "Your challenges", the launched and the received, and a field for a friend's code. */
export function showMyGhosts(screen: HTMLElement, tr: Translator, list: readonly MyGhost[], on: MyGhostsHandlers): void {
  const t = tr.t.bind(tr);
  setHtml(screen, html`<div class="panel lobby ghost myghosts"><h1>${t('ghost_mine')}</h1>
      ${list.length ? html`<ul class="gmine">${list.map(g => html`<li><button class="gitem" data-id="${g.id}"><span class="what"><b>${g.what}</b><small>${t(g.launched ? 'ghost_mine_launched' : 'ghost_mine_played')} · ${t(g.days === 1 ? 'ghost_days_one' : 'ghost_days', { n: g.days })}</small></span>
        <span class="how"><b>${g.score}/${g.questions}</b><small>${g.status}</small></span></button></li>`)}</ul>` : html`<p class="sub">${t('ghost_mine_empty')}</p>`}
      ${codeField(t)}
      <div class="startrow"><button class="entry back">${t('back')}</button></div></div>`);
  screen.querySelectorAll<HTMLElement>('.myghosts .gitem').forEach(b => b.addEventListener('click', () => on.onOpen(b.dataset.id!)));
  wireCodeField(screen, on.onCode);
  screen.querySelector('.myghosts .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** "Got a code?": a friend's challenge opened without its link. */
export function codeField(t: Translator['t']): SafeHtml {
  return html`<div class="gcode"><label><span>${t('ghost_have_code')}</span><input class="ghostcode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="300" placeholder="K7Q-2MF"></label>
    <button class="entry opencode">${t('ghost_open')}</button><p class="bad" role="alert" hidden>${t('ghost_bad_code')}</p></div>`;
}

/** Wires `codeField`; `open` says whether the text is a code. */
export function wireCodeField(root: HTMLElement, open: (text: string) => boolean): void {
  const box = root.querySelector<HTMLElement>('.gcode'), field = box?.querySelector<HTMLInputElement>('.ghostcode');
  if (!box || !field) return;
  const go = (): void => { const bad = box.querySelector<HTMLElement>('.bad')!, ok = open(field.value); bad.hidden = ok; };
  box.querySelector('.opencode')!.addEventListener('click', go);
  field.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

/** The screens' styles. */
export const GHOST_CSS = `
.lobby .seat.solo { display: flex; gap: 10px; }
.lobby .seat.solo .name { flex: 1; }
.quitwarning { margin: 4px 0; color: #b23a48; font-weight: 700; }
.hud[data-ui="dark"] .quitwarning { color: #f09a8a; }
.ghost.wide { width: min(860px, calc(var(--vw) - 24px)); }
.ghost h1 { overflow-wrap: anywhere; }
.ghost .bad, .lobby .noname, .gcode .bad { color: #b23a48; font-weight: 700; margin: 6px 0; }
.hud[data-ui="dark"] :is(.ghost .bad, .lobby .noname, .gcode .bad) { color: #f09a8a; }
.ghost .gfacts { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 8px; margin: 0 0 12px; }
.ghost .gfacts span { background: var(--chip); color: var(--ink2); border-radius: 999px; padding: 4px 12px; font-size: 14px; font-weight: 600; }
.ghost .gcols { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 20px; align-items: start; text-align: left; }
.ghost .gcols h3 { margin: 0 0 6px; font-size: 17px; }
.ghost .gwarn { background: var(--field); border: 2px solid var(--accent-edge); border-radius: 12px; padding: 8px 12px; margin: 10px 0 0; font-weight: 700; }
.ghost .gturn, .ghost .gnote { background: var(--field); border: 2px solid var(--line2); border-radius: 12px; padding: 8px 12px; margin: 0 0 10px; }
.ghost .gplay .row { display: flex; align-items: center; gap: 10px; }
.ghost .gplay .row span { font-weight: 700; }
.ghost .gplay .name, .gcode .ghostcode { flex: 1; min-width: 0; font: 600 16px var(--font); border: 2px solid var(--line2); border-radius: 10px; background: var(--surface); color: var(--ink); padding: 8px 10px; pointer-events: auto; }
.ghost .gtime { margin: -6px 0 12px; color: var(--ink2); font-weight: 600; font-variant-numeric: tabular-nums; }
.ghost .gplace { margin: 0 0 10px; font-size: 18px; font-weight: 700; }
.gshare { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; }
.gshare small { display: block; color: var(--muted); font-size: 12px; }
.gshare .code { font: 800 26px/1.2 ui-monospace, monospace; letter-spacing: 2px; user-select: all; }
.gshare .gbtns { display: flex; flex-wrap: wrap; gap: 8px; }
.gshare .gbtns button { flex: 1 1 auto; }
/* The list scrolls in its own box; your row never leaves it (GDD 33, UI Requirements). */
.gboard { position: relative; list-style: none; margin: 0; padding: 0; max-height: min(46dvh, 420px); overflow-y: auto; border: 2px solid var(--line2); border-radius: 12px; background: var(--field); }
.gboard:focus-visible { outline: 2px solid var(--line); outline-offset: 2px; }
.gboard .grow + .grow { border-top: 1px solid var(--line2); }
.gboard .grow.you { position: sticky; top: 0; bottom: 0; z-index: 1; background: var(--hover); }
.gboard .grow.you.open { position: static; }
.gline { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto 62px; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; min-height: 44px; padding: 6px 10px; text-align: left; font: 15px var(--font); color: var(--ink); background: none; border: 0; }
button.gline { cursor: pointer; pointer-events: auto; }
button.gline:hover, button.gline:focus-visible { background: var(--hover); }
.gline .pl { font-weight: 800; text-align: center; color: var(--ink2); }
/* A name is read whole: the tags go under it when there is no room beside it. */
.gline .nm { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; min-width: 0; }
.gline .nm b { max-width: 100%; overflow-wrap: anywhere; }
.gline .tag { flex: none; font-size: 11px; font-weight: 700; border: 1.5px solid currentColor; border-radius: 999px; padding: 0 6px; color: var(--muted); }
.gline .tag.me { background: var(--accent); color: var(--accent-ink); border-color: var(--accent-edge); }
.gline .sc { font-weight: 800; font-variant-numeric: tabular-nums; }
.gline .sc small { font-weight: 600; color: var(--muted); }
.gline .sc em { font-size: 13px; font-weight: 600; color: var(--muted); }
.gboard .tm { text-align: right; font-size: 13px; color: var(--ink2); font-variant-numeric: tabular-nums; }
.gline:has(em) { grid-template-columns: 26px minmax(0, 1fr) auto; }
.gline:has(em) .tm { display: none; }
.ganswers { list-style: none; margin: 0; padding: 0 10px 8px; }
.ganswers li { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 8px; padding: 6px 0; font-size: 13px; border-top: 1px dashed var(--line2); }
.ganswers p { margin: 0; }
.ganswers .given { font-weight: 700; }
.ganswers .was { font-weight: 400; color: var(--muted); }
.ganswers .n { font-weight: 800; }
.ganswers .ok .n { color: #2f7d4a; }
.ganswers .no .n { color: #b03a2e; }
.hud[data-ui="dark"] .ganswers .ok .n { color: #7fd39c; }
.hud[data-ui="dark"] .ganswers .no .n { color: #f09a8a; }
.ghint { margin: 6px 0 0; font-size: 12px; color: var(--muted); }
.gmine { list-style: none; margin: 0 0 12px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.gmine .gitem { width: 100%; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 52px; padding: 8px 14px; border: 2px solid var(--line); border-radius: 14px; background: var(--surface); color: var(--ink); font: 15px var(--font); text-align: left; cursor: pointer; pointer-events: auto; }
.gmine .gitem:hover, .gmine .gitem:focus-visible { background: var(--hover); }
.gmine small { display: block; color: var(--muted); font-size: 12px; }
.gmine .how { text-align: right; flex: none; font-variant-numeric: tabular-nums; }
.gcode { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; text-align: left; margin-top: 10px; }
.gcode label { flex: 1 1 200px; display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 14px; }
.gcode .ghostcode { text-transform: uppercase; }
.gcode .bad { flex-basis: 100%; color: #b23a48; font-weight: 700; margin: 0; }
.gcode .entry { min-height: 40px; padding: 4px 16px; font-size: 15px; }
.racechip { display: inline-flex; align-items: center; gap: 7px; height: 28px; padding: 0 10px; border: 1px solid var(--line); border-radius: 999px; background: var(--panel); color: var(--ink2); font: 700 13px/1 var(--font); font-variant-numeric: tabular-nums; pointer-events: none; }
.racechip .ok { color: #2f7d4a; }
.hud[data-ui="dark"] .racechip .ok { color: #7fd39c; }
.racechip .short { display: none; }
@media (max-width: 700px) {
  .ghost .gcols { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .gboard { max-height: 38dvh; }
  .racechip .long { display: none; }
  .racechip .short { display: inline; }
}
`;
