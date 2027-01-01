// The photographs of the Modes' tables (design/gdd/lobby.md, rule 1b): the first step of a new match
// and the lobby show each Mode with its own board, statue and theme. The game takes them, so a pack
// has them without giving any picture.

import * as THREE from 'three';
import type { GameConfig } from '../../config';
import type { Pack, Theme } from '../../game/pack';
import { createRenderer } from '../systems/renderer';
import { BoardScene } from './board-scene';

/** A table to photograph: the pack as a match plays it, its theme, by day or by night. */
export interface TableShot {
  readonly table: Pack;
  readonly theme: Theme;
  readonly themeId: string;
  readonly night: boolean;
}

/** Building a table holds the page for a moment: none starts this soon after the player touched something, in milliseconds. */
const HANDS_OFF = 500;
let lastInput = -Infinity;

/** Waits until the player's hands are still and the browser has nothing better to do (Safari cannot say: a moment). */
async function spare(): Promise<void> {
  for (let left = 0; (left = lastInput + HANDS_OFF - performance.now()) > 0;) await new Promise(done => setTimeout(done, left));
  await new Promise<void>(done => {
    if ('requestIdleCallback' in globalThis) requestIdleCallback(() => done(), { timeout: 400 });
    else setTimeout(done, 60);
  });
}

/**
 * Takes the photos asked for one at a time, each in a spare moment, and keeps them: tables that look
 * the same share one. They have a small renderer of their own, made for a batch and freed after it.
 */
export class TablePhotos {
  private taken = new Map<string, string>();
  private queue: { key: string; shot: TableShot }[] = [];
  private running = false;
  private studio: { renderer: THREE.WebGLRenderer; shadows: boolean; canvas: HTMLCanvasElement } | null = null;

  /** `cheap`: fewer details, as the table's; `onPhoto`: told each time a new one is ready. */
  constructor(private readonly cfg: GameConfig, private readonly cheap: boolean, private readonly onPhoto: () => void) {
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove']) addEventListener(type, () => { lastInput = performance.now(); }, { passive: true, capture: true });
  }

  /** The address of a table's photo, or undefined while there is none. */
  photo(shot: TableShot): string | undefined { return this.taken.get(this.keyOf(shot)) || undefined; }

  /** Takes these, in this order, in place of those still waiting. */
  request(shots: readonly TableShot[]): void {
    this.queue = shots.map(shot => ({ key: this.keyOf(shot), shot }));
    if (!this.running) void this.run();
  }

  /** Takes no more of them: a match needs the machine. */
  stop(): void { this.queue = []; }

  /** Forgets them all: another pack is in play. */
  clear(): void {
    this.stop();
    for (const url of this.taken.values()) if (url) URL.revokeObjectURL(url);
    this.taken = new Map(); // one being taken now goes to the old map, and away with it
  }

  /** What the picture shows: the board, the statue on it, the theme, the hour. */
  private keyOf({ table, themeId, night }: TableShot): string {
    const statue = table.rules.actors?.find(a => a.statue);
    return JSON.stringify([table.hash, table.board.id, table.board.length, table.board.wrap === true,
      [...table.board.tiles].map(([i, t]) => [i, t.type]), statue?.id, statue?.statue, themeId, night]);
  }

  private async run(): Promise<void> {
    this.running = true;
    try {
      while (this.queue.length) {
        await spare();
        const next = this.queue.shift(), taken = this.taken;
        if (!next || taken.has(next.key)) continue;
        // One that fails is not tried again: the screen keeps its plain place.
        taken.set(next.key, '');
        const url = await this.take(next.shot);
        if (taken !== this.taken) {
          if (url) URL.revokeObjectURL(url);
          continue;
        }
        taken.set(next.key, url);
        this.onPhoto();
      }
    } catch (err) {
      console.warn('table photo:', err);
      this.queue = [];
    } finally {
      this.running = false;
      this.close();
    }
  }

  private async take({ table, theme, themeId, night }: TableShot): Promise<string> {
    const c = this.cfg.tablePhoto, studio = this.open();
    // The cheap landscape: the picture is all table, and the scene is ready in half the time.
    const scene = new BoardScene(studio.canvas, this.cfg, table, [], { cheap: true, performance: true, theme, themeId, studio });
    try {
      scene.setNight(night, true);
      await scene.overview(c.width, c.height);
      const jpeg = await new Promise<Blob | null>(done => studio.canvas.toBlob(done, 'image/jpeg', c.quality));
      return jpeg ? URL.createObjectURL(jpeg) : '';
    } finally {
      scene.dispose();
    }
  }

  private open(): NonNullable<TablePhotos['studio']> {
    if (this.studio) return this.studio;
    const canvas = document.createElement('canvas');
    this.studio = { ...createRenderer(canvas, this.cfg.graphics, this.cheap, this.cfg.performance), canvas };
    return this.studio;
  }

  private close(): void {
    if (!this.studio) return;
    this.studio.renderer.dispose();
    this.studio.renderer.forceContextLoss();
    this.studio = null;
  }
}
