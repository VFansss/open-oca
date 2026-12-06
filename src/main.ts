// The page: wires the director (rules), the match controller (pacing), the 3D
// table and the HUD, with input, sound and the loop. The rules are in game/, what
// the checks drive is in hook.ts. Implements design/game-brief.md, Build order step 1.

import packJson from '../assets/openoca/packs/pack_classic.json';
import { config } from './config';
import { Director, type GameEvent, type PlayerSetup } from './game/director';
import { validatePack, type PackDef } from './game/pack';
import { makeRng } from './game/rng';
import { audioContext, clock, install, manual, params, seedFrom } from './hook';
import { MatchController } from './play/match-controller';
import { BoardScene, Loop, Resizer } from './world/world';
import { describe } from './ui/describe';
import { Hud, type PlayerRow, type SeatInfo } from './ui/hud';
import { i18n } from './game/i18n';

/** Simulation step in seconds: everything moves per second, never per frame. */
const STEP = 1 / 60;

const pack = packJson as unknown as PackDef;
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const cheap = params.get('cheap') === '1';

// ---- Input: keys by position (event.code), OS key repeat ignored --------------------------
const hit = new Set<string>();
const pressed = (code: string): boolean => hit.has(code);
addEventListener('keydown', e => {
  startAudio();
  if (!e.repeat) hit.add(e.code);
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('pointerup', () => startAudio());

// ---- Sound: short tones on the audio clock, started on the first gesture -----------------
let audio: { ac: AudioContext; out: GainNode } | null = null, muted = false;
function startAudio(): void {
  if (!audio) {
    const ac = audioContext();
    const out = ac.createGain(); out.gain.value = config.volume;
    out.connect(ac.destination); audio = { ac, out };
  }
  if (audio.ac.state === 'suspended') void audio.ac.resume();
}
function tone(freq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.25): void {
  if (!audio || muted) return;
  const t = audio.ac.currentTime, o = audio.ac.createOscillator(), g = audio.ac.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.out); o.start(t); o.stop(t + dur);
}

// ---- The match ---------------------------------------------------------------------------
let scene: 'title' | 'play' | 'results' | 'error' = 'title';
let director: Director | null = null;
let controller: MatchController | null = null;
let board: BoardScene | null = null;
let seats: SeatInfo[] = [];
let dieTimer = 0, dieFace = 1;
const fxRng = makeRng(seedFrom(config.seed) + 3); // the die's tumbling faces: looks only

const hud = new Hud(document.body, config, pack, i18n, {
  onRoll: () => controller?.humanAct({ type: 'roll' }),
  onChoose: option => { if (controller?.humanAct({ type: 'choose', option })) hud.hideCard(); },
  onAck: () => { if (controller?.humanAct({ type: 'ack' })) hud.hideCard(); },
  onReturnFocus: () => board?.returnToFocus(),
  onStart: n => startMatch(n),
  onRestart: () => toTitle(),
  onSkip: () => controller?.skip(),
  onTurbo: () => toggleTurbo(),
});

/** Turbo mode: everything on screen runs faster, for this match and the next. */
let turbo = false;
function toggleTurbo(): void {
  turbo = !turbo;
  if (controller) controller.turbo = turbo;
  hud.setTurbo(turbo);
}

const nameOf = (id: string): string => seats.find(s => s.id === id)?.name ?? id;

function rows(): PlayerRow[] {
  return director!.players.map(p => ({
    id: p.id, pos: p.pos, skip: p.skip, trapped: p.trapped, finishedRank: p.finishedRank, attrs: p.attrs.toJSON(),
  }));
}

function matchId(): string {
  if (manual) return `manual-${seedFrom(config.seed)}`;
  const d = new Date(), z = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}`;
}

function startMatch(aiCount: number): void {
  const n = Math.max(config.aiCount.min, Math.min(config.aiCount.max, aiCount));
  seats = Array.from({ length: n + 1 }, (_, i) => ({
    id: `p${i}`, name: config.seats[i].name, color: config.seats[i].color, dark: config.seats[i].dark, styleIndex: i, human: i === 0,
  }));
  const players: PlayerSetup[] = seats.map(s => ({ id: s.id, name: s.name, controller: s.human ? 'human' : 'ai', aiLevel: 'normal' }));
  const seed = seedFrom(config.seed);
  director = new Director({ pack, players, rng: makeRng(seed), matchId: matchId() });
  board?.renderer.dispose();
  board = makeBoard();
  if (!board) return;
  resizer.fit();
  controller = new MatchController(director, config.timing, config.ai, makeRng(seed + 1), { show });
  controller.turbo = turbo;
  hud.setSeats(seats);
  hud.hideScreen();
  hud.showTable(true);
  director.start();
  hud.updatePlayers(rows(), null);
  hud.updateTimeline(director.timeline(3, 8, controller.viewLoopId));
  scene = 'play';
  tone(523, 0.12);
}

/** Replaces the game with a full-screen message the player can read; used when the game cannot run. */
function showFatal(title: string, lines: string[]): void {
  scene = 'error';
  hud.showTable(false);
  const box = document.createElement('div');
  box.className = 'fatal';
  box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;padding:16px;background:#cfe6f2;color:#3d3548;font:16px system-ui,sans-serif;z-index:10';
  const panel = document.createElement('div');
  panel.style.cssText = 'max-width:520px;background:#fffaf2;border-radius:18px;padding:24px;box-shadow:0 10px 30px #0002;white-space:pre-wrap';
  const h = document.createElement('h2');
  h.textContent = title;
  h.style.margin = '0 0 12px';
  const p = document.createElement('p');
  p.textContent = lines.join('\n');
  p.style.margin = '0';
  panel.append(h, p);
  box.append(panel);
  document.body.append(box);
}

/** Builds the 3D table; on a browser that cannot create a WebGL context, shows the error screen and returns null. */
function makeBoard(): BoardScene | null {
  try {
    return new BoardScene(canvas, config, pack, seats.map(s => ({ id: s.id, styleIndex: s.styleIndex })), { cheap });
  } catch (err) {
    console.warn(err);
    showFatal(i18n.t('webgl_error_title'), [i18n.t('webgl_error_text')]);
    return null;
  }
}

function toTitle(): void {
  scene = 'title';
  hud.showTable(false);
  hud.hideCard();
  hud.showTitle(Number(params.get('ai')) || config.aiCount.value);
}

/** Puts one event on screen, when the controller says its turn has come. */
function show(e: GameEvent): void {
  const d = director!, b = board!;
  const line = describe(e, nameOf, pack, i18n);
  switch (e.type) {
    case 'loopStarted':
      hud.hideCard();
      hud.showDie(null);
      b.setFocus(e.playerId);
      break;
    case 'rolled':
      dieTimer = config.timing.rollSeconds;
      dieFace = e.dice[0];
      hud.showDie(dieFace, true);
      tone(220, 0.08, 'square', 0.15);
      break;
    case 'moved':
      b.movePawn(e.playerId, e.path, config.timing.hopSeconds, e.cause);
      b.movePill(e.from, e.to);
      break;
    case 'tile':
      b.pulseTile(e.index);
      tone(660, 0.1);
      break;
    case 'card': {
      const forHuman = d.current?.id === e.loopId && d.pendingCard === e.card && d.actor?.controller === 'human';
      const director_ = d.events.some(x => x.type === 'loopStarted' && x.loopId === e.loopId && x.kind === 'director');
      const color = director_ ? config.directorColor : seats.find(s => s.id === e.playerId)!.color;
      hud.showCard(e.card, forHuman ? { kind: 'answer' } : { kind: 'read', who: director_ ? i18n.t('director') : nameOf(e.playerId) }, color);
      tone(392, 0.15);
      break;
    }
    case 'chose':
      hud.markChoice(e.option, i18n.t('event_chose', { name: nameOf(e.playerId), label: d.pendingCard?.options?.[e.option]?.label
        ?? findCard(e.cardId)?.options?.[e.option]?.label ?? '' }));
      break;
    case 'attribute':
      if (attributeDef(e.attribute)?.visible !== false) b.attributePill(e.playerId, e.applied, attributeDef(e.attribute)?.icon ?? 'coin');
      break;
    case 'finished':
      tone(784, 0.3);
      break;
  }
  if (line && e.type !== 'rolled') hud.toast(line);
  if (e.type === 'rolled' && line) hud.toast(line, config.timing.rollSeconds + 1);
  hud.updatePlayers(rows(), d.current && controller ? currentViewPlayer() : null);
  hud.updateTimeline(d.timeline(3, 8, controller?.viewLoopId));
}

const attributeDef = (id: string): PackDef['attributes'][number] | undefined => pack.attributes.find(a => a.id === id);

function findCard(id: string): PackDef['cards'][string][number] | undefined {
  return Object.values(pack.cards).flat().find(c => c.id === id);
}

function currentViewPlayer(): string | null {
  const id = controller?.viewLoopId;
  if (id === undefined) return null;
  const started = director!.events.find(x => x.type === 'loopStarted' && x.loopId === id);
  return started && started.type === 'loopStarted' && started.kind === 'player' ? started.playerId : null;
}

// ---- One step of the game -----------------------------------------------------------------
function step(): void {
  if (pressed('KeyM')) { muted = !muted; if (audio) audio.out.gain.value = muted ? 0 : config.volume; }
  if (scene === 'title') {
    if (pressed('ArrowLeft') || pressed('ArrowDown')) hud.setTitleAiCount(hud.titleAiCount - 1);
    if (pressed('ArrowRight') || pressed('ArrowUp')) hud.setTitleAiCount(hud.titleAiCount + 1);
    if (pressed('Enter') || pressed('Space')) startMatch(hud.titleAiCount);
  } else if (scene === 'results') {
    if (pressed('Enter')) toTitle();
  } else if (scene === 'play') {
    const c = controller!, d = director!;
    if (pressed('KeyT')) toggleTurbo();
    if ((pressed('Space') || pressed('Enter')) && hud.readingCard && c.hold?.event.type === 'card') c.skip();
    if (pressed('Space') || pressed('Enter')) {
      if (d.phase === 'awaitRoll') c.humanAct({ type: 'roll' });
      else if (d.phase === 'awaitAck' && c.humanAct({ type: 'ack' })) hud.hideCard();
    }
    for (const [k, code] of ['Digit1', 'Digit2'].entries()) {
      if ((pressed(code) || pressed(`Numpad${k + 1}`)) && c.humanAct({ type: 'choose', option: k })) hud.hideCard();
    }
    c.step(STEP);
    const hold = c.hold;
    if (hud.readingCard) hud.setProgress(hold?.event.type === 'card' ? hold.elapsed / hold.total : 1);
    board!.update(STEP);
    if (dieTimer > 0) {
      dieTimer -= STEP;
      hud.showDie(dieTimer > 0 ? 1 + Math.floor(fxRng() * 6) : dieFace, dieTimer > 0);
    }
    hud.setRollEnabled(c.humanTurn && d.phase === 'awaitRoll');
    if (c.humanTurn && d.phase !== 'awaitRoll' && !hud.cardShown && d.pendingCard) {
      hud.showCard(d.pendingCard, { kind: 'answer' }, seats[0].color);
    }
    hud.setFocusButton(board!.offFocus);
    if (c.state === 'done') {
      scene = 'results';
      hud.showTable(false);
      hud.hideCard();
      hud.showResults(d.ranking!, rows());
      tone(523, 0.2); tone(659, 0.3); tone(784, 0.45);
    }
  }
  hud.update(STEP);
  hit.clear();
}

function draw(): void {
  if (board) board.render();
}

// ---- Screen size ---------------------------------------------------------------------------
const resizer = new Resizer((width, height) => {
  board?.resize(width, height);
  draw();
});

// ---- Camera drag: turning away shows "back to focus" ---------------------------------------
let dragX: number | null = null;
canvas.addEventListener('pointerdown', e => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (dragX === null || !board) return;
  board.drag(e.clientX - dragX);
  dragX = e.clientX;
});
canvas.addEventListener('pointerup', () => { dragX = null; });

// ---- Loop: fixed step, frame time clamped (world/systems/loop.ts) --------------------------
const loop = new Loop(clock, STEP, step, draw);

install({
  get scene() { return scene; },
  get state() {
    return {
      scene, controller: controller?.state ?? null, humanTurn: controller?.humanTurn ?? false,
      cardShown: hud.cardShown, offFocus: board?.offFocus ?? false, match: director?.snapshot() ?? null,
    };
  },
  press(code) { hit.add(code); },
  hold(code, on) { if (on) hit.add(code); },
  step(n = 1, drawIt = true) { for (let i = 0; i < n; i++) step(); if (drawIt) draw(); },
  get events() { return director?.events ?? []; },
});

// ---- Boot ----------------------------------------------------------------------------------
const packErrors = validatePack(pack);
if (packErrors.length) {
  showFatal(i18n.t('pack_error'), packErrors);
} else {
  // A table behind the title screen, so the first screen already shows the board.
  seats = config.seats.slice(0, config.aiCount.value + 1).map((s, i) => ({ id: `p${i}`, name: s.name, color: s.color, dark: s.dark, styleIndex: i, human: i === 0 }));
  board = makeBoard();
  if (board) {
    toTitle();
    hud.setTitleAiCount(Number(params.get('ai')) || config.aiCount.value);
    resizer.fit();
  }
}
if (manual) draw();
else loop.start();
