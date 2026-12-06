// The 3D table: the spiral board on the ground, its markers, the pawns, decor, the
// sun, and the camera that follows the player whose loop is on screen. It only
// draws: the match controller tells it what happened. Implements design/game-brief.md,
// Look and references, and the camera answer ("fissa... Torna al focus").

import * as THREE from 'three';
import type { GameConfig } from '../../config';
import type { Pack } from '../../game/pack';
import { makeRng } from '../../game/rng';
import { createRenderer } from '../systems/renderer';
import { makeMarker, makePawn, makeRock, makeTree, mat, tileColor } from './figures';
import { layoutRadius, spiralLayout, type TileSpot } from './layout';
import { drawPill, pillLook, type PillIcon } from './pill';

/** A seat on the table: its id and which silhouette and colours it uses. */
/** A seat on the table: its pawn's shape and colours (the pack theme's, GDD 2 rule 9). */
export interface SeatView { id: string; styleIndex: number; color: string; dark: string }

interface Hop { from: THREE.Vector3; to: THREE.Vector3; t: number; seconds: number; height: number }

interface Pawn {
  readonly group: THREE.Group;
  tile: number;
  hops: Hop[];
}

/** A pill in the air: it rises for good news and sinks for bad (art bible, Section 3). */
interface Floater { sprite: THREE.Sprite; t: number; life: number; dir: 1 | -1 }

/** Options a check sets: draw cheaply so a software renderer keeps up. */
export interface SceneOptions { cheap: boolean }

