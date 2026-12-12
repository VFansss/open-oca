// The one way the interface writes markup (ADR-0002, revised 2026-12-12): pack texts, player
// names and UI strings are plain text by construction. The `html` tag escapes every value it
// is given unless that value is itself `html` built by the engine, and `setHtml` is the only
// place in src/ that touches innerHTML (an architecture test checks it). Forgetting to escape
// a string is no longer possible: a string always reaches the page as text.

const MARK: unique symbol = Symbol('safe-html');

/** Markup built by the engine with the `html` tag; never made from a bare string. */
export interface SafeHtml { readonly [MARK]: string }

/** What a `html` template accepts: engine markup, text (escaped), numbers, nothing, or lists of these. */
export type HtmlValue = SafeHtml | string | number | false | null | undefined | readonly HtmlValue[];

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function render(v: HtmlValue): string {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return (v as readonly HtmlValue[]).map(render).join('');
  if (typeof v === 'object' && MARK in v) return (v as SafeHtml)[MARK];
  return String(v).replace(/[&<>"']/g, c => ENTITIES[c]);
}

/**
 * A template of engine markup: the literal parts are kept, every `${value}` is escaped unless
 * it is `html` already. Lists are joined; `null`, `undefined` and `false` add nothing.
 */
export function html(strings: TemplateStringsArray, ...values: readonly HtmlValue[]): SafeHtml {
  let out = strings[0];
  values.forEach((v, i) => { out += render(v) + strings[i + 1]; });
  return { [MARK]: out };
}

/** Replaces `el`'s content with engine markup: the only innerHTML write in src/. */
export function setHtml(el: Element, markup: SafeHtml): void {
  el.innerHTML = markup[MARK];
}

/** The markup as a string, for tests and comparisons. */
export function markupOf(markup: SafeHtml): string {
  return markup[MARK];
}
