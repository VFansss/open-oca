// node tools/sounds.mjs <folder with Kenney's two packs, unzipped>
// (design/gdd/audio.md, rule 10): makes every sound effect in assets/openoca/sounds/. Kenney's
// recordings and the sounds drawn here in code go through the same steps: mono, the same loudness
// (the loudest 50 ms), Ogg Vorbis. It needs ffmpeg and a Chromium: PAGE_SHOT_BROWSER, or
// Playwright's own (npx playwright install chromium-headless-shell). The game never runs this.

import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const RATE = 44100;
const LOUDNESS = 0.16; // the loudest 50 ms, as RMS
const PEAK = 0.9;
const OUT = resolve('assets/openoca/sounds');

/** Our file → Kenney's (Casino Audio and Interface Sounds, CC0). */
const KENNEY = {
  roll_1: 'die-throw-2', roll_2: 'die-throw-4', roll_3: 'dice-throw-3',
  step_1: 'chip-lay-1', step_2: 'chip-lay-2', step_3: 'chip-lay-3',
  land: 'select_003', card: 'card-place-1', gain: 'chips-handle-5', lose: 'minimize_006',
  ask: 'question_003', right: 'confirmation_002', wrong: 'error_006',
  play_1: 'card-slide-2', play_2: 'card-shove-4', button: 'click_001', join: 'maximize_003',
};

/** The sounds drawn in code: how long each lasts, in seconds. Drawn in the page, by `draw` below. */
const CODE = { hit: 0.24, arrive: 0.32, fury: 1, start: 0.75, win: 2, defeat: 2.1 };

/** Runs in the page: draws one sound with Web Audio and gives back its samples. */
async function draw({ name, seconds, rate }) {
  const ac = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  let seed = 7;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const osc = (type, f0, f1, t, d, v, cut) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let tail = o.connect(g);
    if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; tail = tail.connect(f); }
    tail.connect(ac.destination); o.start(t); o.stop(t + d);
  };
  const noise = (type, f0, f1, t, d, v) => {
    const b = ac.createBuffer(1, Math.ceil(d * rate), rate), x = b.getChannelData(0);
    for (let i = 0; i < x.length; i++) x[i] = random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f).connect(g).connect(ac.destination); s.start(t);
  };
  // A held brass note: two detuned saws behind a filter, a flat body and a short release.
  const brass = (f, t, d, v, bend) => {
    const lp = ac.createBiquadFilter(), g = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.05); lp.frequency.linearRampToValueAtTime(1500, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.025); g.gain.setValueAtTime(v, t + d * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + d);
    for (const k of [0.997, 1.003]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * k, t);
      if (bend) o.frequency.linearRampToValueAtTime(f * k * bend, t + d);
      o.connect(lp); o.start(t); o.stop(t + d);
    }
    lp.connect(g).connect(ac.destination);
  };
  const sounds = {
    hit() { osc('sawtooth', 110, 110, 0, 0.22, 0.18); },
    arrive() { osc('triangle', 784, 784, 0, 0.3, 0.25); },
    fury() {
      osc('sine', 150, 42, 0, 0.6, 0.8); noise('lowpass', 1100, 180, 0, 0.24, 0.5);
      osc('sawtooth', 90, 32, 0, 0.6, 0.35, 500); noise('lowpass', 2600, 90, 0, 0.9, 0.45);
    },
    start() { brass(392, 0, 0.13, 0.22); brass(392, 0.16, 0.1, 0.22); brass(587, 0.29, 0.4, 0.25); brass(494, 0.29, 0.4, 0.16); },
    win() {
      [392, 523, 659].forEach((f, i) => brass(f, i * 0.15, 0.15, 0.24));
      brass(784, 0.45, 0.3, 0.26); brass(659, 0.8, 0.14, 0.24);
      for (const f of [523, 659, 784, 1047]) brass(f, 0.97, 0.95, 0.15);
    },
    defeat() { [[311, 0], [294, 0.36], [277, 0.72]].forEach(([f, t]) => brass(f, t, 0.32, 0.25)); brass(262, 1.08, 0.95, 0.25, 0.9); },
  };
  sounds[name]();
  return Array.from((await ac.startRendering()).getChannelData(0));
}

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr ?? r.error}`);
  return r.stdout;
}

/** Writes samples as a sound of the game, at the common loudness. */
function save(name, x) {
  const w = Math.round(RATE * 0.05);
  let peak = 0, best = 0, sum = 0;
  for (let i = 0; i < x.length; i++) {
    peak = Math.max(peak, Math.abs(x[i]));
    sum += x[i] * x[i] - (i >= w ? x[i - w] * x[i - w] : 0);
    best = Math.max(best, sum);
  }
  const k = Math.min(LOUDNESS / Math.sqrt(best / w), PEAK / peak);
  const pcm = Buffer.from(Float32Array.from(x, v => v * k).buffer);
  const file = join(OUT, `${name}.mp3`);
  writeFileSync(file, ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libmp3lame', '-q:a', '5', '-f', 'mp3', 'pipe:1'], pcm));
  console.log(`${name}.mp3  ${(x.length / RATE).toFixed(2)} s  ${statSync(file).size} B`);
}

const folder = process.argv[2];
if (!folder) { console.error('usage: node tools/sounds.mjs <folder with Casino Audio and Interface Sounds, unzipped>'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const found = readdirSync(folder, { recursive: true }).map(String);
for (const [name, theirs] of Object.entries(KENNEY)) {
  const path = found.find(p => p.replaceAll('\\', '/').endsWith(`/${theirs}.ogg`));
  if (!path) throw new Error(`${theirs}.ogg is not in ${folder}`);
  const raw = ffmpeg(['-i', join(folder, path), '-ac', '1', '-ar', String(RATE), '-f', 'f32le', 'pipe:1']);
  save(name, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
}
const browser = await chromium.launch({ executablePath: process.env.PAGE_SHOT_BROWSER || undefined });
const page = await browser.newPage();
for (const [name, seconds] of Object.entries(CODE)) save(name, await page.evaluate(draw, { name, seconds, rate: RATE }));
await browser.close();
