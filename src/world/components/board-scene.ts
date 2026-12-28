// The 3D table: the spiral board on the ground, its markers, the pawns, decor, the
// sun, and the camera that follows the player whose loop is on screen. It only
// draws: the match controller tells it what happened. Implements design/game-brief.md,
// Look and references, and the camera answer ("fissa... Torna al focus").

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameConfig } from '../../config';
import type { Pack, SceneLight, Theme } from '../../game/pack';
import { makeRng } from '../../game/rng';
import { luminance } from '../../game/pack';
import { CameraShot, planShot, roomAt, type Arena, type Point, type Pose } from './camera-shot';
import type { ShotCue } from '../../play/camera-shots';
import { haloTexture, makeDecor, MEADOW_COLORS, type DecorColors, type DecorKind } from './decor';
import { createRenderer, pixelRatio, type RendererSetup } from '../systems/renderer';
import { Ghosts, type GhostStep, type GhostView } from './ghosts';
import { dangerColor, makeArchetype, makeMarker, makePawn, mat, sharedMaterials, tileColor, wrapArrowMarker } from './figures';
import { RageFx, type RagePawn } from './rage-fx';
import { dressedColor, dressFigure, freeDressed, isPackFigure } from './pack-figures';
import { bakeColored, bakeLabels, makePulse, NO_TILE, withPulse, type LabelSpot } from '../systems/static-batch';
import { layoutRadius, spiralLayout, type TileSpot } from './layout';
import { drawPill, pillLook, type PillIcon, type PillLook } from './pill';
import { zoomBy } from './zoom';
import { TileStates, type TileLook } from './tile-state';
import { holeFor, Statue, type Hole } from './statue';
import { buildPackMiniature, detailedPawn, freeMiniature, hasDetailedFox, hasMiniature, hasSceneryMiniature, loadMiniature, loadSceneryMiniature, MARKER_SIZES, pawnArchetype, type MarkerKind, type Miniature } from './detailed-miniatures';
import { PackProps } from './pack-props';

/** A tile's top: its radius and its height (the tile is a short octagonal drum centred on the ground). */
const TILE_TOP_RADIUS = 0.52;
const TILE_TOP = 0.06;

/**
 * The height at the table's centre the top edge of the view reaches when the camera follows a
 * pawn on a tile `outer` from the centre at the configured view (placeCamera, landscape, no zoom).
 */
export function statueFit(camera: { fov: number; distance: number; height: number }, outer: number): number {
  const down = Math.atan2(camera.height - 0.3, camera.distance) - THREE.MathUtils.degToRad(camera.fov) / 2;
  return camera.height - (outer + camera.distance) * Math.tan(down);
}

/** A seat on the table: its id and which silhouette and colours it uses. */
/**
 * A seat on the table: its colours (the pack theme's, GDD 2 rule 9), its archetype, and the
 * pack figure it wears instead when it has one (GDD 31 rule 6b).
 */
export interface SeatView {
  id: string; styleIndex: number; color: string; dark: string;
  /** The id of the pack figure on its base; absent, the archetype `styleIndex`. */
  figure?: string;
  /** Its colour's index: a hair of height that keeps overlapping bases from flickering. */
  lift?: number;
}

interface Hop { from: THREE.Vector3; to: THREE.Vector3; t: number; seconds: number; height: number }

interface Pawn {
  readonly group: THREE.Group;
  readonly seat: SeatView;
  /** The light of its colour on the ground around the base, by night (request of 2026-12-20). */
  readonly glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  model: THREE.Object3D | null;
  tile: number;
  hops: Hop[];
  /** How far this player's rage is, 0–1 (GDD 36 rule 7). */
  rage: number;
}

/** A pill in the air: it rises for good news and sinks for bad (art bible, Section 3). */
interface Floater { sprite: THREE.Sprite; size: THREE.Vector2; t: number; life: number; dir: 1 | -1 }

/** Options a check sets (draw cheaply so a software renderer keeps up), and the pack theme's table colours. */
export interface SceneOptions {
  cheap: boolean;
  /** The pack theme (GDD 32): tiles, sky, landscape, lights, neon. The art bible's diorama when absent. */
  theme?: Theme;
  themeId?: string;
  /** The performance mode (GDD 25, GDD 27 rule 5): a lower pixel ratio and a smaller shadow map. */
  performance?: boolean;
  localMiniatures?: boolean;
  /** The pack's figures by id, fitted to a base (pack-figures.ts); null for one that did not load. */
  figures?: ReadonlyMap<string, THREE.Object3D | null>;
  /** Told the sky's colour (`#rrggbb`) when it is set and each time day and night move it. */
  onSky?: (hex: string) => void;
  /** Told each time a pawn comes down on a tile: the sound of its step (GDD 23 rule 10). */
  onStep?: () => void;
  /** A renderer lent for a picture (table-photos.ts): the scene draws with it and leaves it to its owner. */
  studio?: RendererSetup;
}

