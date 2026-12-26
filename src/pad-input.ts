// The gamepads of the page (design/gdd/accessibility.md, GDD 24 rule 7): reads them once a step,
// turns their presses into the game's keys and the moves of the focus, and says which pad's
// symbols the screen shows. What a pad says and what a press means is in play/gamepad.ts.

import { PadReader, padStyleOf, readPad, type PadChoice, type PadStyle, type PadTuning } from './play/gamepad';
import { askOf, moveFocus, overlayOf, scopeOf, scrollerOf, startOf, typed, usable, useControl } from './ui/focus-nav';

/** What the options say of the pad (rule 7f). */
export interface PadSeen {
  /** The name the browser gives it; null when it sees none. */
  readonly name: string | null;
  readonly standard: boolean;
  /** What is pressed now, by the browser's numbers: it tells why a pad does nothing. */
  readonly pressed: string;
}

export interface PadHooks {
  /** The setting: the symbols of the pad's maker, or always one's. */
  choice(): PadChoice;
  /** A key pressed by the pad, for this step. */
  press(code: string): void;
  /** The right stick at the table, for `dt` seconds. */
  look(x: number, y: number, dt: number): void;
  /** Something was pressed on a pad. */
  used(): void;
}

export class PadInputs {
  private readonly readers = new Map<number, PadReader>();
  /** The pad used last: its symbols are shown. */
  private id: string | null = null;
  /** What the table asked the player in the last step: the roll, or a card. */
  private ask: HTMLElement | null = null;

  constructor(private readonly root: HTMLElement, private readonly tuning: PadTuning, private readonly hooks: PadHooks) {
    addEventListener('gamepadconnected', e => this.show(e.gamepad.id));
    addEventListener('gamepaddisconnected', e => { if (e.gamepad.id === this.id) this.hide(); });
  }

  private style(id: string): PadStyle { const c = this.hooks.choice(); return c === 'auto' ? padStyleOf(id) : c; }

  /** True while the screen shows a pad's symbols. */
  get shown(): boolean { return this.id !== null; }

  /** Shows the symbols of the pad `id`. */
  private show(id: string): void { this.id = id; this.root.dataset.pad = this.style(id); }

  /** The keyboard or the mouse is in use: the keys' symbols come back. */
  hide(): void { if (this.id === null) return; this.id = null; this.ask = null; delete this.root.dataset.pad; }

  /** The symbols again, after the setting changed. */
  refresh(): void { if (this.id !== null) this.show(this.id); }

  /** What the browser sees now, for the options. */
  seen(): PadSeen {
    const p = [...navigator.getGamepads?.() ?? []].find(x => x !== null);
    if (!p) return { name: null, standard: false, pressed: '' };
    const down = p.buttons.flatMap((b, i) => (b.pressed || b.value > 0.5 ? [String(i)] : []));
    const axes = p.axes.flatMap((v, i) => (Math.abs(v) > this.tuning.stickPress ? [`${i}${v > 0 ? '+' : '−'}`] : []));
    return { name: p.id, standard: p.mapping === 'standard', pressed: [...down, ...axes.map(a => `↔${a}`)].join('  ') };
  }

  /** Reads the pads: one step of `dt` seconds. */
  step(dt: number): void {
    const pads = navigator.getGamepads?.() ?? [];
    for (const i of [...this.readers.keys()]) if (!pads[i]) this.readers.delete(i);
    pads.forEach((p, i) => {
      if (!p) return;
      let reader = this.readers.get(i);
      if (!reader) this.readers.set(i, reader = new PadReader(this.tuning));
      const input = reader.step(dt, readPad(p, this.tuning), this.style(p.id));
      if (input.used) { this.show(p.id); this.hooks.used(); }
      // What was written in a field counts before the button acts, as when the mouse leaves it.
      if (input.keys.length && document.activeElement && typed(document.activeElement)) (document.activeElement as HTMLElement).blur();
      for (const k of input.keys) this.hooks.press(k);
      for (const dir of input.moves) moveFocus(this.root, dir);
      if (input.confirm) this.confirm();
      if (input.x || input.y) this.stick(input.x, input.y, dt);
    });
    if (this.shown) this.keepFocus();
  }

  /** The confirm button: the control in focus, else the screen's own answer to Enter. */
  private confirm(): void {
    const at = document.activeElement;
    if (usable(at) && scopeOf(this.root).contains(at)) useControl(at);
    else this.hooks.press('Enter');
  }

  /** The right stick: it reads on in a panel, or turns the view of the table. */
  private stick(x: number, y: number, dt: number): void {
    const over = overlayOf(this.root);
    if (over) scrollerOf(over)?.scrollBy({ top: y * this.tuning.scrollPixels * dt, behavior: 'instant' });
    else this.hooks.look(x, y, dt);
  }

  /**
   * On a screen or a panel something always has the focus, so the player sees where the pad is. At
   * the table a new question to the player (the roll, a card) takes it off whatever had it: the
   * confirm button answers, and does not press the turbo touched two turns before.
   */
  private keepFocus(): void {
    const over = overlayOf(this.root), at = document.activeElement;
    if (over) {
      this.ask = null;
      if (!usable(at) || !over.contains(at)) startOf(over)?.focus({ preventScroll: true });
      return;
    }
    const ask = askOf(this.root);
    if (ask && ask !== this.ask && at instanceof HTMLElement && this.root.contains(at) && !at.closest('.hand, .card, .actions')) at.blur();
    this.ask = ask;
  }
}
