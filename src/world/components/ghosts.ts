// The ghosts of a ghost challenge on the table (design/gdd/ghost-challenge.md, GDD 33 rule 9 and
// Visual Requirements): who played it before, as pale see-through pawns with no colour of their
// own, a name and the right answers so far over each. Where they are comes from outside, a step
// at a time (G2); here they only hop there. Six pawns fit on a tile: yours at the centre, theirs
// around it, each always on its own side.

import * as THREE from 'three';
import { bakeColored } from '../systems/static-batch';
import { makeArchetype, makeBase } from './figures';

/** Who a ghost is: its name, and the pawn it wears: a pack figure, or the archetype `styleIndex`. */
export interface GhostView {
  readonly name: string;
  readonly styleIndex: number;
  readonly figure?: string;
}

/** Where a ghost is now: its tile, how many it has answered and how many right, and how the last one went (null before any). */
export interface GhostStep {
  readonly tile: number;
  readonly answered: number;
  readonly right: number;
  readonly last: boolean | null;
}

/** The look and the pace, from data/config.json. */
export interface GhostStyle {
  readonly opacity: number;
  readonly hopSeconds: number;
  /** How long the ✓ or ✗ of an answer stays beside the name. */
  readonly markSeconds: number;
  readonly cream: string;
  readonly ink: string;
  readonly good: string;
  readonly bad: string;
}

/** The colour of every ghost: a pale white, never the director's grey (art bible, Section 4). */
const PALE = '#f4f6fc';
/** How far from the tile's centre a ghost stands, and its size beside a pawn's. */
const SIDE = 0.36, SIZE = 0.86;
/** The labels: over the head, one above the other for ghosts that share a tile. */
const LABEL_Y = 1.16, LABEL_STEP = 0.31, LABEL_H = 0.3;
/** The least height of a label on the screen, in pixels: a name is read on the far side of a phone's board too. */
const LABEL_MIN_PX = 20;
const NAME_CHARS = 10;

interface Ghost {
  readonly view: GhostView;
  readonly group: THREE.Group;
  readonly label: THREE.Sprite;
  readonly canvas: HTMLCanvasElement;
  step: GhostStep;
  /** The tiles still to hop to, and how far the hop under way is. */
  path: number[];
  t: number;
  /** Seconds the last answer's sign still shows. */
  mark: number;
  /** How many labels are under its own on the tile, and how wide it is for its height. */
  under: number;
  ratio: number;
}

