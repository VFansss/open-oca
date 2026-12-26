// The event log on screen (GDD 21 rule 7b): a panel at the top right of a wide screen, the
// newest line on top, the players' names bold in their colour and an attribute's change in
// green or red under the line that caused it. A small switch at its top right cycles the
// looks, and a plain one left of it switches the lines to their short form (playtest of
// 2026-12-15); the handle at its top left moves it up and down, its bottom-left corner resizes it,
// with a mouse or a finger. It keeps every line of the match, also while off or on a phone,
// for the results screen (rule 7c). On a phone it is not shown and the toasts stay (the CSS
// hides it; `active` tells the caller).

import type { Translator } from '../game/i18n';
import type { EventLogLook, EventLogSize } from '../play/settings';
import { EventLog, nextLogLook, type LogLine, type Segment } from './event-log';
import { logSvg, moveVerticalSvg, shortLinesSvg } from './icons';
import { padGlyph } from './pad-glyphs';
import { html, setHtml, type SafeHtml } from './safe-html';

/** A player's two colours: the light one for a dark panel, the dark one for a light panel. */
export interface LogColors { readonly light: string; readonly dark: string }

/** What the log tells its owner. */
export interface LogViewHandlers {
  /** The switch was pressed: the new look, to save. */
  onLook(look: EventLogLook): void;
  /** A drag of the corner ended: the new size, to save. */
  onResize(size: EventLogSize): void;
  /** A drag of the handle (or its arrow keys) ended: the new distance from the top, to save. */
  onMove(top: number): void;
  /** The short-lines button was pressed: the lines' new form, to save. */
  onShort(short: boolean): void;
}

/** A line for the log, in its full and its short form; `sub` for a change under the line that caused it. */
export interface ToldLine {
  readonly segments: readonly Segment[];
  readonly short: readonly Segment[];
  readonly sub: boolean;
}

/** The screens the log is drawn on; on a narrower or shorter one it is hidden (the CSS below). */
const WIDE_QUERY = '(min-width: 701px)';

/** True on a screen wide enough for the log; on a phone the toasts stay, and they read short. */
export function logFits(): boolean {
  return typeof matchMedia !== 'function' || matchMedia(WIDE_QUERY).matches;
}

/** The smallest the panel can be dragged to, and how much of the screen it may take. */
const MIN_W = 200;
const MIN_H = 96;
const MAX_W_SHARE = 0.6;
/** Room kept free under the default panel for the action zone. */
const BOTTOM_ROOM = 150;
/** The gap the panel keeps from the screen's edges, and one arrow key's move. */
const EDGE = 10;
const KEY_STEP = 24;

/** The panel, its switch and its lines. */
export class EventLogView {
  readonly el: HTMLElement;
  private readonly list: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private readonly shortBtn: HTMLButtonElement;
  private readonly log: EventLog;
  private short: boolean;
  private look: EventLogLook;
  private size: EventLogSize | null;
  private top: number | null;

  /**
   * @param colors a player's colours by id, or null for a name the table does not know.
   * @param shownLines how many lines the panel draws (config `hud.log_max_lines`).
   * @param keptLines how many the match keeps for the results (config `hud.log_kept_lines`).
   * @param short the lines in their short form (setting `event_log_short`).
   */
  constructor(
    parent: HTMLElement,
    private readonly tr: Translator,
    private readonly colors: (id: string) => LogColors | null,
    private readonly handlers: LogViewHandlers,
    private readonly shownLines: number,
    keptLines: number,
    look: EventLogLook,
    size: EventLogSize | null,
    top: number | null,
    short = false,
  ) {
    this.log = new EventLog(keptLines);
    this.short = short;
    this.look = look;
    this.size = size;
    this.top = top;
    this.el = document.createElement('div');
    this.el.className = 'eventlog hidden';
    parent.appendChild(this.el);
    setHtml(this.el, html`<div class="loghead"><button class="logmove">${moveVerticalSvg()}</button>
      <small></small><button class="logshort">${shortLinesSvg()}</button>${padGlyph('lt')}<button class="logtoggle">${logSvg()}</button></div>
      <ol class="loglines" role="log"></ol>
      <div class="loggrip" aria-hidden="true"></div>`);
    this.list = this.el.querySelector('.loglines')!;
    this.toggle = this.el.querySelector('.logtoggle')!;
    this.toggle.addEventListener('click', () => this.setLook(nextLogLook(this.look), true));
    this.shortBtn = this.el.querySelector('.logshort')!;
    this.shortBtn.addEventListener('click', () => this.setShort(!this.short, true));
    this.bindGrip(this.el.querySelector('.loggrip')!);
    this.bindMove(this.el.querySelector('.logmove')!);
    this.relabel();
  }

