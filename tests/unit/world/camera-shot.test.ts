// design/gdd/camera.md, rule 10 and AC-10: on every board and in every landscape a close look stays
// over the table, runs into nothing on its way, and never shows the edge of the world.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { config } from '../../../src/config';
import { makeRng } from '../../../src/game/rng';
import { aim, CameraShot, clearOfStatue, eyeAt, planShot, roomAt, steepness, type Arena, type Point, type Pose, type ShotPlan, type ShotShape } from '../../../src/world/components/camera-shot';
import { makeDecor, MEADOW_COLORS, type DecorKind } from '../../../src/world/components/decor';
import { layoutRadius, spiralLayout } from '../../../src/world/components/layout';
import type { ShotKind } from '../../../src/play/camera-shots';

const KINDS: DecorKind[] = ['meadow', 'city', 'deadwood', 'sakura', 'asteroids', 'christmas', 'marina', 'downtown', 'mountains', 'patio'];
const { bounds, kinds } = config.cameraShots;
const FOV = config.camera.fov;
const PORTRAIT = 307 / 664;

interface Table { spots: { x: number; z: number }[]; arena: Arena }
/** A board of `length` tiles as board-scene.ts lays it, with or without the statue. */
function table(length: number, statue: boolean): Table {
  const spots = spiralLayout(length + 1, config.layout), radius = layoutRadius(spots);
  const inner = Math.min(...spots.map(s => Math.hypot(s.x, s.z)));
  return { spots, arena: { radius, fov: FOV, statue: statue ? { radius: inner - 0.52, height: 5 } : null } };
}
const TABLES: [string, Table][] = [['63 tiles', table(63, false)], ['30 tiles and a statue', table(30, true)], ['40 tiles and a statue', table(40, true)], ['42 tiles', table(42, false)]];

/** The shape as the scene scales it for a screen of this aspect. */
const shaped = (kind: ShotKind, aspect: number): ShotShape => {
  const back = Math.sqrt(Math.max(1, 1 / aspect)), k = kinds[kind];
  return { ...k, distance: k.distance * back, height: k.height * back };
};
/** Where the follow camera is for a pawn on `s` (board-scene.ts, placeCamera). */
function follow(s: { x: number; z: number }, aspect: number): Pose {
  const p = Math.max(1, 1 / aspect), d = config.camera.distance * Math.sqrt(p), y = config.camera.height * p, r = Math.hypot(s.x, s.z) || 1;
  const eye = { x: s.x + s.x / r * d, y, z: s.z + s.z / r * d };
  return { eye, look: { x: s.x, y: 0.3, z: s.z }, range: Math.hypot(d, y) };
}
const pawnAt = (s: { x: number; z: number }): Point => ({ x: s.x, y: 0.5, z: s.z });

/** Every plan a match on this table can ask for, with the camera it starts from. */
function plans(t: Table, aspect: number): { kind: ShotKind; from: Pose; plan: ShotPlan | null; shape: ShotShape; subject: Point }[] {
  const out: ReturnType<typeof plans> = [], last = t.spots.at(-1)!;
  const add = (kind: ShotKind, at: { x: number; z: number }, centre: Point, sights: Point[]): void => {
    const from = follow(at, aspect), shape = shaped(kind, aspect);
    out.push({ kind, from, shape, subject: centre, plan: planShot(from.eye, Math.atan2(at.x, at.z), centre, sights, shape, t.arena, bounds, kind === 'fury' || kind === 'fall') });
  };
  t.spots.forEach((s, i) => {
    if (i > t.spots.length * 0.35) for (const to of t.spots.slice(0, 2)) add('setback', s, pawnAt(to), [pawnAt(to), pawnAt(s)]);
    if (i > t.spots.length - 8) add('finish', s, pawnAt(last), [pawnAt(last), pawnAt(s)]);
    add('victory', s, pawnAt(s), [pawnAt(s)]); // the match can end with its winner anywhere
    if (t.arena.statue) for (const k of ['fury', 'fall'] as const) add(k, s, { x: 0, y: 2.5, z: 0 }, []);
  });
  return out;
}