/** The ghosts of one match. */
export class Ghosts {
  readonly object = new THREE.Group();
  private readonly ghosts: Ghost[];
  private readonly body: THREE.MeshLambertMaterial;
  /**
   * The depth alone, drawn first: so a ghost shows its nearest surface only, not its own arms and
   * back through it. Transparent for three.js, so it comes after the table and its numbers.
   */
  private readonly depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });

  /** @param place the centre of a tile's top. @param figureOf a copy of a pack figure, null when it is not there. */
  constructor(views: readonly GhostView[], private readonly place: (tile: number) => THREE.Vector3, figureOf: (id: string) => THREE.Object3D | null, private readonly style: GhostStyle) {
    this.body = new THREE.MeshLambertMaterial({ color: PALE, emissive: PALE, emissiveIntensity: 0.25, transparent: true, opacity: style.opacity, flatShading: true });
    this.ghosts = views.map((view): Ghost => {
      const canvas = document.createElement('canvas');
      canvas.height = 64;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
      label.renderOrder = 9; // under the pills that rise from your pawn
      const group = new THREE.Group();
      group.add(label);
      this.object.add(group);
      return { view, group, label, canvas, step: { tile: 1, answered: 0, right: 0, last: null }, path: [], t: 0, mark: 0, under: 0, ratio: 1 };
    });
    this.dress(figureOf);
    this.ghosts.forEach((g, k) => { g.group.position.copy(this.spot(k, g.step.tile)); this.drawLabel(g); });
    this.stackLabels();
  }

  /** Puts on the pack's figures, which decode after the table is built; an archetype where there is none. */
  dress(figureOf: (id: string) => THREE.Object3D | null): void {
    this.ghosts.forEach((g, k) => {
      const old = g.group.getObjectByName('ghost');
      if (old) { g.group.remove(old); this.freeOwn(old); }
      const figure = g.view.figure ? figureOf(g.view.figure) : null;
      const shape = new THREE.Group();
      shape.name = 'ghost';
      // A hair of height each, so two that overlap never flicker.
      shape.position.y = 0.004 * (k + 1);
      shape.scale.setScalar(SIZE);
      const own = new THREE.Group();
      own.add(makeBase(k, PALE, PALE));
      if (!figure) own.add(makeArchetype(g.view.styleIndex, PALE, PALE));
      const geo = bakeColored(own);
      own.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      shape.add(new THREE.Mesh(geo, this.body));
      if (figure) shape.add(figure);
      const parts: THREE.Mesh[] = [];
      shape.traverse(o => { if (o instanceof THREE.Mesh) parts.push(o); });
      for (const m of parts) {
        m.material = this.body;
        m.castShadow = m.receiveShadow = false;
        m.renderOrder = 3;
        const first = m.clone(false);
        first.material = this.depth;
        first.renderOrder = 2;
        m.parent!.add(first);
      }
      g.group.add(shape);
    });
  }

  /** Where every ghost is now, in their order: it hops to a new tile, and says how it answered. With `still` (reduced motion) it is there at once. */
  set(steps: readonly GhostStep[], still: boolean): void {
    let moved = false;
    this.ghosts.forEach((g, k) => {
      const to = steps[k], was = g.step;
      if (!to || (to.tile === was.tile && to.answered === was.answered)) return;
      g.step = to;
      if (to.answered !== was.answered) g.mark = to.last === null ? 0 : this.style.markSeconds;
      if (still || to.tile < was.tile) { g.path = []; g.t = 0; g.group.position.copy(this.spot(k, to.tile)); }
      else for (let t = was.tile + 1; t <= to.tile; t++) g.path.push(t);
      this.drawLabel(g);
      moved = true;
    });
    if (moved) this.stackLabels();
  }

  /** Advances the hops and the signs by `dt` seconds. */
  update(dt: number): void {
    this.ghosts.forEach((g, k) => {
      if (g.mark > 0) { g.mark -= dt; if (g.mark <= 0) this.drawLabel(g); }
      const next = g.path[0];
      if (next === undefined) return;
      g.t += dt;
      const from = this.spot(k, next - 1), to = this.spot(k, next), at = Math.min(1, g.t / this.style.hopSeconds);
      g.group.position.lerpVectors(from, to, at);
      g.group.position.y = from.y + Math.sin(at * Math.PI) * 0.35;
      g.group.getObjectByName('ghost')!.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
      if (at >= 1) { g.path.shift(); g.t = 0; }
    });
  }

  /** Before a frame: every label at its size, and larger where the distance would make it too small on a screen `height` pixels tall. */
  fitLabels(camera: THREE.PerspectiveCamera, height: number): void {
    const perUnit = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    for (const g of this.ghosts) {
      const far = g.group.position.distanceTo(camera.position), h = Math.max(LABEL_H, LABEL_MIN_PX * far / perUnit);
      g.label.scale.set(h * g.ratio, h, 1);
      g.label.position.y = LABEL_Y + g.under * LABEL_STEP * h / LABEL_H;
    }
  }

  /** True while a ghost hops or a sign is about to go. */
  get busy(): boolean { return this.ghosts.some(g => g.path.length > 0 || g.mark > 0); }

  /** The ghosts as the table shows them, for the checks. */
  get look(): { name: string; tile: number; right: number; hopping: boolean; mark: boolean | null; at: THREE.Vector3; }[] {
    return this.ghosts.map(g => ({ name: g.view.name, tile: g.step.tile, right: g.step.right, hopping: g.path.length > 0, mark: g.mark > 0 ? g.step.last : null, at: g.group.position.clone() }));
  }

  /** Frees what the ghosts made; a pack figure's geometry belongs to the pack. */
  dispose(): void {
    for (const g of this.ghosts) {
      const shape = g.group.getObjectByName('ghost');
      if (shape) this.freeOwn(shape);
      g.label.material.map?.dispose();
      g.label.material.dispose();
    }
    this.body.dispose();
    this.depth.dispose();
  }

  /** The geometry baked here: the first child's, which its depth twin shares. */
  private freeOwn(shape: THREE.Object3D): void { (shape.children[0] as THREE.Mesh).geometry.dispose(); }

  /** A ghost's own side of a tile. */
  private spot(k: number, tile: number): THREE.Vector3 {
    const a = (k / Math.max(1, this.ghosts.length)) * Math.PI * 2 + Math.PI / 6;
    return this.place(tile).add(new THREE.Vector3(Math.cos(a) * SIDE, 0, Math.sin(a) * SIDE));
  }

  /** A name is over its ghost; ghosts on one tile have theirs one above the other, over its centre. */
  private stackLabels(): void {
    const on = new Map<number, Ghost[]>();
    for (const g of this.ghosts) on.set(g.step.tile, [...(on.get(g.step.tile) ?? []), g]);
    for (const [tile, here] of on) here.forEach((g, n) => {
      g.under = n;
      g.label.position.set(0, LABEL_Y + n * LABEL_STEP, 0);
      if (here.length > 1) { const c = this.place(tile), s = this.spot(this.ghosts.indexOf(g), tile); g.label.position.x = c.x - s.x; g.label.position.z = c.z - s.z; }
    });
  }

  /** "Marco 4", with a green ✓ or a red ✗ for a moment after an answer. */
  private drawLabel(g: Ghost): void {
    const c = g.canvas, name = [...g.view.name].length > NAME_CHARS ? `${[...g.view.name].slice(0, NAME_CHARS - 1).join('')}…` : g.view.name;
    const sign = g.mark > 0 ? (g.step.last ? '✓' : '✗') : '', font = (weight: number): string => `${weight} 36px system-ui, sans-serif`;
    let ctx = c.getContext('2d')!;
    ctx.font = font(700);
    const parts: [string, string][] = [[name, this.style.ink], [String(g.step.right), this.style.ink]];
    if (sign) parts.push([sign, g.step.last ? this.style.good : this.style.bad]);
    const gap = 12, pad = 20, widths = parts.map(([s]) => ctx.measureText(s).width);
    c.width = Math.ceil(widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + pad * 2);
    ctx = c.getContext('2d')!; // a new size clears the canvas and its settings
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = this.style.cream;
    ctx.beginPath();
    ctx.roundRect(2, 6, c.width - 4, 52, 26);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = font(700);
    ctx.textBaseline = 'middle';
    let x = pad;
    parts.forEach(([s, color], i) => { ctx.fillStyle = color; ctx.fillText(s, x, 33); x += widths[i] + gap; });
    // A texture keeps the size it was made with: a new width needs a new one.
    g.label.material.map?.dispose();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    g.label.material.map = tex;
    g.label.material.needsUpdate = true;
    g.ratio = c.width / c.height;
  }
}
