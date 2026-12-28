// The landscape around the table, one kind per theme (GDD 32, rule 10): the meadow of the
// art bible, a neon city, a dead wood, cherry trees and lanterns, an asteroid field, a snowy
// Christmas wood (2026-12-12); a marina, a business downtown, a cold mountain city (2026-12-21). Each
// builder gives the solid parts (baked and lit), the glowing parts (baked, unlit) and the
// points where a glow casts a halo. Same seed, same landscape.

import * as THREE from 'three';
import type { ThemeScene } from '../../game/pack';
import { mat } from './figures';

/** The landscapes the engine knows; the theme names one (`scene.decor`). */
export type DecorKind = NonNullable<ThemeScene['decor']>;

/** What a landscape adds to the table. */
export interface Decor {
  /** Lit, shadowed parts: baked with the board. */
  readonly solid: THREE.Group;
  /** Glowing parts: baked apart, drawn unlit. */
  readonly glow: THREE.Group;
  /** Where halos shine, with their colour. */
  readonly halos: { readonly at: THREE.Vector3; readonly color: string }[];
  /** Things that stay apart from the bake: stars, a planet. Drawn without fog. */
  readonly sky: THREE.Object3D[];
  /** Existing props that can take a detailed model at the same spot. */
  readonly landmarks: { body: THREE.Object3D; light?: THREE.Group }[];
}

/** The colours a landscape takes: main, second, accent, and the neon colours for what glows. */
export interface DecorColors {
  readonly main: string;
  readonly second: string;
  readonly accent: string;
  readonly neon: readonly string[];
  /** The main colour's lighter shade; lightened from `main` when absent. */
  readonly light?: string;
}

/** The art bible's meadow colours, for a theme that names none. */
export const MEADOW_COLORS: DecorColors = { main: '#8fbf7a', light: '#a3cf8c', second: '#c8c1b4', accent: '#8a6447', neon: ['#ffd88a'] };

function mesh(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A spot in the ring around the table: angle and distance from the centre. */
function ring(rng: () => number, radius: number, near: number, far: number): { x: number; z: number; a: number } {
  const a = rng() * Math.PI * 2, r = radius + near + rng() * radius * far;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, a };
}

/** Builds the landscape `kind` around a table of `radius`, from `rng` (the decor's own seed). */
export function makeDecor(kind: DecorKind, radius: number, rng: () => number, c: DecorColors): Decor {
  const d: Decor = { solid: new THREE.Group(), glow: new THREE.Group(), halos: [], sky: [], landmarks: [] };
  const neon = (k: number): string => c.neon[k % c.neon.length];
  switch (kind) {
    case 'meadow': meadow(d, radius, rng, c); break;
    case 'city': city(d, radius, rng, c, neon); break;
    case 'deadwood': deadwood(d, radius, rng, c, neon); break;
    case 'sakura': sakura(d, radius, rng, c, neon); break;
    case 'asteroids': asteroids(d, radius, rng, c, neon); break;
    case 'christmas': christmas(d, radius, rng, c, neon); break;
    case 'marina': marina(d, radius, rng, c, neon); break;
    case 'downtown': downtown(d, radius, rng, c, neon); break;
    case 'mountains': mountains(d, radius, rng, c, neon); break;
    case 'patio': patio(d, radius, rng, c); break;
  }
  return d;
}

/** Whitewashed arcades and orange trees around a sun-baked plaza. */
function patio(d: Decor, radius: number, rng: () => number, c: DecorColors): void {
  const arch = new THREE.Shape();
  arch.moveTo(-0.88, 0);
  arch.lineTo(-0.88, 1.15);
  arch.absarc(0, 1.15, 0.88, Math.PI, 0, true);
  arch.lineTo(0.88, 0);
  arch.lineTo(0.60, 0);
  arch.lineTo(0.60, 1.15);
  arch.absarc(0, 1.15, 0.60, 0, Math.PI, false);
  arch.lineTo(-0.60, 0);
  arch.closePath();
  const stone = new THREE.ExtrudeGeometry(arch, { depth: 0.35, bevelEnabled: false, curveSegments: 8 });
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.22, r = radius + 4.7;
    const arcade = new THREE.Group();
    arcade.position.set(Math.sin(a) * r, -0.07, Math.cos(a) * r);
    arcade.rotation.y = a;
    arcade.add(mesh(stone, c.second, -0.9), mesh(stone, c.second, 0.9),
      mesh(new THREE.BoxGeometry(3.7, 0.14, 0.62), c.accent, 0, 2.03, 0.17));
    d.solid.add(arcade);
  }
  for (let i = 0; i < 14; i++) {
    const { x, z } = ring(rng, radius, 1.5, 0.36);
    const tree = new THREE.Group();
    tree.add(mesh(new THREE.CylinderGeometry(0.31, 0.23, 0.36, 8), c.accent, 0, 0.10),
      mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.82, 6), '#79513a', 0, 0.50),
      mesh(new THREE.IcosahedronGeometry(0.57, 1), c.main, 0, 1.12));
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * 0.4;
      tree.add(mesh(new THREE.IcosahedronGeometry(0.085, 0), '#ee842c', Math.cos(a) * 0.50, 0.99 + (j % 2) * 0.22, Math.sin(a) * 0.50));
    }
    tree.position.set(x, 0, z);
    tree.rotation.y = rng() * Math.PI;
    d.solid.add(tree);
  }
}

function meadow(d: Decor, radius: number, rng: () => number, c: DecorColors): void {
  for (let i = 0; i < 26; i++) {
    const p = ring(rng, radius, 2, 1.1);
    const s = 0.7 + rng() * 0.8;
    const tree = new THREE.Group();
    tree.add(mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.5, 6), c.accent, 0, 0.25, 0),
      mesh(new THREE.ConeGeometry(0.5, 0.7, 7), c.main, 0, 0.75, 0),
      mesh(new THREE.ConeGeometry(0.38, 0.55, 7), c.light ?? lighten(c.main, 0.12), 0, 1.1, 0));
    tree.scale.setScalar(s);
    tree.position.set(p.x, -0.1, p.z);
    tree.rotation.y = rng() * Math.PI;
    d.solid.add(tree);
    d.landmarks.push({ body: tree });
  }
  rocks(d, radius, rng, c.second, 14);
}

