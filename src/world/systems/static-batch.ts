// Static batching (design/gdd/performance.md, rule 3): everything on the table that never
// moves is baked into a few meshes, so a frame costs a handful of draw calls instead of
// one per primitive. A tile still lifts when a pawn lands on it: each vertex carries its
// tile's index and the vertex shader raises the one tile the pulse names.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The tile a vertex belongs to when it belongs to none (ground, decor). */
export const NO_TILE = -1;

/** The shader inputs of the landing pulse: which tile and how high. */
export interface Pulse {
  readonly tile: { value: number };
  readonly lift: { value: number };
}

/** A pulse that lifts nothing. */
export function makePulse(): Pulse {
  return { tile: { value: NO_TILE - 1 }, lift: { value: 0 } };
}

/** Makes `material` lift the vertices of the pulse's tile by its lift. */
export function withPulse<M extends THREE.Material>(material: M, pulse: Pulse): M {
  material.onBeforeCompile = shader => {
    shader.uniforms.pulseTile = pulse.tile;
    shader.uniforms.pulseLift = pulse.lift;
    shader.vertexShader = 'attribute float tileId;\nuniform float pulseTile;\nuniform float pulseLift;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  if (abs(tileId - pulseTile) < 0.5) transformed.y += pulseLift;',
    );
  };
  return material;
}

/** The tile index of `o`: its own or its nearest ancestor's `userData.tileId`. */
function tileOf(o: THREE.Object3D | null): number {
  for (; o; o = o.parent) if (typeof o.userData.tileId === 'number') return o.userData.tileId;
  return NO_TILE;
}

/**
 * Merges every mesh under `root` into one geometry in `root`'s space, with each mesh's
 * material colour baked into a `color` attribute and its tile into `tileId`. `root` is
 * not in a scene and has no transform of its own. Meshes must use one-colour materials.
 */
export function bakeColored(root: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', src.getAttribute('position').clone());
    g.setAttribute('normal', src.getAttribute('normal').clone());
    g.applyMatrix4(o.matrixWorld);
    const n = g.getAttribute('position').count;
    const c = (o.material as THREE.MeshLambertMaterial).color;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    g.setAttribute('tileId', new THREE.Float32BufferAttribute(new Array<number>(n).fill(tileOf(o)), 1));
    parts.push(g);
  });
  return mergeGeometries(parts);
}

/** A square label lying on a tile: where it sits, its scale and its tile. */
export interface LabelSpot {
  readonly matrix: THREE.Matrix4;
  readonly tile: number;
}

/**
 * Every tile number in one mesh: one atlas texture with a cell per number, and one
 * quad per label whose UVs point at its cell.
 */
export function bakeLabels(spots: readonly LabelSpot[], size: number, perRow: number): THREE.BufferGeometry {
  const parts = spots.map(s => {
    const g = new THREE.PlaneGeometry(size, size).toNonIndexed();
    g.deleteAttribute('normal');
    g.applyMatrix4(s.matrix);
    const uv = g.getAttribute('uv');
    const col = s.tile % perRow, row = Math.floor(s.tile / perRow);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + uv.getX(i)) / perRow, 1 - (row + 1 - uv.getY(i)) / perRow);
    g.setAttribute('tileId', new THREE.Float32BufferAttribute(new Array<number>(uv.count).fill(s.tile), 1));
    return g;
  });
  return mergeGeometries(parts);
}