describe('where a shot goes (GDD 18 rule 10, AC-10)', () => {
  it.each(TABLES)('%s: every moment finds a place, upright and sideways, over the table and off the statue; only a flight behind the statue may have none', (_, t) => {
    for (const aspect of [16 / 9, PORTRAIT]) for (const { kind, plan, from } of plans(t, aspect)) {
      if (!plan && kind === 'setback' && t.arena.statue) continue;
      expect(plan, `${kind} at ${aspect}`).not.toBeNull();
      expect(clearOfStatue(from.eye, eyeAt(plan!, 0), t.arena), kind).toBe(true);
      for (let k = 0; k <= 10; k++) {
        const e = eyeAt(plan!, k / 10);
        expect(Math.hypot(e.x, e.z), kind).toBeLessThanOrEqual(t.arena.radius + bounds.edge + 0.01);
        if (t.arena.statue) expect(Math.hypot(e.x, e.z) > t.arena.statue.radius + 0.35 || e.y > t.arena.statue.height, kind).toBe(true);
      }
    }
  });

  it.each(TABLES)('%s: the end of the ground never shows, wherever the subject goes', (_, t) => {
    for (const aspect of [16 / 9, PORTRAIT]) for (const { plan, subject } of plans(t, aspect).filter(x => x.plan)) for (const to of [subject, ...t.spots.map(pawnAt)]) {
      const e = eyeAt(plan!, 0.5), l = aim(e, to, t.arena, bounds);
      const pitch = Math.atan2(e.y - l.y, Math.hypot(l.x - e.x, l.z - e.z)), top = pitch - FOV / 2 * Math.PI / 180;
      expect(top).toBeGreaterThan(0);
      expect(e.y / Math.tan(top)).toBeLessThanOrEqual(t.arena.radius * bounds.viewReach * 1.001);
      expect(pitch).toBeGreaterThanOrEqual(steepness(e.y, t.arena, bounds) - 1e-6);
    }
  });

  it.each(KINDS)('%s: no part of the landscape is where the eye goes, on the way in or out', kind => {
    const CELL = 0.4;
    for (const [name, t] of TABLES) for (const seed of [config.seed + 17, 5]) {
      // The landscape as a map of heights: the tallest corner over each square of the ground.
      const d = makeDecor(kind, t.arena.radius, makeRng(seed), MEADOW_COLORS), tall = new Map<string, number>(), v = new THREE.Vector3();
      for (const g of [d.solid, d.glow]) {
        g.updateMatrixWorld(true);
        g.traverse(o => {
          if (!(o instanceof THREE.Mesh)) return;
          const at = (o.geometry as THREE.BufferGeometry).getAttribute('position');
          for (let i = 0; i < at.count; i++) {
            v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
            const key = `${Math.round(v.x / CELL)},${Math.round(v.z / CELL)}`;
            tall.set(key, Math.max(tall.get(key) ?? -1, v.y));
          }
        });
      }
      const hits: string[] = [];
      const look = (p: Point, what: string): void => {
        for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
          const h = tall.get(`${Math.round(p.x / CELL) + dx},${Math.round(p.z / CELL) + dz}`) ?? -1;
          if (h > p.y - 0.15) hits.push(`${what}: ${h.toFixed(1)} over ${p.y.toFixed(1)} at ${(Math.hypot(p.x, p.z) - t.arena.radius).toFixed(1)} past the tiles`);
        }
      };
      for (const aspect of [16 / 9, PORTRAIT]) for (const { kind: shot, plan, from } of plans(t, aspect).filter(x => x.plan)) {
        for (let k = 0; k <= 8; k++) look(eyeAt(plan!, k / 8), `${shot} held`);
        for (const end of [0, 1]) for (let k = 0; k <= 20; k++) {
          const e = eyeAt(plan!, end), at = (a: number, b: number): number => a + (b - a) * k / 20;
          look({ x: at(from.eye.x, e.x), y: at(from.eye.y, e.y), z: at(from.eye.z, e.z) }, `${shot} on its way`);
        }
      }
      expect([...new Set(hits)].slice(0, 5), `${name}, seed ${seed}`).toEqual([]);
    }
  });

  it('with no good place there is no plan', () => {
    const t = table(30, true), tight: Arena = { ...t.arena, statue: { radius: t.arena.radius, height: 20 } };
    expect(planShot(follow(t.spots[3], 1).eye, 0, pawnAt(t.spots[3]), [pawnAt(t.spots[3])], shaped('victory', 1), tight, bounds)).toBeNull();
  });
});

