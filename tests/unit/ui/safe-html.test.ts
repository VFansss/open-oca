import { describe, expect, it } from 'vitest';
import { html, markupOf } from '../../../src/ui/safe-html';

describe('html', () => {
  it('escapes a pack text so it reads as text, never as markup', () => {
    const name = '<img src=x onerror="alert(1)">';
    expect(markupOf(html`<b>${name}</b>`)).toBe('<b>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</b>');
  });

  it('escapes quotes inside an attribute value', () => {
    expect(markupOf(html`<p title="${`a" onclick="x`}"></p>`)).toBe('<p title="a&quot; onclick=&quot;x"></p>');
  });

  it('keeps engine markup built with html as markup', () => {
    const icon = html`<svg class="i"></svg>`;
    expect(markupOf(html`<span>${icon}</span>`)).toBe('<span><svg class="i"></svg></span>');
  });

  it('joins lists and drops null, undefined and false', () => {
    const items = ['a', '<b>'].map(x => html`<li>${x}</li>`);
    expect(markupOf(html`<ul>${items}</ul>${null}${undefined}${false}`)).toBe('<ul><li>a</li><li>&lt;b&gt;</li></ul>');
  });

  it('writes numbers as they are', () => {
    expect(markupOf(html`<b>${42}</b>`)).toBe('<b>42</b>');
  });

  it('cannot be fooled by an object that only looks like engine markup', () => {
    const fake = JSON.parse('{"html":"<script>"}') as never;
    expect(markupOf(html`${fake}`)).not.toContain('<script>');
  });
});
