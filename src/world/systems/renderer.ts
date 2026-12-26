// The WebGL renderer of the 3D table, set up from the graphics config.

import * as THREE from 'three';
import type { GameConfig } from '../../config';

/** A renderer and whether it draws shadows. */
export interface RendererSetup {
  readonly renderer: THREE.WebGLRenderer;
  readonly shadows: boolean;
}

/**
 * Creates the renderer on the canvas. `cheap` draws at half resolution with
 * no antialiasing and no shadows, so a software renderer keeps up. Throws when
 * the browser cannot create a WebGL context.
 */
export function createRenderer(canvas: HTMLCanvasElement, graphics: GameConfig['graphics'], cheap: boolean, perf?: GameConfig['performance']): RendererSetup {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !cheap });
  // The canvas keeps one WebGL context for every table drawn on it: the blending the last one left
  // on (the night's halos) would sum the first frame of this one up to white.
  renderer.resetState();
  renderer.setPixelRatio(cheap ? 0.5 : pixelRatio(graphics, perf));
  const shadows = graphics.shadows && !cheap;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r182+: PCFSoft is gone; PCF is soft now
  return { renderer, shadows };
}

/** The pixel ratio to draw at: the screen's, under the graphics ceiling, and under the performance mode's when it is on (GDD 27, rule 5). */
export function pixelRatio(graphics: GameConfig['graphics'], perf?: GameConfig['performance']): number {
  return Math.min(devicePixelRatio || 1, graphics.maxPixelRatio, perf ? perf.modePixelRatio : Infinity);
}
