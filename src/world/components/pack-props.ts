import * as THREE from 'three';
import type { Pack } from '../../game/pack';
import { buildPackMiniature, freeMiniature, type Miniature } from './detailed-miniatures';

const AWARD_SECONDS = 1.65;

/** Pack scenery and short-lived rewards. These props never affect board positions or rules. */
export class PackProps {
  private readonly buildings: (Miniature | undefined)[] = [];
  private stage = 0;
  private collectible?: Miniature;
  private reward: { at: THREE.Vector3; color: string; seconds: number } | null = null;
  private disposed = false;
  readonly ready: Promise<unknown>;

  constructor(
    pack: Pack, scene: THREE.Scene, site: THREE.Vector3, shadows: boolean, allowRewards: boolean,
    private readonly changed: () => void,
  ) {
    const models = pack.rules.actors?.find(a => a.id === pack.rules.flood?.level?.actor)?.collapse_models ?? [];
    const load = async (path: string, size: THREE.Vector3, install: (model: Miniature) => void): Promise<void> => {
      const bytes = pack.file(path);
      if (!(bytes instanceof Uint8Array)) return;
      try {
        const model = await buildPackMiniature(bytes, size);
        if (this.disposed) { freeMiniature(model); return; }
        model.visible = false;
        model.castShadow = model.receiveShadow = shadows;
        scene.add(model);
        install(model);
        this.changed();
      } catch (err) {
        console.warn('Could not draw a pack prop', err);
      }
    };
    const loading = models.map((path, i) => load(path, new THREE.Vector3(2.2, i === 2 ? 1.65 : 2.2, 1.85), model => {
      model.position.copy(site);
      model.rotation.y = Math.atan2(-site.x, -site.z);
      model.name = `pack-collapse-${i}`;
      this.buildings[i] = model;
      this.showBuilding();
    }));
    this.ready = Promise.all(loading);
    if (allowRewards && pack.categories.length && pack.manifest.collectible_model) {
      void load(pack.manifest.collectible_model, new THREE.Vector3(0.65, 0.43, 0.85), model => {
        this.collectible = model;
        model.name = 'pack-collectible';
      });
    }
  }

  setDamage(value: number, limit: number): void {
    const stage = value * 3 >= limit * 2 ? 2 : value * 3 >= limit ? 1 : 0;
    if (stage === this.stage) return;
    this.stage = stage;
    this.showBuilding();
    this.changed();
  }

  private showBuilding(): void {
    const current = this.buildings[this.stage] ?? this.buildings.find(model => model);
    for (const model of this.buildings) if (model) model.visible = model === current;
  }

  award(at: THREE.Vector3, color: string): boolean {
    if (!this.collectible) return false;
    this.reward = { at, color, seconds: 0 };
    this.changed();
    return true;
  }

  get busy(): boolean { return this.reward !== null; }

  update(dt: number, still: boolean): void {
    const model = this.collectible, reward = this.reward;
    if (!model || !reward) return;
    reward.seconds += dt;
    if (reward.seconds >= AWARD_SECONDS) {
      model.visible = false;
      this.reward = null;
      this.changed();
      return;
    }
    model.visible = true;
    model.material.color.set(reward.color);
    model.position.copy(reward.at);
    model.position.y += 0.88 + (still ? 0 : Math.min(reward.seconds * 1.8, 0.48));
    model.rotation.y = still ? 0 : reward.seconds * 3.8;
  }

  /** The scene owns models already attached to it. Ignore any that finish decoding later. */
  dispose(): void { this.disposed = true; }
}
