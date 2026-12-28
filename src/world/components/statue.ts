// The statue at the centre of the table (GDD 35 rules 27g–27j): an actor's figure, very tall,
// seen from every side. Its procedural fox can share the same animation with a detailed model.
// Drawing only: it reads the match through the board, never the director.
// - It turns toward the player of the turn (at once with reduced motion).
// - Its fox leaps off the pedestal at the prey when its actor strikes, and lands back on it.
// - Where it stands in front of a pawn it opens a round hole, so no pawn is ever hidden.

import * as THREE from 'three';
import { freeMiniature, type Miniature } from './detailed-miniatures';
import { bakeColored } from '../systems/static-batch';

/** The most pawns a hole is opened for: the seats of a match. */
export const MAX_HOLES = 8;


/** The pedestal's widest radius before scaling. */
export const PEDESTAL_RADIUS = 1.0;

/** How much wider than tall, at most, the statue is scaled: a short monument reads better stocky. */
const STOCKY = 1.4;

const COLORS = {
  stone: '#b8b0a2', stoneDark: '#9c9486', stoneTop: '#cfc8bb',
  fur: '#d9692b', furDark: '#b8521c', cream: '#f4ecdc', paw: '#3b2a20', ink: '#1b1410',
  egg: '#f6f1e4', gold: '#f2b51d', eye: '#ffc83a',
} as const;

function part(geo: THREE.BufferGeometry, color: string, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): THREE.Mesh {
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  m.position.set(...at);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  return m;
}

/** The top of the pedestal before scaling: where the fox stands, and what it leaps from. */
const PEDESTAL_TOP = 1.41;

/** The leap, as shares of its time: crouching until `off`, in the air until `land`, then settling. */
const LEAP = { off: 0.28, land: 0.84, squash: 0.2, lean: 0.75 } as const;

/**
 * The fall: over on her side, seen from the front, by the share `land` of its time, then one small
 * bounce; how far she turns, slides and rests over the pedestal's top (figure units).
 */
const FALL = { land: 0.7, turn: 1.72, bounce: 0.13, slide: 2, rest: 0.42 } as const;

/** A statue's two parts: what stays still and what leaps. */
export interface StatueFigure { readonly pedestal: THREE.Group; readonly fox: THREE.Group }

type Point = [number, number, number];

/** A limb from `a` to `b`, `ra` thick at `a` and `rb` at `b`. */
function limb(a: Point, b: Point, ra: number, rb: number, color: string, seg = 6): THREE.Mesh {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from);
  const m = part(new THREE.CylinderGeometry(rb, ra, way.length(), seg), color, [0, 0, 0]);
  m.position.copy(from).addScaledVector(way, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
  return m;
}

/** A rounded joint, or a paw when stretched by `scale`. */
function knob(at: Point, r: number, color: string, scale: Point = [1, 1, 1]): THREE.Mesh {
  return part(new THREE.IcosahedronGeometry(r, 1), color, at, [0, 0, 0], scale);
}

/** An egg standing at `at` (its middle), `r` wide: rounder below, pointed above. */
function egg(at: Point, r: number, color: string, tilt = 0): THREE.Mesh {
  const geo = new THREE.SphereGeometry(r, 8, 7);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (p.getY(i) > 0 ? 1.55 : 1.05));
  geo.computeVertexNormals();
  return part(geo, color, at, [0, 0, tilt]);
}

/**
 * The fox as a smug thief: a golden egg held up on one paw, the other on its hip, a foot on a
 * stolen egg, the head cocked, the tail curling up behind. It stands on a stepped stone
 * pedestal: low-poly, flat faces, facing +Z, its pedestal on the ground at the origin.
 */
