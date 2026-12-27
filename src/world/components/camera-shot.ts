// The camera's shots (design/gdd/camera.md, rule 10): where the eye goes, and the way there and
// back. A shot is planned before it starts: the eye stays over the table, off the statue, with its
// subject in sight, and never so low that the edge of the world shows. No such place, no shot.
// Pure geometry on plain points; the scene (board-scene.ts) asks and draws.

import type { ShotKind } from '../../play/camera-shots';

/** A point of the scene, y up. */
export interface Point { readonly x: number; readonly y: number; readonly z: number }
/** What the camera shows: where it is, where it looks, and how far that is (for the fog). */
export interface Pose { readonly eye: Point; readonly look: Point; readonly range: number }

/** One shot's shape (data/config.json, `camera_shots.kinds`). */
export interface ShotShape {
  /** Real seconds from its start to the way back. */
  readonly seconds: number;
  /** How fast the table and the match go meanwhile: 1 as always, 0.5 at half speed. */
  readonly slow: number;
  /** The eye's distance across from its subject, and its height, in table units. */
  readonly distance: number;
  readonly height: number;
  /** Radians the eye turns around its subject while it lasts. */
  readonly turn: number;
}
/** What every shot keeps to. */
export interface ShotBounds {
  readonly inSeconds: number;
  readonly outSeconds: number;
  /** How far past the outermost tiles' centres the eye may go: the table's edge, before any scenery. */
  readonly edge: number;
  /** The farthest ground on screen, in table radii from the eye: nearer than the end of the ground. */
  readonly viewReach: number;
}
/** The place the shots play in. */
export interface Arena {
  /** The outermost tile's distance from the centre. */
  readonly radius: number;
  /** The camera's vertical view, in degrees. */
  readonly fov: number;
  /** The statue at the centre as a cylinder, or null. */
  readonly statue: { readonly radius: number; readonly height: number } | null;
}
/** A shot that holds: the eye around `centre`, from `yaw` on. */
export interface ShotPlan { readonly centre: Point; readonly yaw: number; readonly turn: number; readonly distance: number; readonly height: number }

const SAMPLES = 8;
const STATUE_MARGIN = 0.4;
const ROUNDING = 1e-6;
/** From here in a pawn touches the object of its tile; from here out it is clear of it. */
const ROOM_FULL = 0.45;
const ROOM_NONE = 0.9;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const mix = (a: Point, b: Point, k: number): Point => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
const ease = (k: number): number => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The eye of a plan at `share` (0–1) of its turn. */
export function eyeAt(p: ShotPlan, share: number): Point {
  const a = p.yaw + p.turn * share;
  return { x: p.centre.x + Math.sin(a) * p.distance, y: p.height, z: p.centre.z + Math.cos(a) * p.distance };
}

/** The steepness, in radians below level, from which nothing past the ground's `viewReach` shows. */
export function steepness(eyeHeight: number, arena: Arena, bounds: ShotBounds): number {
  return arena.fov / 2 * Math.PI / 180 + Math.atan(eyeHeight / (arena.radius * bounds.viewReach));
}

/** Where to look from `eye` to have `subject` in sight without showing the edge of the world: at it, or lower. */
export function aim(eye: Point, subject: Point, arena: Arena, bounds: ShotBounds): Point {
  const across = Math.hypot(subject.x - eye.x, subject.z - eye.z), least = eye.y - across * Math.tan(steepness(eye.y, arena, bounds));
  return subject.y <= least ? subject : { x: subject.x, y: least, z: subject.z };
}

/** True when the straight line from `a` to `b` keeps off the statue. */
export function clearOfStatue(a: Point, b: Point, arena: Arena): boolean {
  const s = arena.statue;
  if (!s) return true;
  for (let i = 0; i <= SAMPLES * 4; i++) {
    const p = mix(a, b, i / (SAMPLES * 4));
    if (Math.hypot(p.x, p.z) < s.radius + STATUE_MARGIN && p.y < s.height + STATUE_MARGIN) return false;
  }
  return true;
}

/**
 * The plan of a shot around `centre`, or null when no place is good: the nearest direction to `yaw`
 * from which the whole turn stays over the table and every point of `sights` is seen past the statue.
 * @param from where the camera is now: the way in keeps off the statue too.
 * @param onStatue the statue is the subject, so it may stand in the way of nothing.
 */
