// The focus moved with the arrows or the d-pad (design/gdd/accessibility.md, GDD 24 rules 7c and 9):
// which controls it goes among, from which it starts, and what left, right and the confirm button
// do on a slider or a list. Where it goes is `focusTowards` (gamepad.ts); here is the page.

import { focusTowards, type Dir } from '../play/gamepad';

const CONTROLS = 'button, select, input, textarea, a[href], summary, [tabindex="0"]';
/** How far a press scrolls a panel that has more to read and no control that way, in pixels. */
const READ_ON = 120;
/** Minutes a press moves an hour: one by one would take the evening. */
const HOUR_STEP = 15;

/** True when an element is on screen and can be used. */
export function usable(e: Element | null): e is HTMLElement {
  return e instanceof HTMLElement && !(e as HTMLButtonElement).disabled && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
}

/** The screen or the panel over everything else, or null at the table. */
export function overlayOf(root: HTMLElement): HTMLElement | null {
  let top: HTMLElement | null = null, z = -1;
  for (const e of root.querySelectorAll<HTMLElement>('.screen, .lookpanel')) {
    if (!e.getClientRects().length) continue;
    // The panels inside a screen are over it; else the higher layer, and the later one of the same.
    const layer = top?.contains(e) ? Infinity : Number(getComputedStyle(e).zIndex) || 0;
    if (layer >= z) { top = e; z = layer; }
  }
  return top;
}

/** What the player must choose from at the table: the fan of cards, or a card's answers. */
export function choicesOf(root: HTMLElement): HTMLElement | null {
  for (const sel of ['.hand .fan', '.card .opts', '.actions']) {
    const e = root.querySelector<HTMLElement>(sel);
    if (e && [...e.querySelectorAll('.pcard, .opt')].some(usable)) return e;
  }
  return null;
}

/** What the table asks the player now: the roll, an answer, a card to play; null when it asks nothing. */
export function askOf(root: HTMLElement): HTMLElement | null {
  return [...root.querySelectorAll<HTMLElement>('.roll, .pcard, .card .opts button, .actions .act')].find(usable) ?? null;
}

/** Where the focus moves now: the panel on top, what there is to choose, or the whole table. */
export const scopeOf = (root: HTMLElement): HTMLElement => overlayOf(root) ?? choicesOf(root) ?? root;

const controls = (scope: HTMLElement): HTMLElement[] => [...scope.querySelectorAll(CONTROLS)].filter(usable);
/** True for a field one writes in. */
export const typed = (e: Element): boolean => e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && ['text', 'search', 'url'].includes(e.type));
/** The box a control is reached by: a switch's or a slider's whole line, its words included, so that a list of them is one column. */
const boxOf = (e: HTMLElement): DOMRect => (e.matches('input, select') ? e.closest('label') ?? e : e).getBoundingClientRect();
const inView = (e: HTMLElement): boolean => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; };

/** The control the focus starts from: the screen's main button if it is in view, else the first one that is. */
export function startOf(scope: HTMLElement): HTMLElement | null {
  const list = controls(scope), seen = list.filter(inView);
  return seen.find(e => e.matches('.primary')) ?? seen.find(e => !typed(e)) ?? list[0] ?? null;
}

/** The part of a panel that scrolls, or null when all of it is on screen. */
export function scrollerOf(scope: HTMLElement): HTMLElement | null {
  const inside = [scope, ...scope.querySelectorAll<HTMLElement>('.panel, .lookcard, .lookgrids')];
  return inside.find(e => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) ?? null;
}

const tell = (e: HTMLElement, ...types: string[]): void => { for (const t of types) e.dispatchEvent(new Event(t, { bubbles: true })); };

/** Left and right on a control that holds a value: a step of the slider, the next entry of the list. False when it holds none. */
function change(e: HTMLElement, by: 1 | -1): boolean {
  if (e instanceof HTMLSelectElement) {
    const to = Math.min(e.options.length - 1, Math.max(0, e.selectedIndex + by));
    if (to !== e.selectedIndex) { e.selectedIndex = to; tell(e, 'input', 'change'); }
    return true;
  }
  if (!(e instanceof HTMLInputElement) || !['range', 'number', 'time'].includes(e.type)) return false;
  const before = e.value, n = e.type === 'time' ? HOUR_STEP : 1;
  if (by > 0) e.stepUp(n); else e.stepDown(n);
  if (e.value !== before) tell(e, 'input', 'change');
  return true;
}

/** Moves the focus one step towards `dir`, or changes the value of the slider or the list it is on. */
export function moveFocus(root: HTMLElement, dir: Dir): void {
  const scope = scopeOf(root), list = controls(scope), at = list.indexOf(document.activeElement as HTMLElement);
  if (at < 0) { startOf(scope)?.focus(); return; }
  const across = dir === 'left' || dir === 'right';
  if (across && change(list[at], dir === 'right' ? 1 : -1)) return;
  const boxes = list.map(boxOf);
  // The bars that stay at the top and the bottom cover what scrolls: up and down go through all of that first.
  const pinned = (e: HTMLElement): boolean => e.closest('.pinned') !== null;
  const flow = across || pinned(list[at]) ? [] : list.map((e, i) => i).filter(i => !pinned(list[i]));
  const inFlow = flow.length ? flow[focusTowards(flow.map(i => boxes[i]), flow.indexOf(at), dir, false)] : at;
  let to = inFlow !== at ? inFlow : focusTowards(boxes, at, dir, false);
  if (to === at && !across) {
    // No control that way: the panel may have more to read.
    const s = scrollerOf(scope), was = s?.scrollTop;
    s?.scrollBy({ top: dir === 'down' ? READ_ON : -READ_ON, behavior: 'instant' });
    if (s && s.scrollTop !== was) return;
    to = focusTowards(boxes, at, dir);
  }
  list[to].focus();
  list[to].scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** The confirm button on the focused control: a click, or the next entry of a list. */
export function useControl(e: HTMLElement): void {
  if (e instanceof HTMLSelectElement) {
    e.selectedIndex = (e.selectedIndex + 1) % e.options.length;
    tell(e, 'input', 'change');
  } else e.click();
}