function rocks(d: Decor, radius: number, rng: () => number, color: string, n: number): void {
  for (let i = 0; i < n; i++) {
    const p = ring(rng, radius, 1.6, 1);
    const s = 0.6 + rng() * 1.2;
    const r = mesh(new THREE.DodecahedronGeometry(0.3, 0), color, p.x, -0.1, p.z);
    r.scale.set(s, s * 0.6, s);
    d.solid.add(r);
  }
}

/** Towers with glowing window bands, antennas with lit tips, and neon signs. */
function city(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  for (let i = 0; i < 34; i++) {
    const p = ring(rng, radius, 2.2, 1.3);
    // Low near the table, where the camera looks over them; tall only far out (2026-12-07: towers hid the pawns).
    const far = Math.min(1, Math.max(0, (Math.hypot(p.x, p.z) - radius - 2.2) / (radius * 1.3)));
    const w = 0.7 + rng() * 0.9, h = 0.4 + rng() * (0.5 + 4.5 * far * far), deep = 0.7 + rng() * 0.8;
    const tower = new THREE.Group();
    tower.add(mesh(new THREE.BoxGeometry(w, h, deep), rng() < 0.5 ? c.main : c.second, 0, h / 2 - 0.1, 0));
    const lit = new THREE.Group();
    const color = neon(i);
    for (let y = 0.5; y < h - 0.3; y += 0.45 + rng() * 0.35) {
      if (rng() < 0.35) continue;
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.07, deep + 0.02), mat(color));
      band.position.y = y;
      lit.add(band);
    }
    if (rng() < 0.6) {
      tower.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4), c.accent, 0, h + 0.25, 0));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), mat(neon(i + 1)));
      tip.position.y = h + 0.62;
      lit.add(tip);
    }
    if (rng() < 0.4) { // a sign on the side facing the table
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5 + rng() * 0.6, w * 0.7), mat(neon(i + 2)));
      sign.position.set(-w / 2 - 0.05, h * (0.4 + rng() * 0.4), 0);
      lit.add(sign);
      d.halos.push({ at: new THREE.Vector3(), color: neon(i + 2) });
      sign.userData.halo = d.halos.length - 1;
    }
    for (const g of [tower, lit]) {
      g.position.set(p.x, 0, p.z);
      g.rotation.y = -p.a; // the face −x looks back at the table
    }
    d.solid.add(tower);
    d.glow.add(lit);
    d.landmarks.push({ body: tower, light: lit });
    lit.updateMatrixWorld(true);
    lit.traverse(o => { if (o.userData.halo !== undefined) o.getWorldPosition(d.halos[o.userData.halo as number].at); });
    if (rng() < 0.5) d.halos.push({ at: new THREE.Vector3(p.x, h * 0.6, p.z), color });
  }
  // Light poles along the ring road.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r = radius + 1.7;
    d.solid.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.2, 5), c.accent, Math.cos(a) * r, 0.5, Math.sin(a) * r));
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.22), mat(neon(i)));
    lamp.position.set(Math.cos(a) * r, 1.12, Math.sin(a) * r);
    d.glow.add(lamp);
    d.halos.push({ at: lamp.position.clone(), color: neon(i) });
  }
}

/** Bare trees, leaning stones, and will-o'-the-wisps that glow at night. */
function deadwood(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  for (let i = 0; i < 30; i++) {
    const p = ring(rng, radius, 2, 1.2);
    const s = 0.8 + rng() * 0.9;
    const tree = new THREE.Group();
    tree.add(mesh(new THREE.CylinderGeometry(0.05, 0.12, 1.4, 5), c.main, 0, 0.7, 0));
    for (let k = 0; k < 4; k++) {
      const b = mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.6, 4), c.main, 0, 0.8 + k * 0.18, 0);
      b.rotation.set(0.9 + rng() * 0.5, rng() * Math.PI * 2, 0, 'YXZ');
      b.translateY(0.25);
      tree.add(b);
    }
    tree.scale.setScalar(s);
    tree.position.set(p.x, -0.1, p.z);
    tree.rotation.z = (rng() - 0.5) * 0.25;
    d.solid.add(tree);
    d.landmarks.push({ body: tree });
  }
  for (let i = 0; i < 16; i++) { // tombstones and standing stones
    const p = ring(rng, radius, 1.6, 1);
    const h = 0.4 + rng() * 0.6;
    const st = mesh(new THREE.BoxGeometry(0.32, h, 0.12), c.second, p.x, h / 2 - 0.1, p.z);
    st.rotation.set((rng() - 0.5) * 0.3, -p.a, (rng() - 0.5) * 0.3);
    d.solid.add(st);
  }
  for (let i = 0; i < 18; i++) {
    const p = ring(rng, radius, 1.5, 1.4);
    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), mat(neon(i)));
    wisp.position.set(p.x, 0.5 + rng() * 1.4, p.z);
    d.glow.add(wisp);
    d.halos.push({ at: wisp.position.clone(), color: neon(i) });
  }
}

