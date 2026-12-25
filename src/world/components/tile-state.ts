// The global looks of a tile's state (GDD 35 rules 27b-27e): the same in every theme, by day
// and by night, because they are unlit and carry their own light and dark.
// - at risk: the tile whole, a rim of yellow and black warning stripes that blinks;
// - gone: the tile's outline dashed twice (a dark ring, a light one inside it), its face washed dark.
// The tile's number stays readable: the overlay lies under the baked numbers.

import * as THREE from 'three';

/** A state a tile shows (GDD 35 rule 27b). */
export type TileLook = 'at_risk' | 'gone';

const SIZE = 256;
/** The yellow of the warning stripes, and their black. */
const WARN_YELLOW = '#ffd000';
const WARN_BLACK = '#141414';

/** The octagon of a tile's top, in the canvas, as the circle's UVs lay it (8 corners at 45°). */
function octagon(ctx: CanvasRenderingContext2D, scale: number, fresh = true): void {
  if (fresh) ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const x = (Math.cos(a) * scale + 1) / 2 * SIZE;
    const y = (1 - (Math.sin(a) * scale + 1) / 2) * SIZE;
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function canvasTexture(draw: (ctx: CanvasRenderingContext2D) => void, anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // A far tile is seen at a grazing angle: without it the stripes and dashes blur into one grey.
  tex.anisotropy = anisotropy;
  return tex;
}

/** The rim of warning stripes: the outer band of the octagon, the centre left clear for the number. */
function riskTexture(anisotropy: number): THREE.CanvasTexture {
  return canvasTexture(ctx => {
    ctx.save();
    // One path of two octagons: even-odd keeps the band between them.
    octagon(ctx, 1);
    octagon(ctx, 0.62, false);
    ctx.clip('evenodd');
    ctx.fillStyle = WARN_BLACK;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = WARN_YELLOW;
    // Wide stripes: on a far tile narrow ones would blend into one colour.
    const w = SIZE / 8;
    for (let x = -SIZE; x < SIZE * 2; x += w * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w - SIZE, SIZE); ctx.lineTo(x - SIZE, SIZE);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // A black edge: the tile's outline stays dark against a light tile or ground at any distance.
    octagon(ctx, 0.96);
    ctx.lineWidth = SIZE / 22;
    ctx.strokeStyle = WARN_BLACK;
    ctx.stroke();
  }, anisotropy);
}

/**
 * The tile gone: its face washed dark, its outline dashed twice, a dark ring and a light ring
 * inside it, side by side so that from afar they do not blend: one of them reads on any ground.
 */
function goneTexture(anisotropy: number): THREE.CanvasTexture {
  return canvasTexture(ctx => {
    octagon(ctx, 0.97);
    ctx.fillStyle = 'rgba(10, 20, 30, 0.55)';
    ctx.fill();
    ctx.setLineDash([SIZE / 11, SIZE / 18]);
    ctx.lineWidth = SIZE / 13;
    ctx.strokeStyle = '#101010';
    octagon(ctx, 0.92);
    ctx.stroke();
    ctx.lineWidth = SIZE / 16;
    ctx.strokeStyle = '#f4f4f4';
    octagon(ctx, 0.78);
    ctx.stroke();
  }, anisotropy);
}

/** The overlays of a table: made on demand, one per tile in a state, cheap to change. */
export class TileStates {
  private readonly group = new THREE.Group();
  private readonly geo: THREE.CircleGeometry;
  private textures: Partial<Record<TileLook, THREE.CanvasTexture>> = {};
  private readonly shown = new Map<number, { look: TileLook; mesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> }>();
  private clock = 0;

  /**
   * @param parent where the overlays go (the scene)
   * @param radius the tile top's radius
   * @param height the tile top's height: the overlay lies a hair above it, under the numbers
   * @param blinkHz blinks per second of a tile at risk (GDD 35 rule 27d, at most 2)
   * @param anisotropy the renderer's texture anisotropy, so far marks stay sharp
   */
  constructor(parent: THREE.Object3D, radius: number, private readonly height: number, private readonly blinkHz: number, private readonly anisotropy = 1) {
    this.geo = new THREE.CircleGeometry(radius, 8);
    this.geo.rotateX(-Math.PI / 2);
    parent.add(this.group);
  }

  private texture(look: TileLook): THREE.CanvasTexture {
    return this.textures[look] ??= look === 'at_risk' ? riskTexture(this.anisotropy) : goneTexture(this.anisotropy);
  }

  /** Shows tile `index` at `(x, z)` in `look`, or as itself (null). */
  set(index: number, x: number, z: number, look: TileLook | null): void {
    const old = this.shown.get(index);
    if (old && old.look === look) return;
    if (old) { this.group.remove(old.mesh); old.mesh.material.dispose(); this.shown.delete(index); }
    if (!look) return;
    const material = new THREE.MeshBasicMaterial({
      // No fog: a far tile's state stays as readable as a near one's (GDD 35 AC-11).
      map: this.texture(look), transparent: true, depthWrite: false, toneMapped: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(this.geo, material);
    mesh.position.set(x, this.height, z);
    // Drawn before the tile numbers (transparent too), which it never writes over.
    mesh.renderOrder = -1;
    this.group.add(mesh);
    this.shown.set(index, { look, mesh });
  }

  /** What each tile in a state shows, by index, and the at-risk stripes' opacity now (for the checks). */
  get looks(): { tiles: Record<number, TileLook>; riskOpacity: number | null } {
    const tiles: Record<number, TileLook> = {};
    let riskOpacity: number | null = null;
    for (const [i, s] of this.shown) { tiles[i] = s.look; if (s.look === 'at_risk') riskOpacity = s.mesh.material.opacity; }
    return { tiles, riskOpacity };
  }

  /** True when a tile at risk blinks: then the table must keep drawing. */
  get blinking(): boolean { return [...this.shown.values()].some(s => s.look === 'at_risk'); }

  /** Moves the blink on by `dt` seconds; `still` (reduced motion) keeps the stripes steady. */
  update(dt: number, still: boolean): void {
    this.clock += dt;
    // A soft square wave: steady stripes, then a dim beat, `blinkHz` times a second.
    const phase = (this.clock * this.blinkHz) % 1;
    const opacity = still ? 1 : phase < 0.6 ? 1 : 0.3;
    for (const s of this.shown.values()) if (s.look === 'at_risk') s.mesh.material.opacity = opacity;
  }

  /** Frees the overlays' geometry, materials and textures. */
  dispose(): void {
    for (const s of this.shown.values()) s.mesh.material.dispose();
    this.shown.clear();
    this.geo.dispose();
    for (const t of Object.values(this.textures)) t?.dispose();
    this.textures = {};
    this.group.removeFromParent();
  }
}
