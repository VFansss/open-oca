// The rage a pawn carries, seen on the table (design/gdd/card-mode.md, GDD 36 rule 7): smoke that
// thickens as it builds up, and at the top flames in the player's colour all around the pawn.
// Drawing only: the board tells it each pawn's share. Two draw calls for the whole table.

import * as THREE from 'three';

/** A pawn as the fire follows it: where it stands, its colour, and how far its rage is (0–1). */
export interface RagePawn { readonly at: THREE.Vector3; readonly color: string; readonly share: number }

/** The most pawns that can burn at once: the seats of a match. */
const MAX_PAWNS = 8;
/** Flames around a pawn: a tall inner ring and a lower outer one, and a bright heart in each. */
const TONGUES = 9;
/** Puffs of smoke over a pawn at full rage. */
const PUFFS = 7;
const HOT = new THREE.Color('#ffe28a');
const SMOKE = [new THREE.Color('#b9b2ba'), new THREE.Color('#5f5660')] as const;

/** Each tongue's and puff's own pace, so none moves with another: fixed, the same on every table. */
const phase = (k: number): number => (k * 0.618034) % 1;

/** The smoke and the flames of every pawn on the table. */
export class RageFx {
  readonly object = new THREE.Group();
  private readonly flames: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly smoke: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private clock = 0;
  private burning = false;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly e = new THREE.Euler();
  private readonly c = new THREE.Color();

  constructor() {
    // A tongue: a cone standing on the origin, its widest a third of the way up, like a drop.
    const tongue = new THREE.LatheGeometry([[0, 0], [0.75, 0.16], [1, 0.34], [0.62, 0.62], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 5);
    this.flames = new THREE.InstancedMesh(tongue, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.86, depthWrite: false, fog: false }), MAX_PAWNS * TONGUES * 2);
    this.smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.72, flatShading: true, depthWrite: false }), MAX_PAWNS * PUFFS);
    for (const mesh of [this.flames, this.smoke]) {
      mesh.count = 0;
      mesh.frustumCulled = false; // its instances move all over the table
      this.object.add(mesh);
    }
    this.flames.renderOrder = 3;
    this.smoke.renderOrder = 2;
    this.object.name = 'rage';
  }

  /** True while there is anything to animate: the table must keep drawing. */
  get busy(): boolean { return this.burning; }

  /** Draws the pawns' rage `dt` seconds on; `still` (reduced motion) keeps the shapes without moving them. */
  update(dt: number, pawns: readonly RagePawn[], still: boolean): void {
    if (!still) this.clock += dt;
    let f = 0, s = 0;
    for (const p of pawns.slice(0, MAX_PAWNS)) {
      if (p.share <= 0) continue;
      if (p.share >= 1) f = this.fire(p, f); else s = this.fume(p, s);
    }
    this.flames.count = f;
    this.smoke.count = s;
    for (const mesh of [this.flames, this.smoke]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.burning = f + s > 0;
  }

  /** The flames of a furious pawn: tongues of its colour around it, each with a hot heart. */
  private fire(p: RagePawn, from: number): number {
    let n = from;
    const t = this.clock;
    for (let k = 0; k < TONGUES; k++) {
      const tall = k % 2 === 0;
      const a = (k / TONGUES) * Math.PI * 2 + 0.25 * Math.sin(t * 2.1 + phase(k) * 9);
      const flick = 0.78 + 0.22 * Math.sin(t * (9 + 5 * phase(k)) + phase(k) * 20);
      const h = (tall ? 1.32 : 0.8) * flick, w = (tall ? 0.16 : 0.14) * (1.2 - 0.25 * flick);
      const r = tall ? 0.27 : 0.36;
      const lean = 0.16 + 0.08 * Math.sin(t * 6 + phase(k) * 12);
      this.e.set(Math.sin(a + Math.PI / 2) * lean, 0, Math.cos(a + Math.PI / 2) * lean);
      this.put(this.flames, n++, p.at.x + Math.cos(a) * r, p.at.y + 0.02, p.at.z + Math.sin(a) * r, w, h, w, this.c.set(p.color));
      this.put(this.flames, n++, p.at.x + Math.cos(a) * r, p.at.y + 0.03, p.at.z + Math.sin(a) * r, w * 0.52, h * 0.55, w * 0.52, this.c.set(p.color).lerp(HOT, 0.8));
    }
    return n;
  }

  /** The smoke of a pawn whose rage builds up: puffs from its head, more and darker as it grows. */
  private fume(p: RagePawn, from: number): number {
    let n = from;
    const count = Math.max(3, Math.round(PUFFS * Math.min(1, p.share * 1.4)));
    for (let k = 0; k < count; k++) {
      const life = (this.clock * 0.42 + k / count) % 1; // each puff rises, swells and shrinks away
      const size = (0.085 + 0.085 * p.share) * Math.sin(Math.min(1, life * 1.15 + 0.08) * Math.PI) * (0.8 + 0.5 * phase(k + 3));
      const drift = 0.14 * Math.sin(this.clock * 1.3 + phase(k) * 14);
      this.e.set(phase(k) * 6, phase(k + 5) * 6, life * 2);
      this.put(this.smoke, n++, p.at.x + drift, p.at.y + 0.82 + life * 0.75, p.at.z + drift * 0.6, size, size, size, this.c.copy(SMOKE[0]).lerp(SMOKE[1], p.share));
    }
    return n;
  }

  private put(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: THREE.Color): void {
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(sx, sy, sz));
    mesh.setMatrixAt(i, this.m);
    mesh.setColorAt(i, color);
  }

  /** Frees its geometries, materials and instance buffers. */
  dispose(): void {
    for (const mesh of [this.flames, this.smoke]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.object.removeFromParent();
  }
}