describe('a shot of the statue (GDD 18 rule 10)', () => {
  it('comes from the side the camera is on, also pressed against the edge of a small table', () => {
    const t = table(40, true);
    for (const kind of ['fury', 'fall'] as const) for (let i = 0; i < 40; i++) {
      const yaw = i / 40 * Math.PI * 2, shape = shaped(kind, 307 / 664);
      const from = { x: Math.sin(yaw) * 14, y: 12, z: Math.cos(yaw) * 14 };
      const plan = planShot(from, yaw, { x: 0, y: t.arena.statue!.height * 0.5, z: 0 }, [], shape, t.arena, bounds, true)!;
      expect(plan.yaw).toBe(yaw);
      expect(plan.turn).toBe(shape.turn);
    }
  });
});

describe('room for a pawn in a shot (GDD 18 rule 10)', () => {
  const tiles = [{ x: 0, z: 0 }, { x: 1.2, z: 0 }];
  it('takes the whole object away where a pawn stands, alone or beside another', () => {
    expect(roomAt({ x: 1.2, z: 0 }, tiles)).toEqual({ tile: 1, share: 1 });
    expect(roomAt({ x: 1.2, z: 0.3 }, tiles)).toEqual({ tile: 1, share: 1 });
  });
  it('leaves the objects of the tiles a pawn is clear of', () => {
    expect(roomAt({ x: 3, z: 0 }, tiles)).toEqual({ tile: 1, share: 0 });
  });
});

describe('a shot under way (GDD 18 rule 10)', () => {
  const t = table(63, false), at = t.spots.at(-1)!, from = follow(at, 16 / 9), shape = shaped('victory', 16 / 9);
  const start = (delay = 0): CameraShot => new CameraShot('victory', planShot(from.eye, 0, pawnAt(at), [], shape, t.arena, bounds)!, shape, t.arena, bounds, from, () => pawnAt(at), delay);
  const gap = (a: Pose, b: Pose): number => Math.hypot(a.eye.x - b.eye.x, a.eye.y - b.eye.y, a.eye.z - b.eye.z);

  it('slides in and back with no cut, slow only while it holds', () => {
    const s = start();
    let before = from, most = 0, slow = 0, steps = 0;
    while (!s.done && steps < 1000) {
      if (s.timeScale < 1) slow++;
      const now = s.step(1 / 60, from);
      most = Math.max(most, gap(before, now));
      before = now; steps++;
    }
    expect(steps / 60).toBeCloseTo(shape.seconds + bounds.outSeconds, 1);
    expect(slow / 60).toBeCloseTo(shape.seconds, 1);
    expect(s.closeness).toBe(0);
    expect(most).toBeLessThan(0.6); // a table unit is a tile: no step is a jump
    expect(gap(before, from)).toBeLessThan(0.01);
  });

  it('waits for its hops at full speed; ended while it waits it never starts', () => {
    const s = start(0.5);
    for (let i = 0; i < 20; i++) expect(gap(s.step(1 / 60, from), from)).toBe(0);
    expect(s.timeScale).toBe(1);
    s.end();
    s.step(1 / 60, from);
    expect(s.done).toBe(true);
  });

  it('ended halfway it goes back from where it is, at full speed', () => {
    const s = start();
    let p = from;
    for (let i = 0; i < 60; i++) p = s.step(1 / 60, from);
    s.end();
    expect(s.timeScale).toBe(1);
    expect(gap(p, s.step(1 / 60, from))).toBeLessThan(0.1);
  });
});