/** The 3D view of a match. */
export class BoardScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly spots: TileSpot[];
  private readonly tiles: THREE.Mesh[] = [];
  private readonly pawns = new Map<string, Pawn>();
  private readonly floaters: Floater[] = [];
  private readonly focus = new THREE.Vector3();
  private focusId: string | null = null;
  private baseYaw = 0;
  private userYaw = 0;
  private returning = false;
  private pulse: { tile: number; t: number } | null = null;
  private readonly radius: number;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly cfg: GameConfig,
    private readonly pack: Pack,
    seats: SeatView[],
    opts: SceneOptions,
  ) {
    const { renderer, shadows } = createRenderer(canvas, cfg.graphics, opts.cheap);
    this.renderer = renderer;
    this.scene.background = new THREE.Color('#cfe6f2');

    this.spots = spiralLayout(pack.board.length + 1, cfg.layout);
    const radius = layoutRadius(this.spots);
    this.radius = radius;
    this.scene.fog = new THREE.Fog('#cfe6f2', radius * 2.2, radius * 4.5);
    this.camera = new THREE.PerspectiveCamera(cfg.camera.fov, 16 / 9, 0.1, radius * 8);

    this.addLights(radius, shadows);
    this.addGround(radius);
    this.addTiles();
    this.addDecor(radius);
    for (const s of seats) this.addPawn(s);
    this.restAll();
    this.focus.copy(this.tileCenter(0));
    this.baseYaw = this.outwardYaw(this.focus);
    this.placeCamera(1);
  }

  /** Resizes the drawing buffer and the camera's aspect. */
  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  /** The camera follows this player's pawn. */
  setFocus(id: string): void { this.focusId = id; }

  /** Hops a pawn along a path of tiles, one tile per `hopSeconds`. */
  movePawn(id: string, path: number[], hopSeconds: number, cause: string): void {
    const p = this.pawns.get(id)!;
    let from = p.group.position.clone();
    for (const tile of path) {
      const to = this.tileCenter(tile);
      const far = from.distanceTo(to) > this.cfg.layout.spacing * 1.6; // a jump: one tall, slow arc
      const hop = { from, to, t: 0, seconds: hopSeconds * (far ? Math.max(1, path.length === 1 ? 3 : 1) : 1), height: far ? 1.6 : 0.35 };
      if (cause === 'bankrupt') hop.height = 2.4;
      p.hops.push(hop);
      from = to;
    }
    p.tile = path.at(-1) ?? p.tile;
  }

  /** Briefly lifts the tile a pawn landed on. */
  pulseTile(index: number): void { this.pulse = { tile: index, t: 0 }; }

  /** A short text rising over a pawn, like "+50". */
  /**
   * The pill for an attribute change over a pawn: "+50 [coin]", "−30 [coin]".
   * An applied change of 0 shows nothing (design/gdd/attributes.md, AC-09).
   */
  attributePill(id: string, applied: number, iconName: string): void {
    const p = this.pawns.get(id);
    if (p) this.pill(p.group.position, applied, { kind: 'attribute', name: iconName });
  }

  /** The pill for a move, over the tile it arrives on: "−3 [tile]" (design/gdd/attributes.md, rule 7). */
  movePill(from: number, to: number): void {
    const len = this.pack.board.length;
    const tile = this.pack.board.tiles.get(to);
    this.pill(this.tileCenter(to), to - from, { kind: 'tile', color: tileColor(tile, to, len), label: String(to) });
  }

  private pill(at: THREE.Vector3, applied: number, icon: PillIcon): void {
    const look = pillLook(applied);
    if (!look) return;
    const f = this.cfg.feedback;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    drawPill(c, look, icon, { good: f.goodColor, bad: f.badColor, cream: f.creamColor, ink: f.inkColor });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sprite.scale.set(1.5, 0.5625, 1);
    sprite.position.copy(at).add(new THREE.Vector3(0, look.good ? 1.2 : 1.6, 0));
    sprite.renderOrder = 10;
    this.scene.add(sprite);
    this.floaters.push({ sprite, t: 0, life: f.pillSeconds, dir: look.good ? 1 : -1 });
  }

  /** True when the player has turned the camera away from the focus. */
  get offFocus(): boolean { return Math.abs(this.userYaw) > this.cfg.camera.offFocus && !this.returning; }

  /** Turns the camera by a drag of `dx` pixels. */
  drag(dx: number): void {
    this.returning = false;
    this.userYaw -= dx * this.cfg.camera.dragSpeed;
  }

  /** Swings the camera back to the focus. */
  returnToFocus(): void { this.returning = true; }

  /** Advances animations by `dt` seconds. */
  update(dt: number): void {
    for (const p of this.pawns.values()) this.updatePawn(p, dt);
    if (this.pulse) {
      this.pulse.t += dt;
      const m = this.tiles[this.pulse.tile];
      const len = this.cfg.screenTiming.tilePulseSeconds;
      m.position.y = Math.sin(Math.min(1, this.pulse.t / len) * Math.PI) * 0.12;
      if (this.pulse.t >= len) { m.position.y = 0; this.pulse = null; }
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      f.sprite.position.y += f.dir * dt * this.cfg.feedback.pillDrift;
      (f.sprite.material as THREE.SpriteMaterial).opacity = 1 - Math.max(0, (f.t - f.life * 0.5) / (f.life * 0.5));
      if (f.t >= f.life) {
        this.scene.remove(f.sprite);
        (f.sprite.material as THREE.SpriteMaterial).map?.dispose();
        f.sprite.material.dispose();
        this.floaters.splice(i, 1);
      }
    }
    if (this.returning) {
      this.userYaw *= Math.exp(-6 * dt);
      if (Math.abs(this.userYaw) < 0.005) { this.userYaw = 0; this.returning = false; }
    }
    this.placeCamera(dt);
  }

  /** Draws a frame. */
  render(): void { this.renderer.render(this.scene, this.camera); }

  // ── Building ─────────────────────────────────────────────────────────────────────

  private addLights(radius: number, shadows: boolean): void {
    this.scene.add(new THREE.HemisphereLight('#fff4e0', '#a7c48f', 1.5));
    const sun = new THREE.DirectionalLight('#ffe2b8', 2.2);
    sun.position.set(radius * 0.8, radius * 1.6, radius * 0.5);
    sun.castShadow = shadows;
    if (shadows) {
      const s = this.cfg.graphics.shadowMapSize;
      sun.shadow.mapSize.set(s, s);
      const cam = sun.shadow.camera;
      cam.left = cam.bottom = -radius - 2;
      cam.right = cam.top = radius + 2;
      cam.near = 0.5; cam.far = radius * 5;
      sun.shadow.bias = -0.0008;
    }
    this.scene.add(sun);
  }

  private addGround(radius: number): void {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(radius * 5, 40), mat('#b9d9a1'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.12;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1.1, radius + 1.3, 0.12, 48), mat('#dccaa6'));
    table.position.y = -0.1;
    table.receiveShadow = true;
    this.scene.add(table);
  }

  private addTiles(): void {
    const len = this.pack.board.length;
    const geo = new THREE.CylinderGeometry(0.52, 0.56, 0.12, 8);
    const top = new THREE.PlaneGeometry(0.62, 0.62);
    this.spots.forEach((s, i) => {
      const def = this.pack.board.tiles.get(i);
      const tile = new THREE.Mesh(geo, mat(tileColor(def, i, len)));
      tile.position.set(s.x, 0, s.z);
      tile.receiveShadow = true;
      this.scene.add(tile);
      this.tiles.push(tile);
      // The number reads from outside the spiral (where the camera stands): its top points to the centre.
      const outward = Math.atan2(s.x, s.z);
      const label = new THREE.Mesh(top, new THREE.MeshBasicMaterial({ map: numberTexture(i), transparent: true }));
      label.rotation.set(-Math.PI / 2, outward, 0, 'YXZ');
      label.position.y = 0.065;
      if (def || i === len) {
        label.scale.setScalar(0.55);
        label.position.set(Math.sin(outward) * 0.3, 0.065, Math.cos(outward) * 0.3); // the outer edge, nearest the camera
      }
      tile.add(label);
      const marker = makeMarker(def, i, len);
      if (marker) {
        marker.position.set(-Math.sin(outward) * 0.08, 0.06, -Math.cos(outward) * 0.08);
        marker.rotation.y = s.heading + (marker.userData.alongPath === -1 ? Math.PI : 0);
        tile.add(marker);
      }
    });
  }

  private addDecor(radius: number): void {
    const rng = makeRng(this.cfg.seed + 17); // decor only: the same table for the same seed
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2, r = radius + 2 + rng() * radius * 1.1;
      const tree = makeTree(0.7 + rng() * 0.8);
      tree.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
      tree.rotation.y = rng() * Math.PI;
      this.scene.add(tree);
    }
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2, r = radius + 1.6 + rng() * radius;
      const rock = makeRock(0.6 + rng() * 1.2);
      rock.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
      this.scene.add(rock);
    }
  }

  private addPawn(seat: SeatView): void {
    const g = makePawn(seat.styleIndex, seat.color, seat.dark);
    this.scene.add(g);
    this.pawns.set(seat.id, { group: g, tile: 0, hops: [] });
  }

  // ── Animation and camera ─────────────────────────────────────────────────────────

  private tileCenter(i: number): THREE.Vector3 {
    const s = this.spots[Math.max(0, Math.min(i, this.spots.length - 1))];
    return new THREE.Vector3(s.x, 0.06, s.z);
  }

  /** Spreads the pawns sharing a tile in a small ring. */
  private restAll(): void {
    const byTile = new Map<number, Pawn[]>();
    for (const p of this.pawns.values()) {
      if (p.hops.length) continue;
      byTile.set(p.tile, [...(byTile.get(p.tile) ?? []), p]);
    }
    for (const [tile, list] of byTile) {
      const c = this.tileCenter(tile);
      list.forEach((p, k) => {
        const a = (k / list.length) * Math.PI * 2;
        const r = list.length > 1 ? 0.24 : 0;
        p.group.position.set(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r);
      });
    }
  }

  private updatePawn(p: Pawn, dt: number): void {
    const hop = p.hops[0];
    if (!hop) return;
    hop.t += dt;
    const k = Math.min(1, hop.t / hop.seconds);
    p.group.position.lerpVectors(hop.from, hop.to, k);
    p.group.position.y = hop.from.y + Math.sin(k * Math.PI) * hop.height;
    const dir = hop.to.clone().sub(hop.from);
    if (dir.lengthSq() > 1e-6) p.group.rotation.y = Math.atan2(dir.x, dir.z);
    if (k >= 1) {
      p.hops.shift();
      if (!p.hops.length) this.restAll();
    }
  }

  private outwardYaw(v: THREE.Vector3): number {
    return Math.hypot(v.x, v.z) < 0.5 ? this.baseYaw : Math.atan2(v.x, v.z);
  }

  private placeCamera(dt: number): void {
    const c = this.cfg.camera;
    const target = this.focusId ? this.pawns.get(this.focusId)!.group.position : this.focus;
    const k = 1 - Math.exp(-c.follow * dt);
    this.focus.lerp(new THREE.Vector3(target.x, 0, target.z), k);
    let want = this.outwardYaw(this.focus);
    let diff = want - this.baseYaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.baseYaw += diff * k * 0.6;
    want = this.baseYaw + this.userYaw;
    // A tall, narrow screen (a phone held upright) sees less across: step back and look more from above.
    const portrait = Math.max(1, 1 / this.camera.aspect);
    const dist = c.distance * Math.sqrt(portrait), height = c.height * portrait;
    this.camera.position.set(this.focus.x + Math.sin(want) * dist, height, this.focus.z + Math.cos(want) * dist);
    // Upright, look a little past the pawn so it sits lower on screen, with more board above it.
    const ahead = (portrait - 1) * 1.6;
    this.camera.lookAt(this.focus.x - Math.sin(want) * ahead, 0.3, this.focus.z - Math.cos(want) * ahead);
    const fog = this.scene.fog as THREE.Fog, range = Math.hypot(dist, height);
    fog.near = range * 1.1 + this.radius * 0.8;
    fog.far = range + this.radius * 3.5;
  }
}

const numberTextures = new Map<number, THREE.CanvasTexture>();

/** A tile's number, painted once. */
function numberTexture(n: number): THREE.CanvasTexture {
  let t = numberTextures.get(n);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.font = 'bold 34px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(70,58,50,0.85)';
  g.fillText(String(n), 32, 34);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  numberTextures.set(n, t);
  return t;
}