  /** Writes the panel's own words in the current language: at the start, and when it changes (GDD 5, rule 1). */
  relabel(): void {
    const title = this.tr.t('log_title');
    for (const [sel, key] of [['.logmove', 'log_move'], ['.logshort', 'log_short']]) {
      const b = this.el.querySelector<HTMLElement>(sel)!;
      b.setAttribute('aria-label', this.tr.t(key));
      b.title = this.tr.t(key);
    }
    this.el.querySelector('small')!.textContent = title;
    this.list.setAttribute('aria-label', title);
    this.paint();
  }

  /** The whole log told again, oldest line first: the same lines in another language (GDD 5, rule 1). */
  retell(lines: readonly ToldLine[]): void {
    this.log.clear();
    for (const l of lines) this.log.push(l.segments, l.sub, l.short);
    this.setShort(this.short);
  }

  /** True when the lines go here and not to the toasts: the log is on and the screen is wide. */
  get active(): boolean {
    return this.look !== 'off' && !this.el.classList.contains('hidden') && getComputedStyle(this.el).display !== 'none';
  }

  /** The current look. */
  get current(): EventLogLook { return this.look; }

  /** Changes the look; `save` tells the owner (the switch, the key), false when set from the settings. */
  setLook(look: EventLogLook, save = false): void {
    this.look = look;
    this.paint();
    if (save) this.handlers.onLook(look);
  }

  /** True when the lines are in their short form. */
  get isShort(): boolean { return this.short; }

  /** Switches the lines' form and redraws them; `save` tells the owner (the button). */
  setShort(short: boolean, save = false): void {
    this.short = short;
    this.paint();
    this.list.replaceChildren(...this.log.lines.slice(0, this.shownLines).map(l => {
      const li = document.createElement('li');
      if (l.sub) li.className = 'sub';
      setHtml(li, this.markup(l));
      return li;
    }));
    if (save) this.handlers.onShort(short);
  }

  /** Shown with the table, hidden with it. */
  show(on: boolean): void {
    this.el.classList.toggle('hidden', !on);
  }

  /** Empties the log, at a new match. */
  clear(): void {
    this.log.clear();
    this.list.replaceChildren();
  }

  /**
   * Adds a line on top, or a change under the top line, with its short form; the panel draws
   * the newest `shownLines`.
   */
  add(segments: readonly Segment[], sub = false, short: readonly Segment[] = segments): void {
    const at = this.log.push(segments, sub, short);
    const line = this.log.lines[at];
    const li = document.createElement('li');
    li.className = line.sub ? 'sub new' : 'new';
    setHtml(li, this.markup(line));
    this.list.insertBefore(li, this.list.children[at] ?? null);
    const shown = Math.min(this.shownLines, this.log.lines.length);
    while (this.list.children.length > shown) this.list.lastElementChild!.remove();
    this.list.scrollTop = 0;
  }

  /** The whole match's lines, newest first, as list items (the results screen, rule 7c). */
  listMarkup(): SafeHtml {
    return html`${this.log.lines.map(l => html`<li${l.sub ? html` class="sub"` : ''}>${this.markup(l)}</li>`)}`;
  }

  /** The whole match's lines as plain text, in the form shown, newest first, a change indented under its cause. */
  plainText(): string {
    return logText(this.log.lines, this.short);
  }

  private markup(line: LogLine): SafeHtml {
    return html`${(this.short ? line.short : line.segments).map(s => {
      if (s.kind === 'text') return s.text;
      if (s.kind === 'delta') return html`<b class="delta ${s.value > 0 ? 'good' : 'bad'}">${s.text}</b>`;
      const c = this.colors(s.id);
      return c ? html`<b class="who" style="--pc:${c.light};--pd:${c.dark}">${s.text}</b>` : html`<b class="who">${s.text}</b>`;
    })}`;
  }