export function foxFigure(includeEgg = true): StatueFigure {
  const pedestal = new THREE.Group();
  const cyl = (top: number, bottom: number, h: number, seg = 8): THREE.CylinderGeometry => new THREE.CylinderGeometry(top, bottom, h, seg);
  // The pedestal, three steps of stone.
  pedestal.add(part(cyl(0.95, 1.0, 0.35), COLORS.stoneDark, [0, 0.175, 0]));
  pedestal.add(part(cyl(0.72, 0.78, 0.9), COLORS.stone, [0, 0.8, 0]));
  pedestal.add(part(cyl(0.82, 0.82, 0.16), COLORS.stoneTop, [0, 1.33, 0]));
  // The stolen egg under its foot stays here when the fox leaps.
  if (includeEgg) pedestal.add(egg([0.36, 1.7, 0.38], 0.29, COLORS.egg));
  const g = new THREE.Group();
  // The leg it stands on, and the one with its foot on the stolen egg.
  g.add(limb([-0.24, 3.4, 0], [-0.4, 2.5, 0.12], 0.32, 0.2, COLORS.fur), knob([-0.4, 2.5, 0.12], 0.2, COLORS.fur));
  g.add(limb([-0.4, 2.5, 0.12], [-0.36, 1.55, -0.1], 0.18, 0.13, COLORS.paw), part(new THREE.BoxGeometry(0.32, 0.18, 0.52), COLORS.paw, [-0.36, 1.5, 0.05]));
  g.add(limb([0.24, 3.4, 0.05], [0.52, 3.1, 0.85], 0.32, 0.2, COLORS.fur), knob([0.52, 3.1, 0.85], 0.21, COLORS.fur));
  g.add(limb([0.52, 3.1, 0.85], [0.38, 2.28, 0.4], 0.18, 0.13, COLORS.paw), part(new THREE.BoxGeometry(0.32, 0.18, 0.52), COLORS.paw, [0.38, 2.2, 0.52], [0.15, 0, 0]));
  // The body: hips pushed to one side, the chest out, cream down the front.
  g.add(knob([-0.05, 3.5, 0], 0.55, COLORS.fur, [1, 0.8, 0.9]));
  g.add(limb([-0.06, 3.5, 0], [0.05, 5.2, 0.12], 0.5, 0.56, COLORS.fur, 8), knob([0.05, 5.2, 0.12], 0.56, COLORS.fur, [1.1, 0.65, 0.9]));
  g.add(part(new THREE.SphereGeometry(0.46, 7, 5), COLORS.cream, [0, 4.5, 0.42], [0.06, 0, -0.06], [0.85, 1.9, 0.8]));
  // The tail: out behind, then up in a big curl, its tip cream.
  const tail: [Point, number, string][] = [
    [[-0.05, 3.35, -0.35], 0.16, COLORS.fur], [[-0.35, 2.75, -0.85], 0.3, COLORS.fur], [[-0.9, 2.85, -1.15], 0.42, COLORS.fur],
    [[-1.3, 3.5, -1.2], 0.5, COLORS.fur], [[-1.35, 4.3, -1.1], 0.46, COLORS.cream], [[-1.05, 4.95, -1.0], 0.26, COLORS.cream], [[-0.7, 5.2, -0.95], 0.04, COLORS.cream],
  ];
  tail.forEach(([at, r, color], i) => {
    g.add(knob(at, r, color));
    if (i > 0) g.add(limb(tail[i - 1][0], at, tail[i - 1][1], r, tail[i - 1][2], 7));
  });
  // One paw on its hip, the elbow out.
  g.add(knob([-0.5, 5.2, 0.12], 0.28, COLORS.fur), limb([-0.5, 5.2, 0.12], [-1.25, 4.5, -0.1], 0.22, 0.17, COLORS.fur), knob([-1.25, 4.5, -0.1], 0.18, COLORS.fur));
  g.add(limb([-1.25, 4.5, -0.1], [-0.62, 3.8, 0.22], 0.16, 0.13, COLORS.paw), knob([-0.58, 3.76, 0.24], 0.2, COLORS.paw));
  // The other holds the golden egg up beside its head.
  g.add(knob([0.6, 5.2, 0.12], 0.28, COLORS.fur), limb([0.6, 5.2, 0.12], [1.3, 4.7, 0.45], 0.22, 0.17, COLORS.fur), knob([1.3, 4.7, 0.45], 0.18, COLORS.fur));
  g.add(limb([1.3, 4.7, 0.45], [1.6, 5.6, 0.7], 0.16, 0.13, COLORS.paw), knob([1.6, 5.68, 0.72], 0.26, COLORS.paw, [1.2, 0.5, 1.2]));
  g.add(egg([1.6, 6.18, 0.72], 0.42, COLORS.gold, -0.12));
  g.add(limb([0.06, 5.4, 0.14], [0.08, 6.1, 0.22], 0.42, 0.32, COLORS.fur, 8));
  g.add(foxHead());
  return { pedestal, fox: g };
}

