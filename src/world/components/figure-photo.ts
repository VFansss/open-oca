// The 2D icon of a pack figure (design/gdd/players.md rule 7, decisions of 2026-12-20): the
// game photographs a figure head and shoulders on a transparent background, in the colour of
// the player who wears it where the figure takes it (GDD 2 rule 13), and the HUD shows the
// photo where an archetype shows its drawn icon.

import * as THREE from 'three';
import { BASE_TOP, dressFigure, FIGURE_HEIGHT, freeDressed } from './pack-figures';

/** The side of a photo in pixels: the event card draws it at about 70 px, sharp at twice the density. */
const PHOTO_SIDE = 192;
/** The part of the figure in the photo: from this fraction of its height up to the top. */
const BUST_FROM = 0.52;

/**
 * The photos of a pack's figures (fitted to a base, pack-figures.ts), one per figure and
 * colour, taken when first asked and kept. The small renderer they need is made for a batch
 * of requests and freed once the current task is over, so it holds no GPU context between
 * screens.
 */
export class FigurePhotos {
  private readonly photos = new Map<string, string>();
  private studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; canvas: HTMLCanvasElement } | null = null;

  /** `figures`: the pack's figures by id; null for one that did not load (it has no photo). */
  constructor(private readonly figures: ReadonlyMap<string, THREE.Object3D | null>) {}

  /** The PNG data URL of figure `id` in `color`, or undefined when it has no figure or no photo could be taken. */
  photo(id: string, color: string): string | undefined {
    const key = `${id}|${color}`;
    const kept = this.photos.get(key);
    if (kept !== undefined) return kept;
    const figure = this.figures.get(id);
    if (!figure) return undefined;
    try {
      const s = this.open();
      const copy = dressFigure(figure, color);
      s.scene.add(copy);
      s.renderer.render(s.scene, s.camera);
      s.scene.remove(copy);
      copy.traverse(freeDressed);
      const url = s.canvas.toDataURL('image/png');
      this.photos.set(key, url);
      return url;
    } catch (err) {
      console.warn('figure photo:', err);
      return undefined;
    }
  }

  /** The studio of this batch: made on the first photo, freed at the end of the task. */
  private open(): NonNullable<FigurePhotos['studio']> {
    if (this.studio) return this.studio;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PHOTO_SIDE;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fffaf0', '#8a7f72', 2.4));
    const sun = new THREE.DirectionalLight('#ffffff', 1.4);
    sun.position.set(1, 3, 4);
    scene.add(sun);
    // Head and shoulders, seen from the front (+Z, where the figures face, GDD 26 rule 7).
    const bottom = BASE_TOP + FIGURE_HEIGHT * BUST_FROM, top = BASE_TOP + FIGURE_HEIGHT * 1.02;
    const half = (top - bottom) / 2, centre = bottom + half;
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 10);
    camera.position.set(0, centre, 3);
    camera.lookAt(0, centre, 0);
    this.studio = { renderer, scene, camera, canvas };
    queueMicrotask(() => this.close());
    return this.studio;
  }

  private close(): void {
    if (!this.studio) return;
    this.studio.renderer.dispose();
    this.studio.renderer.forceContextLoss();
    this.studio = null;
  }
}
