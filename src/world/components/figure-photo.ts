// The 2D icon of a pack figure (design/gdd/players.md rule 7, decision of 2026-12-20): the
// game photographs each figure once, head and shoulders on a transparent background, and the
// HUD shows the photo where an archetype shows its drawn icon.

import * as THREE from 'three';
import { BASE_TOP, FIGURE_HEIGHT } from './pack-figures';

/** The side of a photo in pixels: the icons are drawn at most about 48 px. */
const PHOTO_SIDE = 128;
/** The part of the figure in the photo: from this fraction of its height up to the top. */
const BUST_FROM = 0.52;

/**
 * Photographs every figure of `figures` (fitted to a base, pack-figures.ts) and gives each a
 * PNG data URL, by id. A figure that did not load has no photo. One small renderer is made
 * for the lot and freed at the end.
 */
export function photographFigures(figures: ReadonlyMap<string, THREE.Object3D | null>): Map<string, string> {
  const photos = new Map<string, string>();
  const ready = [...figures].filter((e): e is [string, THREE.Object3D] => e[1] !== null);
  if (ready.length === 0) return photos;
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
  try {
    for (const [id, figure] of ready) {
      const copy = figure.clone();
      scene.add(copy);
      renderer.render(scene, camera);
      photos.set(id, canvas.toDataURL('image/png'));
      scene.remove(copy);
    }
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return photos;
}
