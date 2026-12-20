// The part of a figure that takes the player's colour (design/gdd/pack-format.md rule 13,
// decision of 2026-12-20): `tint` in figures.json names the colour to replace, and the mask
// says which pixels of the colour texture have it. `npm run pack` makes the mask with
// `tintMask`; the game recolours where the mask is white. Pure, no I/O.

/** The default of `tint_tolerance`: how far from the tint a pixel may be and still be recoloured. */
export const TINT_TOLERANCE = 30;

/** A `#rrggbb` colour as 0–255 channels. */
export function parseHex(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Luma and the two chroma differences (YCbCr, 0–255 scale) of an RGB colour. */
function ycc(r: number, g: number, b: number): [number, number, number] {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  return [y, 0.564 * (b - y), 0.713 * (r - y)];
}

/** How much brightness counts against chroma: the shirt's folds and shadows stay in the mask. */
const LUMA_WEIGHT = 0.35;

/**
 * The mask of the pixels near `tint`: one byte per pixel of `rgba` (4 bytes a pixel), 255 where
 * the colour matches, 0 where it does not, and a soft edge between. `tolerance` (1–100) widens
 * the match; the distance weighs the hue more than the brightness, so the same cloth in light
 * and in shadow is taken, a different colour of the same brightness is not.
 */
export function tintMask(rgba: Uint8Array, tint: readonly [number, number, number], tolerance = TINT_TOLERANCE): Uint8Array {
  const [ty, tcb, tcr] = ycc(tint[0], tint[1], tint[2]);
  const inner = tolerance * 0.8, outer = tolerance * 1.25;
  const out = new Uint8Array(rgba.length / 4);
  for (let p = 0, i = 0; i < rgba.length; p++, i += 4) {
    if (rgba[i + 3] < 8) continue; // a transparent pixel is no cloth
    const [y, cb, cr] = ycc(rgba[i], rgba[i + 1], rgba[i + 2]);
    const d = Math.hypot((y - ty) * LUMA_WEIGHT, cb - tcb, cr - tcr);
    out[p] = d <= inner ? 255 : d >= outer ? 0 : Math.round(255 * (outer - d) / (outer - inner));
  }
  return out;
}