/** The head, cocked toward the golden egg: cream cheeks, a long snout, half-closed amber eyes, a fang. */
function foxHead(): THREE.Group {
  const h = new THREE.Group();
  h.add(part(new THREE.IcosahedronGeometry(0.6, 1), COLORS.fur, [0, 0, 0], [0, 0, 0], [1.05, 0.9, 0.95]));
  for (const side of [-1, 1]) {
    h.add(knob([side * 0.36, -0.2, 0.24], 0.3, COLORS.cream, [1, 0.85, 1]));
    h.add(part(new THREE.ConeGeometry(0.24, 0.5, 5), COLORS.cream, [side * 0.58, -0.24, 0.12], [0, 0, -side * 1.95])); // the cheek's tuft
    h.add(part(new THREE.SphereGeometry(0.13, 6, 5), COLORS.eye, [side * 0.27, 0.12, 0.48], [0, 0, side * 0.35], [1.25, 0.75, 0.6]));
    h.add(part(new THREE.SphereGeometry(0.06, 5, 4), COLORS.ink, [side * 0.25, 0.11, 0.56]));
    h.add(part(new THREE.BoxGeometry(0.32, 0.08, 0.16), COLORS.furDark, [side * 0.26, 0.23, 0.46], [0, 0, side * 0.38])); // the sly brow
    h.add(part(new THREE.ConeGeometry(0.26, 0.75, 5), COLORS.fur, [side * 0.36, 0.7, -0.05], [0, 0, -side * 0.25]));
    h.add(part(new THREE.ConeGeometry(0.13, 0.36, 5), COLORS.paw, [side * 0.415, 0.915, -0.05], [0, 0, -side * 0.25]));
  }
  h.add(part(new THREE.CylinderGeometry(0.09, 0.3, 0.8, 6), COLORS.fur, [0, -0.08, 0.8], [Math.PI / 2, 0, 0]));
  h.add(part(new THREE.ConeGeometry(0.24, 0.7, 6), COLORS.cream, [0, -0.2, 0.74], [Math.PI / 2, 0, 0])); // the jaw
  h.add(part(new THREE.SphereGeometry(0.11, 6, 4), COLORS.ink, [0, -0.03, 1.22]));
  h.add(part(new THREE.ConeGeometry(0.045, 0.16, 4), COLORS.egg, [-0.14, -0.27, 0.92], [Math.PI, 0, 0]));
  h.position.set(0.1, 6.4, 0.3);
  h.rotation.set(0.08, 0.12, -0.16);
  return h;
}

/** A hole in the statue: where on the drawing buffer (pixels), its radius there, and the pawn's view depth. */
export interface Hole { x: number; y: number; r: number; depth: number }

/**
 * The statue: two meshes (pedestal and fox), their colours baked, one shader that cuts the holes and
 * adds the night glow. `update` turns it and plays its leap; `setHoles` takes the pawns' holes each frame.
 */
