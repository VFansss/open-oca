// What leaves a panel or a card on a side, for the browser checks on narrow phones (GDD 24 rule 2).
import type { Page } from '@playwright/test';

/** A real phone with its display size turned up: the page has 307 px (BUG-018). */
export const NARROW_PHONE = 307;

/**
 * The panels and cards on show that leave the screen on a side, and what sticks out of them.
 * What a box inside the panel cuts or scrolls does not stick out; each line starts with `where`.
 */
export const stickingOut = (page: Page, where: string): Promise<string[]> => page.evaluate(at => {
  const px = (b: DOMRect): string => `${Math.round(b.left)}..${Math.round(b.right)}`;
  const name = (e: Element): string => `${e.tagName.toLowerCase()}.${e.getAttribute('class') ?? ''}`;
  return [...document.querySelectorAll('.screen .panel, .card, .detail')].filter(p => p.checkVisibility()).flatMap(p => {
    const box = p.getBoundingClientRect();
    if (!box.width) return [];
    const held = (e: Element): boolean => {
      for (let up = e.parentElement; up && up !== p; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') return true;
      return false;
    };
    const inside = [...p.querySelectorAll('*')].map(e => ({ e, b: e.getBoundingClientRect() }))
      .filter(({ e, b }) => b.width > 1 && e.checkVisibility() && (b.left < box.left - 1 || b.right > box.right + 1) && !held(e))
      .map(({ e, b }) => `${at}: ${name(e)} ${px(b)} out of ${name(p)} ${px(box)}`);
    return box.left < 0 || box.right > innerWidth ? [`${at}: ${name(p)} ${px(box)} out of the screen`, ...inside] : inside;
  });
}, where);