  /** The look's class, the switch's words and the saved size. */
  private paint(): void {
    for (const l of ['off', 'strong', 'light', 'faint'] as const) this.el.classList.toggle(l, l === this.look);
    const label = this.tr.t('log_toggle', { look: this.tr.t(`log_look_${this.look}`) });
    this.toggle.setAttribute('aria-label', label);
    this.toggle.title = label;
    this.toggle.setAttribute('aria-pressed', String(this.look !== 'off'));
    this.shortBtn.setAttribute('aria-pressed', String(this.short));
    // On the HUD's root, so the frame-rate display can stand left of the panel.
    const root = this.el.parentElement?.style;
    if (this.size) {
      root?.setProperty('--logw', `${this.size.w}px`);
      root?.setProperty('--logh', `${this.size.h}px`);
    }
    if (this.top !== null) root?.setProperty('--logtop', `${this.top}px`);
  }

  /** The handle at the top left: dragging it (or its arrow keys) moves the panel up or down only. */
  private bindMove(handle: HTMLButtonElement): void {
    let start: { y: number; top: number } | null = null;
    const place = (top: number): void => {
      this.top = fitLogTop(top, this.el.offsetHeight, innerHeight);
      this.paint();
    };
    handle.addEventListener('pointerdown', e => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      start = { y: e.clientY, top: this.el.offsetTop };
      this.el.classList.add('resizing');
    });
    handle.addEventListener('pointermove', e => { if (start) place(start.top + e.clientY - start.y); });
    const end = (): void => {
      if (!start) return;
      start = null;
      this.el.classList.remove('resizing');
      if (this.top !== null) this.handlers.onMove(this.top);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('keydown', e => {
      const dir = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();
      place(this.el.offsetTop + dir * KEY_STEP);
      this.handlers.onMove(this.top!);
    });
  }

  /** The bottom-left corner: dragging it left widens the panel, down makes it taller. */
  private bindGrip(grip: HTMLElement): void {
    let start: { x: number; y: number; w: number; h: number } | null = null;
    grip.addEventListener('pointerdown', e => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY, w: this.el.offsetWidth, h: this.el.offsetHeight };
      this.el.classList.add('resizing');
    });
    grip.addEventListener('pointermove', e => {
      if (!start) return;
      this.size = fitLogSize(start.w + (start.x - e.clientX), start.h + (e.clientY - start.y), innerWidth, innerHeight, this.el.offsetTop);
      this.paint();
    });
    const end = (): void => {
      if (!start) return;
      start = null;
      this.el.classList.remove('resizing');
      if (this.size) this.handlers.onResize(this.size);
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  }
}

/** The whole match's lines as plain text, newest first, a change indented under its cause; `short` for their short form. */
export function logText(lines: readonly LogLine[], short = false): string {
  return lines.map(l => `${l.sub ? '    ' : ''}${(short ? l.short : l.segments).map(s => s.text).join('')}`).join('\n');
}

/**
 * A dragged size kept within what the screen has room for: at the default place the bottom
 * keeps room for the action zone; moved down (`top`), it may reach the bottom edge.
 */
export function fitLogSize(w: number, h: number, screenW: number, screenH: number, top = EDGE): EventLogSize {
  const maxW = Math.max(MIN_W, Math.floor(screenW * MAX_W_SHARE));
  const maxH = Math.max(MIN_H, top <= EDGE ? screenH - BOTTOM_ROOM : screenH - top - EDGE);
  return { w: Math.round(Math.min(maxW, Math.max(MIN_W, w))), h: Math.round(Math.min(maxH, Math.max(MIN_H, h))) };
}

/** A dragged distance from the top kept so the whole panel stays on screen. */
export function fitLogTop(top: number, height: number, screenH: number): number {
  return Math.round(Math.max(EDGE, Math.min(screenH - height - EDGE, top)));
}

