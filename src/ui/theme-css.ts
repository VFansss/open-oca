// A pack theme's interface (GDD 32, rule 11): its palettes become the HUD's CSS variables,
// for the light and the dark interface, and its font a system font stack.

import type { ThemeUi, UiPalette } from '../game/pack';

/** The system font stacks a theme can name (`ui.font`): nothing is downloaded. */
export const FONT_STACKS: Readonly<Record<NonNullable<ThemeUi['font']>, string>> = {
  rounded: 'system-ui, "Segoe UI", sans-serif',
  serif: 'Georgia, "Palatino Linotype", "Book Antiqua", serif',
  mincho: '"Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", Georgia, serif',
  mono: 'ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace',
  condensed: 'Bahnschrift, "Arial Narrow", "Roboto Condensed", system-ui, sans-serif',
};

/** `#rrggbb` mixed with `b` by `k` (0 = a, 1 = b). */
export function mixHex(a: string, b: string, k: number): string {
  const p = (h: string): number[] => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

/** The CSS variables of one palette; the in-between shades are mixed from it. */
export function paletteVars(p: UiPalette): string {
  const v: Record<string, string> = {
    '--panel': p.panel, '--surface': p.surface, '--field': p.surface, '--hover': mixHex(p.surface, p.accent, 0.15),
    '--chip': mixHex(p.panel, p.line, 0.35), '--kbd': mixHex(p.surface, p.line, 0.25), '--glass': `${p.panel}eb`,
    '--ink': p.ink, '--ink2': p.ink, '--muted': p.muted, '--faint': p.muted, '--kbd-ink': p.muted,
    '--line': p.line, '--line2': mixHex(p.line, p.panel, 0.45),
    '--accent': p.accent, '--accent-ink': p.accent_ink, '--accent-edge': mixHex(p.accent, '#000000', 0.35),
    '--roll': p.roll, '--roll-ink': p.roll_ink, '--roll-edge': mixHex(p.roll, '#000000', 0.3),
    '--veil': `${p.veil}8c`, '--strong': p.ink,
  };
  return Object.entries(v).map(([k, x]) => `${k}: ${x};`).join(' ');
}

/** The stylesheet that puts a theme's interface over the HUD's own; empty without one. */
export function themeCss(ui: ThemeUi | undefined): string {
  if (!ui) return '';
  // The main menu's own family is the art bible's rounded one: another font of the theme takes its place there too.
  const font = ui.font ? ` --font: ${FONT_STACKS[ui.font]};${ui.font === 'rounded' ? '' : ` --menu-font: ${FONT_STACKS[ui.font]};`}` : '';
  const rules: string[] = [];
  if (ui.light || font) rules.push(`.hud[data-theme="own"] { ${ui.light ? paletteVars(ui.light) : ''}${font} }`);
  if (ui.dark) rules.push(`.hud[data-theme="own"][data-ui="dark"] { ${paletteVars(ui.dark)} }`);
  return rules.join('\n');
}
