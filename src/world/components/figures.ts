// Low-poly figures built from primitives: the pawns (one silhouette per seat) and
// the markers that make each special tile readable. Placeholders until the Meshy
// models arrive (design/game-brief.md, Out of scope). Look: design/gdd/game-concept.md,
// Visual Identity Anchor ("Diorama pastello").

import * as THREE from 'three';
import type { TileDef } from '../../game/pack';

const materials = new Map<string, THREE.MeshLambertMaterial>();

/** A shared flat-shaded material per colour. */
export function mat(color: string): THREE.MeshLambertMaterial {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: true });
    materials.set(color, m);
  }
  return m;
}

function mesh(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function group(...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  for (const c of children) g.add(c);
  return g;
}

const SKIN = '#f3d3b8';

/** The names of the pawn silhouettes, in seat order. */
export const PAWN_NAMES = ['Cavaliere', 'Maga', 'Contadina', 'Re', 'Esploratore', 'Monaco'] as const;

/**
 * A pawn for seat `index`, about 0.9 units tall, in the seat's colours.
 * Each seat has its own silhouette, never one shape recoloured.
 */
export function makePawn(index: number, color: string, dark: string): THREE.Group {
  const base = mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.08, 10), dark, 0, 0.04, 0);
  switch (index % PAWN_NAMES.length) {
    case 0: // Cavaliere: armoured body, helmet with a crest
      return group(base,
        mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.42, 8), color, 0, 0.29, 0),
        mesh(new THREE.SphereGeometry(0.15, 8, 6), '#c9cdd6', 0, 0.62, 0),
        mesh(new THREE.BoxGeometry(0.05, 0.14, 0.24), dark, 0, 0.78, 0),
        mesh(new THREE.BoxGeometry(0.2, 0.25, 0.04), dark, 0.2, 0.32, 0.02));
    case 1: // Maga: long robe, tall pointed hat
      return group(base,
        mesh(new THREE.ConeGeometry(0.24, 0.55, 8), color, 0, 0.35, 0),
        mesh(new THREE.SphereGeometry(0.12, 8, 6), SKIN, 0, 0.66, 0),
        mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 10), dark, 0, 0.74, 0),
        mesh(new THREE.ConeGeometry(0.12, 0.38, 8), dark, 0, 0.94, 0));
    case 2: // Contadina: round body, wide straw hat
      return group(base,
        mesh(new THREE.SphereGeometry(0.2, 8, 6), color, 0, 0.3, 0),
        mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.2, 8), color, 0, 0.18, 0),
        mesh(new THREE.SphereGeometry(0.12, 8, 6), SKIN, 0, 0.6, 0),
        mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12), '#e9d48f', 0, 0.68, 0),
        mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 8), '#e9d48f', 0, 0.73, 0));
    case 3: // Re: cape, crown
      return group(base,
        mesh(new THREE.CylinderGeometry(0.15, 0.25, 0.46, 8), color, 0, 0.31, 0),
        mesh(new THREE.SphereGeometry(0.13, 8, 6), SKIN, 0, 0.64, 0),
        mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.1, 6, 1, true), '#e8c14d', 0, 0.78, 0),
        mesh(new THREE.ConeGeometry(0.03, 0.08, 4), '#e8c14d', 0.1, 0.86, 0),
        mesh(new THREE.ConeGeometry(0.03, 0.08, 4), '#e8c14d', -0.1, 0.86, 0),
        mesh(new THREE.ConeGeometry(0.03, 0.08, 4), '#e8c14d', 0, 0.86, 0.1));
    case 4: // Esploratore: boxy jacket, backpack, cap with a brim
      return group(base,
        mesh(new THREE.BoxGeometry(0.3, 0.4, 0.22), color, 0, 0.28, 0),
        mesh(new THREE.BoxGeometry(0.22, 0.28, 0.12), dark, 0, 0.3, -0.17),
        mesh(new THREE.SphereGeometry(0.13, 8, 6), SKIN, 0, 0.6, 0),
        mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 8), dark, 0, 0.7, 0),
        mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), dark, 0, 0.67, 0.12));
    default: // Monaco: wide habit, hood
      return group(base,
        mesh(new THREE.ConeGeometry(0.3, 0.5, 6), color, 0, 0.3, 0),
        mesh(new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI / 1.6), dark, 0, 0.6, 0),
        mesh(new THREE.SphereGeometry(0.1, 8, 6), SKIN, 0, 0.59, 0.05));
  }
}

/** The tile's top colour, by what it does. */
export function tileColor(tile: TileDef | undefined, index: number, length: number): string {
  if (index === 0) return '#e9d9b5';
  if (index === length) return '#f1cf6b';
  if (!tile) return '#f3e7cf';
  switch (tile.type) {
    case 'goose': return '#fbf6ec';
    case 'jump': return tile.look === 'skull' ? '#d6cfc0' : tile.look === 'maze' ? '#b5d6a5' : '#d8b98f';
    case 'skip': return tile.look === 'prison' ? '#b9b2c3' : '#ecc49c';
    case 'trap': return '#a9c1d3';
    case 'move': return (tile.by ?? tile.max ?? 0) > 0 ? '#c4e6c5' : '#f2bdb4';
    case 'reroll': return '#f6dc95';
    case 'attribute': return tile.delta >= 0 ? '#f5dc86' : '#eab0a6';
    case 'card': return '#cfbfec';
  }
}

