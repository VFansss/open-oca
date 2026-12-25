// The statue at the centre of the table (GDD 35 rules 27g–27j): an actor's figure, very tall,
// seen from every side. Today the game builds a fox; a pack's GLB may take its place later.
// Drawing only: it reads the match through the board, never the director.
// - It turns toward the player of the turn (at once with reduced motion).
// - It gives a jolt when its actor acts.
// - Where it stands in front of a pawn it opens a round hole, so no pawn is ever hidden.

import * as THREE from 'three';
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
} as const;

function part(geo: THREE.BufferGeometry, color: string, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): THREE.Mesh {
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  m.position.set(...at);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  return m;
}

/**
 * A fox standing on its hind legs, arms open, on a stepped stone pedestal: low-poly, flat
 * faces, facing +Z, its pedestal on the ground at the origin.
 */
export function foxFigure(): THREE.Group {
  const g = new THREE.Group();
  const cyl = (top: number, bottom: number, h: number, seg = 8): THREE.CylinderGeometry => new THREE.CylinderGeometry(top, bottom, h, seg);
  // The pedestal, three steps of stone.
  g.add(part(cyl(0.95, 1.0, 0.35), COLORS.stoneDark, [0, 0.175, 0]));
  g.add(part(cyl(0.72, 0.78, 0.9), COLORS.stone, [0, 0.8, 0]));
  g.add(part(cyl(0.82, 0.82, 0.16), COLORS.stoneTop, [0, 1.33, 0]));
  // Legs: dark paws, fur above.
  for (const side of [-1, 1]) {
    g.add(part(new THREE.BoxGeometry(0.3, 0.16, 0.46), COLORS.paw, [side * 0.26, 1.49, 0.1]));
    g.add(part(cyl(0.13, 0.15, 0.7, 6), COLORS.paw, [side * 0.26, 1.9, 0]));
    g.add(part(cyl(0.2, 0.15, 1.1, 6), COLORS.fur, [side * 0.26, 2.8, 0]));
  }
  // The body, its cream chest, and the tail sweeping down to the pedestal behind.
  g.add(part(cyl(0.5, 0.62, 2.3), COLORS.fur, [0, 4.4, 0]));
  g.add(part(new THREE.SphereGeometry(0.46, 7, 5), COLORS.cream, [0, 4.6, 0.3], [0, 0, 0], [0.9, 1.6, 0.55]));
  g.add(part(new THREE.ConeGeometry(0.58, 2.4, 7), COLORS.fur, [0.35, 2.55, -0.75], [-0.55, 0, 0.35]));
  g.add(part(new THREE.ConeGeometry(0.42, 0.7, 7), COLORS.cream, [0.72, 1.62, -1.25], [Math.PI - 0.55, 0, 0.35]));
  // Arms wide open, the redeemer's pose, dark paws at the ends.
  for (const side of [-1, 1]) {
    g.add(part(new THREE.SphereGeometry(0.28, 6, 4), COLORS.fur, [side * 0.55, 5.35, 0]));
    g.add(part(cyl(0.15, 0.18, 2.1, 6), COLORS.fur, [side * 1.6, 5.38, 0], [0, 0, Math.PI / 2]));
    g.add(part(new THREE.SphereGeometry(0.2, 6, 4), COLORS.paw, [side * 2.72, 5.38, 0], [0, 0, 0], [1.2, 0.9, 0.9]));
  }
  // The head: skull, cream cheeks, the long snout with its black nose, eyes, ears with dark tips.
  g.add(part(cyl(0.3, 0.42, 0.45), COLORS.fur, [0, 5.75, 0]));
  g.add(part(new THREE.IcosahedronGeometry(0.55, 0), COLORS.fur, [0, 6.35, 0], [0, 0, 0], [1, 0.95, 0.95]));
  for (const side of [-1, 1]) g.add(part(new THREE.IcosahedronGeometry(0.26, 0), COLORS.cream, [side * 0.32, 6.12, 0.28]));
  g.add(part(new THREE.ConeGeometry(0.27, 0.85, 6), COLORS.cream, [0, 6.2, 0.82], [Math.PI / 2, 0, 0]));
  g.add(part(new THREE.SphereGeometry(0.1, 5, 4), COLORS.ink, [0, 6.2, 1.25]));
  for (const side of [-1, 1]) {
    g.add(part(new THREE.SphereGeometry(0.075, 5, 4), COLORS.ink, [side * 0.22, 6.48, 0.46]));
    g.add(part(new THREE.ConeGeometry(0.22, 0.6, 5), COLORS.fur, [side * 0.3, 6.98, -0.05], [0, 0, -side * 0.25]));
    g.add(part(new THREE.ConeGeometry(0.1, 0.22, 5), COLORS.paw, [side * 0.37, 7.25, -0.05], [0, 0, -side * 0.25]));
  }
  return g;
}