export class Statue {
  readonly object = new THREE.Group();
  private readonly pedestal: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly fox = new THREE.Group();
  private readonly classicFox: Miniature;
  private detailFox: Miniature | null = null;
  private readonly holes = { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) };
  private readonly holeCount = { value: 0 };
  private readonly glow = { value: 0 };
  /** GDD 36 rule 12: seconds into the reeling from a blow (-1: none) and how hard it was (0–1); the fall, -1 while it stands. */
  private reel = -1;
  private force = 0;
  private fallen = -1;
  private yaw = 0;
  private wantYaw: number | null = null;
  /** Seconds into the leap, or -1 when it stands. */
  private react = -1;
  private leapFrom = 0;
  private leapYaw = 0;
  private readonly baseScale: number;
  /** The figure's own height before scaling: the ground to the tips of the ears. */
  private readonly figureHeight: number;
  /** The scale across: the pedestal stays inside the innermost ring of tiles. */
  private readonly wideScale: number;

  /**
   * @param height the statue's height in table units (GDD 35 rule 27g)
   * @param footRadius the widest the pedestal may be, so it stays off the innermost tiles
   * @param tuning turn speed and leap (data/config.json `statue`)
   */
  constructor(height: number, footRadius: number, private readonly tuning: { turnSpeed: number; leapSeconds: number; leapDistance: number; leapHeight: number; hitSeconds: number; fallSeconds: number }, includeEgg = true) {
    const bake = (part: THREE.Group): THREE.BufferGeometry => {
      const geo = bakeColored(part);
      part.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      return geo;
    };
    const figure = foxFigure(includeEgg);
    // The fox's own origin is under its feet, so it crouches and leans from there.
    const foxGeo = bake(figure.fox).translate(0, -PEDESTAL_TOP, 0);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    material.onBeforeCompile = shader => {
      shader.uniforms.holes = this.holes;
      shader.uniforms.holeCount = this.holeCount;
      shader.uniforms.nightGlow = this.glow;
      shader.vertexShader = 'varying float vViewDepth;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\n  vViewDepth = -mvPosition.z;');
      shader.fragmentShader = `varying float vViewDepth;\nuniform vec4 holes[${MAX_HOLES}];\nuniform int holeCount;\nuniform float nightGlow;\n` + shader.fragmentShader
        .replace('void main() {', `void main() {
  // GDD 35 rule 27i: a round hole where the statue stands in front of a pawn; a soft, dithered edge.
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    if (i >= holeCount) break;
    vec4 h = holes[i];
    float d = distance(gl_FragCoord.xy, h.xy);
    if (d < h.z && vViewDepth < h.w) {
      float edge = clamp((d - h.z * 0.75) / (h.z * 0.25), 0.0, 1.0);
      float noise = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
      if (noise >= edge) discard;
    }
  }`)
        .replace('#include <opaque_fragment>', '  outgoingLight += diffuseColor.rgb * nightGlow;\n#include <opaque_fragment>');
    };
    foxGeo.computeBoundingBox();
    this.figureHeight = foxGeo.boundingBox!.max.y + PEDESTAL_TOP;
    this.baseScale = height / this.figureHeight;
    // A statue the view keeps short stands stockier, up to the room the innermost tiles leave.
    this.wideScale = Math.min(this.baseScale * STOCKY, Math.max(0.2, footRadius) / PEDESTAL_RADIUS);
    this.pedestal = new THREE.Mesh(bake(figure.pedestal), material);
    this.classicFox = new THREE.Mesh(foxGeo, material);
    this.fox.add(this.classicFox);
    this.fox.position.y = PEDESTAL_TOP;
    this.object.add(this.pedestal, this.fox);
    this.object.scale.set(this.wideScale, this.baseScale, this.wideScale);
    this.object.name = 'statue';
  }

  /** The statue's height in table units. */
  get height(): number { return this.figureHeight * this.baseScale; }

  /** Turns toward the point (x, z) of the table: the player of the turn. */
  lookAt(x: number, z: number): void {
    if (Math.hypot(x, z) < 1e-3 || this.fallen >= 0) return;
    this.wantYaw = Math.atan2(x, z);
  }

  /** The fox leaps toward the point (x, z) of the table, its prey (GDD 35 rule 27h); straight ahead without one. */
  leap(x = 0, z = 0): void {
    this.react = 0;
    this.leapFrom = this.yaw;
    this.leapYaw = Math.hypot(x, z) < 1e-3 ? this.yaw : Math.atan2(x, z);
  }

  /** The fox reels from a blow of `force` (0–1), back and to the sides (GDD 36 rule 12). */
  hit(force: number): void {
    this.reel = 0;
    this.force = Math.min(1, Math.max(0.25, force));
  }

  /** The fox topples over on her pedestal and stays down, looking at nobody any more (GDD 36 rule 12). */
  fall(): void {
    if (this.fallen >= 0) return;
    this.fallen = 0;
    this.wantYaw = null;
  }

  /** True once the fox is down (for the checks). */
  get down(): boolean { return this.fallen >= this.tuning.fallSeconds; }

  /** Once it topples, the points of the table its middle and its head are over; none while it stands. */
  get lyingOver(): THREE.Vector3[] {
    if (this.fallen < 0) return [];
    this.object.updateMatrixWorld(true);
    return [0.55, 0.9].map(share => this.fox.localToWorld(new THREE.Vector3(0, (this.figureHeight - PEDESTAL_TOP) * share, 0)));
  }

  /** Whether both parts cast and take shadows. */
  setShadows(on: boolean): void {
    for (const m of [this.pedestal, this.classicFox, this.detailFox]) if (m) m.castShadow = m.receiveShadow = on;
  }

  get foxSize(): THREE.Vector3 { return this.classicFox.geometry.boundingBox!.getSize(new THREE.Vector3()); }

  setDetailedFox(model: Miniature): void {
    if (this.detailFox) freeMiniature(this.detailFox);
    this.detailFox?.removeFromParent();
    this.detailFox = model;
    model.material.onBeforeCompile = this.classicFox.material.onBeforeCompile;
    model.castShadow = model.receiveShadow = this.classicFox.castShadow;
  }

  showDetailedFox(on: boolean): void {
    this.fox.clear();
    this.fox.add(on && this.detailFox ? this.detailFox : this.classicFox);
  }

  /** How far off the pedestal the fox is, in table units: ahead and up (for the checks). */
  get offset(): { ahead: number; up: number } {
    return { ahead: this.fox.position.z * this.wideScale, up: (this.fox.position.y - PEDESTAL_TOP) * this.baseScale };
  }

  /** The night glow: 0 by day, up to the tuning's share at night. */
  setGlow(v: number): void { this.glow.value = v; }

  /** The pawns' holes for this frame (at most MAX_HOLES). */
  setHoles(list: readonly Hole[]): void {
    const n = Math.min(MAX_HOLES, list.length);
    for (let i = 0; i < n; i++) this.holes.value[i].set(list[i].x, list[i].y, list[i].r, list[i].depth);
    this.holeCount.value = n;
  }

  /** How many holes are open this frame (for the checks). */
  get openHoles(): number { return this.holeCount.value; }

  /** The direction it faces, in radians around the vertical axis (for the checks). */
  get facing(): number { return this.yaw; }

  /** True while it turns or leaps: the table must keep drawing. */
  get moving(): boolean { return this.react >= 0 || this.reel >= 0 || (this.fallen >= 0 && !this.down) || (this.wantYaw !== null && Math.abs(angleTo(this.yaw, this.wantYaw)) > 1e-3); }

  /** Moves the turn and the leap on by `dt` seconds; `still` (reduced motion) turns at once and does not leap. */
  update(dt: number, still: boolean): void {
    if (still) { this.react = -1; this.reel = -1; }
    if (this.reel >= 0) {
      this.reel += dt;
      if (this.reel >= this.tuning.hitSeconds) this.reel = -1;
    }
    if (this.fallen >= 0) this.fallen = still ? this.tuning.fallSeconds : Math.min(this.tuning.fallSeconds, this.fallen + dt);
    if (this.react >= 0) {
      this.react += dt;
      if (this.react >= this.tuning.leapSeconds) this.react = -1;
    }
    this.pose(this.react < 0 ? 0 : this.react / this.tuning.leapSeconds);
    this.suffer();
    if (this.react >= 0) {
      // It turns to its prey while it crouches, and only after the leap back to the player of the turn.
      const k = Math.min(1, this.react / this.tuning.leapSeconds / LEAP.off);
      this.yaw = this.leapFrom + angleTo(this.leapFrom, this.leapYaw) * k * k * (3 - 2 * k);
      this.object.rotation.y = this.yaw;
    } else if (this.wantYaw !== null) {
      const delta = angleTo(this.yaw, this.wantYaw);
      const step = still ? delta : Math.sign(delta) * Math.min(Math.abs(delta), Math.max(Math.abs(delta) * this.tuning.turnSpeed * dt, 0.15 * dt));
      this.yaw += step;
      this.object.rotation.y = this.yaw;
    }
  }

  /** The fox at share `t` of its leap: crouched, out over the tiles (farthest where it is highest), back, settled. */
  private pose(t: number): void {
    const bump = (from: number, to: number): number => t <= from || t >= to ? 0 : Math.sin((t - from) / (to - from) * Math.PI);
    const air = bump(LEAP.off, LEAP.land), low = bump(0, LEAP.off) + 0.6 * bump(LEAP.land, 1);
    this.fox.position.set(0, PEDESTAL_TOP + air * this.tuning.leapHeight / this.baseScale, air * this.tuning.leapDistance / this.wideScale);
    this.fox.rotation.x = air * LEAP.lean;
    this.fox.scale.set(1 + low * LEAP.squash / 2, 1 - low * LEAP.squash, 1 + low * LEAP.squash / 2);
  }

  /** Over the pose: thrown back by a blow, shaking as it comes upright; and the fall, which it does not come back from. */
  private suffer(): void {
    this.fox.rotation.z = 0;
    if (this.reel >= 0) {
      const k = this.reel / this.tuning.hitSeconds, left = (1 - k) * (1 - k);
      this.fox.rotation.x -= this.force * 0.5 * left * Math.min(1, k * 8);
      this.fox.rotation.z = this.force * 0.22 * left * Math.sin(k * Math.PI * 7);
    }
    if (this.fallen >= 0) {
      const k = this.fallen / this.tuning.fallSeconds, t = k / FALL.land;
      const over = t < 1 ? t * t : 1 - FALL.bounce * Math.sin((k - FALL.land) / (1 - FALL.land) * Math.PI); // faster and faster, then the bounce
      this.fox.rotation.x = 0;
      this.fox.rotation.z = FALL.turn * over;
      this.fox.position.set(FALL.slide * over, PEDESTAL_TOP + FALL.rest * over, 0);
    }
  }

  /** Frees its geometry and material. */
  dispose(): void {
    this.pedestal.geometry.dispose();
    freeMiniature(this.classicFox);
    if (this.detailFox) freeMiniature(this.detailFox);
    this.object.removeFromParent();
  }
}

/** The signed shortest turn from angle `a` to angle `b`, in (−π, π]. */
export function angleTo(a: number, b: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * The hole for a pawn standing at `world`: where it falls on a drawing buffer of `width` × `height`
 * pixels seen by `camera`, how wide (`radius` table units around it), and its view depth.
 * Null when the pawn is behind the camera.
 */
export function holeFor(world: THREE.Vector3, camera: THREE.PerspectiveCamera, width: number, height: number, radius: number): Hole | null {
  const view = world.clone().applyMatrix4(camera.matrixWorldInverse);
  const depth = -view.z;
  if (depth <= camera.near) return null;
  const ndc = world.clone().project(camera);
  const pxPerUnit = height / 2 / (Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * depth);
  return { x: (ndc.x * 0.5 + 0.5) * width, y: (ndc.y * 0.5 + 0.5) * height, r: radius * pxPerUnit, depth };
}
