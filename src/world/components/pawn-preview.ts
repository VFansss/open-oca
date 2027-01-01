// The turning pawn of the lobby's look panel (design/gdd/lobby.md rule 6b): the seat's base and
// figure, alone in a small lit scene, so a player sees what they chose before the match.

import * as THREE from 'three';
import { makePawn, sharedMaterials } from './figures';
import { dressFigure, freeDressed, isPackFigure } from './pack-figures';

/** Where the pawn starts, turned a little from the camera. */
const START_ANGLE = 0.5;

/** How fast the preview turns, in radians a second. */
const TURN_SPEED = 0.9;
const ZOOM_MIN = 0.85, ZOOM_MAX = 1.85;
const BASE_CAM_Y = 0.95, BASE_CAM_Z = 2.4, BASE_LOOK_Y = 0.45;

/** A small canvas with one pawn turning on itself; `dispose` frees it. */
export class PawnPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  private pawn: THREE.Group | null = null;
  private frame = 0;
  private last = 0;
  private stopped = false;
  private zoom = 1;
  private pinchDist = 0;
  private readonly unbind: () => void;

  /** Draws on `canvas`; `still` draws one frame and does not turn (reduced motion, GDD 24). */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly still = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(canvas.clientWidth || 160, canvas.clientHeight || 160, false);
    this.scene.add(new THREE.HemisphereLight('#fffaf0', '#8a7f72', 2.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(2, 4, 3);
    this.scene.add(sun);
    this.applyZoom();

    const onStep = (e: Event): void => {
      const delta = (e as CustomEvent<{ delta?: number }>).detail?.delta ?? 0;
      if (delta) this.setZoom(this.zoom + delta);
    };
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      this.setZoom(this.zoom - Math.sign(e.deltaY) * 0.12);
    };
    const touchSpan = (t: TouchList): number => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onTouchStart = (e: TouchEvent): void => {
      if (e.touches.length === 2) this.pinchDist = touchSpan(e.touches);
    };
    const onTouchMove = (e: TouchEvent): void => {
      if (e.touches.length !== 2 || this.pinchDist <= 0) return;
      e.preventDefault();
      const next = touchSpan(e.touches);
      this.setZoom(this.zoom * (next / this.pinchDist));
      this.pinchDist = next;
    };
    const onTouchEnd = (): void => { this.pinchDist = 0; };
    canvas.addEventListener('preview-zoom', onStep);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });
    this.unbind = () => {
      canvas.removeEventListener('preview-zoom', onStep);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }

  /** Sets the preview zoom (gentle range 0.85–1.85), lifting focus slightly toward the face when zoomed in. */
  setZoom(value: number): number {
    this.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, value));
    this.applyZoom();
    if (this.still && this.pawn) this.renderer.render(this.scene, this.camera);
    return this.zoom;
  }

  private applyZoom(): void {
    const lookY = BASE_LOOK_Y + Math.max(0, this.zoom - 1) * 0.16;
    this.camera.position.set(0, lookY + (BASE_CAM_Y - BASE_LOOK_Y) / this.zoom, BASE_CAM_Z / this.zoom);
    this.camera.lookAt(0, lookY, 0);
    this.canvas.dispatchEvent(new CustomEvent('preview-zoom-state', {
      detail: { zoom: this.zoom, min: this.zoom <= ZOOM_MIN + 1e-3, max: this.zoom >= ZOOM_MAX - 1e-3 },
    }));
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
    this.unbind();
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