/** The small figure standing on a special tile, or null for a plain one. */
export function makeMarker(tile: TileDef | undefined, index: number, length: number): THREE.Group | null {
  if (index === length) { // the finish: a flag on a little tower
    return group(
      mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.4, 8), '#e6dccb', 0, 0.2, 0),
      mesh(new THREE.ConeGeometry(0.34, 0.3, 8), '#c9806a', 0, 0.55, 0),
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5), '#6b5844', 0, 0.95, 0),
      mesh(new THREE.BoxGeometry(0.02, 0.18, 0.3), '#e8c14d', 0, 1.15, 0.15));
  }
  if (!tile) return null;
  switch (tile.type) {
    case 'goose': return gooseFigure();
    case 'jump':
      if (tile.look === 'bridge') return group(mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 10, Math.PI), '#a8825a', 0, 0.05, 0));
      if (tile.look === 'maze') return group(
        mesh(new THREE.BoxGeometry(0.6, 0.18, 0.08), '#6f9c62', 0, 0.09, -0.2),
        mesh(new THREE.BoxGeometry(0.08, 0.18, 0.4), '#6f9c62', -0.26, 0.09, 0),
        mesh(new THREE.BoxGeometry(0.4, 0.18, 0.08), '#6f9c62', 0.1, 0.09, 0.15));
      if (tile.look === 'skull') return group(
        mesh(new THREE.SphereGeometry(0.2, 8, 6), '#f4f0e6', 0, 0.24, 0),
        mesh(new THREE.BoxGeometry(0.22, 0.1, 0.16), '#f4f0e6', 0, 0.1, 0.06),
        mesh(new THREE.SphereGeometry(0.05, 6, 4), '#3d3540', 0.08, 0.27, 0.16),
        mesh(new THREE.SphereGeometry(0.05, 6, 4), '#3d3540', -0.08, 0.27, 0.16));
      return null;
    case 'skip':
      if (tile.look === 'prison') return group(
        ...[-0.18, -0.06, 0.06, 0.18].map(x => mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 5), '#5d5866', x, 0.23, 0)),
        mesh(new THREE.BoxGeometry(0.48, 0.06, 0.1), '#5d5866', 0, 0.47, 0));
      return group( // the inn: a little house
        mesh(new THREE.BoxGeometry(0.42, 0.3, 0.36), '#f6e6c8', 0, 0.15, 0),
        mesh(new THREE.ConeGeometry(0.36, 0.25, 4), '#c9806a', 0, 0.42, 0).rotateY(Math.PI / 4),
        mesh(new THREE.BoxGeometry(0.1, 0.16, 0.02), '#8a6447', 0, 0.08, 0.19));
    case 'trap': return group( // the well
      mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.22, 10, 1, true), '#b3aca0', 0, 0.11, 0),
      mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), '#3e5a73', 0, 0.12, 0),
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 5), '#8a6447', 0.24, 0.3, 0),
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 5), '#8a6447', -0.24, 0.3, 0),
      mesh(new THREE.ConeGeometry(0.34, 0.16, 4), '#c9806a', 0, 0.56, 0).rotateY(Math.PI / 4));
    case 'move': {
      const forward = (tile.by ?? tile.max ?? 0) > 0;
      const arrow = group(
        mesh(new THREE.BoxGeometry(0.1, 0.05, 0.3), forward ? '#5c9a62' : '#b8574c', 0, 0.06, -0.08),
        mesh(new THREE.ConeGeometry(0.16, 0.22, 3), forward ? '#5c9a62' : '#b8574c', 0, 0.06, 0.15).rotateX(Math.PI / 2));
      arrow.userData.alongPath = forward ? 1 : -1;
      return arrow;
    }
    case 'reroll': return group(mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), '#fffaf0', 0, 0.18, 0).rotateY(0.5).rotateX(0.3));
    case 'attribute': {
      const color = tile.delta >= 0 ? '#e8c14d' : '#b8574c';
      return group(...[0, 1, 2].map(k => mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), color, k * 0.03, 0.04 + k * 0.06, 0)));
    }
    case 'card': return group(mesh(new THREE.BoxGeometry(0.3, 0.42, 0.03), '#8f74c7', 0, 0.24, 0).rotateZ(0.15));
  }
}

function gooseFigure(): THREE.Group {
  const body = mesh(new THREE.SphereGeometry(0.2, 8, 6), '#ffffff', 0, 0.2, 0);
  body.scale.set(1, 0.8, 1.35);
  return group(body,
    mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 6), '#ffffff', 0, 0.38, 0.18),
    mesh(new THREE.SphereGeometry(0.08, 8, 6), '#ffffff', 0, 0.55, 0.2),
    mesh(new THREE.ConeGeometry(0.04, 0.12, 5), '#f0a040', 0, 0.54, 0.31).rotateX(Math.PI / 2),
    mesh(new THREE.ConeGeometry(0.1, 0.15, 4), '#f2f2f2', 0, 0.28, -0.3).rotateX(-Math.PI / 2.5));
}

/** A low-poly tree; `rng` varies its size. */
export function makeTree(scale: number): THREE.Group {
  const g = group(
    mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.5, 6), '#8a6447', 0, 0.25, 0),
    mesh(new THREE.ConeGeometry(0.5, 0.7, 7), '#8fbf7a', 0, 0.75, 0),
    mesh(new THREE.ConeGeometry(0.38, 0.55, 7), '#a3cf8c', 0, 1.1, 0));
  g.scale.setScalar(scale);
  return g;
}

/** A low-poly rock. */
export function makeRock(scale: number): THREE.Mesh {
  const r = mesh(new THREE.DodecahedronGeometry(0.3, 0), '#c8c1b4', 0, 0.12, 0);
  r.scale.set(scale, scale * 0.6, scale);
  return r;
}
