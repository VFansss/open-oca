// Colour measures for theme checks (design/gdd/pack-format.md, Formulas D1–D6).
// The validator measures colours against the art bible thresholds; it never
// changes them.

/** A `#rrggbb` colour; any other form is an error. */
export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** The art bible thresholds (Section 4), in one place. */
export const COLOR_RULES = {
  /** D2: graphics contrast (dark variant vs plain tile and light panel; player vs table frame; frame vs board and background). */
  graphicsContrast: 3,
  /** GDD 32 rule 11: text on the interface (WCAG AA). */
  textContrast: 4.5,
  /** D3: a player's colour. */
  playerLightness: { min: 45, max: 70 },
  playerChroma: 35,
  /** D3: the director's grey. */
  directorChroma: 8,
  /** D3: a tile (light themes ≥ 75, dark themes ≤ 30). */
  tileLightLightness: 75,
  tileDarkLightness: 30,
  /** D4: ink share of a player's dark variant. */
  darkVariantInk: 0.35,
  /** D5: minimum distance between two player colours. */
  playerDeltaE: 20,
  /** D6: highest luminance of the forced-dark daytime sky. */
  forcedDarkSkyLuminance: 0.35,
} as const;

/** The channels of `#rrggbb` as 0–255 integers. */
export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** D1: relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(v => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** D2: contrast ratio between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const ya = luminance(a), yb = luminance(b);
  return (Math.max(ya, yb) + 0.05) / (Math.min(ya, yb) + 0.05);
}

/** D3: CIELAB (D65) of a colour: L*, a*, b* and the chroma C*. */
export function lab(hex: string): { L: number; a: number; b: number; C: number } {
  const [r, g, b] = rgb(hex).map(v => lin(v / 255));
  const x = 0.4124 * r + 0.3576 * g + 0.1805 * b;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const L = 116 * f(y) - 16;
  const A = 500 * (f(x / 0.9505) - f(y));
  const B = 200 * (f(y) - f(z / 1.089));
  return { L, a: A, b: B, C: Math.hypot(A, B) };
}

/** D4: a player's dark variant: the colour mixed with the ink, `k` of ink, per sRGB channel. */
export function darkVariant(color: string, ink: string, k: number = COLOR_RULES.darkVariantInk): string {
  const c = rgb(color), i = rgb(ink);
  return '#' + c.map((v, n) => Math.round(v * (1 - k) + i[n] * k).toString(16).padStart(2, '0')).join('');
}

/** D5: ΔE76 between two colours. */
export function deltaE(a: string, b: string): number {
  const p = lab(a), q = lab(b);
  return Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
}