/** The log's styles: three looks, the switch, the corner; hidden on a phone and a short screen. */
export const LOG_CSS = `
.eventlog { position: absolute; top: var(--logtop, 10px); right: 10px; z-index: 4; width: var(--logw, 320px); height: var(--logh, 38vh);
  max-width: calc(60vw); max-height: calc(100vh - max(150px, var(--logtop, 10px) + 10px)); display: flex; flex-direction: column;
  border-radius: 14px 14px 14px 0;
  font-size: 14px; line-height: 1.35; pointer-events: auto; box-sizing: border-box; --good: #2f7a4a; --bad: #b23a48; }
.eventlog .loghead { display: flex; align-items: center; gap: 6px; padding: 6px 6px 2px 4px; flex: none; }
.eventlog .loghead small { flex: 1; font-size: 11px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; opacity: .75; }
.eventlog .logmove { width: 26px; height: 30px; padding: 3px; border: 0; border-radius: 8px; background: none; color: inherit; opacity: .7; cursor: ns-resize; touch-action: none; flex: none; }
.eventlog .logmove:hover, .eventlog .logmove:focus-visible { opacity: 1; background: color-mix(in srgb, currentColor 14%, transparent); }
.eventlog .logmove svg { width: 100%; height: 100%; display: block; }
.eventlog .logtoggle { width: 30px; height: 30px; padding: 5px; border-radius: 50%; border: 2px solid var(--line); background: var(--surface); color: var(--ink2); cursor: pointer; flex: none; }
.eventlog .logtoggle svg { width: 100%; height: 100%; display: block; }
/* The short-lines switch: plain, no ring; lit while the short form is on. */
.eventlog .logshort { width: 28px; height: 28px; padding: 4px; border: 0; border-radius: 8px; background: none; color: inherit; opacity: .55; cursor: pointer; flex: none; }
.eventlog .logshort:hover, .eventlog .logshort:focus-visible { opacity: 1; }
.eventlog .logshort[aria-pressed="true"] { opacity: 1; background: color-mix(in srgb, currentColor 16%, transparent); }
.eventlog .logshort svg { width: 100%; height: 100%; display: block; }
.eventlog .loglines { list-style: none; margin: 0; padding: 2px 12px 12px; overflow-y: auto; flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 3px; scrollbar-width: thin; }
.eventlog .loglines li { overflow-wrap: anywhere; }
.eventlog .loglines li.new { animation: logIn .35s ease-out; }
.eventlog .loglines li.sub { margin-left: 6px; padding-left: 8px; border-left: 2px solid currentColor; border-left-color: color-mix(in srgb, currentColor 35%, transparent); font-size: .93em; }
.eventlog b.who { color: var(--pd, inherit); font-weight: 800; }
.eventlog b.delta { font-weight: 800; font-variant-numeric: tabular-nums; }
.eventlog b.delta.good { color: var(--good); }
.eventlog b.delta.bad { color: var(--bad); }
.eventlog .loggrip { position: absolute; left: 0; bottom: 0; width: 26px; height: 26px; cursor: nesw-resize; touch-action: none; opacity: .8;
  background: linear-gradient(45deg, currentColor 0 2px, transparent 2px 6px, currentColor 6px 8px, transparent 8px 12px, currentColor 12px 14px, transparent 14px) left bottom / 18px 18px no-repeat; }
.eventlog .loggrip:hover { opacity: 1; }
.eventlog.resizing { user-select: none; }
@keyframes logIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
/* Strong: an opaque dark panel, light text, the players' light colours. */
.eventlog.strong { background: rgba(23,18,29,.94); color: #fbf6ff; border: 2px solid rgba(255,255,255,.2); box-shadow: 0 8px 24px rgba(20,14,28,.35);
  --good: #8fe0a8; --bad: #ff9aa6; }
.eventlog.strong b.who { color: var(--pc, inherit); }
/* Light: a pale glass, the interface's ink, the players' dark colours. */
.eventlog.light { background: rgba(255,250,242,.66); color: #3a3346; border: 1px solid rgba(74,68,88,.2); backdrop-filter: blur(6px); box-shadow: 0 6px 18px rgba(70,55,60,.15); }
/* Faint: barely a background, the text half see-through until the pointer is on it. */
.eventlog.faint { background: rgba(255,250,242,.12); color: #3a3346; text-shadow: 0 0 3px rgba(255,250,242,.9), 0 0 1px rgba(255,250,242,.9); }
.eventlog.faint .loglines, .eventlog.faint .loghead small { opacity: .5; transition: opacity .2s; }
.eventlog.faint:hover .loglines, .eventlog.faint:hover .loghead small { opacity: 1; }
.eventlog.faint .loggrip, .eventlog.faint .logmove { opacity: .4; }
/* At night (the dark interface) the faint log's text is light, over a dark table. */
.hud[data-ui="dark"] .eventlog.faint { background: rgba(23,18,29,.14); color: #f3ecf7; text-shadow: 0 0 3px rgba(23,18,29,.9), 0 0 1px rgba(23,18,29,.9); }
.hud[data-ui="dark"] .eventlog.faint b.who { color: var(--pc, inherit); }
.hud[data-ui="dark"] .eventlog.faint { --good: #8fe0a8; --bad: #ff9aa6; }
/* Off: the switch alone, at the corner; the toasts are back. */
.eventlog.off { width: auto; height: auto; background: none; border: 0; box-shadow: none; }
.eventlog.off .loglines, .eventlog.off .loggrip, .eventlog.off .loghead small, .eventlog.off .logmove, .eventlog.off .logshort { display: none; }
.eventlog.off .loghead { padding: 0; }
.eventlog.off .logtoggle { width: 36px; height: 36px; opacity: .8; }
@media (min-width: 701px) and (min-height: 481px) {
  .hud:has(> .eventlog:not(.hidden):not(.off)) > .fps { right: calc(min(var(--logw, 320px), 60vw) + 20px); }
  .hud:has(> .eventlog:not(.hidden).off) > .fps { right: 56px; }
}
@media (max-width: 700px) { .eventlog { display: none; } }
/* A short wide screen (a handheld, M-13, playtest of 2026-12-25): the log too, lower, out of the action zone;
   while two choices or more are on screen it makes room for them, and for a question, whose countdown it covered. */
@media (min-width: 701px) and (max-height: 480px) {
  .eventlog { height: min(var(--logh, 38vh), 30vh); }
  .hud:has(.actions .act + .act) > .eventlog, .hud:has(> .card.question:not(.hidden)) > .eventlog { visibility: hidden; }
}
/* The results screen (rule 7c): in debug mode, "Event log" opens the match's log on the right of
   the ranking, to read and copy. Closed, the ranking stands alone. */
.results .matchlog[hidden] { display: none; }
.results.haslog { width: min(540px, calc(var(--vw) - 32px)); }
.results.haslog .startrow { flex-wrap: wrap; }
.results.haslog .startrow button { white-space: nowrap; }
.results.withlog { width: min(980px, calc(var(--vw) - 32px)); }
.results .showlog[aria-expanded="true"] { border-color: var(--accent-edge); }
.results.withlog .resultcols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 18px; align-items: start; text-align: left; }
.results .matchlog { display: flex; flex-direction: column; min-height: 0; border: 2px solid var(--line2); border-radius: 14px; background: var(--field); }
.results .matchlog header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px 6px 12px; border-bottom: 1px solid var(--line2); }
.results .matchlog header small { font-size: 12px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); }
.results .matchlog .copylog { font-size: 13px; padding: 4px 12px; border-radius: 10px; border: 2px solid var(--line); background: var(--surface); color: var(--ink2); }
.results ol.loglines { list-style: none; margin: 0; padding: 8px 12px; max-height: min(52vh, 460px); overflow-y: auto; font-size: 13px; line-height: 1.35; display: flex; flex-direction: column; gap: 2px; }
.results ol.loglines li { display: block; padding: 0; margin: 0; border: 0; background: none; border-radius: 0; overflow-wrap: anywhere; }
.results ol.loglines li.sub { margin-left: 6px; padding-left: 8px; border-left: 2px solid var(--line2); }
.results ol.loglines b.who { color: var(--pd, inherit); font-weight: 800; }
.results ol.loglines b.delta.good { color: #2f7a4a; }
.results ol.loglines b.delta.bad { color: #b23a48; }
.hud[data-ui="dark"] .results ol.loglines b.who { color: var(--pc, inherit); }
.hud[data-ui="dark"] .results ol.loglines b.delta.good { color: #8fe0a8; }
.hud[data-ui="dark"] .results ol.loglines b.delta.bad { color: #ff9aa6; }
@media (max-width: 700px) {
  .results .resultcols { grid-template-columns: minmax(0, 1fr); }
  .results ol.loglines { max-height: 34vh; }
}
`;
