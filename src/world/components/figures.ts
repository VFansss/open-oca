// Low-poly figures built from primitives: the pawns (one silhouette per seat) and
// the markers that make each special tile readable. Placeholders until the Meshy
// models arrive (design/game-brief.md, Out of scope). Look: design/gdd/game-concept.md,
// Visual Identity Anchor ("Diorama pastello").

import * as THREE from 'three';
import type { PackTile } from '../../game/pack';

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

/** Every shared material made so far: a table being freed leaves them alone. */
export function sharedMaterials(): Iterable<THREE.Material> {
  return materials.values();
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
export const PAWN_NAMES = ['Cavaliere', 'Maga', 'Contadina', 'Re', 'Esploratore', 'Monaco', 'Bardo', 'Alchimista'] as const;

/**
 * The base every pawn stands on (GDD 13 rule 7, "ben visibile"): a full disc of the player's
 * colour, wider than any figure's feet, ringed by the dark colour; its top face is at 0.08.
 * Each seat sits a hair higher than the one before, so two bases that overlap on a tile
 * never flicker.
 */
export function makeBase(index: number, color: string, dark: string): THREE.Group {
  const base = group(
    mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.07, 20), dark, 0, 0.035, 0),
    mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 20), color, 0, 0.04, 0));
  base.name = 'base';
  return base;
}

/**
 * A pawn about 0.9 units tall: the base in the player's colours and on it `figure` (a pack's,
 * GDD 13 rule 7) or else the archetype `archetype`. `lift` (the colour's index, unique on a
 * table) raises it a hair, so two bases that overlap on a tile never flicker.
 */
export function makePawn(archetype: number, color: string, dark: string, figure?: THREE.Object3D | null, lift = archetype): THREE.Group {
  const fig = figure ?? makeArchetype(archetype, color, dark);
  fig.name = 'figure';
  const body = group(makeBase(archetype, color, dark), fig);
  body.position.y = (lift % 12) * 0.002;
  body.name = 'body';
  return group(body);
}

/**
 * The archetype of seat `index`, standing on a base's top face, in the seat's colours.
 * Each seat has its own silhouette, never one shape recoloured.
 */
export function makeArchetype(index: number, color: string, dark: string): THREE.Group {
  const g = archetypeBody(index, color, dark);
  g.name = 'figure'; // the bodies were drawn standing at 0.08, on the old base
  return g;
}

function archetypeBody(index: number, color: string, dark: string): THREE.Group {
  const base = new THREE.Group(); // the old base's place: the new one is makeBase's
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
    case 5: // Monaco: wide habit, hood
      return group(base,
        mesh(new THREE.ConeGeometry(0.3, 0.5, 6), color, 0, 0.3, 0),
        mesh(new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI / 1.6), dark, 0, 0.6, 0),
        mesh(new THREE.SphereGeometry(0.1, 8, 6), SKIN, 0, 0.59, 0.05));
    case 6: // Bardo: tunic, feathered beret, wooden lute
      return group(base,
        mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.44, 8), color, 0, 0.3, 0),
        mesh(new THREE.SphereGeometry(0.125, 8, 6), SKIN, 0, 0.62, 0),
        mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.08, 10), dark, 0, 0.74, 0),
        mesh(new THREE.ConeGeometry(0.035, 0.22, 5), '#f2d36b', 0.12, 0.85, -0.02),
        mesh(new THREE.SphereGeometry(0.09, 7, 6), '#9e6234', 0.13, 0.33, 0.13),
        mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 5), '#6e4020', 0.13, 0.48, 0.13));
    default: // Alchimista: coat, brass goggles, glowing potion flask
      return group(base,
        mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.46, 8), color, 0, 0.31, 0),
        mesh(new THREE.SphereGeometry(0.125, 8, 6), SKIN, 0, 0.63, 0),
        mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), '#d4a64a', -0.055, 0.7, 0.09),
        mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), '#d4a64a', 0.055, 0.7, 0.09),
        mesh(new THREE.SphereGeometry(0.075, 7, 6), '#4ad87a', 0.19, 0.31, 0.08),
        mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.07, 6), '#c9cdd6', 0.19, 0.4, 0.08));
  }
}

/** The colour of a tile whose look this table does not know, by its relief (art bible, Section 3). */
const RELIEF_COLOR: Readonly<Record<PackTile['relief'], string>> = {
  bonus: '#c4e6c5', neutral: '#ecdcbc', malus: '#f2bdb4', blocking: '#a9c1d3',
};

/** GDD 36 rule 11: the red of the last tiles where arriving loses, palest first. */
const DANGER_TILE = ['#f3c9b4', '#e2563f'] as const;

/**
 * The colour of a tile `left` tiles from an end nobody must reach, `within` of them red: deeper as
 * it comes near; null farther away. A tile with something on it keeps its own colour.
 */
