// The 3D table: the spiral board on the ground, its markers, the pawns, decor, the
// sun, and the camera that follows the player whose loop is on screen. It only
// draws: the match controller tells it what happened. Implements design/game-brief.md,
// Look and references, and the camera answer ("fissa... Torna al focus").

import * as THREE from 'three';
import type { GameConfig } from '../../config';
import type { Pack } from '../../game/pack';
import { makeRng } from '../../game/rng';
import { luminance } from '../../game/pack';
import { createRenderer } from '../systems/renderer';
import { makeMarker, makePawn, makeRock, makeTree, mat, sharedMaterials, tileColor } from './figures';
import { bakeColored, bakeLabels, makePulse, withPulse, type LabelSpot } from '../systems/static-batch';
import { layoutRadius, spiralLayout, type TileSpot } from './layout';
import { drawPill, pillLook, type PillIcon, type PillLook } from './pill';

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

/** Options a check sets (draw cheaply so a software renderer keeps up), and the pack theme's table colours. */
export interface SceneOptions {
  cheap: boolean;
  /** The theme's plain tile and sky (GDD 32, rule 2); the art bible's when absent. */
  look?: { tilePlain: string; background: string; ground?: string; table?: string };
  /** The performance mode (GDD 25, GDD 27 rule 5): a lower pixel ratio and a smaller shadow map. */
  performance?: boolean;
}