/** Cherry trees in bloom, stone lanterns lit at night, and red gates. */
function sakura(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  for (let i = 0; i < 24; i++) {
    const p = ring(rng, radius, 2, 1.1);
    const s = 0.8 + rng() * 0.7;
    const tree = new THREE.Group();
    tree.add(mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.8, 6), '#5a3b32', 0, 0.4, 0));
    for (let k = 0; k < 4; k++) {
      const blob = mesh(new THREE.DodecahedronGeometry(0.32 + rng() * 0.15, 0), k % 2 ? c.main : lighten(c.main, 0.12),
        (rng() - 0.5) * 0.6, 0.95 + rng() * 0.35, (rng() - 0.5) * 0.6);
      tree.add(blob);
    }
    tree.scale.setScalar(s);
    tree.position.set(p.x, -0.1, p.z);
    d.solid.add(tree);
    d.landmarks.push({ body: tree });
  }
  for (let i = 0; i < 10; i++) { // stone lanterns
    const a = (i / 10) * Math.PI * 2 + 0.2, r = radius + 1.6;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    d.solid.add(mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.4, 6), c.second, x, 0.1, z),
      mesh(new THREE.ConeGeometry(0.22, 0.14, 4), c.second, x, 0.62, z).rotateY(Math.PI / 4));
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), mat(neon(i)));
    light.position.set(x, 0.43, z);
    d.glow.add(light);
    d.halos.push({ at: light.position.clone(), color: neon(i) });
  }
  for (let i = 0; i < 3; i++) { // torii
    const a = (i / 3) * Math.PI * 2 + 0.6, r = radius + 3.2;
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 6), c.accent, -0.6, 0.7, 0),
      mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 6), c.accent, 0.6, 0.7, 0),
      mesh(new THREE.BoxGeometry(1.7, 0.12, 0.16), c.accent, 0, 1.55, 0),
      mesh(new THREE.BoxGeometry(1.4, 0.08, 0.12), c.accent, 0, 1.3, 0));
    g.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
    g.rotation.y = -a + Math.PI / 2;
    d.solid.add(g);
  }
  rocks(d, radius, rng, '#9a958c', 8);
}

/** Craters, glowing crystals, floating rocks, a starfield and a ringed planet. */
function asteroids(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  for (let i = 0; i < 16; i++) { // craters
    const p = ring(rng, radius, 1.8, 1.3);
    const s = 0.5 + rng() * 1.1;
    const rim = mesh(new THREE.TorusGeometry(0.6 * s, 0.12 * s, 5, 12), c.second, p.x, -0.08, p.z);
    rim.rotation.x = Math.PI / 2;
    d.solid.add(rim);
  }
  for (let i = 0; i < 22; i++) { // rocks, some floating
    const p = ring(rng, radius, 1.6, 1.4);
    const s = 0.5 + rng() * 1.4;
    const r = mesh(new THREE.DodecahedronGeometry(0.3, 0), c.main, p.x, rng() < 0.35 ? 1 + rng() * 2.5 : 0.05, p.z);
    r.scale.set(s, s * (0.6 + rng() * 0.5), s);
    r.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    d.solid.add(r);
    d.landmarks.push({ body: r });
  }
  for (let i = 0; i < 14; i++) { // crystal clusters
    const p = ring(rng, radius, 1.7, 1.1);
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const h = 0.4 + rng() * 0.7;
      const cr = new THREE.Mesh(new THREE.ConeGeometry(0.1, h, 5), mat(neon(i + k)));
      cr.position.set((rng() - 0.5) * 0.3, h / 2 - 0.05, (rng() - 0.5) * 0.3);
      cr.rotation.set((rng() - 0.5) * 0.6, 0, (rng() - 0.5) * 0.6);
      g.add(cr);
    }
    g.position.set(p.x, 0, p.z);
    d.glow.add(g);
    d.halos.push({ at: new THREE.Vector3(p.x, 0.4, p.z), color: neon(i) });
  }
  // The sky: stars on a far sphere, and a ringed planet.
  const n = 600, pos = new Float32Array(n * 3), far = radius * 6;
  for (let i = 0; i < n; i++) {
    const u = rng() * 2 - 1, t = rng() * Math.PI * 2, y = Math.abs(u) * 0.9 + 0.05;
    const h = Math.sqrt(1 - y * y);
    pos.set([Math.cos(t) * h * far, y * far, Math.sin(t) * h * far], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  d.sky.push(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false })));
  const planet = new THREE.Group();
  planet.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 0.9, 24, 16), new THREE.MeshBasicMaterial({ color: c.accent, fog: false })));
  const band = new THREE.Mesh(new THREE.RingGeometry(radius * 1.2, radius * 1.6, 40), new THREE.MeshBasicMaterial({ color: c.second, side: THREE.DoubleSide, fog: false }));
  band.rotation.x = Math.PI / 2.4;
  planet.add(band);
  planet.position.set(-far * 0.55, far * 0.45, -far * 0.5);
  d.sky.push(planet);
}

const SNOW = '#f4f7fb';

/** One snowy fir: three green tiers with snow on their tips, fairy lights on the tiers, a star on top. */
function fir(d: Decor, x: number, z: number, s: number, rng: () => number, c: DecorColors, neon: (k: number) => string, halo: boolean): void {
  const tree = new THREE.Group(), lit = new THREE.Group();
  tree.add(mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.4, 6), '#6a4630', 0, 0.2, 0));
  const tiers = [[0.62, 0.7, 0.55], [0.48, 0.6, 0.95], [0.32, 0.5, 1.3]] as const;
  tiers.forEach(([r, h, y], t) => {
    tree.add(mesh(new THREE.ConeGeometry(r, h, 8), t === 1 ? lighten(c.main, 0.08) : c.main, 0, y, 0));
    tree.add(mesh(new THREE.ConeGeometry(r * 0.42, h * 0.32, 8), SNOW, 0, y + h * 0.36, 0));
    // Fairy lights round the tier's lower edge.
    const n = 6 - t * 2 + 1;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rng() * 0.5, rr = r * 0.82;
      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat(neon(k + t)));
      bulb.position.set(Math.cos(a) * rr, y - h * 0.32, Math.sin(a) * rr);
      lit.add(bulb);
    }
  });
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat(c.accent));
  star.position.y = 1.62;
  lit.add(star);
  for (const g of [tree, lit]) {
    g.scale.setScalar(s);
    g.position.set(x, -0.1, z);
  }
  d.solid.add(tree);
  d.glow.add(lit);
  d.landmarks.push({ body: tree, light: lit });
  if (halo) d.halos.push({ at: new THREE.Vector3(x, -0.1 + 1.62 * s, z), color: c.accent });
}