export function dangerColor(tile: PackTile | undefined, left: number, within: number): string | null {
  if (left > within || left < 0 || (tile && left > 0)) return null;
  return left === 0 ? '#c22f1e' : mixHex(DANGER_TILE[1], DANGER_TILE[0], within > 1 ? 1 - (left - 1) / (within - 1) : 1);
}

/** The tile's top colour: by its look (the openoca placeholders), else by its relief. */
export function tileColor(tile: PackTile | undefined, index: number, length: number, plain = '#f3e7cf', theme?: Readonly<Record<string, string>>, categories?: ReadonlyMap<string, string>): string {
  // A question tile wears its category's colour, a little softened to sit with the others (GDD 34 rule 7):
  // over the theme's colour for its relief, so every theme shows where each feather is (playtest of
  // 2026-12-20). Only a theme's colour for the tile's own look (`q_history`) comes first.
  const question = tile?.effects.find(e => e.type === 'question');
  const cat = question?.type === 'question' ? categories?.get(question.category) : undefined;
  if (theme) { // GDD 32 rule 10: the theme's tile colours by start/finish, look, then relief
    const key = index === 0 ? 'start' : index === length ? 'finish' : null;
    const own = key ? theme[key] : tile ? theme[`${tile.look}_${tile.relief}`] ?? theme[tile.look] ?? (cat ? undefined : theme[tile.relief]) : undefined;
    if (own) return own;
  }
  if (cat) return mixHex(cat, plain, QUESTION_TINT);
  if (index === 0) return '#e9d9b5';
  if (index === length) return '#f1cf6b';
  if (!tile) return plain;
  switch (tile.look) {
    case 'goose': return '#fbf6ec';
    case 'skull': return '#d6cfc0';
    case 'maze': return '#b5d6a5';
    case 'bridge': return '#d8b98f';
    case 'prison': return '#b9b2c3';
    case 'inn': return '#ecc49c';
    case 'well': return '#a9c1d3';
    case 'arrow': return tile.relief === 'bonus' ? '#c4e6c5' : '#f2bdb4';
    case 'lucky_die': return '#f6dc95';
    case 'coins': return tile.relief === 'bonus' ? '#f5dc86' : '#eab0a6';
    case 'chance': return '#cfbfec';
    case 'cards': return '#d9cdf2';
    case 'brambles': return tile.relief === 'bonus' ? '#c4e6c5' : '#cfc39a';
    default: return RELIEF_COLOR[tile.relief];
  }
}

/** How much of the category's own colour a question tile keeps, the rest the plain tile's (GDD 34 rule 7). */
const QUESTION_TINT = 0.7;

/** `a` mixed with `b`: `k` of `a`, 1 − `k` of `b`; both `#rrggbb`. */
export function mixHex(a: string, b: string, k: number): string {
  const ch = (h: string, i: number): number => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map(i => Math.round(ch(a, i) * k + ch(b, i) * (1 - k)).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The tile after the last on a board that wraps (GDD 34 rule 5): a drawing only, an arrow that
 * says "back to the start". It points to +z: the caller turns it towards tile 1.
 */
export function wrapArrowMarker(): THREE.Group {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, -0.3); shape.lineTo(0.08, -0.3); shape.lineTo(0.08, 0.02); shape.lineTo(0.22, 0.02);
  shape.lineTo(0, 0.32); shape.lineTo(-0.22, 0.02); shape.lineTo(-0.08, 0.02); shape.closePath();
  const arrow = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }), mat('#5b8f4e'));
  arrow.rotation.x = Math.PI / 2; // the shape's tip (+y) to +z, its thickness downwards
  arrow.position.y = 0.08;
  return group(arrow);
}

