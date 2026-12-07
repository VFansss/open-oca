// The landscape around the table, one kind per theme (GDD 32, rule 10): the meadow of the
// art bible, a neon city, a dead wood, cherry trees and lanterns, an asteroid field. Each
// builder gives the solid parts (baked and lit), the glowing parts (baked, unlit) and the
// points where a glow casts a halo. Same seed, same landscape.

import * as THREE from 'three';
import { mat } from './figures';

/** The landscapes the engine knows; the theme names one (`scene.decor`). */
export type DecorKind = 'meadow' | 'city' | 'deadwood' | 'sakura' | 'asteroids';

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
  const d: Decor = { solid: new THREE.Group(), glow: new THREE.Group(), halos: [], sky: [] };
  const neon = (k: number): string => c.neon[k % c.neon.length];
  switch (kind) {
    case 'meadow': meadow(d, radius, rng, c); break;
    case 'city': city(d, radius, rng, c, neon); break;
    case 'deadwood': deadwood(d, radius, rng, c, neon); break;
    case 'sakura': sakura(d, radius, rng, c, neon); break;
    case 'asteroids': asteroids(d, radius, rng, c, neon); break;
  }
  return d;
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