/** A wood of snowy firs with fairy lights, presents under them, snowmen and snowdrifts. */
function christmas(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  for (let i = 0; i < 26; i++) {
    const p = ring(rng, radius, 2, 1.1);
    fir(d, p.x, p.z, 0.75 + rng() * 0.75, rng, c, neon, i % 3 === 0);
  }
  for (let i = 0; i < 8; i++) { // small firs close to the table, between the snowmen, in view
    const a = (i / 8) * Math.PI * 2 + 0.05, r = radius + 1.5 + rng() * 0.4;
    fir(d, Math.cos(a) * r, Math.sin(a) * r, 0.6 + rng() * 0.25, rng, c, neon, true);
  }
  // The big tree, far out behind the table.
  fir(d, 0, -(radius + radius * 1.2), 3.2, rng, c, neon, true);
  for (let i = 0; i < 18; i++) { // presents: a box and a ribbon cross
    const p = ring(rng, radius, 1.5, 0.9);
    const w = 0.22 + rng() * 0.2, h = 0.18 + rng() * 0.18;
    const box = new THREE.Group();
    box.add(mesh(new THREE.BoxGeometry(w, h, w), rng() < 0.5 ? c.second : lighten(c.main, 0.25), 0, h / 2, 0),
      mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.05), c.accent, 0, h / 2, 0),
      mesh(new THREE.BoxGeometry(0.05, h + 0.02, w + 0.02), c.accent, 0, h / 2, 0));
    box.position.set(p.x, -0.1, p.z);
    box.rotation.y = rng() * Math.PI;
    d.solid.add(box);
  }
  for (let i = 0; i < 6; i++) { // snowmen round the table, looking at it
    const a = (i / 6) * Math.PI * 2 + 0.4, r = radius + 1.7;
    const g = new THREE.Group();
    g.add(mesh(new THREE.SphereGeometry(0.26, 10, 8), SNOW, 0, 0.22, 0),
      mesh(new THREE.SphereGeometry(0.19, 10, 8), SNOW, 0, 0.58, 0),
      mesh(new THREE.ConeGeometry(0.035, 0.16, 6).rotateZ(Math.PI / 2), '#e8823a', -0.24, 0.6, 0),
      mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 10), '#2b2433', 0, 0.75, 0),
      mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 10), '#2b2433', 0, 0.84, 0),
      mesh(new THREE.TorusGeometry(0.16, 0.035, 5, 12).rotateX(Math.PI / 2), c.second, 0, 0.44, 0));
    g.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
    g.rotation.y = -a; // the nose (−x) looks at the table
    d.solid.add(g);
  }
  rocks(d, radius, rng, SNOW, 16); // snowdrifts
}

/** A glowing part of a landscape, with its halo. */
function lamp(d: Decor, geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, halo = true): void {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  d.glow.add(m);
  if (halo) d.halos.push({ at: m.position.clone(), color });
}

const WOOD = '#8a6a4a';

/** A boat's hull seen from above: square stern, pointed bow toward +x; `len` long, `beam` wide. */
function hullShape(len: number, beam: number): THREE.Shape {
  const h = beam / 2, sh = new THREE.Shape();
  sh.moveTo(-len / 2, -h * 0.85);
  sh.lineTo(len * 0.15, -h);
  sh.quadraticCurveTo(len * 0.42, -h * 0.9, len / 2, 0);
  sh.quadraticCurveTo(len * 0.42, h * 0.9, len * 0.15, h);
  sh.lineTo(-len / 2, h * 0.85);
  sh.closePath();
  return sh;
}

/** A slab of `shape` from `y` up by `depth`. */
function slab(shape: THREE.Shape, depth: number, color: string, y: number): THREE.Mesh {
  return mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 }).rotateX(-Math.PI / 2), color, 0, y, 0);
}

/**
 * One boat, bow toward local +x: a white hull with a coloured stripe and a teak deck, then
 * either a cabin and a mast with its boom (a sailing boat) or two decks of cabin with dark
 * windows (a yacht); a light on top at night. `name` tells the moored ones from those at anchor.
 */
function boat(d: Decor, name: 'moored' | 'anchored', x: number, z: number, a: number, s: number, yacht: boolean, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  const g = new THREE.Group();
  g.name = name;
  const len = yacht ? 1.6 : 1.15, beam = yacht ? 0.52 : 0.4, white = c.second;
  const stripe = rng() < 0.5 ? c.main : c.accent;
  g.add(slab(hullShape(len * 0.94, beam * 0.86), 0.12, white, -0.12),
    slab(hullShape(len, beam), 0.05, stripe, 0.0),
    slab(hullShape(len, beam), 0.04, white, 0.05),
    slab(hullShape(len * 0.92, beam * 0.86), 0.015, '#b08a5a', 0.09));
  if (yacht) {
    g.add(mesh(new THREE.BoxGeometry(len * 0.5, 0.16, beam * 0.7), white, -0.08, 0.18, 0),
      mesh(new THREE.BoxGeometry(len * 0.46, 0.06, beam * 0.72), '#24323e', -0.06, 0.2, 0),
      mesh(new THREE.BoxGeometry(len * 0.3, 0.12, beam * 0.6), white, -0.16, 0.32, 0),
      mesh(new THREE.BoxGeometry(len * 0.26, 0.05, beam * 0.62), '#24323e', -0.14, 0.33, 0));
  } else {
    g.add(mesh(new THREE.BoxGeometry(len * 0.3, 0.1, beam * 0.6), white, 0.05, 0.14, 0),
      mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.6, 5), '#e8e6e0', 0.12, 0.9, 0),
      mesh(new THREE.CylinderGeometry(0.012, 0.012, len * 0.55, 5).rotateZ(Math.PI / 2), '#e8e6e0', -0.14, 0.32, 0),
      mesh(new THREE.BoxGeometry(len * 0.5, 0.06, 0.07), stripe, -0.14, 0.36, 0)); // the furled sail on the boom
  }
  g.scale.setScalar(s);
  g.position.set(x, -0.1, z);
  g.rotation.y = a;
  d.solid.add(g);
  // The masthead or the yacht's top light, seen at night.
  lamp(d, new THREE.SphereGeometry(0.035, 6, 4), neon(1), x, -0.1 + (yacht ? 0.4 : 1.72) * s, z, rng() < 0.4);
}