export function planShot(from: Point, yaw: number, centre: Point, sights: readonly Point[], shape: ShotShape, arena: Arena, bounds: ShotBounds, onStatue = false): ShotPlan | null {
  const limit = arena.radius + bounds.edge;
  for (const turnShare of [1, 0.5, 0]) for (const reach of [1, 0.85, 0.7]) for (let i = 0; i <= SAMPLES * 2; i++) {
    const off = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI / SAMPLES;
    const across = Math.min(shape.distance * reach, onStatue ? limit : Infinity);
    // Raised until its subject can be at the middle of the screen (the rise lowers the edge of the world too).
    let height = shape.height;
    for (let k = 0; k < 12; k++) height = Math.max(height, centre.y + across * Math.tan(steepness(height, arena, bounds)));
    for (const sign of turnShare === 0 ? [1] : [1, -1]) {
      const plan: ShotPlan = { centre, yaw: yaw + off, turn: shape.turn * turnShare * sign, distance: across, height };
      const eyes = Array.from({ length: SAMPLES + 1 }, (_, n) => eyeAt(plan, n / SAMPLES));
      if (eyes.some(e => Math.hypot(e.x, e.z) > limit + ROUNDING)) continue;
      if (!onStatue && !eyes.every(e => sights.every(s => clearOfStatue(e, s, arena)))) continue;
      if (!clearOfStatue(from, eyes[0], arena)) continue;
      return plan;
    }
  }
  return null;
}

/**
 * The tile nearest to a pawn at `at` and how much of its object must go to leave the pawn room, 0–1:
 * all of it where the pawn stands, nothing a tile away.
 */
export function roomAt(at: { readonly x: number; readonly z: number }, tiles: readonly { readonly x: number; readonly z: number }[]): { tile: number; share: number } {
  let tile = -1, near = Infinity;
  tiles.forEach((t, i) => { const d = Math.hypot(t.x - at.x, t.z - at.z); if (d < near) { near = d; tile = i; } });
  return { tile, share: 1 - ease((near - ROOM_FULL) / (ROOM_NONE - ROOM_FULL)) };
}

/** A shot under way: in from where the camera was, held, and back to where it follows. */
export class CameraShot {
  private t: number;
  private outFrom: Pose | null = null;
  private outAt = 0;
  private now: Pose;
  private outClose = 0;

  /**
   * @param from the camera when it starts.
   * @param subject what it looks at, where it is now.
   * @param delay seconds to wait first, the camera still following.
   */
  constructor(readonly kind: ShotKind, private readonly plan: ShotPlan, private readonly shape: ShotShape, private readonly arena: Arena,
    private readonly bounds: ShotBounds, private from: Pose, private readonly subject: () => Point, delay = 0) {
    this.t = -delay;
    this.now = from;
  }

  /** How fast the table and the match go now. */
  get timeScale(): number { return this.t >= 0 && !this.outFrom ? this.shape.slow : 1; }
  /** How close the camera is to its shot: 0 where it follows, 1 in the shot. */
  get closeness(): number {
    if (this.outFrom) return this.outClose * (1 - ease((this.t - this.outAt) / this.bounds.outSeconds));
    return this.t < 0 ? 0 : ease(this.t / this.bounds.inSeconds);
  }
  /** True from its first move to the start of the way back. */
  get holding(): boolean { return this.t >= 0 && !this.outFrom; }
  /** True when the camera is back: the shot is over. */
  get done(): boolean { return this.outFrom !== null && this.t - this.outAt >= this.bounds.outSeconds; }

  /** Turns back now, from wherever it is; a shot still waiting never starts. */
  end(): void {
    if (this.outFrom) return;
    this.outClose = this.closeness;
    this.outFrom = this.now;
    this.outAt = this.t < 0 ? -Infinity : this.t;
  }

  /** Moves on by `dt` real seconds and gives the camera, `follow` being where it would be without the shot. */
  step(dt: number, follow: Pose): Pose {
    this.t += dt;
    if (!this.outFrom && this.t >= this.shape.seconds) this.end();
    if (this.outFrom) return this.now = blend(this.outFrom, follow, ease((this.t - this.outAt) / this.bounds.outSeconds));
    if (this.t < 0) { this.from = follow; return this.now = follow; }
    const eye = eyeAt(this.plan, ease(this.t / this.shape.seconds)), look = aim(eye, this.subject(), this.arena, this.bounds);
    return this.now = blend(this.from, { eye, look, range: distance(eye, look) }, ease(this.t / this.bounds.inSeconds));
  }
}

function blend(a: Pose, b: Pose, k: number): Pose {
  return { eye: mix(a.eye, b.eye, k), look: mix(a.look, b.look, k), range: lerp(a.range, b.range, k) };
}