/** The small figure standing on a special tile, or null for a plain one. */
export function makeMarker(tile: PackTile | undefined, index: number, length: number): THREE.Group | null {
  if (index === length) { // the finish: a flag on a little tower
    return group(
      mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.4, 8), '#e6dccb', 0, 0.2, 0),
      mesh(new THREE.ConeGeometry(0.34, 0.3, 8), '#c9806a', 0, 0.55, 0),
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5), '#6b5844', 0, 0.95, 0),
      mesh(new THREE.BoxGeometry(0.02, 0.18, 0.3), '#e8c14d', 0, 1.15, 0.15));
  }
  if (!tile) return null;
  switch (tile.look) {
    case 'goose': return gooseFigure();
    case 'bridge': return group(mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 10, Math.PI), '#a8825a', 0, 0.05, 0));
    case 'maze': return group(
        mesh(new THREE.BoxGeometry(0.6, 0.18, 0.08), '#6f9c62', 0, 0.09, -0.2),
        mesh(new THREE.BoxGeometry(0.08, 0.18, 0.4), '#6f9c62', -0.26, 0.09, 0),
        mesh(new THREE.BoxGeometry(0.4, 0.18, 0.08), '#6f9c62', 0.1, 0.09, 0.15));
    case 'skull': return group(
        mesh(new THREE.SphereGeometry(0.2, 8, 6), '#f4f0e6', 0, 0.24, 0),
        mesh(new THREE.BoxGeometry(0.22, 0.1, 0.16), '#f4f0e6', 0, 0.1, 0.06),
        mesh(new THREE.SphereGeometry(0.05, 6, 4), '#3d3540', 0.08, 0.27, 0.16),
        mesh(new THREE.SphereGeometry(0.05, 6, 4), '#3d3540', -0.08, 0.27, 0.16));
    case 'prison': return group(
        ...[-0.18, -0.06, 0.06, 0.18].map(x => mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 5), '#5d5866', x, 0.23, 0)),
        mesh(new THREE.BoxGeometry(0.48, 0.06, 0.1), '#5d5866', 0, 0.47, 0));
    case 'inn': return group( // a little house
        mesh(new THREE.BoxGeometry(0.42, 0.3, 0.36), '#f6e6c8', 0, 0.15, 0),
        mesh(new THREE.ConeGeometry(0.36, 0.25, 4), '#c9806a', 0, 0.42, 0).rotateY(Math.PI / 4),
        mesh(new THREE.BoxGeometry(0.1, 0.16, 0.02), '#8a6447', 0, 0.08, 0.19));
    case 'well': return group(
      mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.22, 10, 1, true), '#b3aca0', 0, 0.11, 0),
      mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), '#3e5a73', 0, 0.12, 0),
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 5), '#8a6447', 0.24, 0.3, 0),
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 5), '#8a6447', -0.24, 0.3, 0),
      mesh(new THREE.ConeGeometry(0.34, 0.16, 4), '#c9806a', 0, 0.56, 0).rotateY(Math.PI / 4));
    case 'arrow': {
      const forward = tile.relief === 'bonus';
      const arrow = group(
        mesh(new THREE.BoxGeometry(0.1, 0.05, 0.3), forward ? '#5c9a62' : '#b8574c', 0, 0.06, -0.08),
        mesh(new THREE.ConeGeometry(0.16, 0.22, 3), forward ? '#5c9a62' : '#b8574c', 0, 0.06, 0.15).rotateX(Math.PI / 2));
      arrow.userData.alongPath = forward ? 1 : -1;
      return arrow;
    }
    case 'lucky_die': return group(mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), '#fffaf0', 0, 0.18, 0).rotateY(0.5).rotateX(0.3));
    case 'coins': {
      const color = tile.relief === 'bonus' ? '#e8c14d' : '#b8574c';
      return group(...[0, 1, 2].map(k => mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), color, k * 0.03, 0.04 + k * 0.06, 0)));
    }
    // Three cards fanned open, and a tangle of thorns (GDD 36 rule 6).
    case 'cards': return group(...[-1, 0, 1].map(k => group(
        mesh(new THREE.BoxGeometry(0.24, 0.36, 0.025), '#fff6e2', 0, 0.2, 0),
        mesh(new THREE.BoxGeometry(0.16, 0.2, 0.03), ['#5c86c4', '#c9503f', '#5c9a62'][k + 1], 0, 0.22, 0)).rotateZ(-k * 0.38).translateX(k * 0.09).translateZ(k * 0.035)));
    case 'brambles': return group(
        ...[[-0.14, 0.1, 0.3, 0.17], [0.12, 0.08, 1.4, 0.2], [0.02, -0.12, 2.5, 0.16], [0.1, -0.06, 0.1, 0.13], [-0.1, -0.04, 1.9, 0.21]].map(([x, z, a, r]) => mesh(new THREE.TorusGeometry(r, 0.03, 4, 8, Math.PI), '#4f6b3a', x, 0.02, z).rotateY(a)),
        ...[[-0.2, 0.14, 0.1], [0.24, 0.12, 0.02], [0.03, 0.19, -0.2], [-0.05, 0.22, 0.06], [0.14, 0.2, 0.14]].map(([x, y, z], k) => mesh(new THREE.IcosahedronGeometry(0.045, 0), k % 2 ? '#7b2f6b' : '#b3323a', x, y, z)),
        ...[[-0.1, 0.2, -0.1, 0.5], [0.2, 0.18, -0.05, -0.7], [0.05, 0.24, 0.1, 0.2], [-0.22, 0.12, 0, 0.9]].map(([x, y, z, tilt]) => mesh(new THREE.ConeGeometry(0.028, 0.13, 4), '#33462a', x, y, z).rotateZ(tilt)));
    case 'chance': return group(mesh(new THREE.BoxGeometry(0.3, 0.42, 0.03), '#8f74c7', 0, 0.24, 0).rotateZ(0.15));
    default: return null;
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