/**
 * A marina: the sea all round (the theme's ground), wooden piers with bollards and lifebuoys,
 * sailing boats and yachts moored, buoys, and a lighthouse with its lamp. What floats free (boats
 * at anchor, buoys) stays off the piers with their moored boats, the lighthouse and each other.
 */
function marina(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  // The quay round the table, and piers out to sea with boats at their sides.
  d.solid.add(mesh(new THREE.CylinderGeometry(radius + 1.75, radius + 1.85, 0.16, 64, 1, true), WOOD, 0, -0.06, 0));
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(radius + 1.05, radius + 1.8, 64), mat('#a88a66'));
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.y = 0.01;
  ring2.receiveShadow = true;
  d.solid.add(ring2);
  // Water already taken: strips from (x, z) to (x2, z2), `r` wide on each side.
  const taken: { x: number; z: number; x2: number; z2: number; r: number }[] = [];
  /** A free spot for something reaching `r` from its middle; each miss looks a little further out, so there is always one. */
  const afloat = (r: number, near: number, far: number): { x: number; z: number } => {
    for (let miss = 0; ; miss++) {
      const p = ring(rng, radius, near + miss * 0.1, far);
      const hit = taken.some(t => {
        const dx = t.x2 - t.x, dz = t.z2 - t.z, along = Math.min(1, Math.max(0, ((p.x - t.x) * dx + (p.z - t.z) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(p.x - t.x - along * dx, p.z - t.z - along * dz) < t.r + r + 0.15;
      });
      if (hit) continue;
      taken.push({ x: p.x, z: p.z, x2: p.x, z2: p.z, r });
      return p;
    }
  };
  const piers = 6;
  for (let i = 0; i < piers; i++) {
    const a = (i / piers) * Math.PI * 2 + 0.3, len = radius * (0.9 + rng() * 0.4), r0 = radius + 1.8;
    const pier = new THREE.Group();
    pier.name = 'pier';
    pier.add(mesh(new THREE.BoxGeometry(len, 0.06, 0.5), '#a88a66', len / 2, 0, 0));
    for (let k = 0; k <= len; k += 0.9) pier.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 6), WOOD, k, -0.12, 0.24), mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 6), WOOD, k, -0.12, -0.24));
    pier.position.set(Math.cos(a) * r0, -0.04, Math.sin(a) * r0);
    pier.rotation.y = -a;
    d.solid.add(pier);
    taken.push({ x: Math.cos(a) * r0, z: Math.sin(a) * r0, x2: Math.cos(a) * (r0 + len), z2: Math.sin(a) * (r0 + len), r: 1.6 }); // with the longest boat moored at its side
    // Boats moored stern to the pier on both sides, bows out; none right by the table, under the camera.
    for (let k = 1.4; k < len - 0.3; k += 0.62 + rng() * 0.2) for (const side of [-1, 1]) {
      if (rng() < 0.2) continue;
      const yacht = rng() < 0.35, sc = 0.62 + rng() * 0.2, off = side * (0.3 + (yacht ? 0.8 : 0.58) * sc);
      const r = r0 + k, ca = Math.cos(a), sa = Math.sin(a);
      boat(d, 'moored', ca * r - sa * off, sa * r + ca * off, -a + Math.PI / 2 + (side > 0 ? Math.PI : 0), sc, yacht, rng, c, neon);
    }
    // A light at the end of each pier: green or red, as in a harbour.
    const end = r0 + len;
    d.solid.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 6), '#e8e4dc', Math.cos(a) * end, 0.26, Math.sin(a) * end));
    lamp(d, new THREE.BoxGeometry(0.12, 0.12, 0.12), i % 2 ? '#ff4a3a' : '#38e07a', Math.cos(a) * end, 0.62, Math.sin(a) * end);
  }
  // Bollards and lifebuoys along the quay, in view of the camera.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1, r = radius + 1.45, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (i % 2) {
      d.solid.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.22, 8), '#2e3a44', x, 0.1, z), mesh(new THREE.SphereGeometry(0.09, 8, 6), '#2e3a44', x, 0.22, z));
    } else {
      const post = new THREE.Group();
      post.add(mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), '#e8e4dc', 0, 0.3, 0));
      for (let k = 0; k < 4; k++) post.add(mesh(new THREE.TorusGeometry(0.17, 0.05, 6, 6, Math.PI / 2).rotateZ(k * Math.PI / 2), k % 2 ? '#f4f0e8' : c.accent, 0, 0.42, 0.05));
      post.position.set(x, 0, z);
      post.rotation.y = -a + Math.PI / 2;
      d.solid.add(post);
    }
  }
  // The lighthouse, on a rock behind the table, midway between two piers.
  const a = 0.3 - (2.5 / piers) * Math.PI * 2, r = radius + 5, x = Math.cos(a) * r, z = Math.sin(a) * r;
  taken.push({ x, z, x2: x, z2: z, r: 1.45 });
  // Some boats at anchor further out.
  for (let i = 0; i < 6; i++) {
    const s = 1 + rng() * 0.4, yacht = rng() < 0.5, p = afloat((yacht ? 0.85 : 0.62) * s, 3.5, 1.3);
    boat(d, 'anchored', p.x, p.z, rng() * Math.PI * 2, s, yacht, rng, c, neon);
  }
  // Buoys out at sea.
  for (let i = 0; i < 12; i++) {
    const p = afloat(0.14, 3, 1.4);
    const buoy = mesh(new THREE.SphereGeometry(0.14, 8, 6), i % 3 ? c.accent : '#f0c040', p.x, -0.08, p.z);
    buoy.name = 'buoy';
    d.solid.add(buoy);
  }
  const rock = mesh(new THREE.DodecahedronGeometry(1.1, 0), '#8a8680', x, -0.3, z);
  rock.scale.set(1.3, 0.6, 1.3);
  rock.name = 'rock';
  d.solid.add(rock);
  const lighthouse = new THREE.Group();
  for (let k = 0; k < 5; k++) lighthouse.add(mesh(new THREE.CylinderGeometry(0.34 - k * 0.03, 0.37 - k * 0.03, 0.5, 12), k % 2 ? c.accent : '#f4f0e8', x, 0.4 + k * 0.5, z));
  lighthouse.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), '#2e3a44', x, 2.68, z), mesh(new THREE.ConeGeometry(0.3, 0.3, 12), c.accent, x, 3.12, z));
  d.solid.add(lighthouse);
  d.landmarks.push({ body: lighthouse });
  lamp(d, new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), neon(0), x, 2.84, z);
}