/** The 3D view of a match. */
export class BoardScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly spots: TileSpot[];
  /** The landing pulse, read by the shaders of the baked table (static-batch.ts). */
  private readonly lift = makePulse();
  private readonly tilePlain: string;
  /** The theme's ground and table colours, when it has its own (GDD 32 rule 2). */
  private readonly look: { ground?: string; table?: string };
  private readonly pawns = new Map<string, Pawn>();
  private readonly floaters: Floater[] = [];
  private readonly focus = new THREE.Vector3();
  private focusId: string | null = null;
  private baseYaw = 0;
  private userYaw = 0;
  private returning = false;
  private pulse: { tile: number; t: number } | null = null;
  private readonly radius: number;
  /** True while the camera still glides toward its target. */
  private gliding = true;
  private sun!: THREE.DirectionalLight;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly cfg: GameConfig,
    private readonly pack: Pack,
    seats: SeatView[],
    opts: SceneOptions,
  ) {
    const { renderer, shadows } = createRenderer(canvas, cfg.graphics, opts.cheap, opts.performance ? cfg.performance : undefined);
    this.renderer = renderer;
    this.tilePlain = opts.look?.tilePlain ?? '#f3e7cf';
    this.look = { ground: opts.look?.ground, table: opts.look?.table };
    const sky = opts.look?.background ?? '#cfe6f2';
    this.scene.background = new THREE.Color(sky);

    this.spots = spiralLayout(pack.board.length + 1, cfg.layout);
    const radius = layoutRadius(this.spots);
    this.radius = radius;
    this.scene.fog = new THREE.Fog(sky, radius * 2.2, radius * 4.5);
    this.camera = new THREE.PerspectiveCamera(cfg.camera.fov, 16 / 9, 0.1, radius * 8);

    this.addLights(radius, shadows, opts.performance ?? false);
    // Everything that never moves, baked into one mesh and the tile numbers into another.
    const still = new THREE.Group();
    this.addGround(still, radius);
    const labels = this.addTiles(still);
    this.addDecor(still, radius);
    this.bake(still, labels, shadows);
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

  /**
   * Where the followed pawn is on the screen, 0–1 from the left and from the top, with
   * its id; null before any focus. For the checks (GDD 18, AC-01, AC-04, AC-05).
   */
  focusOnScreen(): { id: string; x: number; y: number } | null {
    const p = this.focusId === null ? undefined : this.pawns.get(this.focusId);
    if (!p) return null;
    const v = p.group.position.clone().project(this.camera);
    return { id: this.focusId!, x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }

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
  attributePill(id: string, applied: number, iconName: string, label?: string, long = false): void {
    const p = this.pawns.get(id);
    if (p) this.pill(p.group.position, pillLook(applied, label, long), { kind: 'attribute', name: iconName });
  }

  /** The pill for a move, over the tile it arrives on: "−3 [tile]" (design/gdd/attributes.md, rule 7). */
  movePill(from: number, to: number): void {
    const len = this.pack.board.length;
    const tile = this.pack.board.tiles.get(to);
    this.pill(this.tileCenter(to), pillLook(to - from), { kind: 'tile', color: tileColor(tile, to, len, this.tilePlain), label: String(to) });
  }

  private pill(at: THREE.Vector3, look: PillLook | null, icon: PillIcon): void {
    if (!look) return;
    const f = this.cfg.feedback;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    drawPill(c, look, icon, { good: f.goodColor, bad: f.badColor, cream: f.creamColor, ink: f.inkColor });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sprite.scale.set(1.5 * c.width / 256, 0.5625, 1);
    sprite.position.copy(at).add(new THREE.Vector3(0, look.good ? 1.2 : 1.6, 0));
    sprite.renderOrder = 10;
    this.scene.add(sprite);
    this.floaters.push({ sprite, t: 0, life: f.pillSeconds, dir: look.good ? 1 : -1 });
  }

  /**
   * Frees everything this table put on the GPU (GDD 27, rule 7): geometries, the baked
   * materials and textures, the shadow map and the renderer. The shared one-colour
   * materials of figures.ts stay, the next table uses them again.
   */
  dispose(): void {
    const shared = new Set(sharedMaterials());
    this.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
      o.geometry.dispose();
      for (const m of ([] as THREE.Material[]).concat(o.material)) {
        if (shared.has(m)) continue;
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
  }

  /** True while anything on the table moves: a hop, a pill, a pulse, the camera (GDD 27, rule 8). */
  get busy(): boolean {
    return this.gliding || this.returning || this.pulse !== null || this.floaters.length > 0
      || [...this.pawns.values()].some(p => p.hops.length > 0);
  }

  /** Turns the performance mode on for this table: a lower pixel ratio and a smaller shadow map. */
  setPerformance(): void {
    this.renderer.setPixelRatio(Math.min(this.renderer.getPixelRatio(), this.cfg.performance.modePixelRatio));
    const s = Math.min(this.cfg.graphics.shadowMapSize, this.cfg.performance.modeShadowMapSize);
    this.sun.shadow.mapSize.set(s, s);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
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
      const len = this.cfg.screenTiming.tilePulseSeconds;
      this.lift.tile.value = this.pulse.tile;
      this.lift.lift.value = Math.sin(Math.min(1, this.pulse.t / len) * Math.PI) * 0.12;
      if (this.pulse.t >= len) { this.lift.lift.value = 0; this.pulse = null; }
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

  private addLights(radius: number, shadows: boolean, performance: boolean): void {
    const opts = { performance };
    this.scene.add(new THREE.HemisphereLight('#fff4e0', '#a7c48f', 1.5));
    const sun = new THREE.DirectionalLight('#ffe2b8', 2.2);
    this.sun = sun;
    sun.position.set(radius * 0.8, radius * 1.6, radius * 0.5);
    sun.castShadow = shadows;
    if (shadows) {
      const s = Math.min(this.cfg.graphics.shadowMapSize, opts.performance ? this.cfg.performance.modeShadowMapSize : Infinity);
      sun.shadow.mapSize.set(s, s);
      const cam = sun.shadow.camera;
      cam.left = cam.bottom = -radius - 2;
      cam.right = cam.top = radius + 2;
      cam.near = 0.5; cam.far = radius * 5;
      sun.shadow.bias = -0.0008;
    }
    this.scene.add(sun);
  }

  private addGround(still: THREE.Group, radius: number): void {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(radius * 5, 40), mat(this.look.ground ?? '#b9d9a1'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.12;
    still.add(ground);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1.1, radius + 1.3, 0.12, 48), mat(this.look.table ?? '#dccaa6'));
    table.position.y = -0.1;
    still.add(table);
  }

  /** The tiles and their markers into `still`; returns where each tile's number lies. */
  private addTiles(still: THREE.Group): LabelSpot[] {
    const len = this.pack.board.length;
    const geo = new THREE.CylinderGeometry(0.52, 0.56, 0.12, 8);
    const labels: LabelSpot[] = [];
    this.spots.forEach((s, i) => {
      const def = this.pack.board.tiles.get(i);
      const tile = new THREE.Mesh(geo, mat(tileColor(def, i, len, this.tilePlain)));
      tile.position.set(s.x, 0, s.z);
      tile.userData.tileId = i;
      still.add(tile);
      // The number reads from outside the spiral (where the camera stands): its top points to the centre.
      const outward = Math.atan2(s.x, s.z);
      const label = new THREE.Object3D();
      label.rotation.set(-Math.PI / 2, outward, 0, 'YXZ');
      label.position.set(s.x, 0.065, s.z);
      if (def || i === len) {
        label.scale.setScalar(0.55);
        label.position.set(s.x + Math.sin(outward) * 0.3, 0.065, s.z + Math.cos(outward) * 0.3); // the outer edge, nearest the camera
      }
      label.updateMatrix();
      labels.push({ matrix: label.matrix.clone(), tile: i });
      const marker = makeMarker(def, i, len);
      if (marker) {
        marker.position.set(-Math.sin(outward) * 0.08, 0.06, -Math.cos(outward) * 0.08);
        marker.rotation.y = s.heading + (marker.userData.alongPath === -1 ? Math.PI : 0);
        tile.add(marker);
      }
    });
    return labels;
  }

  /** Bakes the still table into one shaded mesh and the tile numbers into one textured mesh. */
  private bake(still: THREE.Group, labels: LabelSpot[], shadows: boolean): void {
    const body = new THREE.Mesh(bakeColored(still), withPulse(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), this.lift));
    body.castShadow = shadows;
    body.receiveShadow = shadows;
    this.scene.add(body);
    const perRow = Math.ceil(Math.sqrt(this.spots.length));
    const numbers = new THREE.Mesh(
      bakeLabels(labels, 0.62, perRow),
      withPulse(new THREE.MeshBasicMaterial({ map: numberAtlas(this.spots.length, perRow, n => numberInk(tileColor(this.pack.board.tiles.get(n), n, this.pack.board.length, this.tilePlain))), transparent: true }), this.lift),
    );
    this.scene.add(numbers);
    still.traverse(o => { if (o instanceof THREE.Mesh && o.geometry !== body.geometry) o.geometry.dispose(); });
  }

  private addDecor(still: THREE.Group, radius: number): void {
    const rng = makeRng(this.cfg.seed + 17); // decor only: the same table for the same seed
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2, r = radius + 2 + rng() * radius * 1.1;
      const tree = makeTree(0.7 + rng() * 0.8);
      tree.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
      tree.rotation.y = rng() * Math.PI;
      still.add(tree);
    }
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2, r = radius + 1.6 + rng() * radius;
      const rock = makeRock(0.6 + rng() * 1.2);
      rock.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
      still.add(rock);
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
    this.gliding = Math.hypot(target.x - this.focus.x, target.z - this.focus.z) > 0.005;
    this.focus.lerp(new THREE.Vector3(target.x, 0, target.z), k);
    let want = this.outwardYaw(this.focus);
    let diff = want - this.baseYaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.baseYaw += diff * k * 0.6;
    if (Math.abs(diff) > 0.002) this.gliding = true;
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

/** A tile number's ink: dark on a light tile, light on a dark theme's tile (GDD 32, `dark`). */
export function numberInk(tile: string): string {
  return luminance(tile) > 0.18 ? 'rgba(70,58,50,0.85)' : 'rgba(244,238,228,0.9)';
}

/** Every tile number 0…count−1 painted in one texture, `perRow` cells of 64 px a row, each in its tile's ink. */
function numberAtlas(count: number, perRow: number, ink: (n: number) => string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = perRow * 64;
  const g = c.getContext('2d')!;
  g.font = 'bold 34px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let n = 0; n < count; n++) {
    g.fillStyle = ink(n);
    g.fillText(String(n), (n % perRow) * 64 + 32, Math.floor(n / perRow) * 64 + 34);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
