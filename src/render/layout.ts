// Where each tile sits on the table: a spiral from the outside (start) to the
// centre (finish), like a classic goose board. Pure math, no three.js.

/** A tile's place on the ground plane, and the direction the path runs there. */
export interface TileSpot {
  x: number;
  z: number;
  /** Heading of the path at this tile, in radians around the vertical axis. */
  heading: number;
}

/** Spiral shape; from data/config.json's `layout` block. */
export interface SpiralTuning {
  /** Distance between the centres of neighbouring tiles, in world units. */
  spacing: number;
  /** Distance between two turns of the spiral. */
  ringGap: number;
  /** Radius of the innermost tile (the finish). */
  innerRadius: number;
}

/**
 * Places `count` tiles on an Archimedean spiral (r = innerRadius + b·θ), evenly
 * spaced along the curve. Index 0 is the outermost tile, the last one the innermost.
 */
export function spiralLayout(count: number, t: SpiralTuning): TileSpot[] {
  const b = t.ringGap / (2 * Math.PI);
  const inward: { x: number; z: number }[] = [];
  let theta = 0;
  for (let i = 0; i < count; i++) {
    const r = t.innerRadius + b * theta;
    inward.push({ x: r * Math.cos(theta), z: r * Math.sin(theta) });
    // advance θ so the arc length to the next tile is about `spacing` (ds = sqrt(r² + b²) dθ)
    theta += t.spacing / Math.sqrt(r * r + b * b);
  }
  const outward = inward.reverse();
  return outward.map((p, i) => {
    const next = outward[Math.min(i + 1, count - 1)];
    const prev = outward[Math.max(i - 1, 0)];
    const dx = next.x - prev.x, dz = next.z - prev.z;
    return { x: p.x, z: p.z, heading: Math.atan2(dx, dz) };
  });
}

/** The radius that holds every tile of a layout. */
export function layoutRadius(spots: readonly TileSpot[]): number {
  return spots.reduce((m, s) => Math.max(m, Math.hypot(s.x, s.z)), 0);
}