/** One parked car: a body, a cabin with dark windows, four wheels. */
function car(d: Decor, x: number, z: number, a: number, color: string): void {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.62, 0.16, 0.3), color, 0, 0.12, 0),
    mesh(new THREE.BoxGeometry(0.34, 0.13, 0.27), '#2a3440', -0.03, 0.26, 0));
  for (const [wx, wz] of [[0.2, 0.15], [-0.2, 0.15], [0.2, -0.15], [-0.2, -0.15]]) g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8).rotateX(Math.PI / 2), '#1c1e22', wx, 0.06, wz));
  g.position.set(x, -0.1, z);
  g.rotation.y = a;
  g.name = 'car';
  d.solid.add(g);
}

/** Downtown's parking lots: how many, their size (`deep` away from the table), and where the cars stand. */
const LOTS = { count: 6, turn: 0.25, from: 2.4, deep: 1.6, wide: 2.6, bays: 4, bay: 0.6, row: 0.4 } as const;

/** The middle of parking lot `i`: its angle and its distance from the centre of a table of `radius`. */
function lotSpot(radius: number, i: number): { a: number; r: number } {
  return { a: (i / LOTS.count) * Math.PI * 2 + LOTS.turn, r: radius + LOTS.from + LOTS.deep / 2 };
}

/** How far from the centre a building `reach` wide around its middle must stand, at angle `a` and distance `r`, to leave the lots free. */
function clearOfLots(radius: number, a: number, r: number, reach: number): number {
  for (let i = 0; i < LOTS.count; i++) {
    const lot = lotSpot(radius, i), out = r * Math.cos(a - lot.a), along = r * Math.sin(a - lot.a);
    const edge = lot.r + LOTS.deep / 2 + reach;
    if (out > 0 && out < edge && Math.abs(along) < LOTS.wide / 2 + reach) return edge / Math.cos(a - lot.a);
  }
  return r;
}

const CAR_COLORS = ['#e8e8ea', '#1c1e22', '#8a9098', '#b8322c', '#2c4c7c', '#e8b23a', '#4a6a54'];

/**
 * A business downtown: glass towers, tallest far out, with lit office floors at night; a ring
 * road with traffic lights and street lamps, parking lots with parked cars.
 */
