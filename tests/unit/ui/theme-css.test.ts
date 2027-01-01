// design/gdd/themes.md, rule 11: a theme's interface palette and font as the HUD's CSS.
import { describe, expect, it } from 'vitest';
import { FONT_STACKS, mixHex, themeCss } from '../../../src/ui/theme-css';

const PALETTE = {
  panel: '#fbf6ec', surface: '#ffffff', ink: '#2a1a1a', muted: '#5a4a46', line: '#d8c8b0',
  accent: '#c8402e', accent_ink: '#fff8f0', roll: '#2e3a66', roll_ink: '#fff8f0', veil: '#f4e6dc',
};

describe('themeCss', () => {
  it('no interface, no rules', () => {
    expect(themeCss(undefined)).toBe('');
  });

  it('writes the light palette and the font for the light interface, the dark palette for the dark one', () => {
    const css = themeCss({ font: 'mincho', light: PALETTE, dark: { ...PALETTE, panel: '#1e1c28' } });
    const [light, dark] = css.split('\n');
    expect(light).toContain('.hud[data-theme="own"] {');
    expect(light).toContain('--panel: #fbf6ec;');
    expect(light).toContain(`--font: ${FONT_STACKS.mincho};`);
    expect(light).toContain('--accent: #c8402e;');
    expect(dark).toContain('.hud[data-theme="own"][data-ui="dark"] {');
    expect(dark).toContain('--panel: #1e1c28;');
  });

  it('the main menu keeps its own rounded lettering unless the theme brings another font', () => {
    expect(themeCss({ font: 'mono', light: PALETTE })).toContain(`--menu-font: ${FONT_STACKS.mono};`);
    expect(themeCss({ font: 'rounded', light: PALETTE })).not.toContain('--menu-font');
  });

  it('mixes two colours channel by channel', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#102030', '#102030', 0.7)).toBe('#102030');
  });
});
