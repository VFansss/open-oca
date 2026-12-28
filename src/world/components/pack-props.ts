import * as THREE from 'three';
import type { Pack } from '../../game/pack';
import { buildPackMiniature, freeMiniature, type Miniature } from './detailed-miniatures';

const AWARD_SECONDS = 1.65;

/** Short-lived pack reward props. Never affect board positions or rules. */
export class PackProps {
  private collectible?: Miniature;
  private reward: { at: THREE.Vector3; color: string; seconds: number } | null = null;
  private disposed = false;
  readonly ready: Promise<unknown>;

  constructor(
    pack: Pack, scene: THREE.Scene, shadows: boolean,
    private readonly changed: () => void,
  ) {
    const path = pack.categories.length ? pack.manifest.collectible_model : undefined;
    const bytes = path ? pack.file(path) : undefined;
    if (!(bytes instanceof Uint8Array)) {
      this.ready = Promise.resolve();
      return;
    }
    this.ready = buildPackMiniature(bytes, new THREE.Vector3(0.65, 0.43, 0.85)).then(model => {
      if (this.disposed) { freeMiniature(model); return; }
      model.visible = false;
      model.castShadow = model.receiveShadow = shadows;
      model.name = 'pack-collectible';
      scene.add(model);
      this.collectible = model;
      this.changed();
    }).catch(err => {
      console.warn('Could not draw a pack prop', err);
    });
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