/** The 3D view of a match. */
export class BoardScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly lent: boolean;
  private readonly scene = new THREE.Scene();
  private readonly onSky?: (hex: string) => void;
  private readonly onStep?: () => void;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly spots: TileSpot[];
  /** The landing pulse, read by the shaders of the baked table (static-batch.ts). */
  private readonly lift = makePulse();
  private readonly markerSets = new Map<MarkerKind, {
    classic: THREE.Mesh;
    places: { tile: number; matrix: THREE.Matrix4; sinks: boolean; tint?: THREE.Color }[];
    detail?: THREE.InstancedMesh;
  }>();
  private classicMarkers: THREE.Mesh | null = null;
  private readonly themedGoose?: Uint8Array;
  private readonly themedGooseReady?: Promise<void>;
  private performance: boolean;
  private landmark?: {
    kind: DecorKind;
    classic: THREE.Mesh;
    classicLight?: THREE.Mesh;
    bounds: THREE.Box3;
    detail?: Miniature;
  };
  private readonly localMiniatures: boolean;
  private readonly themeId?: string;
  private readonly shadows: boolean;
  private wantsDetail = false;
  private readonly detailedPawns = new Map<number, THREE.Object3D | null>();
  private detailRequested = false;
  private disposed = false;
  private readonly tilePlain: string;
  /** The theme's scene (GDD 32 rule 10): landscape, tile colours, lights, neon. */
  private readonly look: NonNullable<Theme['scene']>;
  /** The lights by day and by night, and how far toward night the scene is now (0–1) and is going. */
  private readonly lights: { day: SceneLight; night: SceneLight };
  private nightNow = 0;
  private nightWant = 0;
  /** The light changed since the last frame drawn: the next draw is due at once, not at idle_fps. */
  private lightChanged = false;
  private hemi!: THREE.HemisphereLight;
  /** The neon: halos (one Points), coloured lights, and the clock of their slow pulse. */
  private halos: THREE.Points | null = null;
  private readonly neonLights: THREE.PointLight[] = [];
  private neonClock = 0;
  private readonly pawns = new Map<string, Pawn>();
  private readonly floaters: Floater[] = [];
  private readonly focus = new THREE.Vector3();
  private focusId: string | null = null;
  private baseYaw = 0;
  private userYaw = 0;
  /** The player's zoom, a logarithm of the distance factor: 0 is the configured view (GDD 18 rule 8). */
  private userZoom = 0;
  /** True when the view changed since the last frame drawn (a wheel step), so the next frame is drawn. */
  private viewChanged = false;
  private returning = false;
  private pulse: { tile: number; t: number } | null = null;
  /** The tiles at risk and gone (GDD 35 rules 27b-27e), over the baked table. */
  private readonly tileStates: TileStates;
  /** The actor's statue at the centre (GDD 35 rules 27g–27j); null when no actor has one. */
  private readonly statue: Statue | null = null;
  private readonly customStatue: boolean;
  private readonly customStatueReady?: Promise<void>;
  private readonly props?: PackProps;
  /** The ghosts of a ghost challenge (GDD 33 rule 9); null in any other match. */
  private ghosts: Ghosts | null = null;
  /** The pawns' smoke and flames (GDD 36 rule 7); null in a match without fury. */
  private readonly rage: RageFx | null = null;
  private readonly bufferSize = new THREE.Vector2();
  /** Reduced motion (GDD 24 rule 3): a tile at risk does not blink. */
  private still = false;
  private readonly radius: number;
  /** The close look under way (GDD 18 rule 10), and where a shot may go. */
  private shot: CameraShot | null = null;
  private readonly arena: Arena;
  /** What the camera shows now. */
  private pose: Pose = { eye: { x: 0, y: 0, z: 0 }, look: { x: 0, y: 0, z: 0 }, range: 1 };
  /** How far the camera is from what it follows, without a shot. */
  private followRange = 1;
  /** True while the camera still glides toward its target. */
  private gliding = true;
  private sun!: THREE.DirectionalLight;
  /** A check's cheap table: its pixel ratio is the check's, not the performance mode's. */
  private readonly cheap: boolean;
  /** The pack's figures by id: a seat that chose one wears it on its base (GDD 31 rule 6b). */
  private figures: ReadonlyMap<string, THREE.Object3D | null>;
  /** The soft round light under the pawns at night, shared by them all. */
  private glowMap: THREE.Texture | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly cfg: GameConfig,
    private readonly pack: Pack,
    seats: SeatView[],
    opts: SceneOptions,
  ) {
    this.lent = opts.studio !== undefined;
    const { renderer, shadows } = opts.studio ?? createRenderer(canvas, cfg.graphics, opts.cheap, opts.performance ? cfg.performance : undefined);
    this.renderer = renderer;
    this.shadows = shadows;
    this.localMiniatures = opts.localMiniatures ?? false;
    this.themeId = opts.themeId;
    this.performance = opts.performance ?? false;
    this.cheap = opts.cheap;
    this.figures = opts.figures ?? new Map();
    const theme = opts.theme;
    this.tilePlain = theme?.colors.tile_plain ?? '#f3e7cf';
    this.look = theme?.scene ?? {};
    if (this.themeId && this.look.goose_model) {
      const file = pack.file(`themes/${this.themeId}/${this.look.goose_model}`);
      if (file instanceof Uint8Array) this.themedGoose = file;
    }
    this.lights = sceneLights(theme);
    const sky = this.lights.day.sky;
    this.scene.background = new THREE.Color(sky);
    this.onSky = opts.onSky;
    this.onStep = opts.onStep;
    this.onSky?.(`#${this.scene.background.getHexString()}`);

    // A board that wraps has one more spot after the last tile: the arrow back to the start (GDD 34 rule 5).
    this.spots = spiralLayout(pack.board.length + 1 + (pack.board.wrap ? 1 : 0), cfg.layout);
    const radius = layoutRadius(this.spots);
    this.radius = radius;
    if ((pack.categories.length && pack.manifest.collectible_model) || pack.rules.actors?.some(actor => actor.collapse_models)) {
      const first = this.spots[0];
      const site = new THREE.Vector3(first.x, 0, first.z).setLength(radius + 2.8)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.49);
      site.y = -0.08;
      this.props = new PackProps(pack, this.scene, site, shadows, !this.lent, () => { this.viewChanged = true; });
    }
    this.scene.fog = new THREE.Fog(sky, radius * 2.2, radius * 4.5);
    this.camera = new THREE.PerspectiveCamera(cfg.camera.fov, 16 / 9, 0.1, radius * 8 * Math.max(1, cfg.camera.zoomMax));

    this.addLights(radius, shadows, opts.performance ?? false);
    // Everything that never moves, baked into one mesh and the tile numbers into another.
    const still = new THREE.Group();
    this.addGround(still, radius);
    const labels = this.addTiles(still);
    if (this.themedGoose && this.markerSets.has('goose')) {
      this.themedGooseReady = this.loadMarker('goose', this.themedGoose);
    }
    const glow = new THREE.Group();
    this.addDecor(still, glow, radius, opts.cheap);
    this.bake(still, labels, shadows);
    this.tileStates = new TileStates(this.scene, TILE_TOP_RADIUS, TILE_TOP + 0.002, cfg.screenTiming.tileRiskBlinkHz, renderer.capabilities.getMaxAnisotropy());
    this.bakeGlow(glow);
    const statueOf = pack.rules.actors?.find(a => a.statue)?.statue;
    const statueModel = statueOf?.model ? pack.file(statueOf.model) : undefined;
    this.customStatue = statueModel instanceof Uint8Array;
    if (statueOf) {
      // GDD 35 rule 27g: the pedestal keeps off the innermost ring of tiles.
      const rings = this.spots.map(s => Math.hypot(s.x, s.z));
      const inner = Math.min(...rings), outer = Math.max(...rings);
      // Rule 27g: never taller than the follow camera shows from the farthest tile, so its head is always in view.
      const fit = statueFit(cfg.camera, outer) * cfg.statue.frameShare;
      const statue = new Statue(Math.min(statueOf.height, fit), inner - TILE_TOP_RADIUS - 0.12, cfg.statue, !this.customStatue);
      this.statue = statue;
      statue.setShadows(shadows);
      this.scene.add(statue.object);
      if (statueModel instanceof Uint8Array) this.customStatueReady = buildPackMiniature(statueModel, statue.foxSize).then(model => {
        if (this.disposed) { freeMiniature(model); return; }
        statue.setDetailedFox(model);
        this.syncMiniatures();
      }).catch(err => console.warn('Could not draw the pack statue', err));
    }
    const inmost = Math.min(...this.spots.map(s => Math.hypot(s.x, s.z)));
    this.arena = { radius, fov: cfg.camera.fov, statue: this.statue ? { radius: Math.max(0.2, inmost - TILE_TOP_RADIUS), height: this.statue.height } : null };
    if (pack.rules.cards?.fury) {
      this.rage = new RageFx();
      this.scene.add(this.rage.object);
    }
    this.applyNight();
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
   * Starts a close look (GDD 18 rule 10) at a pawn, or at the statue. False, and the camera stays as it
   * is, when the player turned or zoomed the view, or no place over the table shows it well.
   * @param landing the tile the pawn is about to reach: the eye waits there.
   */
  lookClose(cue: ShotCue, landing: number | null = null): boolean {
    const pawn = cue.player === null ? undefined : this.pawns.get(cue.player);
    if (this.offFocus || (cue.player === null ? !this.statue : !pawn)) return false;
    // A tall, narrow screen sees less across: step back, as the follow camera does (rule 6).
    const back = Math.sqrt(Math.max(1, 1 / this.camera.aspect)), tuning = this.cfg.cameraShots, k = tuning.kinds[cue.kind];
    const shape = { ...k, distance: k.distance * back, height: k.height * back };
    const at = (v: THREE.Vector3): Point => ({ x: v.x, y: v.y + 0.4, z: v.z });
    const centre = !pawn ? { x: 0, y: this.statue!.height * 0.5, z: 0 } : at(landing === null ? pawn.group.position : this.tileCenter(landing));
    const plan = planShot(this.pose.eye, this.baseYaw, centre, pawn ? [centre, at(pawn.group.position)] : [centre], shape, this.arena, tuning.bounds, !pawn);
    if (!plan) return false;
    this.shot = new CameraShot(cue.kind, plan, shape, this.arena, tuning.bounds, this.pose, () => pawn ? at(pawn.group.position) : centre, cue.afterHops * this.cfg.timing.hopSeconds);
    return true;
  }

  /** Ends the close look: the camera goes back to the pawn it follows. */
  endLook(): void { this.shot?.end(); }

  /** How fast the match goes: slower while a close look holds, 1 otherwise. */
  get timeScale(): number { return this.shot?.timeScale ?? 1; }

  /** The close look on screen, for the checks: what it shows, where the eye is, and the farthest ground in view from the centre in table radii. */
  get closeLook(): { kind: string; holding: boolean; eye: [number, number, number]; farthest: number } | null {
    if (!this.shot) return null;
    const { eye, look } = this.pose, across = Math.hypot(look.x - eye.x, look.z - eye.z);
    const top = Math.atan2(eye.y - look.y, across) - this.cfg.camera.fov / 2 * Math.PI / 180;
    return { kind: this.shot.kind, holding: this.shot.holding, eye: [eye.x, eye.y, eye.z], farthest: top <= 0 ? Infinity : eye.y / Math.tan(top) / this.radius };
  }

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
    const len = this.pack.board.length;
    let prev = p.tile;
    for (const tile of path) {
      // Past the last tile of a board that wraps: over the arrow, then an arc to tile 1 (GDD 34 rule 5).
      if (this.pack.board.wrap && prev === len && tile === 1) {
        const over = this.tileCenter(len + 1);
        p.hops.push({ from, to: over, t: 0, seconds: hopSeconds, height: 0.35 });
        from = over;
      }
      prev = tile;
      const to = this.tileCenter(tile);
      const far = from.distanceTo(to) > this.cfg.layout.spacing * 1.6; // a jump: one tall, slow arc
      const hop = { from, to, t: 0, seconds: hopSeconds * (far ? Math.max(1, path.length === 1 ? 3 : 1) : 1), height: far ? 1.6 : 0.35 };
      if (cause === 'bankrupt') hop.height = 2.4;
      p.hops.push(hop);
      from = to;
    }
    p.tile = path.at(-1) ?? p.tile;
  }

  /** Puts a pawn on a tile at once, no hop (a guest catching up with a match under way). */
  placePawn(id: string, tile: number): void {
    const p = this.pawns.get(id);
    if (!p) return;
    p.hops.length = 0;
    p.group.position.copy(this.tileCenter(tile));
    p.tile = tile;
  }

  /** Briefly lifts the tile a pawn landed on. */
  pulseTile(index: number): void { this.pulse = { tile: index, t: 0 }; }

  /** Shows tile `index` at risk or gone, or as itself with null (GDD 35 rules 27b-27e). */
  setTileState(index: number, look: TileLook | null): void {
    const s = this.spots[index];
    if (!s) return;
    this.tileStates.set(index, s.x, s.z, look);
    this.viewChanged = true;
  }

  /** The tiles' states as the table shows them (GDD 35 rule 27b), for the checks. */
  get tileLooks(): TileStates['looks'] { return this.tileStates.looks; }

  /**
   * Where each tile in a state falls on screen, in CSS pixels, for the contrast check (GDD 35
   * AC-11): points on its mark (the stripes' band, or the dashed outline) and on the ground just
   * outside it; `clear` when no pawn stands on it, the statue does not cover it and it is all on screen.
   */
  get tileMarks(): { index: number; look: TileLook; mark: [number, number][]; ground: [number, number][]; clear: boolean }[] {
    this.camera.updateMatrixWorld();
    const css = this.renderer.domElement.getBoundingClientRect();
    const toScreen = (v: THREE.Vector3): [number, number] => {
      const p = v.clone().project(this.camera);
      return [css.left + (p.x * 0.5 + 0.5) * css.width, css.top + (0.5 - p.y * 0.5) * css.height];
    };
    const ring = (c: THREE.Vector3, r: number, y: number, n: number): [number, number][] =>
      Array.from({ length: n }, (_, k) => toScreen(new THREE.Vector3(c.x + Math.cos(k / n * Math.PI * 2) * r, y, c.z + Math.sin(k / n * Math.PI * 2) * r)));
    const ray = new THREE.Raycaster();
    const out: { index: number; look: TileLook; mark: [number, number][]; ground: [number, number][]; clear: boolean }[] = [];
    for (const [key, look] of Object.entries(this.tileStates.looks.tiles)) {
      const index = Number(key), s = this.spots[index];
      if (!s) continue;
      const c = new THREE.Vector3(s.x, TILE_TOP, s.z);
      // The stripes fill the band from 0.62 to 1 of the radius; the dashes run at 0.78 and 0.92 (tile-state.ts).
      const radii = look === 'at_risk' ? [0.7, 0.8, 0.9, 0.96] : [0.78, 0.85, 0.92];
      const mark = radii.flatMap(k => ring(c, TILE_TOP_RADIUS * k, TILE_TOP + 0.002, 48));
      const ground = ring(c, TILE_TOP_RADIUS * 1.3, 0.005, 24);
      const onPawn = [...this.pawns.values()].some(p => Math.hypot(p.group.position.x - s.x, p.group.position.z - s.z) < 1.1);
      let covered = false;
      if (this.statue) {
        const dir = c.clone().sub(this.camera.position);
        ray.set(this.camera.position, dir.clone().normalize());
        ray.far = dir.length();
        covered = ray.intersectObject(this.statue.object, true).length > 0;
      }
      const inside = [...mark, ...ground].every(([x, y]) => x >= css.left && y >= css.top && x < css.right && y < css.bottom);
      out.push({ index, look: look as TileLook, mark, ground, clear: !onPawn && !covered && inside });
    }
    return out;
  }

  /** GDD 33 rule 9: who played this challenge before runs beside you, on the first tile until `stepGhosts` moves them. */
  setGhosts(views: readonly GhostView[]): void {
    if (this.ghosts) { this.scene.remove(this.ghosts.object); this.ghosts.dispose(); this.ghosts = null; }
    if (views.length === 0) return;
    const f = this.cfg.feedback;
    this.ghosts = new Ghosts(views, tile => this.tileCenter(tile), id => this.ghostFigure(id), {
      opacity: this.cfg.ghost.opacity, markSeconds: this.cfg.ghost.markSeconds, hopSeconds: this.cfg.timing.hopSeconds,
      cream: f.creamColor, ink: f.inkColor, good: f.goodColor, bad: f.badColor,
    });
    this.scene.add(this.ghosts.object);
    this.viewChanged = true;
  }

  /** Where the ghosts are now, in the order of `setGhosts` (GDD 33, G2). */
  stepGhosts(steps: readonly GhostStep[]): void { this.ghosts?.set(steps, this.still); }

  /** The ghosts as the table shows them, `x` and `y` 0–1 on the screen, for the checks; null outside a challenge. */
  get ghostLooks(): { name: string; tile: number; right: number; hopping: boolean; mark: boolean | null; x: number; y: number }[] | null {
    return this.ghosts?.look.map(({ at, ...g }) => { const v = at.project(this.camera); return { ...g, x: (v.x + 1) / 2, y: (1 - v.y) / 2 }; }) ?? null;
  }

  private ghostFigure(id: string): THREE.Object3D | null { return this.figures.get(id)?.clone() ?? null; }

  /** Reduced motion on or off (GDD 24 rule 3): on, a tile at risk keeps its stripes steady. */
  setStill(on: boolean): void { this.still = on; this.viewChanged = true; }

  /**
   * The statue leaps at the pawn of `prey`, or straight ahead without one (GDD 35 rule 27h).
   * Nothing without a statue or with reduced motion.
   */
  statueLeap(prey: string | null): void {
    if (this.still) return;
    const at = prey === null ? undefined : this.pawns.get(prey)?.group.position;
    this.statue?.leap(at?.x, at?.z);
  }

  /** A pawn's rage, 0–1 (GDD 36 rule 7): smoke while it builds up, flames at 1. */
  setRage(id: string, share: number): void {
    const p = this.pawns.get(id);
    if (!p || p.rage === share) return;
    p.rage = share;
    this.viewChanged = true;
    this.applyPawnGlow();
  }

  /** Each pawn's rage as the table draws it, for the checks. */
  get rageLevels(): Record<string, number> { return Object.fromEntries([...this.pawns].map(([id, p]) => [id, p.rage])); }

  /**
   * A blow on the statue (GDD 36 rule 12): it reels, and the damage rises over it. A furious one
   * throws it farther.
   */
  statueHit(damage: number, fury: boolean): void {
    const s = this.statue;
    if (!s) return;
    if (!this.still) s.hit(fury ? 1 : damage / (this.pack.rules.dice.count * this.pack.rules.dice.faces * 2));
    // Beside the figure as the camera sees it, so the number does not hide who takes the blow.
    const at = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize().multiplyScalar(2.1);
    this.pill(at.setY(s.height * 0.3), { text: `−${damage}`, good: false }, { kind: 'attribute', name: 'heart' }, fury ? 2.1 : 1.6);
  }

  /** The statue's actor is held (GDD 35 rule 6b): it reels, with no number over it. */
  statueCaught(): void { if (!this.still) this.statue?.hit(1); }

  /** The statue's actor is beaten: it topples (GDD 36 rule 12). */
  statueFall(): void { this.statue?.fall(); }

  /** The statue as the table shows it, for the checks; null without one. */
  get statueLook(): { height: number; facing: number; holes: number; moving: boolean; offset: { ahead: number; up: number }; hidden: number; hiddenAt: [number, number][]; headInView: boolean } | null {
    const s = this.statue;
    if (!s) return null;
    // How many pawns the statue stands in front of: the ones a hole must show (GDD 35 rule 27i).
    const ray = new THREE.Raycaster();
    let hidden = 0;
    const hiddenAt: [number, number][] = [];
    const css = this.renderer.domElement.getBoundingClientRect();
    for (const pawn of this.pawns.values()) {
      const at = pawn.group.position.clone(); at.y += 0.4;
      const dir = at.clone().sub(this.camera.position);
      const far = dir.length();
      ray.set(this.camera.position, dir.normalize());
      ray.far = far;
      if (ray.intersectObject(s.object, true).length > 0) {
        hidden++;
        const v = at.clone().project(this.camera);
        hiddenAt.push([css.left + (v.x * 0.5 + 0.5) * css.width, css.top + (0.5 - v.y * 0.5) * css.height]);
      }
    }
    const head = new THREE.Vector3(0, s.height, 0).project(this.camera);
    return { height: s.height, facing: s.facing, holes: s.openHoles, moving: s.moving, offset: s.offset, hidden, hiddenAt, headInView: Math.abs(head.x) <= 1 && Math.abs(head.y) <= 1 && head.z < 1 };
  }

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
    // On a board that wraps, from 40 to 3 is +5, not −37 (GDD 34 rule 2).
    const len = this.pack.board.length;
    let delta = to - from;
    if (this.pack.board.wrap && Math.abs(delta) > len / 2) delta -= Math.sign(delta) * len;
    this.pill(this.tileCenter(to), pillLook(delta), { kind: 'tile', color: this.tint(to), label: String(to) });
  }

  private pill(at: THREE.Vector3, look: PillLook | null, icon: PillIcon, size = 1): void {
    if (!look) return;
    const f = this.cfg.feedback;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    drawPill(c, look, icon, { good: f.goodColor, bad: f.badColor, cream: f.creamColor, ink: f.inkColor });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sprite.scale.set(1.5 * c.width / 256 * size, 0.5625 * size, 1);
    sprite.position.copy(at).add(new THREE.Vector3(0, look.good ? 1.2 : 1.6, 0));
    sprite.renderOrder = 10;
    this.scene.add(sprite);
    this.floaters.push({ sprite, size: new THREE.Vector2(sprite.scale.x, sprite.scale.y), t: 0, life: f.pillSeconds, dir: look.good ? 1 : -1 });
  }

  /**
   * Frees everything this table put on the GPU (GDD 27, rule 7): geometries, the baked
   * materials and textures, the shadow map and the renderer. The shared one-colour
   * materials of figures.ts stay, the next table uses them again.
   */
  dispose(): void {
    this.disposed = true;
    this.props?.dispose();
    this.tileStates.dispose();
    this.statue?.dispose();
    this.ghosts?.dispose();
    this.rage?.dispose();
    const shared = new Set(sharedMaterials());
    this.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
      if (isPackFigure(o)) { freeDressed(o); return; } // the pack's figures are shared with the next table (pack-figures.ts)
      o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Mesh) o.customDepthMaterial?.dispose();
      for (const m of ([] as THREE.Material[]).concat(o.material)) {
        if (shared.has(m)) continue;
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.sun.shadow.map?.dispose();
    if (!this.lent) this.renderer.dispose();
  }

  setDetailedMiniatures(on: boolean): void {
    if (!this.localMiniatures || this.wantsDetail === on) return;
    this.wantsDetail = on;
    for (const pawn of this.pawns.values()) {
      this.refreshPawnFigure(pawn);
      if (on) this.watchDetailedPawn(pawn.seat);
    }
    this.syncMiniatures();
    if (!on || this.detailRequested) return;
    this.detailRequested = true;
    const landmark = this.landmark;
    if (landmark) {
      const { kind, bounds } = landmark;
      const at = bounds.getCenter(new THREE.Vector3());
      const yaw = Math.atan2(-at.x, -at.z);
      void loadSceneryMiniature(kind, bounds.getSize(new THREE.Vector3()), yaw).then(model => {
        if (this.disposed) { freeMiniature(model); return; }
        model.position.set(at.x, bounds.min.y, at.z);
        model.castShadow = model.receiveShadow = this.shadows;
        model.name = `detailed-decor-${kind}`;
        landmark.detail = model;
        this.scene.add(model);
        this.syncMiniatures();
      }).catch(err => console.warn(`Keeping the classic ${kind} scenery`, err));
    }
    for (const kind of this.markerSets.keys()) {
      if (kind !== 'goose' || !this.themedGoose) void this.loadMarker(kind);
    }
    const statue = this.statue;
    if (statue && hasDetailedFox && !this.customStatue) void loadMiniature('fox', statue.foxSize).then(model => {
      if (this.disposed) { freeMiniature(model); return; }
      statue.setDetailedFox(model);
      this.syncMiniatures();
    }).catch(err => console.warn('Keeping the classic fox miniature', err));
  }

  private loadMarker(kind: MarkerKind, bytes?: Uint8Array): Promise<void> {
    const set = this.markerSets.get(kind)!;
    const size = new THREE.Vector3(...MARKER_SIZES[kind]);
    return (bytes ? buildPackMiniature(bytes, size) : loadMiniature(kind, size, this.themeId)).then(model => {
      if (this.disposed) { freeMiniature(model); return; }
      const mesh = new THREE.InstancedMesh(model.geometry, withPulse(model.material, this.lift), set.places.length);
      set.places.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix);
        if (tint) mesh.setColorAt(i, tint);
      });
      mesh.geometry.setAttribute('tileId', new THREE.InstancedBufferAttribute(Float32Array.from(set.places, p => p.tile), 1));
      mesh.geometry.setAttribute('marker', new THREE.InstancedBufferAttribute(Float32Array.from(set.places, p => Number(p.sinks)), 1));
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.name = `detailed-${kind}`;
      mesh.castShadow = mesh.receiveShadow = this.shadows;
      mesh.customDepthMaterial = withPulse(new THREE.MeshDepthMaterial(), this.lift);
      set.detail = mesh;
      this.scene.add(mesh);
      this.syncMiniatures();
    }).catch(err => console.warn(`Keeping the classic ${kind} miniature`, err));
  }

  private syncMiniatures(): void {
    if (this.landmark?.detail) {
      this.landmark.detail.visible = this.wantsDetail;
      this.landmark.classic.visible = !this.wantsDetail;
      if (this.landmark.classicLight) this.landmark.classicLight.visible = !this.wantsDetail;
    }
    const showDetail = (kind: MarkerKind): boolean => kind === 'goose' && this.themedGoose
      ? this.lent || (!this.cheap && !this.performance)
      : this.wantsDetail;
    const usingDetail = [...this.markerSets].some(([kind, set]) => set.detail && showDetail(kind));
    if (this.classicMarkers) this.classicMarkers.visible = !usingDetail;
    for (const [kind, { classic, detail }] of this.markerSets) {
      const visible = Boolean(detail && showDetail(kind));
      classic.visible = usingDetail && !visible;
      if (detail) detail.visible = visible;
    }
    this.statue?.showDetailedFox(this.customStatue || this.wantsDetail);
    this.viewChanged = true;
  }

  /** True while anything on the table moves: a hop, a pill, a pulse, the camera (GDD 27, rule 8). */
  get busy(): boolean {
    return this.shot !== null || this.gliding || this.returning || this.viewChanged || this.pulse !== null || (this.tileStates.blinking && !this.still) || this.floaters.length > 0 || this.nightNow !== this.nightWant || this.lightChanged
      || (this.props?.busy ?? false) || (this.statue?.moving ?? false) || ((this.rage?.busy ?? false) && !this.still) || (this.ghosts?.busy ?? false) || [...this.pawns.values()].some(p => p.hops.length > 0);
  }

  setSceneryDamage(value: number, limit: number): void { this.props?.setDamage(value, limit); }

  awardCollectible(player: string, color: string): boolean {
    const pawn = this.pawns.get(player);
    return pawn ? this.props?.award(pawn.group.position, color) ?? false : false;
  }

  /**
   * Turns the performance mode on or off for this table: on, a lower pixel ratio and a
   * smaller shadow map; off, the graphics' own (GDD 27 rule 5). A cheap table stays cheap.
   */
  setPerformance(on = true): void {
    this.performance = on;
    if (this.themedGoose) this.syncMiniatures();
    if (!this.cheap) this.renderer.setPixelRatio(pixelRatio(this.cfg.graphics, on ? this.cfg.performance : undefined));
    const s = Math.min(this.cfg.graphics.shadowMapSize, on ? this.cfg.performance.modeShadowMapSize : Infinity);
    this.sun.shadow.mapSize.set(s, s);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  /** True when the player has turned the camera away from the focus. */
  get offFocus(): boolean {
    const c = this.cfg.camera;
    return (Math.abs(this.userYaw) > c.offFocus || Math.abs(this.userZoom) > c.offZoom) && !this.returning;
  }

  /** The player's zoom as a distance factor (1 = the configured view). */
  get zoom(): number { return Math.exp(this.userZoom); }

  /**
   * Zooms the view by `delta` (a logarithm: positive moves away, negative comes closer),
   * between `zoom_min` and `zoom_max` (GDD 18 rule 8). Stops a return to the focus.
   */
  zoomBy(delta: number): void {
    if (delta === 0) return;
    this.returning = false;
    this.endLook(); // the player's hand on the camera comes first (rule 10)
    this.userZoom = zoomBy(this.userZoom, delta, { min: this.cfg.camera.zoomMin, max: this.cfg.camera.zoomMax });
    this.viewChanged = true;
  }

  /** Turns the camera by a drag of `dx` pixels. */
  drag(dx: number): void {
    this.returning = false;
    this.endLook();
    this.userYaw -= dx * this.cfg.camera.dragSpeed;
  }

  /** Swings the camera back to the focus. */
  returnToFocus(): void { this.returning = true; }

  /**
   * Day or night (GDD 32 rule 8): the dark interface turns the scene to its night light, the
   * light one to its day; the neon glows stronger at night. A number (0 day … 1 night) is the
   * match clock's light (GDD 19 rule 10). `instant` skips the fade.
   */
  setNight(on: boolean | number, instant = false): void {
    // GDD 19 rule 10: a match clock gives any amount between; kept to hundredths, so a slow
    // dusk redraws only when the light visibly changes.
    this.nightWant = typeof on === 'number' ? Math.round(Math.min(1, Math.max(0, on)) * 100) / 100 : on ? 1 : 0;
    if (instant) { this.nightNow = this.nightWant; this.applyNight(); }
  }

  /** True when the table looks different since the last frame drawn: another light, figure or state. */
  get changed(): boolean { return this.lightChanged || this.viewChanged; }

  /** How far toward night the scene is (0 day, 1 night). */
  get night(): number { return this.nightNow; }

  /** Advances animations by `realDt` seconds: the camera's own, and the table's as slow as a close look wants. */
  update(realDt: number): void {
    const dt = realDt * this.timeScale;
    if (this.nightNow !== this.nightWant) {
      const step = dt / this.cfg.screenTiming.nightFadeSeconds;
      this.nightNow = this.nightWant > this.nightNow ? Math.min(this.nightWant, this.nightNow + step) : Math.max(this.nightWant, this.nightNow - step);
      this.applyNight();
    }
    this.neonClock += dt;
    this.pulseNeon();
    for (const p of this.pawns.values()) this.updatePawn(p, dt);
    this.ghosts?.update(dt);
    this.tileStates.update(dt, this.still);
    this.props?.update(dt, this.still);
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
      this.userYaw *= Math.exp(-6 * realDt);
      this.userZoom *= Math.exp(-6 * realDt);
      if (Math.abs(this.userYaw) < 0.005 && Math.abs(this.userZoom) < 0.005) { this.userYaw = 0; this.userZoom = 0; this.returning = false; }
    }
    this.placeCamera(realDt);
    this.makeRoom();
    if (this.statue) this.updateStatue(dt);
    this.rage?.update(dt, [...this.pawns.values()].map((p): RagePawn => ({ at: p.group.position, color: p.seat.color, share: p.rage })), this.still);
  }

  /** The statue looks at the player of the turn, glows by night, and opens a hole in front of each pawn. */
  private updateStatue(dt: number): void {
    const s = this.statue!;
    const at = this.focusId ? this.pawns.get(this.focusId)?.group.position ?? this.focus : this.focus;
    s.lookAt(at.x, at.z);
    s.setGlow(this.nightNow * this.cfg.statue.nightGlow);
    s.update(dt, this.still);
    this.camera.updateMatrixWorld();
    this.renderer.getDrawingBufferSize(this.bufferSize);
    const holes: Hole[] = [];
    const p = new THREE.Vector3();
    for (const pawn of this.pawns.values()) {
      p.copy(pawn.group.position); p.y += 0.4;
      const h = holeFor(p, this.camera, this.bufferSize.x, this.bufferSize.y, this.cfg.statue.holeRadius);
      if (h) holes.push(h);
    }
    s.setHoles(holes);
  }

  /** Draws a frame. */
  render(): void {
    this.ghosts?.fitLabels(this.camera, this.renderer.getSize(this.bufferSize).y);
    this.renderer.render(this.scene, this.camera);
    this.lightChanged = false;
    this.viewChanged = false;
  }

  /**
   * The table's photograph for the main menu's lid (GDD 22 rule 5): the pawns at the start, seen
   * from close by, drawn into `target` at its size on the page, their feet at `feet` (0 the top,
   * 1 the bottom of the picture), where the title's lettering begins. It uses a corner of the game's own
   * canvas, so call it right before `render`, which draws the frame over it. False when `target`
   * has no size yet.
   */
  photograph(target: HTMLCanvasElement, feet: number): boolean {
    const w = target.clientWidth, h = target.clientHeight;
    if (w === 0 || h === 0 || this.pawns.size === 0) return false;
    const c = this.cfg.menuPhoto, size = this.renderer.getSize(new THREE.Vector2()), ratio = this.renderer.getPixelRatio();
    const fit = Math.min(1, size.x / w, size.y / h);
    const pw = Math.floor(w * fit * ratio), ph = Math.floor(h * fit * ratio);
    const at = new THREE.Vector3();
    for (const p of this.pawns.values()) at.add(p.group.position);
    at.divideScalar(this.pawns.size);
    const yaw = this.outwardYaw(at) + c.turn;
    const eye = new THREE.PerspectiveCamera(c.fov, w / h, this.camera.near, this.camera.far);
    eye.position.set(at.x + Math.sin(yaw) * c.distance, c.height, at.z + Math.cos(yaw) * c.distance);
    eye.lookAt(at.x, c.lookHeight, at.z);
    eye.updateMatrixWorld();
    // The picture slides, the angle stays: the pawns are never under the title or the corner's buttons.
    const stand = new THREE.Vector3(at.x, 0, at.z).project(eye);
    eye.setViewOffset(w, h, ((stand.x + 1) / 2 - c.pawnsX) * w, ((1 - stand.y) / 2 - feet) * h, w, h);
    const fog = this.scene.fog as THREE.Fog, { near, far } = fog;
    fog.near = c.distance + this.radius * 0.8;
    fog.far = c.distance + this.radius * 3.5;
    const soft = this.hemi.intensity;
    this.hemi.intensity = soft + (Math.max(soft, c.nightLight) - soft) * this.nightNow;
    // The statue stands at the table's centre, where the picture would cut it: it stays out.
    if (this.statue) this.statue.object.visible = false;
    this.renderer.setViewport(0, 0, pw / ratio, ph / ratio);
    this.renderer.setScissor(0, 0, pw / ratio, ph / ratio);
    this.renderer.setScissorTest(true);
    this.renderer.render(this.scene, eye);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, size.x, size.y);
    Object.assign(fog, { near, far });
    this.hemi.intensity = soft;
    if (this.statue) this.statue.object.visible = true;
    target.width = pw;
    target.height = ph;
    const canvas = this.renderer.domElement;
    target.getContext('2d')!.drawImage(canvas, 0, canvas.height - ph, pw, ph, 0, 0, pw, ph);
    return true;
  }

  /**
   * Draws the whole table seen from its side, `w` × `h` pixels, on the canvas: a Mode's picture (GDD 31
   * rule 1b). The shaders get ready first without holding the page, where the browser can do so.
   */
  async overview(w: number, h: number): Promise<void> {
    // A one-shot photograph cannot use the provisional figure while the pack's GLB decodes.
    if (this.customStatueReady) await this.customStatueReady;
    if (this.props) await this.props.ready;
    if (this.themedGooseReady) await this.themedGooseReady;
    const c = this.cfg.tablePhoto, k = this.radius, eye = new THREE.PerspectiveCamera(c.fov, w / h, 0.1, 200);
    eye.position.set(Math.sin(c.turn) * c.distance * k, c.eyeHeight * k, Math.cos(c.turn) * c.distance * k);
    eye.lookAt(0, 0, 0);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = c.distance * k * 1.6;
    fog.far = c.distance * k * 4;
    this.hemi.intensity += (Math.max(this.hemi.intensity, c.nightLight) - this.hemi.intensity) * this.nightNow;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    await this.renderer.compileAsync(this.scene, eye);
    this.renderer.render(this.scene, eye);
  }

  // ── Building ─────────────────────────────────────────────────────────────────────

  private addLights(radius: number, shadows: boolean, performance: boolean): void {
    const opts = { performance };
    const day = this.lights.day;
    this.hemi = new THREE.HemisphereLight(day.hemi_sky, day.hemi_ground, day.hemi);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(day.sun, day.sun_intensity);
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
    ground.receiveShadow = true;
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.12;
    still.add(ground);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1.1, radius + 1.3, 0.12, 48), mat(this.look.table ?? '#dccaa6'));
    table.receiveShadow = true;
    table.position.y = -0.1;
    still.add(table);
  }

  /** The finish's index: the last tile, or none (−1) on a board that wraps (GDD 34 rule 2). */
  private get finish(): number { return this.pack.board.wrap ? -1 : this.pack.board.length; }

  /** A tile's colour: the theme's, its category's on a question tile (GDD 34 rule 7), its look's. */
  private tint(i: number): string {
    const cats = new Map(this.pack.categories.map(c => [c.id, c.color]));
    // GDD 36 rule 11: where arriving loses, the last tiles are red.
    const danger = this.pack.rules.win.type === 'defeat' ? dangerColor(this.pack.board.tiles.get(i), this.finish - i, this.cfg.hud.dangerTiles) : null;
    return danger ?? tileColor(this.pack.board.tiles.get(i), i, this.finish, this.tilePlain, this.look.tiles, cats);
  }

  /** The tiles and their markers into `still`; returns where each tile's number lies. */
  private addTiles(still: THREE.Group): LabelSpot[] {
    const len = this.pack.board.length;
    const geo = new THREE.CylinderGeometry(TILE_TOP_RADIUS, 0.56, TILE_TOP * 2, 8);
    const labels: LabelSpot[] = [];
    const alternate = new Map<MarkerKind, THREE.Group>();
    const place = (tile: THREE.Mesh, marker: THREE.Group, kind?: string, tint?: THREE.Color): void => {
      if (!(kind === 'goose' && this.themedGoose) && !(this.localMiniatures && hasMiniature(kind, this.themeId))) {
        tile.add(marker);
        return;
      }
      const modelKind = kind as MarkerKind;
      let group = alternate.get(modelKind);
      if (!group) { group = new THREE.Group(); alternate.set(modelKind, group); }
      marker.position.add(tile.position);
      marker.userData.tileId = tile.userData.tileId;
      marker.userData.detailTint = tint;
      group.add(marker);
    };
    this.spots.forEach((s, i) => {
      const def = this.pack.board.tiles.get(i);
      const arrow = this.pack.board.wrap && i === len + 1;
      const tile = new THREE.Mesh(geo, mat(arrow ? this.tilePlain : this.tint(i)));
      tile.position.set(s.x, 0, s.z);
      tile.userData.tileId = i;
      still.add(tile);
      // The number reads from outside the spiral (where the camera stands): its top points to the centre.
      const outward = Math.atan2(s.x, s.z);
      const label = new THREE.Object3D();
      label.rotation.set(-Math.PI / 2, outward, 0, 'YXZ');
      label.position.set(s.x, 0.065, s.z);
      if (def || i === this.finish) {
        label.scale.setScalar(0.55);
        label.position.set(s.x + Math.sin(outward) * 0.3, 0.065, s.z + Math.cos(outward) * 0.3); // the outer edge, nearest the camera
      }
      label.updateMatrix();
      if (arrow) {
        // No number, nobody stops here: an arrow turned towards tile 1 (GDD 34 rule 5).
        const a = wrapArrowMarker();
        const one = this.spots[1];
        a.rotation.y = Math.atan2(one.x - s.x, one.z - s.z);
        place(tile, a, 'arrow', new THREE.Color('#70ac67'));
        return;
      }
      labels.push({ matrix: label.matrix.clone(), tile: i });
      const marker = makeMarker(def, i, this.finish);
      if (marker) {
        marker.userData.marker = true;
        marker.position.set(-Math.sin(outward) * 0.08, 0.06, -Math.cos(outward) * 0.08);
        marker.rotation.y = s.heading + (marker.userData.alongPath === -1 ? Math.PI : 0);
        const kind = i === this.finish ? 'finish' : def?.look;
        let tint: THREE.Color | undefined;
        if (kind === 'arrow') tint = new THREE.Color(def?.relief === 'bonus' ? '#70ac67' : '#db7777');
        if (kind === 'coins') tint = new THREE.Color(def?.relief === 'bonus' ? '#ffffff' : '#ff8583');
        place(tile, marker, kind, tint);
      }
    });
    for (const [kind, group] of alternate) {
      const classic = this.bakeBody(group, this.shadows);
      classic.visible = false;
      const places = group.children.map(marker => {
        const sinks = marker.userData.marker === true;
        const matrix = marker.matrix.clone();
        if (!sinks) matrix.setPosition(marker.position.x, TILE_TOP, marker.position.z);
        return { tile: marker.userData.tileId as number, matrix, sinks, tint: marker.userData.detailTint as THREE.Color | undefined };
      });
      this.markerSets.set(kind, { classic, places });
    }
    if (this.markerSets.size > 0) {
      this.classicMarkers = this.addBakedBody(mergeGeometries(
        [...this.markerSets.values()].map(({ classic }) => classic.geometry),
      ), this.shadows);
    }
    return labels;
  }

  /** Bakes the still table into one shaded mesh and the tile numbers into one textured mesh. */
  private bake(still: THREE.Group, labels: LabelSpot[], shadows: boolean): void {
    this.bakeBody(still, shadows);
    const perRow = Math.ceil(Math.sqrt(this.spots.length));
    const numbers = new THREE.Mesh(
      bakeLabels(labels, 0.62, perRow),
      withPulse(new THREE.MeshBasicMaterial({ map: numberAtlas(this.spots.length, perRow, n => numberInk(this.tint(n))), transparent: true }), this.lift),
    );
    this.scene.add(numbers);
  }

  private bakeBody(still: THREE.Group, shadows: boolean): THREE.Mesh {
    const body = this.addBakedBody(bakeColored(still), shadows);
    still.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    return body;
  }

  private addBakedBody(geometry: THREE.BufferGeometry, shadows: boolean): THREE.Mesh {
    const body = new THREE.Mesh(geometry, withPulse(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), this.lift));
    body.castShadow = shadows;
    body.receiveShadow = shadows;
    body.customDepthMaterial = withPulse(new THREE.MeshDepthMaterial(), this.lift); // a sunk object casts no shadow
    this.scene.add(body);
    return body;
  }

  /** The theme's landscape (GDD 32 rule 10), and its neon: table and tile rims, halos, coloured lights. */
  private addDecor(still: THREE.Group, glow: THREE.Group, radius: number, cheap: boolean): void {
    const rng = makeRng(this.cfg.seed + 17); // decor only: the same table for the same seed
    const neon = this.look.neon;
    const dc = this.look.decor_colors;
    const colors: DecorColors = dc ? { main: dc[0], second: dc[1], accent: dc[2], neon: neon?.colors ?? [dc[2]] } : MEADOW_COLORS;
    const kind = this.look.decor ?? 'meadow';
    const decor = makeDecor(kind, radius, rng, colors);
    if (this.localMiniatures && hasSceneryMiniature(kind)) {
      const start = this.spots[0];
      // Pick scenery near the opening camera, within the footprint of an existing prop.
      const foreground = new THREE.Vector3(start.x, 0, start.z).setLength(radius + 2.5);
      const selected = decor.landmarks.reduce<{ body: THREE.Object3D; light?: THREE.Group; bounds: THREE.Box3; distance: number } | null>((best, prop) => {
        const bounds = new THREE.Box3().setFromObject(prop.body);
        const distance = bounds.distanceToPoint(foreground);
        return !best || distance < best.distance ? { ...prop, bounds, distance } : best;
      }, null);
      if (selected) {
        const classic = this.bakeBody(new THREE.Group().add(selected.body), this.shadows);
        const classicLight = selected.light ? this.bakeGlow(new THREE.Group().add(selected.light)) : undefined;
        this.landmark = { kind, classic, classicLight, bounds: selected.bounds };
      }
    }
    still.add(decor.solid);
    glow.add(decor.glow);
    for (const o of decor.sky) this.scene.add(o);
    if (!neon) return;
    if (neon.table_rim !== false) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius + 1.12, 0.05, 6, 96), mat(neon.colors[0]));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.03;
      glow.add(rim);
    }
    if (neon.tile_rims) {
      const geo = new THREE.TorusGeometry(0.55, 0.025, 4, 16);
      this.spots.forEach((p, i) => {
        const r = new THREE.Mesh(geo, mat(neon.colors[i % neon.colors.length]));
        r.rotation.x = Math.PI / 2;
        r.position.set(p.x, 0.065, p.z);
        r.userData.tileId = i;
        glow.add(r);
      });
    }
    const halos = [...decor.halos];
    for (let k = 0; k < (neon.table_rim === false ? 0 : 24); k++) {
      const a = (k / 24) * Math.PI * 2;
      halos.push({ at: new THREE.Vector3(Math.cos(a) * (radius + 1.12), 0, Math.sin(a) * (radius + 1.12)), color: neon.colors[k % neon.colors.length] });
    }
    const pos = new Float32Array(halos.length * 3), col = new Float32Array(halos.length * 3);
    halos.forEach((h, i) => {
      pos.set([h.at.x, h.at.y, h.at.z], i * 3);
      const c = new THREE.Color(h.color);
      col.set([c.r, c.g, c.b], i * 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.halos = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1.6, map: haloTexture(), vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: neon.day, fog: false,
    }));
    this.scene.add(this.halos);
    const lights = cheap ? 0 : neon.lights;
    for (let k = 0; k < lights; k++) {
      const a = (k / lights) * Math.PI * 2 + 0.4;
      const l = new THREE.PointLight(neon.colors[k % neon.colors.length], 0, radius * 1.6, 1.4);
      l.position.set(Math.cos(a) * (radius + 0.6), 1.6, Math.sin(a) * (radius + 0.6));
      this.neonLights.push(l);
      this.scene.add(l);
    }
  }

  /** The glowing parts in one unlit mesh: bright by day, brighter against the night. */
  private bakeGlow(glow: THREE.Group): THREE.Mesh | undefined {
    let any = false;
    glow.traverse(o => { if (o instanceof THREE.Mesh) any = true; });
    if (!any) return;
    const m = new THREE.Mesh(bakeColored(glow), withPulse(new THREE.MeshBasicMaterial({ vertexColors: true }), this.lift));
    this.scene.add(m);
    glow.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    return m;
  }

  /** Sets sky, fog, lights and neon between day and night (`nightNow`). */
  private applyNight(): void {
    this.lightChanged = true;
    this.applyPawnGlow();
    const k = this.nightNow, d = this.lights.day, n = this.lights.night;
    const mix = (a: string, b: string): THREE.Color => new THREE.Color(a).lerp(new THREE.Color(b), k);
    (this.scene.background as THREE.Color).copy(mix(d.sky, n.sky));
    this.onSky?.(`#${(this.scene.background as THREE.Color).getHexString()}`);
    (this.scene.fog as THREE.Fog).color.copy(mix(d.sky, n.sky));
    this.hemi.color.copy(mix(d.hemi_sky, n.hemi_sky));
    this.hemi.groundColor.copy(mix(d.hemi_ground, n.hemi_ground));
    this.hemi.intensity = d.hemi + (n.hemi - d.hemi) * k;
    this.sun.color.copy(mix(d.sun, n.sun));
    this.sun.intensity = d.sun_intensity + (n.sun_intensity - d.sun_intensity) * k;
    this.pulseNeon();
  }

  /** The neon's slow breath, drawn at the pace of the frames there are: it does not keep the table from resting (GDD 27 rule 8). */
  private pulseNeon(): void {
    const neon = this.look.neon, k = this.nightNow;
    if (!neon || !this.halos) return;
    const pulse = 0.85 + 0.15 * Math.sin(this.neonClock * 2.2);
    (this.halos.material as THREE.PointsMaterial).opacity = (neon.day + (neon.night - neon.day) * k) * pulse;
    this.neonLights.forEach((l, i) => { l.intensity = (0.6 + 5.4 * k) * (0.85 + 0.15 * Math.sin(this.neonClock * 1.7 + i)); });
  }

  /** The pawns' glow follows the night: none by day, so it costs no draw call then. */
  private applyPawnGlow(): void {
    // A furious pawn lights the ground also by day (GDD 36 rule 7).
    for (const p of this.pawns.values()) setGlow(p.glow, p.rage >= 1 ? Math.max(1, this.nightNow) : this.nightNow);
  }

  /** A pawn for a player who came in mid-match (GDD 1 rule 18), on the start tile; nothing if it has one. */
  joinPawn(seat: SeatView): void {
    if (this.pawns.has(seat.id)) return;
    this.addPawn(seat);
    this.restAll();
  }

  /** Takes a kicked player's pawn off the table (GDD 2 rule 9); the camera stays where it was. */
  removePawn(id: string): void {
    const p = this.pawns.get(id);
    if (!p) return;
    if (this.focusId === id) { this.focus.copy(p.group.position); this.focusId = null; }
    p.group.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      if (isPackFigure(o)) freeDressed(o);
      else o.geometry.dispose();
    });
    p.glow.material.dispose();
    this.scene.remove(p.group);
    this.pawns.delete(id);
    this.restAll();
  }

  /** The players with a pawn on the table, for the checks. */
  get pawnIds(): string[] { return [...this.pawns.keys()]; }

  /** The players whose pawn wears a pack figure (GDD 13 rule 7), for the checks. */
  get figurePawnIds(): string[] {
    return [...this.pawns].filter(([, p]) => {
      const f = p.group.getObjectByName('body')?.getObjectByName('figure');
      return p.seat.figure !== undefined && f !== undefined && isPackFigure(f);
    }).map(([id]) => id);
  }

  /** The colour each pawn's figure wears where it takes the player's (GDD 2 rule 13), by player: for the checks. */
  get tintedPawns(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [id, p] of this.pawns) {
      const c = dressedColor(p.group);
      if (c !== null) out[id] = c;
    }
    return out;
  }

  private addPawn(seat: SeatView): void {
    const model = this.pawnModel(seat);
    const g = makePawn(seat.styleIndex, seat.color, seat.dark, model ? dressFigure(model, seat.color) : null, seat.lift);
    // By night a light of the pawn's colour on the ground around its base, so it is found at a
    // glance on the board (request of 2026-12-20). It travels with the pawn.
    this.glowMap ??= haloTexture();
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(PAWN_GLOW_SIZE, PAWN_GLOW_SIZE), new THREE.MeshBasicMaterial({
      map: this.glowMap, color: seat.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.01;
    glow.renderOrder = 1;
    g.add(glow);
    setGlow(glow, this.nightNow);
    this.scene.add(g);
    this.pawns.set(seat.id, { group: g, seat, glow, model, tile: 0, hops: [], rage: 0 });
    if (this.wantsDetail) this.watchDetailedPawn(seat);
  }

  /**
   * A custom pack figure takes precedence. The detailed set provides the built-in archetypes.
   */
  private pawnModel(seat: SeatView): THREE.Object3D | null {
    if (seat.figure) return this.figures.get(seat.figure) ?? null;
    return this.wantsDetail ? this.detailedPawns.get(pawnArchetype(seat.styleIndex)) ?? null : null;
  }

  private watchDetailedPawn(seat: SeatView): void {
    const style = pawnArchetype(seat.styleIndex);
    if (seat.figure || this.detailedPawns.has(style)) return;
    this.detailedPawns.set(style, null);
    void detailedPawn(style).then(model => {
      if (this.disposed || !model) return;
      this.detailedPawns.set(style, model);
      for (const pawn of this.pawns.values()) {
        if (pawnArchetype(pawn.seat.styleIndex) === style) this.refreshPawnFigure(pawn);
      }
    });
  }

  private refreshPawnFigure(pawn: Pawn): void {
    const model = this.pawnModel(pawn.seat);
    if (model === pawn.model) return;
    const body = pawn.group.getObjectByName('body')!;
    const old = body.getObjectByName('figure')!;
    body.remove(old);
    old.traverse(o => { if (!(o instanceof THREE.Mesh)) return; if (isPackFigure(o)) freeDressed(o); else o.geometry.dispose(); });
    const { styleIndex, color, dark } = pawn.seat;
    const next = model ? dressFigure(model, color) : makeArchetype(styleIndex, color, dark);
    next.name = 'figure';
    body.add(next);
    pawn.model = model;
    this.viewChanged = true;
  }

  /**
   * The pack's figures arrived (they decode after the table is built): each pawn puts on its
   * figure, or its archetype again for a seat with none.
   */
  setFigures(figures: ReadonlyMap<string, THREE.Object3D | null>): void {
    this.figures = figures;
    this.viewChanged = true;
    for (const pawn of this.pawns.values()) this.refreshPawnFigure(pawn);
    this.ghosts?.dress(id => this.ghostFigure(id));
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
        const r = list.length > 1 ? 0.3 : 0; // a base's radius is 0.35: two side by side barely overlap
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
      this.onStep?.();
      if (!p.hops.length) this.restAll();
    }
  }

  /**
   * A close look shows what the table's usual distance hides (GDD 18 rule 10): the object of a tile
   * goes down where a pawn stands in it, or the fallen statue lies on it, and a pill beside the eye would fill the screen.
   */
  private makeRoom(): void {
    const close = this.shot?.closeness ?? 0, sunk = this.lift.sunk.value;
    sunk.forEach(s => s.set(NO_TILE - 1, 0));
    const over = this.statue?.lyingOver ?? []; // it stays down after the shot: the objects under it do too
    const room = [...over.map(at => ({ at, most: 1 })), ...(close > 0 ? [...this.pawns.values()].map(p => ({ at: p.group.position, most: close })) : [])];
    room.slice(0, sunk.length).forEach(({ at, most }, i) => {
      const r = roomAt(at, this.spots);
      sunk[i].set(r.tile, r.share * most);
    });
    for (const f of this.floaters) {
      const near = Math.sqrt(Math.min(1, f.sprite.position.distanceTo(this.camera.position) / this.followRange));
      f.sprite.scale.set(f.size.x, f.size.y, 1).multiplyScalar(1 + (near - 1) * close);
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
    // The player's zoom scales distance and height together: the angle stays, the view grows (rule 8).
    const zoom = Math.exp(this.userZoom);
    const dist = c.distance * Math.sqrt(portrait) * zoom, height = c.height * portrait * zoom;
    // Upright, look a little past the pawn so it sits lower on screen, with more board above it.
    const ahead = (portrait - 1) * 1.6 * zoom;
    this.pose = {
      eye: { x: this.focus.x + Math.sin(want) * dist, y: height, z: this.focus.z + Math.cos(want) * dist },
      look: { x: this.focus.x - Math.sin(want) * ahead, y: 0.3, z: this.focus.z - Math.cos(want) * ahead },
      range: Math.hypot(dist, height),
    };
    this.followRange = this.pose.range;
    if (this.shot) {
      this.pose = this.shot.step(dt, this.pose);
      if (this.shot.done) this.shot = null;
    }
    const { eye, look, range } = this.pose;
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.lookAt(look.x, look.y, look.z);
    const fog = this.scene.fog as THREE.Fog;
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

/** The theme's day and night light; the art bible's day, and a moonlit night under `forced_dark_sky`, when absent. */
export function sceneLights(theme: Theme | undefined): { day: SceneLight; night: SceneLight } {
  const day: SceneLight = theme?.scene?.day ?? {
    sky: theme?.colors.background ?? '#cfe6f2', hemi_sky: '#fff4e0', hemi_ground: '#a7c48f', hemi: 1.5, sun: '#ffe2b8', sun_intensity: 2.2,
  };
  const night: SceneLight = theme?.scene?.night ?? {
    sky: theme?.colors.forced_dark_sky ?? '#90a0a9', hemi_sky: '#9aa6c8', hemi_ground: '#3a4050', hemi: 0.7, sun: '#b8c4e8', sun_intensity: 0.7,
  };
  return { day, night };
}

/** The side of the square that carries a pawn's night glow: a little more than a tile. */
const PAWN_GLOW_SIZE = 1.5;
/** How bright the glow is at full night (0–1). */
const PAWN_GLOW_NIGHT = 0.75;

/** Sets a pawn's glow for `night` (0 day, 1 night); hidden by day. */
function setGlow(glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>, night: number): void {
  glow.material.opacity = PAWN_GLOW_NIGHT * night;
  glow.visible = night > 0.02;
}