function downtown(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  // The ring road round the table, with its lane marks.
  const road = new THREE.Mesh(new THREE.RingGeometry(radius + 1.3, radius + 2.3, 64), mat('#4a4e54'));
  road.rotation.x = -Math.PI / 2;
  road.position.y = -0.1;
  road.receiveShadow = true;
  d.solid.add(road);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, r = radius + 1.8, dash = mesh(new THREE.BoxGeometry(0.04, 0.01, 0.3), '#f2f2ee', Math.cos(a) * r, -0.09, Math.sin(a) * r);
    dash.rotation.y = -a;
    d.solid.add(dash);
  }
  // Towers: low near the road, where the camera looks over them; skyscrapers far out.
  for (let i = 0; i < 64; i++) {
    const p = ring(rng, radius, 3.4, 1.8);
    // The camera stands about 8.5 out from the table's edge, looking in: between it and the table
    // the blocks stay low (they would hide the board); the skyscrapers rise beyond, the skyline
    // across the table that a zoom out shows.
    const w = 0.8 + rng() * 0.9, deep = 0.8 + rng() * 0.8;
    const dist = clearOfLots(radius, p.a, Math.hypot(p.x, p.z), Math.hypot(w, deep) / 2 + 0.05), x = Math.cos(p.a) * dist, z = Math.sin(p.a) * dist;
    const far = Math.min(1, Math.max(0, (dist - radius - 7) / radius));
    const h = 0.7 + rng() * 0.9 + 11 * Math.pow(far, 0.8) * (0.6 + rng() * 0.4);
    const glass = rng() < 0.65, tower = new THREE.Group(), lit = new THREE.Group();
    tower.add(mesh(new THREE.BoxGeometry(w, h, deep), glass ? c.main : c.second, 0, h / 2 - 0.1, 0));
    // Floors: thin slabs on glass towers, lit office windows at night.
    for (let y = 0.35; y < h - 0.2; y += 0.32) {
      if (glass) tower.add(mesh(new THREE.BoxGeometry(w + 0.03, 0.03, deep + 0.03), lighten(c.main, 0.45), 0, y - 0.1, 0));
      if (rng() < 0.45) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w * (0.4 + rng() * 0.55), 0.1, deep + 0.02), mat(neon(i + Math.round(y * 3))));
        band.position.set((rng() - 0.5) * w * 0.3, y + 0.04 - 0.1, 0);
        lit.add(band);
      }
    }
    if (h > 5) { // a crown and an antenna on the tallest ones
      tower.add(mesh(new THREE.BoxGeometry(w * 0.6, 0.3, deep * 0.6), c.second, 0, h + 0.05, 0), mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.2, 4), '#c8ccd2', 0, h + 0.8, 0));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), mat('#ff4a3a'));
      tip.position.y = h + 1.4;
      lit.add(tip);
    }
    for (const g of [tower, lit]) { g.position.set(x, 0, z); g.rotation.y = -p.a; }
    tower.name = 'tower';
    d.solid.add(tower);
    d.glow.add(lit);
    d.landmarks.push({ body: tower, light: lit });
    if (rng() < 0.35) d.halos.push({ at: new THREE.Vector3(x, h * 0.5, z), color: neon(i) });
  }
  // Parking lots between the road and the towers: two rows of bays, nose to nose, and cars in most of them.
  for (let i = 0; i < LOTS.count; i++) {
    const { a, r } = lotSpot(radius, i), first = -(LOTS.bays * LOTS.bay) / 2;
    const lot = new THREE.Group();
    lot.add(mesh(new THREE.BoxGeometry(LOTS.deep, 0.02, LOTS.wide), '#5a5e64', 0, 0, 0));
    for (let k = 0; k <= LOTS.bays; k++) for (const side of [-1, 1]) {
      lot.add(mesh(new THREE.BoxGeometry(0.66, 0.01, 0.03), '#f2f2ee', side * LOTS.row, 0.015, first + k * LOTS.bay));
    }
    lot.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
    lot.rotation.y = -a;
    d.solid.add(lot);
    for (let k = 0; k < LOTS.bays; k++) for (const side of [-1, 1]) {
      if (rng() < 0.3) continue;
      const along = first + (k + 0.5) * LOTS.bay, ca = Math.cos(a), sa = Math.sin(a), rr = r + side * LOTS.row;
      car(d, ca * rr - sa * along, sa * rr + ca * along, -a, CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)]);
    }
  }
  // Cars along the kerb of the ring road, each in its own stretch so no two touch.
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.2 + rng() * 0.6) / 14) * Math.PI * 2, r = radius + 2.12;
    car(d, Math.cos(a) * r, Math.sin(a) * r, -a + Math.PI / 2, CAR_COLORS[i % CAR_COLORS.length]);
  }
  // Traffic lights and street lamps round the table.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = radius + 1.22, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (i % 2) {
      d.solid.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.4, 5), '#3a3e44', x, 0.6, z));
      lamp(d, new THREE.BoxGeometry(0.2, 0.05, 0.2), neon(0), x, 1.32, z);
    } else {
      const pole = new THREE.Group();
      pole.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.8, 5), '#2a2e34', 0, 0.3, 0), mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), '#22262c', 0, 0.82, 0));
      pole.position.set(x, 0, z);
      pole.rotation.y = -a;
      d.solid.add(pole);
      const light = ['#ff3a30', '#ffb020', '#30e070'][Math.floor(i / 2) % 3];
      const ys = { '#ff3a30': 0.92, '#ffb020': 0.82, '#30e070': 0.72 } as Record<string, number>;
      lamp(d, new THREE.SphereGeometry(0.035, 6, 4), light, x - Math.cos(a) * 0.055, ys[light], z - Math.sin(a) * 0.055, false);
    }
  }
}

/** One pine: a trunk and three dark tiers. */
function pine(d: Decor, x: number, z: number, s: number, c: DecorColors): void {
  const tree = new THREE.Group();
  tree.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.4, 6), '#5a4232', 0, 0.2, 0));
  [[0.5, 0.65, 0.6], [0.38, 0.55, 0.95], [0.24, 0.45, 1.25]].forEach(([r, h, y], t) => tree.add(mesh(new THREE.ConeGeometry(r, h, 7), t === 1 ? lighten(c.main, 0.06) : c.main, 0, y, 0)));
  tree.scale.setScalar(s);
  tree.position.set(x, -0.1, z);
  d.solid.add(tree);
}

/** One winter tree: bare branches, a few dry leaves left. */
function bareTree(d: Decor, x: number, z: number, s: number, rng: () => number): void {
  const tree = new THREE.Group();
  tree.add(mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.1, 5), '#6a5444', 0, 0.55, 0));
  for (let k = 0; k < 5; k++) {
    const b = mesh(new THREE.CylinderGeometry(0.015, 0.04, 0.55, 4), '#6a5444', 0, 0.7 + k * 0.12, 0);
    b.rotation.set(0.7 + rng() * 0.5, rng() * Math.PI * 2, 0, 'YXZ');
    b.translateY(0.24);
    tree.add(b);
  }
  if (rng() < 0.5) tree.add(mesh(new THREE.DodecahedronGeometry(0.25, 0), '#a8784a', 0, 1.2, 0));
  tree.scale.setScalar(s);
  tree.position.set(x, -0.1, z);
  d.solid.add(tree);
}

