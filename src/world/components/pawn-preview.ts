// The turning pawn of the lobby's look panel (design/gdd/lobby.md rule 6b): the seat's base and
// figure, alone in a small lit scene, so a player sees what they chose before the match.

import * as THREE from 'three';
import { makePawn, sharedMaterials } from './figures';
import { dressFigure, freeDressed, isPackFigure } from './pack-figures';

/** Where the pawn starts, turned a little from the camera. */
const START_ANGLE = 0.5;

/** How fast the preview turns, in radians a second. */
const TURN_SPEED = 0.9;

/** A small canvas with one pawn turning on itself; `dispose` frees it. */
export class PawnPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  private pawn: THREE.Group | null = null;
  private frame = 0;
  private last = 0;
  private stopped = false;

  /** Draws on `canvas`; `still` draws one frame and does not turn (reduced motion, GDD 24). */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly still = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(canvas.clientWidth || 160, canvas.clientHeight || 160, false);
    this.scene.add(new THREE.HemisphereLight('#fffaf0', '#8a7f72', 2.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(2, 4, 3);
    this.scene.add(sun);
    this.camera.position.set(0, 0.95, 2.4);
    this.camera.lookAt(0, 0.45, 0);
  }

  /** Shows a pawn: the base in `color`/`dark` and `figure` on it, dressed in `color` where it takes it, or the archetype `archetype`. */
  show(archetype: number, color: string, dark: string, figure: THREE.Object3D | null, angle = START_ANGLE): void {
    if (this.pawn) { this.scene.remove(this.pawn); freeOwn(this.pawn); }
    this.pawn = makePawn(archetype, color, dark, figure ? dressFigure(figure, color) : null);
    this.pawn.rotation.y = angle;
    this.scene.add(this.pawn);
    if (this.still) { this.renderer.render(this.scene, this.camera); return; }
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    if (this.stopped) return;
    if (!this.canvas.isConnected) { this.dispose(); return; } // its screen was replaced
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    if (this.pawn) this.pawn.rotation.y += TURN_SPEED * dt;
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };

  /** How far the pawn has turned: a new preview of the same seat goes on from here. */
  get angle(): number { return this.pawn?.rotation.y ?? START_ANGLE; }

  /** Stops turning and frees the canvas's GPU memory; the pack's figures stay. */
  dispose(): void {
    if (this.stopped) return;
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    if (this.pawn) freeOwn(this.pawn);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** Frees a pawn's own geometry and dressed materials: the shared materials and the pack figures stay. */
function freeOwn(g: THREE.Object3D): void {
  const shared = new Set(sharedMaterials());
  g.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    if (isPackFigure(o)) { freeDressed(o); return; }
    o.geometry.dispose();
    for (const m of ([] as THREE.Material[]).concat(o.material)) if (!shared.has(m)) m.dispose();
  });
}
