// The feedback pill over a pawn: a small cream pill with sign, value and icon, in
// that order; never free text over the 3D (design/art/art-bible.md, Section 3).
// Implements design/gdd/attributes.md, Visual/Audio Requirements and Game Feel.

/** What a pill says: the applied change with its sign, and whether it is good news. */
export interface PillLook {
  text: string;
  good: boolean;
  /** The attribute's name, in the long form only (design/gdd/attributes.md, UI rule 1). */
  label?: string;
}

/**
 * The look of a change, or null when nothing changed (no pill for an applied 0). The
 * long form carries the label: for the own player on a large screen (UI rules 2–4, AC-14).
 */
export function pillLook(applied: number, label?: string, long = false): PillLook | null {
  if (applied === 0) return null;
  const look: PillLook = { text: (applied > 0 ? '+' : '−') + Math.abs(applied), good: applied > 0 };
  if (long && label) look.label = label;
  return look;
}

/** The widest a pill canvas grows for a long label; past it the label is cut with "…". */
export const PILL_MAX_WIDTH = 512;

/** The icon after the number: a named attribute icon, or the tile a move arrived on. */
export type PillIcon =
  | { kind: 'attribute'; name: string }
  | { kind: 'tile'; color: string; label: string };

/** Colours of the pill (art bible: "bene" green, "male" red, on cream). */
export interface PillColors {
  good: string;
  bad: string;
  cream: string;
  ink: string;
}

/**
 * Draws the pill on a canvas 96 high: cream body, the label in ink (long form), the
 * coloured value, the icon on the right. The canvas widens from 256 to fit a label,
 * up to PILL_MAX_WIDTH; the caller scales the sprite by the canvas width.
 */
export function drawPill(c: HTMLCanvasElement, look: PillLook, icon: PillIcon, colors: PillColors): void {
  const g = c.getContext('2d')!;
  const iconSize = 52, pad = 18, gap = 10;
  g.font = 'bold 52px system-ui, sans-serif';
  const textW = g.measureText(look.text).width;
  let label = look.label ?? '';
  g.font = '600 40px system-ui, sans-serif';
  const room = PILL_MAX_WIDTH - 4 - (pad + textW + gap + iconSize + pad) - gap;
  while (label && g.measureText(label).width > room) label = label.slice(0, -2) + '…';
  const labelW = label ? g.measureText(label).width + gap : 0;
  c.width = Math.max(256, Math.min(PILL_MAX_WIDTH, Math.ceil(pad + labelW + textW + gap + iconSize + pad + 4)));
  const w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  const pillW = Math.min(w - 4, pad + labelW + textW + gap + iconSize + pad);
  const x0 = (w - pillW) / 2, y0 = 8, pillH = h - 16;

  g.fillStyle = colors.cream;
  g.strokeStyle = colors.ink;
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(x0, y0, pillW, pillH, pillH / 2);
  g.fill();
  g.stroke();

  g.textAlign = 'left';
  g.textBaseline = 'middle';
  if (label) {
    g.font = '600 40px system-ui, sans-serif';
    g.fillStyle = colors.ink;
    g.fillText(label, x0 + pad, h / 2 + 2);
  }
  g.font = 'bold 52px system-ui, sans-serif';
  g.fillStyle = look.good ? colors.good : colors.bad;
  g.fillText(look.text, x0 + pad + labelW, h / 2 + 2);

  drawIcon(g, icon, x0 + pad + labelW + textW + gap, (h - iconSize) / 2, iconSize, colors.ink);
}

function drawIcon(g: CanvasRenderingContext2D, icon: PillIcon, x: number, y: number, s: number, ink: string): void {
  const cx = x + s / 2, cy = y + s / 2;
  if (icon.kind === 'tile') {
    // The arrival tile: an octagon in its colour with its number, like the board.
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      g.lineTo(cx + Math.cos(a) * s * 0.48, cy + Math.sin(a) * s * 0.48);
    }
    g.closePath();
    g.fillStyle = icon.color;
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 2.5;
    g.stroke();
    g.fillStyle = ink;
    g.font = `bold ${Math.round(s * 0.42)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(icon.label, cx, cy + 1);
    return;
  }
  switch (icon.name) {
    case 'heart':
      g.beginPath();
      g.moveTo(cx, cy + s * 0.38);
      g.bezierCurveTo(cx - s * 0.6, cy - s * 0.05, cx - s * 0.25, cy - s * 0.5, cx, cy - s * 0.15);
      g.bezierCurveTo(cx + s * 0.25, cy - s * 0.5, cx + s * 0.6, cy - s * 0.05, cx, cy + s * 0.38);
      g.fillStyle = '#e0606e';
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 2.5;
      g.stroke();
      return;
    case 'flame': // the rage (GDD 36 rule 7)
      g.beginPath();
      g.moveTo(cx + s * 0.05, cy - s * 0.46);
      g.bezierCurveTo(cx + s * 0.12, cy - s * 0.15, cx + s * 0.38, cy - s * 0.05, cx + s * 0.36, cy + s * 0.18);
      g.bezierCurveTo(cx + s * 0.32, cy + s * 0.52, cx - s * 0.32, cy + s * 0.52, cx - s * 0.36, cy + s * 0.18);
      g.bezierCurveTo(cx - s * 0.36, cy + s * 0.02, cx - s * 0.24, cy - s * 0.08, cx - s * 0.2, cy - s * 0.24);
      g.bezierCurveTo(cx - s * 0.1, cy - s * 0.18, cx + s * 0.02, cy - s * 0.26, cx + s * 0.05, cy - s * 0.46);
      g.fillStyle = '#e8602c';
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 2.5;
      g.stroke();
      return;
    default: // 'coin'
      g.beginPath();
      g.arc(cx, cy, s * 0.44, 0, Math.PI * 2);
      g.fillStyle = '#f2c94c';
      g.fill();
      g.strokeStyle = '#b08a2e';
      g.lineWidth = 4;
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, s * 0.28, 0, Math.PI * 2);
      g.strokeStyle = '#d9ad3c';
      g.lineWidth = 3;
      g.stroke();
  }
}