/** One stately palazzo: stone, a cornice, rows of windows, a tiled hip roof. */
function palazzo(d: Decor, x: number, z: number, a: number, s: number, rng: () => number, c: DecorColors, neon: (k: number) => string, i: number): void {
  const g = new THREE.Group(), lit = new THREE.Group();
  const w = 1.1 + rng() * 0.6, deep = 0.9 + rng() * 0.4, floors = 2 + Math.floor(rng() * 2), h = floors * 0.42 + 0.2;
  const wall = [c.second, lighten(c.second, 0.15), '#e2c9a8', '#d8b8a0'][Math.floor(rng() * 4)];
  g.add(mesh(new THREE.BoxGeometry(w, h, deep), wall, 0, h / 2 - 0.1, 0),
    mesh(new THREE.BoxGeometry(w + 0.08, 0.2, deep + 0.08), lighten(wall, 0.25), 0, 0, 0), // the stone base
    mesh(new THREE.BoxGeometry(w + 0.1, 0.06, deep + 0.1), lighten(wall, 0.3), 0, h - 0.1, 0)); // the cornice
  const roof = mesh(new THREE.ConeGeometry(Math.hypot(w, deep) / 2 + 0.04, 0.45, 4), c.accent, 0, h + 0.12, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.hypot(w, deep) * 1.41, 1, deep / Math.hypot(w, deep) * 1.41);
  g.add(roof);
  // Windows on the side facing the table (−x): dark by day, some lit at night.
  for (let f = 0; f < floors; f++) for (let k = 0; k < Math.floor(w / 0.32); k++) {
    const wy = 0.28 + f * 0.42, wz = -w / 2 + 0.22 + k * 0.32;
    g.add(mesh(new THREE.BoxGeometry(0.02, 0.24, 0.13), '#3a3430', -deep / 2 - 0.005, wy, wz));
    if (rng() < 0.35) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.1), mat(neon(i + k)));
      pane.position.set(-deep / 2 - 0.012, wy, wz);
      lit.add(pane);
    }
  }
  for (const o of [g, lit]) { o.scale.setScalar(s); o.position.set(x, 0, z); o.rotation.y = a; }
  d.solid.add(g);
  d.glow.add(lit);
  d.landmarks.push({ body: g, light: lit });
}

/** A roundabout: a ring of road, a green island with a small tree or a fountain. */
function roundabout(d: Decor, x: number, z: number, rng: () => number, c: DecorColors): void {
  const road = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.95, 24), mat('#55585c'));
  road.rotation.x = -Math.PI / 2;
  road.position.set(x, -0.105, z);
  road.receiveShadow = true;
  d.solid.add(road, mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.08, 20), '#c8c4bc', x, -0.08, z), mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.09, 20), '#6f8a5a', x, -0.07, z));
  if (rng() < 0.5) pine(d, x, z, 0.45, c);
  else d.solid.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.14, 12), '#d8d2c6', x, 0.0, z), mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.3, 6), '#d8d2c6', x, 0.15, z));
}

/**
 * A cold mountain city: mountains closing the horizon (bare rock, no snow but a touch on the
 * highest peaks), stately stone palazzi with tiled roofs, many roundabouts, pines and bare
 * winter trees, street lamps with a warm light.
 */
function mountains(d: Decor, radius: number, rng: () => number, c: DecorColors, neon: (k: number) => string): void {
  // The mountains all round, far out: two rows of peaks.
  for (let i = 0; i < 22; i++) {
    // Beyond the camera, which stands about 8.5 out from the table's edge looking in: across the
    // table they close the horizon, hazy in the fog; a zoom out shows them whole.
    const a = (i / 22) * Math.PI * 2 + rng() * 0.2, r = radius + 12 + rng() * 3 + (i % 2) * 4;
    const h = 7 + rng() * 6 + (i % 2) * 3, base = 4 + rng() * 3;
    const peak = mesh(new THREE.ConeGeometry(base, h, 6 + Math.floor(rng() * 3)), ['#7a7e80', '#6e7478', '#848a86'][i % 3], Math.cos(a) * r, h / 2 - 0.2, Math.sin(a) * r);
    peak.rotation.y = rng() * Math.PI;
    d.solid.add(peak);
    // Their lower slopes: a band of dark woods.
    d.solid.add(mesh(new THREE.ConeGeometry(base * 1.05, h * 0.35, 8), c.main, Math.cos(a) * r, h * 0.175 - 0.2, Math.sin(a) * r));
    if (h > 14) d.solid.add(mesh(new THREE.ConeGeometry(base * 0.12, h * 0.1, 6), '#eef2f4', Math.cos(a) * r, h * 0.95 - 0.2, Math.sin(a) * r));
  }
  // Palazzi in a ring, facing the table.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + rng() * 0.12, r = radius + 3.3 + (i % 2) * 2.2 + rng() * 0.8;
    palazzo(d, Math.cos(a) * r, Math.sin(a) * r, -a, 0.9 + rng() * 0.3, rng, c, neon, i);
  }
  // A road round the table, and on it roundabouts: there are a great many of them.
  const road = new THREE.Mesh(new THREE.RingGeometry(radius + 1.75, radius + 2.35, 64), mat('#55585c'));
  road.rotation.x = -Math.PI / 2;
  road.position.y = -0.11;
  road.receiveShadow = true;
  d.solid.add(road);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.45, r = radius + 2.05;
    roundabout(d, Math.cos(a) * r, Math.sin(a) * r, rng, c);
  }
  // Many trees: pines and bare winter trees.
  for (let i = 0; i < 70; i++) {
    const p = ring(rng, radius, 2.6, 1.8);
    if (rng() < 0.55) pine(d, p.x, p.z, 0.6 + rng() * 0.6, c);
    else bareTree(d, p.x, p.z, 0.6 + rng() * 0.6, rng);
  }
  // Street lamps round the table, with a warm light.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2, r = radius + 1.4, x = Math.cos(a) * r, z = Math.sin(a) * r;
    d.solid.add(mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.0, 6), '#2a2a2e', x, 0.4, z), mesh(new THREE.ConeGeometry(0.1, 0.1, 6), '#2a2a2e', x, 1.0, z));
    lamp(d, new THREE.SphereGeometry(0.07, 8, 6), neon(i), x, 0.92, z);
  }
  rocks(d, radius, rng, '#8a8c88', 10);
}

/** `color` moved toward white by `k` (0–1). */
export function lighten(color: string, k: number): string {
  return '#' + new THREE.Color(color).lerp(new THREE.Color('#ffffff'), k).getHexString();
}

/** A soft round spot, for the halos. */
export function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