/** A hole in the statue: where on the drawing buffer (pixels), its radius there, and the pawn's view depth. */
export interface Hole { x: number; y: number; r: number; depth: number }

/**
 * The statue: one mesh, its colours baked, a shader that cuts the holes and adds its night glow.
 * `update` turns it and plays its jolt; `setHoles` takes the pawns' holes each frame.
 */
export class Statue {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly holes = { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) };
  private readonly holeCount = { value: 0 };
  private readonly glow = { value: 0 };
  private yaw = 0;
  private wantYaw: number | null = null;
  private react = -1;
  private readonly baseScale: number;
  /** The figure's own height before scaling: the ground to the tips of the ears. */
  private readonly figureHeight: number;
  /** The scale across: the pedestal stays inside the innermost ring of tiles. */
  private readonly wideScale: number;

  /**
   * @param height the statue's height in table units (GDD 35 rule 27g)
   * @param footRadius the widest the pedestal may be, so it stays off the innermost tiles
   * @param tuning turn speed, jolt and glow (data/config.json `statue`)
   */
  constructor(height: number, footRadius: number, private readonly tuning: { turnSpeed: number; reactSeconds: number; reactScale: number }) {
    const figure = foxFigure();
    const geo = bakeColored(figure);
    figure.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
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
    geo.computeBoundingBox();
    this.figureHeight = geo.boundingBox!.max.y;
    this.baseScale = height / this.figureHeight;
    // A statue the view keeps short stands stockier, up to the room the innermost tiles leave.
    this.wideScale = Math.min(this.baseScale * STOCKY, Math.max(0.2, footRadius) / PEDESTAL_RADIUS);
    this.object = new THREE.Mesh(geo, material);
    this.object.scale.set(this.wideScale, this.baseScale, this.wideScale);
    this.object.name = 'statue';
  }

  /** The statue's height in table units. */
  get height(): number { return this.figureHeight * this.baseScale; }

  /** Turns toward the point (x, z) of the table: the player of the turn. */
  lookAt(x: number, z: number): void {
    if (Math.hypot(x, z) < 1e-3) return;
    this.wantYaw = Math.atan2(x, z);
  }

  /** The jolt when the statue's actor acts (GDD 35 rule 27h). */
  jolt(): void { this.react = 0; }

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

  /** True while it turns or jolts: the table must keep drawing. */
  get moving(): boolean { return this.react >= 0 || (this.wantYaw !== null && Math.abs(angleTo(this.yaw, this.wantYaw)) > 1e-3); }

  /** Moves the turn and the jolt on by `dt` seconds; `still` (reduced motion) turns at once and does not jolt. */
  update(dt: number, still: boolean): void {
    if (this.wantYaw !== null) {
      const delta = angleTo(this.yaw, this.wantYaw);
      const step = still ? delta : Math.sign(delta) * Math.min(Math.abs(delta), Math.max(Math.abs(delta) * this.tuning.turnSpeed * dt, 0.15 * dt));
      this.yaw += step;
      this.object.rotation.y = this.yaw;
    }
    if (this.react >= 0) {
      this.react += dt;
      const t = this.react / this.tuning.reactSeconds;
      const swell = still || t >= 1 ? 0 : Math.sin(t * Math.PI) * this.tuning.reactScale;
      this.object.scale.set(this.wideScale * (1 + swell), this.baseScale * (1 + swell * 0.5), this.wideScale * (1 + swell));
      if (t >= 1 || still) { this.react = -1; this.object.scale.set(this.wideScale, this.baseScale, this.wideScale); }
    }
  }

  /** Frees its geometry and material. */
  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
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
