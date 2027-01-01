// The page: wires the director (rules), the match controller (pacing), the 3D
// table and the HUD, with input, sound and the loop. The rules are in game/, what
// the checks drive is in hook.ts. Implements design/game-brief.md, Build order step 1.

import { config } from './config';
import { Director, replay, type GameEvent, type MatchRecord, type PlayerSetup } from './game/director';
import { darkVariant, eventCount, PLAYER_COLOR_COUNT, loadPack, musicPath, parseClock, parseSetupCode, problemMessage, resolveSetup, rulesetOf, tableOf, textIn, type ClockSetting, type Pack, type PackFile, type PackFiles, type PackPlaylist, type Problem, type Text, type Theme } from './game/pack';
import { bundledPackFiles, bundledPackIds, remoteTracks } from './play/bundled-pack';
import { openZip } from './play/zip';
import { makeRng } from './game/rng';
import { audioContext, clock, install, manual, params, patchPack, seedFrom } from './hook';
import { MatchController, type Hold, type NetHooks } from './play/match-controller';
import { realWatch, type StartWatch } from './play/stopwatch';
import { StallWatch } from './play/stall';
import { MatchHold } from './play/match-hold';
import { comebackToken } from './play/comeback';
import { fetchLobbies, listingOf, LobbyCache, roomsFor, type LobbiesRead } from './play/lobbies';
import { standInAction } from './game/ai';
import { formatMinute, MatchClock } from './play/clock';
import { matchAt, nextMatch, startPlaylist, type PlaylistRun } from './play/match-playlist';
import { addSeat, canAddSeat, canStart, clearSeat, firstEmptySeat, toggleSeatKind, withoutOnline as localSeats_, defaultSetup, freeGuest, isOnline, matchClock, matchSeed, onlineIds, type MatchSetup, nextSpeed, type Speed, playersOf, renameSeat, restoreSetup, seatGuest, setAiLevel, settleNames, themeOrder, upgradeLobby, pickTheme, LOBBY_VERSION, RANDOM_THEME, soloSetup, type SetupLimits } from './play/match-setup';
import { browserStore, motionReduced, SettingsStore } from './play/settings';
import { detailedPawn, hasLocalMiniatures } from './world/components/detailed-miniatures';
import { colorblindPalette } from './play/accessibility';
import type { Dir } from './play/gamepad';
import { FpsMeter } from './play/fps-meter';
import { drawDue, FrameWatch } from './play/frame-watch';
import { checkMatch, coopCheckMatch, longestCheck, replayMs, rngValues } from './play/determinism-check';
import { BoardScene, Loop, Resizer, type SeatView } from './world/world';
import { pinchZoom, wheelZoom } from './world/components/zoom';
import { actorName, actorOfEvent, describe, effectText } from './ui/describe';
import { categoryTokenIcon } from './ui/attribute-chips';
import { closesCard } from './ui/card-events';
import { cardLine, logSegments, markedName, nextLogLook, type Segment } from './ui/event-log';
import { logFits, type ToldLine } from './ui/event-log-view';
import type { HowToPlayView, SetupInfo } from './ui/setup-explain';
import { PadInputs } from './pad-input';
import { moveFocus, overlayOf, usable, useControl } from './ui/focus-nav';
import { compactScreen, Hud, type AccessPatch, type CardMode, type CardTarget, type ChosenView, type MenuView, type LookPickerView, type PlayerRow, type SeatInfo, type TrackCredit } from './ui/hud';
import { ShotPicker, shotFor } from './play/camera-shots';
import { MusicPlayer, type PlayableTrack } from './play/music';
import { SoundPlayer } from './play/sounds';
import { soundBytes } from './play/bundled-sounds';
import { ShownRows } from './ui/shown-rows';
import { inEveryLanguage, languageName, LANGUAGES, makeTranslator, pickLanguage, stringsOf } from './game/i18n';
import { guestError, OnlineGuest, OnlineHost } from './online';
import { challengeOf, Challenges, type Race } from './challenges';
import { challengeQuestions, ghostAt } from './game/ghost';
import { ghostCodeFrom, GhostClient, ghostLink, hashGhost, mayWorkLater } from './play/ghost-client';
import { boardLines, answerTime, daysLeft, ghostPawn, ghostsOnBoard, pawnKept } from './play/ghost-board';
import { GhostFit } from './play/ghost-fit';
import type { GhostRun } from './play/ghost-client';
import { GhostStore, type GhostEntry } from './play/ghost-store';
import type { GhostShare } from './ui/ghost-screens';
import serverConfig from '../server/config.json';
import { TapCounter } from './play/taps';
import type { HookSeat, HostSession, RoomHooks, RoomPack } from './game/net';
import { formatRoomCode, hashRoom, relayBase, roomCodeFrom, roomLink } from './play/relay';
import { describeClock } from './ui/clock-controls';
import { packFigures } from './world/components/pack-figures';
import { fetchLocalPacks, fetchRemotePack, remotePackUrl } from './play/local-packs';
import { endLoading, loadingStatus } from './ui/loading';
import { menuNotes } from './ui/menu-notes';
import { cardEntries, cardOutcome, type OutcomeLine } from './play/card-outcome';
import { handOf, rollsText, spanText } from './play/hand';
import type { EnemyView } from './ui/hand-view';
import { archetypeOf, ARCHETYPE_COUNT, assignRandomPackFigures, defaultLook, lookChoices, lookOf, packFigureOf, parseLook, pickRandomPackFigure, setLook, setSoloLook, settleLooks, takenFor, type FigureRef, type LookChoices, type SeatLook } from './play/seat-look';
import { PawnPreview } from './world/components/pawn-preview';
import { FigurePhotos } from './world/components/figure-photo';
import { TablePhotos, type TableShot } from './world/components/table-photos';

// ---- Settings: the local profile, read once (design/gdd/settings.md) --------------------
const settings = new SettingsStore(browserStore(), { name: '', volume: config.volume, musicVolume: config.musicVolume, sfxVolume: config.sfxVolume });
/** The language on screen (GDD 5, rule 1): saved, else the browser's, else English; only with a table. The options change it (`changeLanguage`). */
let lang = pickLanguage(settings.value.language, navigator.language, LANGUAGES);
document.documentElement.lang = lang;

/** The game's strings in the chosen language: a gap throws in development and checks, shows its key in production (GDD 5, rule 3). */
const i18n = makeTranslator(!import.meta.env.PROD, lang);

/** Simulation step in seconds: everything moves per second, never per frame. */
const STEP = 1 / 60;

/** This browser's ghost challenges (GDD 33 rules 8 and 12), and what the game thinks of the packs' (ADR-0015 decision 2). */
const ghostStore = new GhostStore(browserStore(), Date.now, n => crypto.getRandomValues(new Uint8Array(n)));
const ghostFit = new GhostFit(ghostStore, config.gameVersion, config.ai, config.ghost.limits);

// The pack: the bundled one the page names (?pack=id), validated before anything else
// (design/gdd/pack-format.md, ADR-0002). An invalid pack stops at the error screen (AC-20).
const packId = params.get('pack') ?? config.pack;
/** Packs the player loaded from a file this visit, by id (GDD 3, rule 13: never saved). */
const loadedFiles = new Map<string, PackFiles>();
/** A bundled pack's files, with the change a check may inject (hook.ts). */
const bundled = (id: string): PackFiles => new Map<string, PackFile>([...remoteTracks(id), ...patchPack(bundledPackFiles(id), id)]);
/** Where a derived pack finds its base: loaded this visit, else bundled (GDD 3, rule 4). */
const baseFiles = (id: string): PackFiles | undefined =>
  loadedFiles.get(id) ?? (bundledPackIds().includes(id) ? bundled(id) : undefined);
const loadOptions = { gameVersion: config.gameVersion, get language() { return lang; }, bases: baseFiles } as const;
const checked = loadPack(bundled(packId), loadOptions);
/** The valid packs the lobby offers, by id: the bundled ones, then those loaded from a file. */
const packs = new Map<string, Pack>(checked.ok ? [[checked.pack.manifest.id, checked.pack]] : []);
for (const id of bundledPackIds()) {
  if (packs.has(id)) continue;
  const r = loadPack(bundled(id), loadOptions);
  if (r.ok) packs.set(r.pack.manifest.id, r.pack);
}
let pack: Pack = checked.ok ? checked.pack : (null as unknown as Pack);
/** A line on a pack that did not load, said in the language on the screen when it is shown. */
type Trouble = () => string;
/** The problems of the last pack the player tried to load, shown in the main menu (GDD 3, rule 12). */
let packProblems: Trouble[] = [];
/** The photos of the current pack's figures, by figure and colour: their 2D icons (GDD 13 rule 7). */
let figurePhotos: FigurePhotos | null = null;
/** The look panel's turning pawn while it is open, for the checks. */
let lookPreview: PawnPreview | null = null;
/** The current pack's figures once decoded, for the pawns (GDD 13 rule 7); none until then. */
let figureModels: ReadonlyMap<string, Awaited<ReturnType<typeof packFigures>>[number]> = new Map();
/** A pack text in the player's language (GDD 2, rule 3). */
const read = (t: Text): string => textIn(t, lang, pack.manifest.default_language);
/** A theme's player colours with their dark variants (GDD 2, D4) and the director's grey. */
function themeLook(id: string): { palette: { color: string; dark: string }[]; director: string; groups: Theme['event_groups'] } {
  const theme = pack.themes.get(id) ?? [...pack.themes.values()][0];
  return {
    // The colour-blind palette replaces the theme's player colours, on this screen only (GDD 24 rule 4).
    palette: settings.value.colorblind
      ? colorblindPalette(config.accessibility.colorblindPlayers, config.accessibility.colorblindVariantInk)
      : theme.colors.players.map(p => ({ color: p.color, dark: darkVariant(p.color, theme.colors.variant_ink) })),
    director: theme.colors.director,
    groups: theme.event_groups,
  };
}
/** The theme on the table (GDD 32): the chosen one, or the one "Random" drew. */
const currentTheme = (): Theme => pack.themes.get(tableTheme) ?? [...pack.themes.values()][0];
/**
 * The pack of the match on the table: the Setup the lobby chose (GDD 14 rule 26), with the
 * Ruleset's rules and the theme's events and words; the hash the pack's.
 */
let played: Pack | null = null;
let palette: { color: string; dark: string }[] = [];
let directorColor = config.directorColor;
let groups: Theme['event_groups'];
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const cheap = params.get('cheap') === '1';
const localMiniatures = hasLocalMiniatures && !cheap;
let automaticDetail = true;
let autoDecided = false;
let detailSeconds = 0, detailFrames = 0, slowDetailFrames = 0;

function resetMiniatureQuality(): void {
  automaticDetail = true;
  autoDecided = false;
  detailSeconds = detailFrames = slowDetailFrames = 0;
}

function detailedMiniatures(): boolean {
  const { performance, miniatures } = settings.value;
  return localMiniatures && !performance && (miniatures === 'detailed' || (miniatures === 'auto' && automaticDetail));
}

// ---- Input: keys by position (event.code), OS key repeat ignored --------------------------
const hit = new Set<string>();
const pressed = (code: string): boolean => hit.has(code);
const ARROWS: Readonly<Record<string, Dir>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
/** True when the last move of the focus was a key's or a pad's, not the mouse's: the player sees the focus and means it. */
let byKey = false, focusSeen = false;
/** True at the table with no screen or panel over it. */
const tableClear = (): boolean => scene === 'play' && overlayOf(hud.element) === null;
addEventListener('keydown', e => {
  startAudio();
  const arrow = ARROWS[e.code];
  if (!(e.target instanceof HTMLElement && e.target.matches('input:not([type="checkbox"]), textarea'))) pads.hide();
  // Typing a name in the lobby is not a game key; on a slider or a check box (the options)
  // only Esc is, so it still closes them (GDD 23 rule 6).
  const field = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
  const control = e.target instanceof HTMLInputElement && (e.target.type === 'range' || e.target.type === 'checkbox');
  if (field && !(control && e.code === 'Escape')) return;
  if (!e.repeat) hit.add(e.code);
  // The arrows move the focus, as the d-pad does (GDD 24 rule 7c).
  if (arrow) { byKey = true; moveFocus(hud.element, arrow); }
  if (e.code === 'Tab') byKey = true;
  const onControl = e.target instanceof HTMLElement && e.target.closest('button, a[href], summary') !== null;
  // At the table Enter and Space are the game's (`playInput`), also on a button; elsewhere the button's own.
  if (arrow || ((e.code === 'Space' || e.code === 'Enter') && (!onControl || tableClear()))) e.preventDefault();
});
// Firefox clicks a button when Space goes up, whatever its press was told.
addEventListener('keyup', e => { if (e.code === 'Space' && tableClear()) e.preventDefault(); });
// A finger leaves the pad's symbols: a handheld has a pad and a touch screen, and no keyboard.
addEventListener('pointerdown', e => { byKey = false; focusSeen = false; if (e.pointerType !== 'touch') pads.hide(); }, true);
// What a finger pressed at the table does not keep the pad's confirm button for itself.
addEventListener('click', e => { if (e.detail > 0 && pads.shown && tableClear() && document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
addEventListener('focusin', () => { focusSeen = byKey || pads.shown; });
addEventListener('pointerup', () => startAudio());
// Some browsers count only a click or a touch's end as a gesture for sound (BUG-007).
addEventListener('click', () => startAudio());
addEventListener('touchend', () => startAudio());


// ---- Sound: the effects and the soundtrack, started on the first gesture (GDD 23) ----------
// out: the general volume (0 when muted); under it the effects' gain and the music's.
let audio: { ac: AudioContext; out: GainNode; sfx: GainNode } | null = null, muted = settings.value.muted;
/** The output gain: the saved volume, or 0 when muted. */
const gain = (): number => (muted ? 0 : settings.value.volume);
/**
 * Whether the soundtrack plays. A manual check (?manual=1) hears none unless it asks with
 * ?music=1, so its screenshots stay as they were; ?music=0 turns it off anywhere (hook.ts).
 */
const musicOn = params.get('music') === '1' || (!manual && params.get('music') !== '0');
const music = new MusicPlayer({
  element: new Audio(),
  rng: makeRng(crypto.getRandomValues(new Uint32Array(1))[0]),
  onTrack: info => hud.showTrack(info),
});
/** The sound effects (GDD 23 rule 10): the pick among a moment's files is the device's, not the match's. */
const sounds = new SoundPlayer({ tuning: config.sounds, bytes: soundBytes, rng: makeRng(crypto.getRandomValues(new Uint32Array(1))[0]) });
// Any button pressed, by a pointer, the keyboard or a gamepad, makes the same small click.
addEventListener('click', e => { if (e.target instanceof Element && e.target.closest('button')) sounds.play('button'); }, true);
function startAudio(): void {
  if (!audio) {
    const ac = audioContext();
    const out = ac.createGain(), sfx = ac.createGain();
    out.connect(ac.destination); sfx.connect(out);
    audio = { ac, out, sfx };
    applyVolumes();
    void sounds.connect(ac, sfx);
    if (musicOn) music.connect(ac, out);
  }
  if (audio.ac.state === 'suspended') void audio.ac.resume();
  // A play refused on an earlier gesture is tried again on this one (BUG-007, Edge).
  if (musicOn) music.resume();
  if (musicWaits) themeMusic();
}
/** Puts the saved volumes on the gains (GDD 23 rule 6): general (or mute), effects, music. */
function applyVolumes(): void {
  if (audio) { audio.out.gain.value = gain(); audio.sfx.gain.value = settings.value.sfx_volume; }
  music.setVolume(musicOn ? settings.value.music_volume : 0);
  if (musicWaits) themeMusic();
}
/** Blob URLs of the tracks already opened, by pack hash and path: made once each. */
const trackUrls = new Map<string, string>();
/** The tracks on their way, by the same key; and whether the theme on screen waits for one (GDD 23 rule 2). */
const trackLoads = new Set<string>();
let musicWaits = false;
/** Downloads a track that is a file beside the page; when it is here the theme's music starts. A failure stays silent: the next gesture tries again. */
async function loadTrack(key: string, url: string, type: string): Promise<void> {
  if (trackLoads.has(key)) return;
  trackLoads.add(key);
  try {
    const r = await fetch(url);
    if (r.ok) trackUrls.set(key, URL.createObjectURL(new Blob([await r.arrayBuffer()], { type })));
  } catch { /* no network: the game goes on without music */ }
  trackLoads.delete(key);
  if (trackUrls.has(key)) themeMusic();
}
/** The soundtrack of the theme on screen (GDD 23 rule 3): from the pack's own audio files. */
function themeMusic(): void {
  const id = pack.themes.has(tableTheme) ? tableTheme : [...pack.themes.keys()][0];
  const theme = pack.themes.get(id);
  const tracks: PlayableTrack[] = [];
  musicWaits = false;
  for (const t of theme?.music?.tracks ?? []) {
    const path = musicPath(id, t.file), key = `${pack.hash}:${path}`;
    if (!trackUrls.has(key)) {
      const file = pack.audio(path), type = t.file.endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg';
      if (!file) continue;
      if (!(file instanceof Uint8Array)) {
        // Who keeps the music off downloads none.
        musicWaits = true;
        if (musicOn && gain() > 0 && settings.value.music_volume > 0) void loadTrack(key, file.url, type);
        continue;
      }
      trackUrls.set(key, URL.createObjectURL(new Blob([file as BlobPart], { type })));
    }
    tracks.push({ info: { title: t.title, artist: t.artist, album: t.album }, url: trackUrls.get(key)! });
  }
  // The theme before goes silent while this one's track comes.
  if (musicWaits) music.setTheme(`${pack.hash}:${id}:waits`, [], 'sequence');
  else music.setTheme(`${pack.hash}:${id}`, tracks, theme?.music?.order ?? 'sequence');
}
/** Every track of the pack, once each, for the credits screen (GDD 23 rule 8). */
function musicCredits(): TrackCredit[] {
  const seen = new Set<string>(), out: TrackCredit[] = [];
  for (const [id, th] of pack.themes) for (const t of th.music?.tracks ?? []) {
    const path = musicPath(id, t.file);
    if (seen.has(path)) continue;
    seen.add(path);
    out.push({ title: t.title, artist: t.artist, album: t.album, license: t.license, source: t.source });
  }
  return out;
}

// ---- The camera's close looks (GDD 18 rule 10) ----------------------------------------------
/** A manual check has none unless it asks with ?shots=1: its steps and its pictures stay as they were. */
const shotsOn = !manual || params.get('shots') === '1';
/** The photos of the Modes' tables (GDD 31 rule 1b); a manual check has them only with ?photos=1. */
const tablePhotos = !manual || params.get('photos') === '1' ? new TablePhotos(config, cheap, () => hud.setTablePhotos(tablePhoto)) : null;
const shotPicker = new ShotPicker(config.cameraShots.rarity, makeRng(crypto.getRandomValues(new Uint32Array(1))[0]));
/**
 * Gives an event its shot, if it deserves one and the player wants it. Never at speed, with reduced
 * motion, nor against the ghosts of a challenge, where time counts. Only this screen slows down.
 */
function lookClose(e: GameEvent, d: Director, b: BoardScene): void {
  if (!shotsOn || race || still() || speed() !== 'off') return;
  const rules = (played ?? pack).rules, table = (played ?? pack).board, c = config.cameraShots, log = d.log;
  const cue = shotFor(log, log.indexOf(e), {
    length: table.length, wrap: table.wrap === true, beaten: e.type === 'strike' && e.damage >= enemyLife,
    statueFalls: rules.win.type === 'defeat', setbackShare: c.setbackShare, finishHops: c.finishHops,
  });
  if (!cue || !shotPicker.wants(cue, settings.value.camera_shots, matchSeconds())) return;
  if (b.lookClose(cue, e.type === 'moved' ? e.to : null)) shotPicker.shown(matchSeconds());
}

// ---- The match ---------------------------------------------------------------------------
/** The screen on show (GDD 22): the main menu, the lobby, the credits, the ways to load a pack, a match, its results, or an error. */
let scene: 'menu' | 'ghost' | 'ghosts' | 'pick' | 'online' | 'publicrooms' | 'lobby' | 'credits' | 'loadpack' | 'options' | 'room' | 'join' | 'play' | 'results' | 'error' = 'menu';
/** The online room this page hosts, or the one it joined (GDD 6); null in a local match. */
let onlineHost: OnlineHost | null = null;
let onlineGuest: OnlineGuest | null = null;
/** The host's room shown over the match, to give a seat its guest left (GDD 6, rule 8). */
let roomInMatch = false;
/** A guest watching the match sees the room over it when a seat waits for a player (GDD 6 rule 8); false once it goes back to the table. */
let watchRoom = true;
/** A guest opened the room over the match from its pause menu (GDD 6 rule 9). */
let guestRoomOpen = false;
/** The clock of the match on the table, as it was chosen (the host's for a guest): for the match's settings. */
let matchClockSetting: ClockSetting | null = null;
/**
 * The matches won by each player who stays in the lobby (GDD 31 rule 13): only for boasting.
 * A guest is `g:<id>`, a seat of this device `s:<index>`; emptied at the main menu and in a new room.
 */
const wins = new Map<string, number>();
/** The human seats played on this device; null when every human seat is (a local match). */
let localSeats: ReadonlySet<string> | null = null;
/** How long a seat on another device has kept the host's match waiting (GDD 6 rule 8c). */
const stall = new StallWatch(config.network.stallSeconds);
let director: Director | null = null;
/** The match's clock, null when the interface's switch is the hour. */
let dayClock: MatchClock | null = null;
/** The period the screen last showed, for the toast when it changes (GDD 19 rule 9). */
let shownPeriod: string | null = null;
let controller: MatchController | null = null;
let board: BoardScene | null = null;
let seats: SeatInfo[] = [];
let dieTimer = 0, dieFace = 1;
/** The roller's colour on the die's border (GDD 21 rule 4). */
let dieEdge: string | null = null;
/** A roll whose log line is held until the die stops tumbling (GDD 21 rule 7b). */
let pendingRoll: GameEvent | null = null;
/** The events the log tells, oldest first, as many as it keeps: read again in another language (GDD 5, rule 1). */
let told: GameEvent[] = [];
/** What the loop on the screen wrote that may still be up, a card or a hand: each says if it is, and draws itself again. */
let written: { readonly up: () => boolean; readonly draw: () => void }[] = [];
/** Draws something with words on the table, and keeps how, for a change of language. */
function write(up: () => boolean, draw: () => void): void {
  written.push({ up, draw });
  draw();
}
const fxRng = makeRng(seedFrom(config.seed) + 3); // the die's tumbling faces: looks only

const hud = new Hud(document.body, config, pack, i18n, read, {
  onRoll: () => humanAct('roll'),
  onChoose: (option, target) => chooseOption(option, target),
  onAck: () => { if (humanAct('ack')) hud.hideCard(); },
  onReturnFocus: () => board?.returnToFocus(),
  onStart: () => requestStart(),
  onSeatKind: i => changeSetup(toggleSeatKind(setup, i)),
  onSeatClear: i => changeSetup(clearSeat(setup, i)),
  onSeatAdd: () => {
    const i = firstEmptySeat(setup);
    let next = addSeat(setup, limits);
    if (next !== setup && i >= 0) {
      next = pickRandomPackFigure(next, i, lookChoicesNow(), figureRng);
      if (next.seats[i]?.named) {
        const { named: _named, ...seat } = next.seats[i];
        next = { ...next, seats: next.seats.map((x, k) => (k === i ? seat : x)) };
      }
    }
    changeSetup(next);
  },
  onSeatName: (i, name) => changeSetup(renameSeat(setup, limits, i, name)),
  onSeatLevel: (i, level) => changeSetup(setAiLevel(setup, i, level)),
  onSeatLook: (i, change) => {
    const c = lookChoicesNow(), patch = { color: change.color, figure: change.figure as FigureRef | undefined };
    changeSetup(atTable() !== setup && i === 0 ? setSoloLook(setup, patch, c) : setLook(setup, i, patch, c));
  },
  onLookPreview: (canvas, i, angle) => showLookPreview(canvas, i, angle),
  onTheme: id => changeSetup({ ...setup, theme: id }),
  onChangeMode: () => toPicker(lobbyOnline),
  onLobbyBack: () => lobbyBack(),
  // GDD 19 rule 5: a new kind starts from its values in data/config.json.
  onClockKind: kind => changeSetup({ ...setup, clock: kind === 'ui' ? null : config.timeOfDay.lobby[kind] }),
  onClock: c => changeSetup({ ...setup, clock: parseClock(c) ?? setup.clock }),
  onPack: id => { const p = packs.get(id); if (p) { packProblems = []; usePack(p); } },
  onLoadPack: file => void loadPackFile(file),
  onUiTheme: ui => { settings.set({ ui_theme: ui }); applyUiTheme(); },
  onRestart: () => restart(),
  onToLobby: () => toLobby(),
  onSkip: () => controller?.skip(),
  onTurbo: () => toggleTurbo(),
  onPause: () => setPaused(true),
  onResume: () => { if (holding()) pauseForAll(false); else setPaused(false); },
  onPauseAll: () => pauseForAll(true),
  onOpenRoom: () => {
    setPaused(false);
    if (onlineGuest) { guestRoomOpen = true; showJoinScreen(); return; }
    roomInMatch = true;
    showRoom();
  },
  onMatchInfo: () => openMatchInfo(),
  onQuit: () => { setPaused(false); toMenu(); },
  onPerformance: () => performanceOn(),
  onNewLocal: () => toPicker(false),
  onOnline: () => toOnline(),
  onMyGhosts: () => toMyGhosts(),
  onCredits: () => toCredits(),
  onVersionTap: () => versionTap(),
  onLoadPackScreen: () => { scene = 'loadpack'; offTable(); hud.showLoadPack(); },
  onBack: () => toMenu(),
  onOptions: () => openOptions(),
  onOptionsBack: () => closeOptions(),
  onVolume: (kind, v) => {
    settings.set({ [kind]: v });
    applyVolumes();
    if (kind === 'music_volume') hud.setMusicQuick(v);
  },
  onMute: on => { muted = on; settings.set({ muted }); applyVolumes(); hud.setMenuNotes(menuNotesNow()); },
  onGraphics: (kind, on) => {
    settings.set({ [kind]: on });
    if (kind === 'performance') {
      board?.setPerformance(on);
      resetMiniatureQuality();
      board?.setDetailedMiniatures(detailedMiniatures());
      resizer.fit();
    }
    else hud.showFps(on ? fpsMeter.reading : null);
  },
  onShots: frequency => settings.set({ camera_shots: frequency }),
  onMiniatures: miniatures => {
    settings.set({ miniatures });
    resetMiniatureQuality();
    board?.setDetailedMiniatures(detailedMiniatures());
  },
  onAccess: patch => changeAccess(patch),
  onPadStyle: style => { settings.set({ pad_style: style }); pads.refresh(); },
  onLanguage: id => changeLanguage(id),
});
// The note buttons (main menu, pause) show the music volume heard: 0 when the music is off (GDD 23 rule 7).
hud.setMusicDefault(config.musicVolume);
hud.setMusicQuick(musicOn ? settings.value.music_volume : 0);
// The event log on a wide screen (GDD 21 rule 7b): its look and size are the player's.
hud.initLog(settings.value.event_log, settings.value.event_log_size, settings.value.event_log_top, {
  onLook: look => settings.set({ event_log: look }),
  onResize: size => settings.set({ event_log_size: size }),
  onMove: top => settings.set({ event_log_top: top }),
  onShort: short => settings.set({ event_log_short: short }),
}, settings.value.event_log_short);

/** "Opzioni" (GDD 23 rule 6): over the paused match from the pause menu, else from the main menu. */
function openOptions(): void {
  const from = scene === 'play' ? 'pause' : 'menu';
  if (from === 'menu') { scene = 'options'; offTable(); }
  const s = settings.value;
  hud.showOptions({
    language: {
      chosen: s.language !== null && LANGUAGES.includes(s.language) ? s.language : null,
      browser: languageName(pickLanguage(null, navigator.language, LANGUAGES)),
      all: LANGUAGES.map(id => ({ id, name: languageName(id) })),
    },
    volume: s.volume, music_volume: s.music_volume, sfx_volume: s.sfx_volume, muted, performance: s.performance, show_fps: s.show_fps, camera_shots: s.camera_shots,
    miniatures: localMiniatures ? s.miniatures : undefined,
    access: { text_scale: s.text_scale, reduce_motion: s.reduce_motion, colorblind: s.colorblind, reading_scale: s.reading_scale, high_contrast: s.high_contrast },
    choices: config.accessibility,
    pad: { style: s.pad_style, seen: pads.seen() },
  }, from);
}
/**
 * The language chosen in the options, null for the browser's: every text changes at once, also
 * over a match in pause (GDD 5, rules 1 and 1b). The match goes on as it was: its log holds ids, and
 * its players keep the names they started with; the seats of the next one follow.
 */
function changeLanguage(id: string | null): void {
  settings.set({ language: id });
  lang = pickLanguage(settings.value.language, navigator.language, LANGUAGES);
  document.documentElement.lang = lang;
  i18n.speak(stringsOf(lang));
  seatNames.splice(0, seatNames.length, ...defaultNames());
  changeSetup(renameSeat(setup, limits, 0, ownName()));
  hud.relabel();
  retellMatch();
  openOptions();
  hud.focusLanguage();
}
/** Back from the options to the menu they were opened from. */
function closeOptions(): void {
  if (hud.optionsFrom === 'pause') {
    hud.closeOptions();
    showPause();
  } else toMenu();
}

// ---- Lobby (system 31, first cut) ---------------------------------------------------------
/** The seats' names before their characters' (GDD 31 rule 3b): the first is the player's, "You" in the language on screen (GDD 5). */
const defaultNames = (): string[] => config.seats.map((_, i) => i18n.t(i === 0 ? 'seat_you_name' : `pawn_${i % ARCHETYPE_COUNT}`));
const seatNames = defaultNames();
/** "You" in every language: a name saved before the language changed is still no name (GDD 25, rule 2). */
const standInNames = inEveryLanguage('seat_you_name');
const baseLimits: SetupLimits = { names: seatNames, minPlayers: config.minPlayers };

/** True when the Ruleset is a ghost challenge: one player, the questions the pack asks for (GDD 33 rule 1). */
const isChallenge = (p: Pack, ruleset: string): boolean => p.rulesets.get(ruleset)?.ghost?.questions != null;
/** False for a challenge online, and for one the game has found unsuitable (GDD 33 AC-13, AC-14); not judged yet, it is there. */
const offered = (p: Pack, ruleset: string, online = false): boolean =>
  !isChallenge(p, ruleset) || (!online && ghostFit.verdict(p, ruleset)?.ok !== false);
/** The Ruleset `id` of `p`, or the Mode's first when it is a challenge not on offer. */
function settledRuleset(p: Pack, id: string, online = false): string {
  const r = rulesetOf(p, id);
  return offered(p, r.id, online) ? r.id : rulesetIds(p, r.mode, online)[0] ?? p.defaultRuleset;
}

/**
 * The Rulesets of a Mode in lobby order (GDD 14 rule 28): the pack's default first, else the one
 * named like the Mode, then the others by id, the ghost challenges last. The first is the one a
 * new Mode brings.
 */
function rulesetIds(p: Pack, mode: string, online = false): string[] {
  const ids = [...p.rulesets.values()].filter(r => r.mode === mode && offered(p, r.id, online)).map(r => r.id)
    .sort((a, b) => Number(isChallenge(p, a)) - Number(isChallenge(p, b)) || (a < b ? -1 : 1));
  const first = ids.includes(p.defaultRuleset) ? p.defaultRuleset : ids.includes(mode) ? mode : null;
  return first ? [first, ...ids.filter(id => id !== first)] : ids;
}
/** A Ruleset of pack `p`, its Mode and the playlist (if any) explained, in the player's language. */
function setupInfo(p: Pack, ruleset: string, playlist: string | null): SetupInfo {
  const r = rulesetOf(p, ruleset), m = p.modes.get(r.mode)!;
  const list = playlist ? p.playlists.get(playlist) : undefined;
  return {
    playlist: list ? read(list.name) : null,
    mode: { name: read(m.name), text: m.description ? read(m.description) : '' },
    ruleset: { name: read(r.name), text: r.description ? read(r.description) : '' },
    how: (r.howToPlay ?? m.howToPlay).map(h => ({ title: read(h.title), text: read(h.text) })),
  };
}
/** The themes a Ruleset can be played with, in lobby order: its default first, else the pack's own (GDD 32 rule 1). */
function themesOf(p: Pack, ruleset: string): string[] {
  const rs = rulesetOf(p, ruleset);
  const order = themeOrder(rs.themes, p.manifest.id);
  return rs.defaultTheme ? [rs.defaultTheme, ...order.filter(t => t !== rs.defaultTheme)] : order;
}
/** The game's player limits narrowed by the Ruleset's (GDD 14 rule 28), or by every match of the playlist (rule 30). */
function limitsOf(p: Pack, ruleset: string, playlist: string | null = null): SetupLimits {
  const r = (playlist ? p.playlists.get(playlist)?.players : undefined) ?? rulesetOf(p, ruleset).players;
  // A team's match may be played alone (GDD 35 rule 26): its Ruleset's own minimum, at least one.
  const coop = p.modes.get(rulesetOf(p, ruleset).mode)?.kind === 'coop';
  const alone = !playlist && isChallenge(p, ruleset); // against ghosts only (GDD 33 rule 1)
  return {
    ...baseLimits,
    minPlayers: coop || alone ? Math.max(1, r.total?.[0] ?? 1) : Math.max(baseLimits.minPlayers, r.total?.[0] ?? 0),
    ...(r.total ? { maxPlayers: r.total[1] } : {}),
    ...(r.humans ? { humans: r.humans } : {}),
  };
}

let limits: SetupLimits = baseLimits;
let themeIds: string[] = [];
/** The lobby: the one saved last time, checked against this pack (settings.md, Edge Cases), with the saved name and turbo. */
let setup: MatchSetup = (() => {
  if (!checked.ok) return defaultSetup(baseLimits, config.aiCount.value, '');
  const saved = upgradeLobby(settings.value.lobby, config.timeOfDay.lobby.cycle) as { ruleset?: unknown } | null;
  const ruleset = settledRuleset(pack, typeof saved?.ruleset === 'string' ? saved.ruleset : pack.defaultRuleset);
  limits = limitsOf(pack, ruleset);
  themeIds = themesOf(pack, ruleset);
  const base = defaultSetup(limits, Number(params.get('ai')) || config.aiCount.value, RANDOM_THEME, ruleset);
  const s = restoreSetup(saved, base, limits, themeIds, rulesetIds(pack, rulesetOf(pack, ruleset).mode), [...pack.playlists.keys()]);
  if (s.playlist) limits = limitsOf(pack, ruleset, s.playlist);
  return { ...renameSeat(s, limits, 0, ownName()), turbo: settings.value.turbo };
})();

/** The setup a match starts with: in a ghost challenge the player's seat alone (GDD 33 rule 1). */
const atTable = (): MatchSetup => (!setup.playlist && isChallenge(pack, setup.ruleset) ? soloSetup(setup) : setup);

/** Random draws for new seats' pack figures (crypto-backed). */
const figureRng = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** "Random"'s draws (GDD 31 rule 8): really random; in a check the first theme, or `?themeseed=`'s. */
const themeRng = !manual ? () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
  : params.has('themeseed') ? makeRng(seedFrom(Number(params.get('themeseed')))) : null;
/** The theme the table wears: the lobby's choice, the one "Random" drew, or a playlist's match. Always a theme's id. */
let tableTheme = wantedTheme('', true);

/** The theme the lobby's choice puts on the table; "Random" keeps `now` while the Ruleset allows it, unless it draws again. */
function wantedTheme(now: string, draw: boolean): string {
  if (setup.theme !== RANDOM_THEME) return setup.theme;
  if (!draw && themeIds.includes(now)) return now;
  return themeRng ? pickTheme(themeIds, now, themeRng) : themeIds[0] ?? now;
}

/** True once a match has moved the pawns of the table on screen. */
let tablePlayed = false;
/** Puts the lobby's theme on the table, a new one with `draw` on "Random"; true when it changed. */
function dressTable(draw: boolean): boolean {
  const next = wantedTheme(tableTheme, draw);
  if (next === tableTheme) return false;
  tableTheme = next;
  return true;
}

/** The setup with a look and a name on every taken seat (GDD 31 rules 3b and 6b): after any change of seats or pack. */
function settleSeats(s: MatchSetup): MatchSetup {
  const c = lookChoicesNow(), looks = settleLooks(s, c);
  return settleNames(looks, i => figureName(lookOf(looks, i, c).figure));
}

/** A figure's name in the player's language: the pack figure's own, or the archetype's. */
function figureName(ref: FigureRef): string {
  const id = packFigureOf(ref), f = id ? pack.figures.find(x => x.id === id) : undefined;
  return f ? read(f.name) : i18n.t(`pawn_${archetypeOf(ref)}`);
}

/**
 * Applies a lobby change: a new Ruleset brings its limits and themes (a theme it does not
 * allow becomes "Random"), a new theme its colours; then the lobby again.
 */
function changeSetup(next: MatchSetup): void {
  next = settleSeats(next); // GDD 31 rule 6b: never two seats with one colour or figure
  if (next.ruleset !== setup.ruleset || next.playlist !== setup.playlist) {
    limits = limitsOf(pack, next.ruleset, next.playlist);
    themeIds = themesOf(pack, next.ruleset);
    if (!themeIds.includes(next.theme)) next = { ...next, theme: RANDOM_THEME };
  }
  const themeChosen = next.theme !== setup.theme;
  setup = next;
  settings.set({ lobby: { v: LOBBY_VERSION, seats: setup.seats, theme: setup.theme, ruleset: setup.ruleset, clock: setup.clock, playlist: setup.playlist }, name: setup.seats[0].name, turbo: setup.turbo });
  // The guests see the room's seats as they are now (GDD 6 rule 4b).
  onlineHost?.session.roomChanged();
  // Never under a match: its table keeps the theme it started with.
  if (scene !== 'play' && scene !== 'results' && (themeChosen || !themeIds.includes(tableTheme)) && dressTable(themeChosen)) applyTheme(true);
  else if (scene === 'lobby') showLobby();
}

/**
 * Puts the table's theme everywhere (GDD 32): the seat colours, the interface's palette and
 * font, and, with `rebuild`, the table behind the screens (landscape, tiles, lights, neon).
 */
function applyTheme(rebuild: boolean): void {
  ({ palette, director: directorColor, groups } = themeLook(tableTheme));
  hud.setPalette(directorColor, palette, groups);
  hud.setTheme(currentTheme().ui);
  themeMusic();
  if (rebuild) {
    board?.dispose();
    seats = makeSeats();
    board = makeBoard();
    tablePlayed = false;
    resizer.fit();
  }
  if (scene === 'lobby') showLobby();
}

/** The main menu's view: the pack in play, the title it gives, the packs to choose from (GDD 22, GDD 3). */
/** The debug mode's hidden switch (GDD 22 rule 5d): the version tapped many times in a row. */
const versionTaps = new TapCounter(config.debug.taps, config.debug.tapWindowSeconds);
function versionTap(): void {
  if (!versionTaps.tap(performance.now())) return;
  settings.set({ debug: !settings.value.debug });
  location.reload();
}

function menuView(): MenuView {
  const { manifest } = pack;
  const presents = manifest.id !== config.pack;
  return {
    packName: read(manifest.name), presents,
    subtitle: presents && manifest.subtitle !== undefined ? read(manifest.subtitle) : undefined,
    packs: [...packs.values()].map(p => ({ id: p.manifest.id, name: read(p.manifest.name) })), packId: pack.manifest.id, packProblems: packProblems.map(say => say()),
    debug: settings.value.debug,
    notes: menuNotesNow(),
    myGhosts: ghostStore.entries.length > 0, packWarnings: ghostFit.warnings(pack, lang),
    inside: packInside(pack),
  };
}
/** What a pack holds, for the menu's box (GDD 22 rule 5): the players its Rulesets allow, its Modes and its themes. */
function packInside(p: Pack): MenuView['inside'] {
  const all = [...p.rulesets.keys()].map(id => limitsOf(p, id));
  return {
    players: [Math.min(...all.map(l => l.minPlayers)), Math.max(...all.map(l => l.maxPlayers ?? l.names.length))],
    modes: p.modes.size, themes: new Set([...p.rulesets.values()].flatMap(r => r.themes)).size,
  };
}
/** The main menu's note under "Options", in the player's language (GDD 22 rule 5e). */
function menuNotesNow(): string[] {
  return menuNotes(settings.value, reducedMotion.matches).map(k => i18n.t(k));
}


/** The first step's choice as the lobby and the room show it: the playlist, or Mode · Ruleset (GDD 31 rule 1b). */
function chosenView(): ChosenView {
  const list = setup.playlist ? pack.playlists.get(setup.playlist) : undefined;
  if (list) return { title: read(list.name), detail: '', kind: null, tables: playlistTables(list) };
  const ruleset = rulesetOf(pack, setup.ruleset), mode = pack.modes.get(ruleset.mode)!;
  return { title: read(mode.name), detail: `· ${read(ruleset.name)}`, kind: isChallenge(pack, setup.ruleset) ? 'async' : mode.kind ?? 'pvp', tables: [ruleset.id] };
}

/** One Ruleset for each Mode the playlist goes to: the tables of its picture. */
function playlistTables(p: PackPlaylist): string[] {
  const byMode = new Map(p.entries.map(e => [rulesetOf(pack, e.ruleset).mode, e.ruleset] as const).reverse());
  return [...new Set(p.entries.map(e => rulesetOf(pack, e.ruleset).mode))].map(m => byMode.get(m)!);
}

/** A Ruleset's table as it is photographed: in the theme on the table where the Ruleset allows it, by the interface's hour. */
function tableShot(ruleset: string): TableShot {
  const allowed = themesOf(pack, ruleset), themeId = allowed.includes(tableTheme) ? tableTheme : allowed[0];
  return { table: tableOf(pack, ruleset), theme: pack.themes.get(themeId)!, themeId, night: uiDark() };
}

/** The photo of a Ruleset's table, if it has been taken. */
const tablePhoto = (ruleset: string): string | undefined => tablePhotos?.photo(tableShot(ruleset));

/** The tables the screen shows, and the hour of their photos. */
let tablesShown: readonly string[] = [], photosNight: boolean | null = null;
/** Asks for the photos of these tables, the first ones first; the ones ready go on screen by themselves. */
function wantTables(rulesets: readonly string[]): void {
  tablesShown = rulesets;
  tablePhotos?.request(rulesets.map(tableShot));
}
/** Day or night came to the interface: the pictures on screen follow. */
function photosAtHour(night: boolean): void {
  if (photosNight === night) return;
  photosNight = night;
  if (scene !== 'pick' && scene !== 'lobby') return;
  hud.setTablePhotos(tablePhoto);
  wantTables(tablesShown);
}

/**
 * The chosen Mode's "How to play", for the lobby's button (GDD 31 rule 1c); a playlist's is its
 * first match's Mode. Null when the pack gives none.
 */
function lobbyHowToPlay(): HowToPlayView | null {
  const list = setup.playlist ? pack.playlists.get(setup.playlist) : undefined;
  const first = list ? list.entries[0]?.ruleset : setup.ruleset;
  if (!first || !pack.rulesets.has(first)) return null;
  const info = setupInfo(pack, first, null);
  return info.how.length ? { name: info.mode.name, items: info.how } : null;
}

/** What each seat can choose from with the pack in play (GDD 31 rule 6b): its figures, then the archetypes. */
function lookChoicesNow(): LookChoices {
  return lookChoices(pack.figures.map(f => f.id), PLAYER_COLOR_COUNT, ARCHETYPE_COUNT);
}

/**
 * The look seat `i` has on this screen (GDD 31 rule 6b): the lobby's, or on a guest's screen the
 * one the room told (protocol 5), so every screen of a room draws the same pawns.
 */
function lookNow(i: number): SeatLook {
  const c = lookChoicesNow();
  if (!onlineGuest) return lookOf(setup, i, c);
  const told = onlineGuest.session.seats.find(s => s.id === `p${i}`)?.look;
  return told ? parseLook(told) ?? defaultLook(i, c) : defaultLook(i, c);
}

/**
 * The colours, archetype and pack figure seat `i` shows (GDD 31 rule 6b), with the photo of its
 * figure in its colour. `lift` is the colour's index, unique on a table.
 */
function seatLook(i: number): { color: string; dark: string; styleIndex: number; figure?: string; photo?: string; lift: number } {
  const look = lookNow(i);
  const figure = packFigureOf(look.figure);
  const colors = palette[look.color % palette.length];
  const photo = figure ? figurePhotos?.photo(figure, colors.color) : undefined;
  return { ...colors, styleIndex: archetypeOf(look.figure) ?? i % ARCHETYPE_COUNT, ...(figure ? { figure } : {}), ...(photo ? { photo } : {}), lift: look.color };
}

/** GDD 31 rule 6b: the turning pawn of the look panel for seat `i`; the call that closes it gives its angle. */
function showLookPreview(canvas: HTMLCanvasElement, i: number, angle?: number): () => number {
  const preview = new PawnPreview(canvas, still());
  lookPreview = preview;
  const v = seatLook(i);
  preview.show(v.styleIndex, v.color, v.dark, v.figure ? figureModels.get(v.figure) ?? null : null, angle);
  let open = true;
  if (!v.figure && detailedMiniatures()) void detailedPawn(v.styleIndex).then(model => {
    if (model && open && canvas.isConnected && detailedMiniatures()) preview.show(v.styleIndex, v.color, v.dark, model, preview.angle);
  });
  return () => { open = false; const at = preview.angle; preview.dispose(); return at; };
}

/** The look panel's grids and, per seat, its look and what others hold (GDD 31 rule 6b). */
function lookPickerView(): LookPickerView {
  const c = lookChoicesNow(), s = atTable();
  return lookPickerOf(s.seats.map((x, i) => (x.kind === 'empty' ? null : lookOf(s, i, c))), i => s.seats[i].kind !== 'empty' && s.seats[i].kind !== 'online');
}

/**
 * The look panel's grids, and per seat its look and what the other taken seats hold, from the
 * looks of the seats (null: empty). `editable` says which seats may open the panel here: only
 * they get their figures photographed in their colour.
 */
function lookPickerOf(looks: readonly (SeatLook | null)[], editable: (i: number) => boolean): LookPickerView {
  const c = lookChoicesNow();
  return {
    colors: palette.slice(0, c.colors),
    figures: c.figures.map(ref => {
      return { ref, name: figureName(ref), styleIndex: archetypeOf(ref) };
    }),
    seats: looks.map((own, i) => {
      const look = own ?? defaultLook(i, c);
      const others = looks.filter((l, k): l is SeatLook => l !== null && k !== i);
      // A pack figure photographed in this seat's colour, for a seat that opens its panel here:
      // taken when the panel asks, so drawing the lobby renders no photo it does not show.
      const color = palette[look.color % palette.length].color, mine = own !== null && editable(i);
      const photo = (ref: string): string | undefined => {
        const id = mine ? packFigureOf(ref as FigureRef) : null;
        return id ? figurePhotos?.photo(id, color) : undefined;
      };
      return { color: look.color, figure: look.figure, takenColors: others.map(l => l.color), takenFigures: others.map(l => l.figure), photo };
    }),
  };
}

function showLobby(): void {
  hud.afterPress(() => { if (scene === 'lobby') drawLobby(); });
}
function drawLobby(): void {
  setup = settleSeats(setup); // a saved lobby or a new pack may hold a clash (GDD 31 rule 6b)
  const table = atTable(), chosen = chosenView();
  wantTables(chosen.tables);
  hud.showLobby(table, {
    // GDD 31 rule 1b: the first step's choice, with "Change"; the theme with its events (GDD 14 F1).
    chosen, photo: tablePhoto,
    howToPlay: lobbyHowToPlay(),
    spectators: lobbyOnline ? spectators() : 0,
    online: lobbyOnline,
    themes: themeIds.map(id => ({ id, name: read(pack.themes.get(id)!.name), events: eventCount(pack, setup.ruleset, id) })),
    packName: read(pack.manifest.name),
    looks: setup.seats.map((_, i) => seatLook(i)), lookPicker: lookPickerView(),
    canStart: canStart(table, limits), canAdd: canAddSeat(table, limits), minPlayers: limits.minPlayers,
    challenge: table === setup ? null : { days: serverConfig.ghosts.days, named: ownName() !== '', onCode: text => openGhost(text) },
    clock: { fixed: setup.playlist ? null : rulesetOf(pack, setup.ruleset).time, chosen: setup.clock, minutes: config.timeOfDay.minutes },
    playlist: lobbyPlaylist(),
    wins: setup.seats.map((_, i) => wins.get(seatKey(i)) ?? 0),
    room: onlineHost ? { bar: roomBarView(), on: { ...barHandlers(onlineHost),
      onAssign: (i, guest) => { onlineHost?.session.seat(guest, `p${i}`); },
      onFree: i => { const g = setup.seats[i]?.guest; if (g) changeSetup(freeGuest(setup, limits, g)); },
    } } : null,
  });
}

// ---- Playlists (GDD 14 rule 30) ------------------------------------------------------------
/** The playlist being played, from the lobby's Play to the return to the lobby. */
let playlistRun: PlaylistRun | null = null;
/** The playlist's next position, drawn when the results show it (a shuffle reshuffles at the end). */
let playlistNext: PlaylistRun | null = null;
/** The playlist's order draws: random, but the same in a check with a fixed seed. */
const playlistRng = manual ? makeRng(seedFrom(config.seed) + 5) : () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** A match of a playlist in words, "Classic · Original": its Mode, its Ruleset when named otherwise, and its theme when the pack chose it. */
function matchName(e: { ruleset: string; theme: string | null }): string {
  const r = rulesetOf(pack, e.ruleset), mode = read(pack.modes.get(r.mode)!.name), name = read(r.name);
  return [mode, ...(name === mode ? [] : [name]), ...(e.theme ? [read(pack.themes.get(e.theme)?.name ?? e.theme)] : [])].join(' · ');
}

/** A playlist's matches in file order (shuffled ones are drawn at Play), and how they come: their order and random themes. */
function playlistPlan(p: PackPlaylist): { how: string; matches: string[] } {
  const order = i18n.t(p.order === 'shuffle' ? 'lobby_playlist_shuffle' : 'lobby_playlist_sequence');
  return { how: p.entries.some(e => e.theme === null) ? i18n.t('lobby_playlist_themes', { order }) : order, matches: p.entries.map(matchName) };
}

/** The lobby's view of the chosen playlist. */
function lobbyPlaylist(): { id: string; how: string; matches: string[] } | null {
  const p = setup.playlist ? pack.playlists.get(setup.playlist) : undefined;
  return p ? { id: p.id, ...playlistPlan(p) } : null;
}

/** Puts the playlist's current match in the setup: its Ruleset and theme, the table rebuilt for a new theme. */
function usePlaylistMatch(): void {
  const p = playlistRun ? pack.playlists.get(playlistRun.id) : undefined;
  if (!p || !playlistRun) return;
  const m = matchAt(p, playlistRun);
  const themeChanged = m.theme !== tableTheme;
  themeIds = themesOf(pack, m.ruleset);
  setup = { ...setup, ruleset: m.ruleset };
  tableTheme = m.theme;
  if (themeChanged) applyTheme(true);
}

/** What the results say of the playlist, with the next match drawn now. */
function playlistResults(): { n: number; total: number; name: string; next: string } | null {
  const p = playlistRun ? pack.playlists.get(playlistRun.id) : undefined;
  if (!p || !playlistRun) return null;
  playlistNext = nextMatch(pack, p, playlistRun, playlistRng);
  return { n: playlistRun.at + 1, total: playlistRun.order.length, name: read(p.name), next: matchName(p.entries[playlistNext.order[playlistNext.at]]) };
}

/**
 * The results' main button: the playlist's next match, or a new one with the same setup. Online
 * the host keeps the room and its guests (GDD 6): a new start welcomes them into the new match.
 */
function restart(): void {
  if (onlineGuest) { toLobby(); return; }
  if (playlistRun && playlistNext) { playlistRun = playlistNext; playlistNext = null; usePlaylistMatch(); }
  // "Random" draws again for the rematch; the match builds its own table (GDD 31 rule 8).
  else if (dressTable(true)) applyTheme(false);
  requestStart();
}

// ---- The start countdown (GDD 22 rule 5g, GDD 6 rule 5b) ---------------------------------------
/** The countdown before a match: the seconds left, its length and what it starts (null on a guest: the host does); null when none runs. */
let countdown: { left: number; total: number; go: (() => void) | null } | null = null;
/** Offline a manual check starts at once unless it asks with ?countdown=1. */
const countsDown = !manual || params.get('countdown') === '1';

/** Counts down with the rules of `info` on screen, then runs `go`: at once when there is no countdown. */
function countDownTo(info: SetupInfo, go: () => void): void {
  const total = config.network.startCountdownSeconds;
  if (countdown) return;
  if (total <= 0 || (!onlineHost && !countsDown)) { go(); return; }
  countdown = { left: total, total, go };
  onlineHost?.session.countdown(total);
  hud.showCountdown(info);
  hud.setCountdown(total, 0);
}

/** Ends the countdown without a match. */
function stopCountdown(): void {
  if (!countdown) return;
  countdown = null;
  hud.hideCountdown();
  onlineHost?.session.countdown(null);
}

/** "Play" in the lobby, or a new match from the results: the countdown with the rules, on every screen of a room, then the match. */
function requestStart(): void {
  // The others see who launched a challenge: "You" is no name for them (GDD 33 rule 1).
  if (scene === 'lobby' && atTable() !== setup && ownName() === '') { hud.askName(); return; }
  if (countdown) return;
  if (!canStart(atTable(), limits)) { startMatch(); return; }
  enterPlaylist(); // its first match is drawn now: the rules on screen are that match's
  countDownTo(setupInfo(pack, setup.ruleset, setup.playlist), startMatch);
}

/** GDD 14 rule 30: the lobby's Play starts the playlist at its first match; a single match leaves it. */
function enterPlaylist(): void {
  const list = setup.playlist ? pack.playlists.get(setup.playlist) : undefined;
  if (list && playlistRun?.id !== list.id) { playlistRun = startPlaylist(pack, list, tableTheme, playlistRng); usePlaylistMatch(); }
  if (!list) playlistRun = null;
}

/** The host's choice as a guest knows it from the room (GDD 6 rule 4c), or null. */
function guestSetupInfo(): SetupInfo | null {
  const s = onlineGuest?.session.setup;
  const p = s ? roomPackHere() : undefined;
  if (!s || !p || !p.rulesets.has(s.ruleset)) return null;
  return setupInfo(p, s.ruleset, s.playlist && p.playlists.has(s.playlist) ? s.playlist : null);
}

/**
 * One step of the countdown. True while it holds the screen: nothing under it can be pressed. At 0
 * the match starts; a guest waits there for its welcome.
 */
function tickCountdown(): boolean {
  const g = onlineGuest?.session;
  if (g) {
    const told = (g.state === 'room' || g.state === 'playing') && g.starting !== null && scene !== 'play';
    if (!countdown && told) {
      countdown = { left: g.starting!, total: Math.max(g.starting!, config.network.startCountdownSeconds), go: null };
      hud.showCountdown(guestSetupInfo());
    } else if (countdown && !told) {
      // The host stopped it (a seat emptied), or the link is gone: back to the room.
      countdown = null;
      hud.hideCountdown();
    }
  }
  if (!countdown) return false;
  countdown.left = Math.max(0, countdown.left - STEP);
  hud.setCountdown(countdown.left, 1 - countdown.left / countdown.total);
  if (countdown.go && countdown.left === 0) {
    const { go } = countdown;
    countdown = null;
    hud.hideCountdown();
    go();
    // A seat emptied meanwhile and the match cannot start: the guests stop counting too.
    if (!onlineHost?.session.match || onlineHost.session.match.phase === 'over') onlineHost?.session.countdown(null);
  }
  return countdown !== null || hud.countdownShown;
}

/** The "i": the match explained, its settings and how long it has lasted (GDD 22 rule 8c). */
function openMatchInfo(): void {
  // The host's playlist has its own row (match n of total); a guest knows it from the room only.
  const info = onlineGuest
    ? guestSetupInfo() ?? setupInfo(pack, setup.ruleset, null)
    : setupInfo(pack, setup.ruleset, null);
  hud.showMatchInfo(matchInfo(), info, matchSeconds());
}

/** The gamepads (GDD 24 rule 7). */
const pads = new PadInputs(hud.element, config.gamepad, {
  choice: () => settings.value.pad_style,
  press: code => hit.add(code),
  look: (x, y, dt) => {
    if (scene !== 'play' || !board) return;
    board.drag(-x * config.gamepad.turnPixels * dt);
    board.zoomBy(y * config.gamepad.zoomRate * dt);
  },
  used: () => startAudio(),
});
addEventListener('gamepadconnected', () => hud.toast(i18n.t('pad_connected')));
addEventListener('gamepaddisconnected', () => hud.toast(i18n.t('pad_gone')));

/** The system's dark preference, for ui_theme auto (no day-night cycle in the MVP: GDD 32, rule 8). */
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
/** True when the interface is dark: chosen, or automatic on a dark system. */
const uiDark = (): boolean => settings.value.ui_theme === 'dark' || (settings.value.ui_theme === 'auto' && prefersDark.matches);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** True when motion is reduced: the setting, or the device's preference on 'auto' (GDD 24 rule 3). */
const still = (): boolean => motionReduced(settings.value.reduce_motion, reducedMotion.matches);
/** The accessibility look on the HUD: text size, reduced motion, contrast (GDD 24 rules 2, 3, 6). */
function applyAccess(): void {
  const s = settings.value;
  hud.setAccess(s.text_scale, still(), s.high_contrast);
  board?.setStill(still());
  hud.setMenuNotes(menuNotesNow());
  if (controller) controller.readingScale = s.reading_scale;
}
/** One accessibility setting changed in the options: saved, and shown at once (GDD 24 rule 8). */
function changeAccess(patch: AccessPatch): void {
  const before = settings.value.colorblind;
  settings.set(patch);
  applyAccess();
  if (settings.value.colorblind !== before) recolour();
}
/** True when the colour-blind switch changed during a match: the colours change when it is over. */
let recolourDue = false;
/**
 * The seat colours again after the colour-blind switch (GDD 24 rule 4): at once off the table;
 * during a match after it, so the pawns and their rows never disagree.
 */
function recolour(): void {
  if (scene === 'play') { recolourDue = true; return; }
  recolourDue = false;
  applyTheme(true);
}
reducedMotion.addEventListener('change', applyAccess);
/** True when the table's light changes without a fade: its animations run only in a match, or motion is reduced. */
const lightAtOnce = (): boolean => scene !== 'play' || still();
/**
 * Draws the interface light or dark as the settings say, and the table by day or by night
 * (GDD 32, rule 8). In a match with a clock the table keeps the clock's light (GDD 19 rule 10);
 * without one, the interface's switch is the hour: the one who holds the clock says it.
 */
function applyUiTheme(): void {
  hud.setDark(uiDark());
  photosAtHour(uiDark());
  if (dayClock && scene === 'play') return;
  board?.setNight(uiDark(), lightAtOnce());
  if (scene === 'play' && director && !onlineGuest && director.phase !== 'over') {
    const period = uiDark() ? 'night' : 'day';
    if (director.timePeriod !== period) director.act({ type: 'command', by: 'clock', command: { kind: 'time', minute: uiDark() ? 0 : 720, period } });
  }
}
prefersDark.addEventListener('change', applyUiTheme);
applyUiTheme();
applyAccess();

/** Plays `p` from now on: its themes and colours in the lobby, its board behind it (GDD 3, GDD 31). */
function usePack(p: Pack, booting = false): void {
  pack = p;
  tablePhotos?.clear();
  hud.setPack(p);
  watchFigures(p);
  ghostFit.watch(p);
  const ruleset = settledRuleset(p, setup.ruleset);
  limits = limitsOf(p, ruleset);
  themeIds = themesOf(p, ruleset);
  setup = restoreSetup({ seats: setup.seats, theme: setup.theme, ruleset, clock: setup.clock, playlist: setup.playlist }, { ...setup, theme: RANDOM_THEME }, limits, themeIds, rulesetIds(p, rulesetOf(p, ruleset).mode), [...p.playlists.keys()]);
  if (p.figures.length > 0) setup = settleSeats(assignRandomPackFigures(setup, lookChoicesNow(), figureRng));
  limits = limitsOf(p, ruleset, setup.playlist);
  dressTable(false);
  if (booting) return;
  applyTheme(true);
  if (scene === 'menu') hud.showMainMenu(menuView());
}

/** Decodes the figures of `p` (GDD 13 rule 7); the table on screen puts them on when they are ready. */
function watchFigures(p: Pack): void {
  figureModels = new Map();
  figurePhotos = null;
  if (p.figures.length === 0) return;
  void packFigures(p).then(list => {
    if (pack !== p) return;
    figureModels = new Map(p.figures.map((f, i) => [f.id, list[i] ?? null]));
    figurePhotos = new FigurePhotos(figureModels);
    board?.setFigures(figureModels);
    if (scene === 'lobby') showLobby(); // the open look panel's preview gets the figure too
  });
}

/** A pack the player chose from disk: opened within the limits, merged with its base, validated (GDD 3, rules 2–4, 12). */
async function loadPackFile(file: File): Promise<void> {
  // GDD 22 rule 5b: from "Carica un pack" back to the main menu, with the new pack or its problems.
  const r = addPackZip(new Uint8Array(await file.arrayBuffer()));
  if (scene === 'loadpack') scene = 'menu';
  if (Array.isArray(r)) {
    packProblems = r;
    hud.showMainMenu(menuView());
    return;
  }
  packProblems = [];
  usePack(r);
  // Loaded for a challenge received (GDD 33, Edge Cases): back to it.
  if (ghostWaiting) { toGhost(ghostWaiting); return; }
  // Loaded for a room (GDD 6 rule 3d): the right pack goes back in by itself, another one says so again.
  if (rejoin && r.hash === rejoin.pack.hash) {
    const code = rejoin.code;
    rejoin = null;
    toJoin(code);
    onlineGuest?.join(code, relay);
  } else if (rejoin) showMissingPack();
}

/**
 * Opens a pack zip within the limits, merges it with its base and validates it (GDD 3, rules
 * 2–4, 12); a valid one joins the packs the menu offers. The pack, or its problems as lines,
 * each after `label` when there is one.
 */
function addPackZip(bytes: Uint8Array, label = ''): Pack | Trouble[] {
  const at = (line: string): string => (label ? `${label}: ${line}` : line);
  const opened = openZip(bytes, config.packLimits);
  if (!opened.ok) {
    const { code, params, file } = opened.problem;
    return [() => at(problemMessage(code, params, lang) + (file ? `  (${file})` : ''))];
  }
  const r = loadPack(opened.files, loadOptions);
  if (!r.ok) {
    const where = (p: Problem): string => [p.file, p.path].filter(Boolean).join(' › ');
    return r.problems.filter(p => p.severity === 'error').map(p => () => at(`${problemMessage(p.code, p.params, lang)}${where(p) ? `  (${where(p)})` : ''}`));
  }
  loadedFiles.set(r.pack.manifest.id, opened.files);
  packs.set(r.pack.manifest.id, r.pack);
  return r.pack;
}

/**
 * `py build.py dev|serve` with a local-packs.txt: this machine's packs, loaded at start as if
 * chosen from a file, the last valid one in play (request of 2026-12-20). The others stay in
 * the menu's pack chooser; the problems of one that does not load show in the menu.
 */
async function loadLocalPacks(): Promise<Pack | null> {
  loadingStatus(i18n.t('loading_packs'), 80);
  const { packs: found, missing } = await fetchLocalPacks(
    url => fetch(url, { signal: AbortSignal.timeout(120_000) }),
    'local-packs/',
    (current, total, fraction, name) => {
      const progress = (current - 1 + (fraction ?? 0)) / total;
      loadingStatus(i18n.t('loading_pack', { current, total, name }), 80 + 15 * progress);
    },
  );
  const problems: Trouble[] = missing.map(name => () => `${name}: not served`);
  let last: Pack | null = null;
  for (const { name, bytes } of found) {
    const r = addPackZip(bytes, name);
    if (Array.isArray(r)) problems.push(...r);
    else last = r;
  }
  console.info(`[local packs] ${found.length} found, ${last ? `playing ${last.manifest.id}` : 'none valid'}`);
  packProblems = problems;
  return last;
}

/** A zip named by `?packUrl=…`: fetched at start as if chosen from a file. */
async function loadRemotePack(url: string): Promise<Pack | null> {
  loadingStatus(i18n.t('loading_packs'), 80);
  const found = await fetchRemotePack(
    u => fetch(u, { signal: AbortSignal.timeout(120_000) }),
    url,
    (fraction, name) => loadingStatus(i18n.t('loading_pack', { current: 1, total: 1, name }), 80 + 15 * (fraction ?? 0)),
  );
  if (!found) {
    packProblems = [...packProblems, () => `${url}: could not download`];
    return null;
  }
  const r = addPackZip(found.bytes, found.name);
  if (Array.isArray(r)) {
    packProblems = [...packProblems, ...r];
    return null;
  }
  console.info(`[remote pack] playing ${r.manifest.id} (${found.name})`);
  return r;
}

/**
 * The turbo button: off → turbo → Turbo 2 → off (GDD 30 rule 5). It speeds up the others' turns on
 * this screen, for this match and the next; never the others' screens.
 */
function toggleTurbo(): void {
  // Online everyone plays at normal speed: the button is hidden there (GDD 6 rule 3b).
  if (playingOnline()) return;
  changeSetup({ ...setup, turbo: nextSpeed(setup.turbo) });
  if (controller) controller.speed = speed();
  hud.setTurbo(speed());
}

/** True in an online room, as its host or a guest. */
function playingOnline(): boolean {
  return lobbyOnline || onlineHost !== null || onlineGuest !== null;
}

/** This screen's speed: the lobby's turbo offline, always normal online (GDD 6 rule 3b). */
function speed(): Speed {
  return playingOnline() ? 'off' : setup.turbo;
}

// ---- Pause menu (request 19) ---------------------------------------------------------------
let paused = false;
/** The fixed steps the match on the table has run, never in pause: its duration is `matchSteps · STEP` (GDD 22, rule 8b). */
let matchSteps = 0;
const matchSeconds = (): number => matchSteps * STEP;
/**
 * Whether the pause menu stops the match: in a local match it does; in a match over the
 * network (GDD 6) the menu opens and the match goes on for the others.
 */
const pauseStopsMatch = (): boolean => !onlineHost && !onlineGuest;

/** The pause for everyone on this screen (GDD 28); null in a match that is not over the network. */
let roomHold: MatchHold | null = null;
/** True while the match is paused for everyone, or about to go on. */
const holding = (): boolean => scene === 'play' && roomHold !== null && roomHold.state !== 'running';
/** True while nothing on the table moves: a local pause, or everyone's. */
const tableStill = (): boolean => (paused && pauseStopsMatch()) || holding();

/**
 * Draws the pause menu as it is now, or hides it: the player's own, or everyone's, which waits
 * under an open room (GDD 28 rules 4 and 8). In a ghost challenge it says what leaving costs (GDD 33 rule 8).
 */
function showPause(): void {
  const all = holding() && roomHold!.state === 'held';
  const on = scene === 'play' && (all ? !roomInMatch && !hud.joinShown : paused && !holding());
  if (!on) { hud.showPauseMenu(null); return; }
  hud.showPauseMenu({
    stopped: pauseStopsMatch(), seconds: matchSeconds(), room: onlineHost !== null || onlineGuest !== null,
    challenge: race ? i18n.t(race.code ? 'ghost_quit_accept' : 'ghost_quit_launch') : null,
    all: !all ? null : onlineHost ? 'host' : 'guest',
    offerAll: !all && onlineHost !== null && director?.phase !== 'over',
  });
  hud.setMusicQuick(musicOn ? settings.value.music_volume : 0);
}

/** Opens or closes the player's own pause menu, in a match only. */
function setPaused(on: boolean): void {
  paused = on && scene === 'play';
  showPause();
}

/** Who hosts stops the match on every screen, or lets it go on (GDD 28 rules 2 and 7). */
function pauseForAll(on: boolean): void {
  const d = director;
  if (!onlineHost || !d || scene !== 'play' || d.phase === 'over' || (d.phase === 'paused') === on) return;
  d.act({ type: 'command', by: 'host', command: { kind: on ? 'pause' : 'resume' } });
  onlineHost.flush();
  paused = false;
  showPause();
}

/** The pause for everyone began, is about to end, or is over: this screen says so (GDD 28 rules 4, 5, 7 and 8). */
function showHold(): void {
  if (holding()) {
    hud.setNudge(null);
    hud.closeMatchInfo();
    if (hud.optionsFrom === 'pause') hud.closeOptions();
  }
  hud.setHeld(holding(), roomHold!.count, onlineHost !== null);
  showPause();
}

/** Esc and P in a pause for everyone: they close what is open over it; then only who hosts goes on, or stops the countdown. */
function holdKey(): void {
  if (hud.optionsFrom === 'pause') closeOptions();
  else if (roomInMatch) closeRoomInMatch();
  else if (hud.joinShown) closeJoinInMatch();
  else pauseForAll(roomHold!.state !== 'held');
}

const nameOf = (id: string): string => seats.find(s => s.id === id)?.name ?? id;

/**
 * A seat for each player who came in mid-match and has none yet (GDD 1 rule 18). The director
 * runs ahead of the screen: its timeline can show the newcomer's turns before the screen shows it come in.
 */
function lateSeats(d: Director): void {
  for (const p of d.players) {
    if (seats.some(s => s.id === p.id)) continue;
    const i = Number(p.id.slice(1)) || 0;
    const s: SeatInfo = { id: p.id, name: p.name, ...seatLook(i), human: localHuman(p.id), late: true };
    seats.push(s);
    hud.addSeat(s);
  }
}

/** The players who came in mid-match (GDD 1 rule 18), from the match's log. */
function lateIds(d: Director): Set<string> {
  return new Set(d.log.flatMap(e => e.type === 'joined' ? [e.playerId] : []));
}

/** True when `id` is a human seat played on this device (in a match over the network, not every human seat is). */
function localHuman(id: string | undefined): boolean {
  const p = id === undefined ? undefined : director?.players.find(x => x.id === id);
  return p?.controller === 'human' && (!localSeats || localSeats.has(p.id));
}

/** The input of the human who must act, signed with their id (GDD 1, rule 10): with several humans on one device, whoever's turn it is. */
/** The last card's outcome lines, by the seq of its `eventShown`: drawn and timed from the same lines. */
let outcomeCache: { seq: number; lines: OutcomeLine[] } | null = null;
/**
 * What a card for nobody in particular did, in numbers (GDD 35 rule 7b), read from the entries
 * its loop wrote after it: "Water rises to 5 of 8: danger of defeat". Empty for a card with a
 * subject, which says what it does in its options, and for any other entry.
 */
function outcomeOf(e: GameEvent): OutcomeLine[] {
  const d = director;
  if (e.type !== 'eventShown' || !d || e.targets.length === 1 && d.eventOf(e.loopId)?.target !== 'all') return [];
  if (outcomeCache?.seq === e.seq) return outcomeCache.lines;
  const p = played ?? pack;
  const ev = d.eventOf(e.loopId);
  if (!ev || d.questionOf(e.loopId)) return [];
  const at = d.log[e.seq] === e ? e.seq : d.log.indexOf(e);
  const lose = p.rules.win.type === 'team' && p.rules.win.lose
    ? { actor: p.rules.win.lose.actor, attribute: p.rules.win.lose.attribute, atLeast: p.rules.win.lose.at_least } : null;
  const lines = cardOutcome(cardEntries(d.log, at), {
    lose, actor: actorOfEvent(p, ev.id)?.id ?? null,
    loseValue: lose ? valueAfter(d.log, at, lose) : null,
    warnSteps: config.hud.loseWarningSteps,
    attributeLabel: a => { const def = p.attributes.get(a); return def ? read(def.label) : a; },
    attributeMax: a => p.attributes.get(a)?.max ?? null,
    name: nameOf,
    t: (k, params) => i18n.t(k, params),
  });
  outcomeCache = { seq: e.seq, lines };
  return lines;
}
/**
 * The defeat's attribute as it stood once the card at `log[at]` had played: its last value
 * written up to the card's loop end, else the director's value now when nothing wrote it yet.
 */
function valueAfter(log: readonly GameEvent[], at: number, lose: { actor: string; attribute: string }): number | null {
  let value: number | null = null;
  const entity = `actor:${lose.actor}`;
  for (let i = 0; i < log.length; i++) {
    const x = log[i];
    if (i > at && x.loopId === log[at].loopId && x.type === 'loopEnded') break;
    if (x.type === 'attribute' && x.entity === entity && x.attribute === lose.attribute) value = x.value;
  }
  return value ?? director?.actorAttribute(lose.actor, lose.attribute) ?? null;
}

/** GDD 36 rule 13: what each player took from the enemy, for the results; empty in a match without one. */
function damageDone(d: Director): Map<string, string> {
  if (!d.enemy) return new Map();
  const sum = new Map(d.players.map(p => [p.id, 0]));
  for (const e of d.log) if (e.type === 'strike') sum.set(e.playerId, (sum.get(e.playerId) ?? 0) + e.damage);
  return new Map([...sum].map(([id, n]) => [id, i18n.t(n === 1 ? 'strike_damage_one' : 'strike_damage', { n })]));
}

/** Why the match ended as it did, under the results' title: a team's defeat, or how the enemy went (GDD 36 rule 13). */
function teamWhy(d: Director): string | null {
  const win = (played ?? pack).rules.win;
  if (d.teamWon === null) return null;
  if (win.type === 'defeat') {
    const p = played ?? pack;
    const max = p.attributes.get(win.attribute)?.max ?? 0;
    const actor = actorName(p, win.actor, read, k => i18n.t(k)), value = d.enemy?.left ?? 0;
    if (d.teamWon) return i18n.t('results_why_beaten', { actor, n: d.round });
    const first = d.players.find(x => x.finishedRank !== null);
    return first ? i18n.t('results_why_arrived', { name: nameOf(first.id), actor, value, max }) : i18n.t('results_why_too_long', { actor, value, max, n: d.round });
  }
  return teamLossWhy(d);
}

/** GDD 35 rule 25: why the team lost: the losing attribute at its mark, the last round, or all stuck. */
function teamLossWhy(d: Director): string | null {
  if (d.teamWon !== false) return null;
  const over = d.log.findLast(e => e.type === 'matchOver');
  const reason = over && over.type === 'matchOver' ? over.reason : null;
  const p = played ?? pack;
  const lose = p.rules.win.type === 'team' ? p.rules.win.lose : undefined;
  if (reason === 'lost' && lose) {
    const def = p.attributes.get(lose.attribute);
    return i18n.t('results_why_lost', { actor: actorName(p, lose.actor, read, k => i18n.t(k)), attribute: def ? read(def.label) : lose.attribute, value: d.actorAttribute(lose.actor, lose.attribute) ?? lose.at_least, max: lose.at_least });
  }
  if (reason === 'rounds') return i18n.t('results_why_rounds', { n: p.rules.max_rounds ?? 0 });
  if (reason === 'empty') return i18n.t('results_why_empty');
  return null;
}

function humanAct(type: 'roll' | 'ack' | 'choose', option = 0, target?: string): boolean {
  const actor = director?.actor;
  const by = actor?.controller === 'human' ? actor.id : undefined;
  if (!controller || !by) return false;
  return controller.humanAct(type === 'choose' ? { type, by, option, ...(target !== undefined ? { target } : {}) } : { type, by });
}

/**
 * A human's pick on the card. A question's card stays, its buttons locked, until its answer is
 * revealed (GDD 34 rule 16); any other card closes.
 */
function chooseOption(option: number, target?: string): void {
  const question = director?.pendingQuestion != null;
  if (director && !director.optionReady(option)) return; // a card at rest (GDD 36 rule 5)
  if (!humanAct('choose', option, target)) return;
  if (hud.cards.open) { hud.cards.hide(); handSent = HAND_AGAIN_SECONDS; return; }
  if (question) write(() => hud.cardShown, () => hud.lockAnswers()); else hud.hideCard();
}

/** How long a guest's fan stays closed waiting for the host to play the card sent, before it opens again. */
const HAND_AGAIN_SECONDS = 3;
/** Seconds left of that wait; 0 when no card is on its way. */
let handSent = 0;

/** Opens the fan of the hand the director waits a card from (GDD 36 rule 9). */
function openHand(d: Director): void {
  const hand = handOf(d);
  if (!hand) return;
  const seat = seats.find(s => s.id === hand.playerId);
  const certain = d.dice.count * (d.dice.faces - 1) + 1; // how many totals the die has: all of them is a sure thing
  const odds = (rolls: readonly number[], some: string, all: string): string | null =>
    rolls.length === 0 ? null : rolls.length === certain ? i18n.t(all) : i18n.t(some, { rolls: rollsText(rolls) });
  hud.hideCard();
  hud.cards.clear();
  write(() => hud.cards.open, () => hud.cards.show({
    color: seat?.color ?? seats[0].color, dark: seat?.dark ?? seats[0].dark, fury: hand.fury,
    cards: hand.cards.map(c => ({
      option: c.option, name: read(c.name), art: c.art, resting: c.resting, damage: spanText(c.damage), steps: spanText(c.steps),
      wins: odds(c.wins, 'card_wins', 'card_wins_any'), loses: odds(c.loses, 'card_loses', 'card_loses_any'),
    })),
  }));
}

/** The enemy's life as the screen has shown it so far: the director runs ahead of the screen. */
let enemyLife = 0;

/** GDD 36 rule 11: the enemy's life and the first player's way to the end; null in a match without an enemy. */
function enemyView(d: Director): EnemyView | null {
  const p = played ?? pack, win = p.rules.win;
  if (win.type !== 'defeat') return null;
  const actor = p.rules.actors?.find(a => a.id === win.actor);
  const group = actor?.group ?? '';
  const first = shownRows.rows.reduce<PlayerRow | null>((a, r) => (r.pos > (a?.pos ?? 0) ? r : a), null);
  const of = p.board.length, at = first?.pos ?? 0;
  return {
    name: actorName(p, win.actor, read, k => i18n.t(k)), icon: hud.groupIcon(group),
    portrait: hud.packImage(actor?.icon_image), color: actor?.color ?? hud.groupColor(group),
    held: enemyHeld, value: enemyLife, max: p.attributes.get(win.attribute)?.max ?? Math.max(1, d.enemy?.left ?? 1),
    lead: { name: first ? nameOf(first.id) : null, at, of, danger: of - at <= config.hud.dangerTiles },
  };
}

/** True from the moment the enemy is held (GDD 35 rule 6b) until the last move it misses, as the screen has shown it. */
let enemyHeld = false;

/** The card match on the screen, from what it has shown: the bars, and each pawn's rage (GDD 36 rules 7, 11). */
function showCardMatch(d: Director): void {
  hud.cards.setEnemy(enemyView(d));
  const fury = (played ?? pack).rules.cards?.fury;
  if (fury) for (const r of shownRows.rows) board?.setRage(r.id, (r.attrs[fury.attribute] ?? 0) / fury.at_least);
}

/** Follows the enemy's life through an entry of the log, as it is shown. */
function followEnemy(e: GameEvent): void {
  const win = (played ?? pack).rules.win;
  if (win.type !== 'defeat') return;
  if ((e.type === 'actorHeld' || e.type === 'actorMissed') && e.actor === win.actor) enemyHeld = e.left > 0;
  if (e.type === 'strike') enemyLife = Math.max(0, enemyLife - e.damage);
  if (e.type === 'attribute' && e.entity === `actor:${win.actor}` && e.attribute === win.attribute) enemyLife = e.value;
}

/** GDD 34: the colour of a question loop's category, or null when the loop is no question. */
/** GDD 34 rules 15b, 17b: the line a question on a token already held shows: what a right and a wrong answer do. */
function heldNote(d: Director, loopId: number | null): string | null {
  if (race) return null;
  const q = d.questionOf(loopId);
  const held = q?.held;
  if (!held) return null;
  const key = held.reroll ? (held.lose ? 'question_held_both' : 'question_held_reroll') : held.lose ? 'question_held_lose' : 'question_held';
  return i18n.t(categoryTokenIcon(played ?? pack, q.category) === 'car' ? `${key}_car` : key);
}

function questionColor(d: Director, loopId: number | null): string | null {
  const q = d.questionOf(loopId);
  return q ? d.categories.find(c => c.id === q.category)?.color ?? null : null;
}

/**
 * GDD 35 rule 27: the danger the team plays against, as the HUD's chip shows it: the losing
 * actor's attribute toward its mark. Null in a match that is not a team's or has no such mark.
 */
function teamMeter(d: Director): { icon: string; label: string; value: number; max: number } | null {
  const win = (played ?? pack).rules.win;
  if (win.type !== 'team' || !win.lose) return null;
  const def = (played ?? pack).attributes.get(win.lose.attribute);
  return {
    icon: def?.icon ?? 'coin', label: def ? read(def.label) : win.lose.attribute,
    value: d.actorAttrs.get(win.lose.actor)?.get(win.lose.attribute) ?? 0, max: win.lose.at_least,
  };
}

function showTeamMeter(d: Director): void {
  const meter = teamMeter(d);
  hud.setTeamMeter(meter);
}

/** GDD 35 rule 13: per option of the pending card, the players it may be given to, by name. */
function cardTargets(d: Director): (CardTarget[] | null)[] {
  const n = d.pendingEvent?.options?.length ?? 0;
  return Array.from({ length: n }, (_, k) => d.optionTargets(k)?.map(id => ({ id, name: nameOf(id) })) ?? null);
}

/** The seats of the lobby's players: each keeps its seat's pawn and theme colour. */
function makeSeats(): SeatInfo[] {
  const online = onlineIds(setup);
  return playersOf(setup).map(p => ({
    id: p.id, name: onlineHost ? hostNamed(p.name) : p.name, ...seatLook(p.seat),
    human: p.controller === 'human' && !online.includes(p.id),
  }));
}

/** The players' rows as the director holds them now, ahead of the screen. */
function rows(): PlayerRow[] {
  return director!.players.map(p => ({
    id: p.id, pos: p.pos, skip: p.skip, trapped: p.trapped, finishedRank: p.finishedRank, attrs: Object.fromEntries(p.attrs),
  }));
}

/** The players' rows as the screen has shown them: what the HUD draws during a match. */
let shownRows = new ShownRows([]);

/** The current match's seed (GDD 31, rule 10): random, except in checks. */
let seed = 0;

function matchId(): string {
  if (manual) return `manual-${seed}`;
  const d = new Date(), z = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}`;
}

/** The seed the address asks for (`?seed=`), or null. */
function askedSeed(): number | null {
  const asked = Number(params.get('seed'));
  return Number.isFinite(asked) && asked > 0 ? asked : null;
}

/** GDD 19 rules 4, 6: the match's clock, the Ruleset's or the lobby's, and the period it starts in; without one, the interface's switch is the hour. */
function startClock(): { timeOfDay: string; clock?: ClockSetting } {
  const ck = matchClock(setup, rulesetOf(pack, setup.ruleset).time);
  matchClockSetting = ck;
  dayClock = ck ? new MatchClock(ck, config.timeOfDay) : null;
  return { timeOfDay: dayClock ? dayClock.first.period : uiDark() ? 'night' : 'day', ...(ck ? { clock: ck } : {}) };
}

function startMatch(): void {
  if (!canStart(atTable(), limits)) return;
  // A new match from the results: the guests who left the last one are gone, their seats free (GDD 6 rule 8).
  if (onlineHost?.session.match) { onlineHost.session.endMatch(); onlineHost.note('match_end'); }
  if (!canStart(atTable(), limits)) { toLobby(); return; }
  if (atTable() !== setup) { launchChallenge(); return; }
  enterPlaylist();
  seats = makeSeats();
  // Online, each guest's seat has the name its guest gave (GDD 6, rule 4).
  const players: PlayerSetup[] = playersOf(setup).map(({ seat: _seat, ...p }) => ({ ...p, name: seats.find(s => s.id === p.id)!.name }));
  seed = matchSeed(askedSeed(), manual, config.seed, () => crypto.getRandomValues(new Uint32Array(1))[0]);
  // GDD 14 rule 26: the lobby's choice resolved into the Setup the director plays, named by its code.
  const chosen = resolveSetup(pack, { ruleset: setup.ruleset, theme: tableTheme, players: players.length });
  const d = new Director({ pack: chosen.pack, players, seed, rng: makeRng(seed), matchId: matchId(), setup: chosen.code, ...startClock() });
  const online = onlineIds(setup);
  localSeats = onlineHost ? new Set(players.filter(p => p.controller === 'human' && !online.includes(p.id)).map(p => p.id)) : null;
  beginMatch(d, chosen.pack, localSeats ? { localSeats, standIn: hostStandIns, cardSeconds: config.network.cardSecondsOnline } : {}, () => { onlineHost?.session.start(d); onlineHost?.note('match_start', players.length); });
}

/** Puts a match on the table: the board, the controller and the HUD; `started` runs once the director has started. `run` is the ghost challenge it is, if it is one. */
function beginMatch(d: Director, pk: Pack, net: NetHooks, started: () => void = () => {}, run: Race | null = null): void {
  tablePhotos?.stop();
  race = run;
  raceAt = { n: 0, right: 0 };
  raceGhosts = run ? ghostsOnBoard(run.runs, config.ghost.maxOnBoard) : [];
  if (!run) challenges.result = null;
  // A guest's countdown ends with the match it announced.
  countdown = null;
  hud.hideCountdown();
  played = pk;
  hud.setPack(played);
  director = d;
  board?.dispose();
  board = makeBoard(played);
  tablePlayed = true;
  if (!board) return;
  resizer.fit();
  controller = new MatchController(director, config.timing, read, config.ai, makeRng(seed + 1), { show, cardWords: e => outcomeOf(e).reduce((n, l) => n + l.text.split(/\s+/).length, 0) }, net);
  controller.speed = speed();
  controller.readingScale = settings.value.reading_scale;
  controller.race = race ? startWatch : null;
  // Alone against the ghosts there are no turns of others to speed up.
  hud.setTurbo(speed(), !playingOnline() && !race);
  showRace();
  hud.setSeats(seats);
  showTeamMeter(director);
  hud.hideScreen();
  hud.clearLog();
  told = [];
  written = [];
  pendingRoll = null;
  dieEdge = null;
  hud.showTable(true);
  // A guest's replica comes started, with the match so far: the screen catches up from its log.
  if (d.log.length === 0) d.start();
  started();
  shownRows = new ShownRows(rows());
  handSent = 0;
  enemyHeld = false;
  if (played.rules.win.type === 'defeat') enemyLife = played.attributes.get(played.rules.win.attribute)?.initial ?? 0;
  showCardMatch(d);
  frameWatch.restart();
  sinceDraw = Infinity;
  matchSteps = 0;
  shotPicker.restart();
  shownPeriod = d.timePeriod ?? null;
  showDayClock(true);
  roomInMatch = false;
  hud.updatePlayers(shownRows.rows, null);
  updateTimeline();
  scene = 'play';
  roomHold = playingOnline() ? new MatchHold(config.network, d.phase === 'paused') : null;
  hud.setHeld(false);
  showPause();
  sounds.play('start');
}

// ---- The ghost challenge (GDD 33, ADR-0015) ------------------------------------------------
/** The challenge being played; null in any other match. */
let race: Race | null = null;
/** The question on the screen, from 1, and the right answers shown so far. */
let raceAt = { n: 0, right: 0 };
/** Who runs beside you in the challenge under way (GDD 33 rule 9). */
let raceGhosts: readonly GhostRun[] = [];
/** The time a check's steps have run, in milliseconds: its real time. */
let manualMs = 0;
/** GDD 33 rule 5: the real clock of a question. */
const startWatch: StartWatch = manual ? () => { const at = manualMs; return () => manualMs - at; } : realWatch(() => performance.now(), Date.now);

/** GDD 33 rules 2–3: a new challenge from the lobby, its questions drawn now. */
function launchChallenge(): void {
  const asked = askedSeed();
  seed = matchSeed(asked, manual, config.seed, () => crypto.getRandomValues(new Uint32Array(1))[0]);
  runRace(challenges.launch(pack, resolveSetup(pack, { ruleset: setup.ruleset, theme: tableTheme, players: 1 }), seed, ghostSelf(ownName()), asked !== null));
}

/** Who plays a challenge here: the name to show and the pawn of the first seat. */
function ghostSelf(name: string): { name: string; figure: string } {
  const { figure } = lookNow(0);
  return { name, figure: pawnKept(packFigureOf(figure), archetypeOf(figure) ?? 0) };
}

/** Puts a challenge on the table: one player, its questions, its theme (GDD 33 rules 3–4). */
function runRace(r: Race): void {
  playlistRun = null;
  localSeats = null;
  if (tableTheme !== r.setup.choice.theme) { tableTheme = r.setup.choice.theme; applyTheme(false); }
  const { name } = r.player;
  seats = [{ id: 'p0', name, ...seatLook(0), human: true }];
  const d = new Director({
    pack: r.setup.pack, players: [{ id: 'p0', name, controller: 'human' }], seed, rng: makeRng(seed), matchId: matchId(), setup: r.setup.code,
    questions: r.challenge.questions, ...startClock(),
  });
  beginMatch(d, r.setup.pack, {}, () => {}, r);
}

/**
 * The challenge under way on screen: the question, the right answers and the answering time, and
 * the ghosts where that time puts them (GDD 33, G2). They wait for a card to go: it covers the
 * board, and their run would not be seen (rule 9).
 */
function showRace(): void {
  if (race && controller && !hud.cardShown) { const ms = controller.answeringMs; board?.stepGhosts(raceGhosts.map(r => ghostAt(r, ms))); }
  hud.setRace(race && controller ? { n: Math.max(1, raceAt.n), total: race.challenge.questions.length, right: raceAt.right, ms: controller.answeringMs } : null);
}

/** Closing the page in the middle of a challenge received loses the only attempt: the browser asks first, where it does (GDD 33 rule 8). */
addEventListener('beforeunload', e => { if (race?.code && scene === 'play') e.preventDefault(); });

/** The code of the challenge received, waiting for its pack to be loaded. */
let ghostWaiting: string | null = null;
/** Where "Back" goes from a challenge: the menu, or "Your challenges" it was opened from. */
let ghostFrom: 'menu' | 'ghosts' = 'menu';

/** Opens the challenge of a code or link typed; false when it is not one. */
function openGhost(text: string): boolean {
  const code = ghostCodeFrom(text);
  if (code) toGhost(code);
  return code !== null;
}

/** GDD 33 rule 7: the challenge `code`, read from the server. */
function toGhost(code: string, from: 'menu' | 'ghosts' = 'menu'): void {
  leaveOnline();
  lobbyOnline = false;
  ghostWaiting = null;
  ghostFrom = from;
  scene = 'ghost';
  offTable();
  void challenges.read(code);
}

/** A link whose code was cut or mistyped on the way: the page says so. */
function toBrokenGhost(): void {
  scene = 'ghost';
  offTable();
  hud.showGhost({ state: 'error', error: 'ghost_err_not_found' }, { onPlay: () => {}, onRetry: () => toMyGhosts(), onLoadPack: () => {}, onBack: () => toMenu() });
}

/** The Ruleset and theme of a setup code in words, with this page's pack; else their ids. */
function ghostWhat(code: string): string {
  const c = challengeOf(code), p = c ? packs.get(c.pack.id) : undefined;
  if (!c) return code;
  const words = (t: Text | undefined, id: string): string => (t && p ? textIn(t, lang, p.manifest.default_language) : id);
  return `${words(p?.rulesets.get(c.ruleset)?.name, c.ruleset)} · ${words(p?.themes.get(c.theme)?.name, c.theme)}`;
}

/** The leaderboard of a challenge, with the questions this page's pack has. */
function ghostLines(rows: Parameters<typeof boardLines>[0], setupCode: string, questions: Race['challenge']['questions']): ReturnType<typeof boardLines> {
  const c = challengeOf(setupCode), p = (c && packs.get(c.pack.id)) ?? pack, challenge = { setup: setupCode, questions };
  return boardLines(rows, challenge, challengeQuestions(p, challenge), t => textIn(t, lang, p.manifest.default_language));
}

/** The code, the link and the words to pass a challenge on (GDD 33 rule 6). */
function ghostShare(code: string, setupCode: string, score: number, n: number, ms: number): GhostShare {
  const id = challengeOf(setupCode)?.pack.id ?? null;
  const shown = formatRoomCode(code);
  return {
    code: shown, link: ghostLink(location.href, code, id !== null && id !== config.pack && bundledPackIds().includes(id) ? id : null),
    text: i18n.t('ghost_share_text', { score, n, time: answerTime(ms, i18n.t('decimal_mark')), code: shown }),
  };
}

/** Draws the challenge received or reopened. */
function showGhostScreen(): void {
  const o = challenges.open;
  if (!o) return;
  const on = {
    onPlay: (name: string) => acceptChallenge(name),
    onRetry: () => void challenges.read(o.code),
    onLoadPack: () => { challenges.closeOpen(); ghostWaiting = o.code; scene = 'loadpack'; hud.showLoadPack(); },
    onBack: () => leaveGhost(),
  };
  const v = o.view;
  if (!v) { hud.showGhost(o.state === 'error' ? { state: 'error', error: `ghost_err_${o.why}` } : { state: 'reading' }, on); return; }
  const c = challengeOf(v.setup), you = v.board.find(r => r.you), by = v.board.find(r => r.by), n = v.questions.length;
  const unplayable = challenges.unplayable(v, c ? packs.get(c.pack.id) : undefined);
  hud.showGhost({
    state: 'ready', by: by?.name ?? '', yours: you?.by === true, what: ghostWhat(v.setup), questions: n, days: daysLeft(v.expires, Date.now()),
    board: ghostLines(v.board, v.setup, v.questions),
    turn: you ? (you.done ? 'played' : ghostStore.entry(v.code)?.state === 'unsent' ? 'unsent' : 'half') : unplayable ?? (o.state === 'starting' ? 'starting' : 'play'),
    pack: c?.pack ?? { id: '', version: '' }, name: ownName(), error: o.why ? `ghost_err_${o.why}` : null,
    share: ghostShare(v.code, v.setup, you?.score ?? 0, n, you?.ms ?? 0),
  }, on);
}

/** Out of a challenge received: the address no longer asks for it. */
function leaveGhost(): void {
  challenges.closeOpen();
  if (ghostFrom === 'ghosts') toMyGhosts(); else toMenu();
}

/** Takes the challenge's code out of the address. */
function dropHash(): void {
  if (/^#ghost=/i.test(location.hash)) history.replaceState(null, '', location.href.split('#')[0]);
}

/**
 * GDD 33 rule 8: "Play" on a challenge received: the countdown with the rules, then the server is
 * told, then the match starts. Who leaves while counting has not used the only attempt.
 */
function acceptChallenge(name: string): void {
  const c = challenges.open?.view ? challengeOf(challenges.open.view.setup) : null, p = c ? packs.get(c.pack.id) : undefined;
  if (!c || !p) return;
  keepName(name);
  if (p !== pack) usePack(p);
  changeSetup({ ...renameSeat(setup, limits, 0, ownName()), ruleset: c.ruleset, playlist: null });
  seed = matchSeed(null, manual, config.seed, () => crypto.getRandomValues(new Uint32Array(1))[0]);
  countDownTo(setupInfo(p, c.ruleset, null), () => void challenges.accept(p, ghostSelf(ownName())).then(r => { if (r) runRace(r); }));
}

/** GDD 33 rules 10–11: the results of a challenge, again whenever the server says something. */
function showGhostEnd(): void {
  const r = challenges.result;
  if (!r) return;
  const you = r.board.find(x => x.you)!, n = r.challenge.questions.length, board = ghostLines(r.board, r.setup, r.challenge.questions);
  const later = r.why !== null && r.why !== 'unreachable' && r.why !== 'rate' && mayWorkLater(r.why);
  const note = r.state === 'sending' ? 'ghost_sending' : r.state === 'practice' ? 'ghost_practice'
    : r.state === 'unsent' ? (r.why === 'no_server' ? 'ghost_err_no_server' : later ? 'ghost_unsent_later' : 'ghost_unsent')
    : r.state === 'lost' ? (r.why === 'not_found' ? 'ghost_lost_expired' : `ghost_err_${r.why}`) : null;
  hud.showGhostResults({
    score: you.score, questions: n, ms: you.ms, board, note, retry: r.state === 'unsent',
    place: r.state === 'done' ? { n: board.find(l => l.you)!.place!, of: r.board.filter(x => x.done).length } : null,
    share: r.code && r.state === 'done' ? ghostShare(r.code, r.setup, you.score, n, you.ms) : null,
  }, {
    onRetry: () => void challenges.flush(),
    onNew: () => restart(),
    onLobby: () => toLobby(),
  });
}

/** GDD 33 rule 12: "Your challenges"; what waits to be sent goes now, if it can. */
function toMyGhosts(): void {
  scene = 'ghosts';
  offTable();
  showMyGhosts();
  void challenges.flush();
}
function showMyGhosts(): void {
  const status = (e: GhostEntry): string => (e.state === 'unsent' ? i18n.t('ghost_mine_unsent') : e.state === 'started' ? i18n.t('ghost_not_finished')
    : e.state === 'lost' || e.place === null ? i18n.t('ghost_mine_lost') : i18n.t('ghost_mine_place', { place: e.place, n: e.players ?? 1 }));
  hud.showMyGhosts(ghostStore.entries.map(e => ({ id: e.id, what: ghostWhat(e.setup), launched: e.launched, score: e.score, questions: e.questions, days: daysLeft(e.expires, Date.now()), status: status(e) })), {
    onOpen: id => { const code = ghostStore.entry(id)?.code; if (code) toGhost(code, 'ghosts'); else void challenges.flush(); },
    onCode: text => { const code = ghostCodeFrom(text); if (code) toGhost(code, 'ghosts'); return code !== null; },
    onBack: () => toMenu(),
  });
}

/** The verdicts on the pack's challenges (ADR-0015 decision 2), a slice a frame and never during a match. */
function judgeChallenges(): void {
  if (scene === 'play' || scene === 'error' || !ghostFit.step(config.ghost.fitMsPerFrame, () => performance.now())) return;
  if (scene === 'menu') hud.showMainMenu(menuView());
  if (scene === 'results' || offered(pack, setup.ruleset)) return;
  changeSetup({ ...setup, ruleset: settledRuleset(pack, setup.ruleset) }); // it was a challenge, and it is not one
  if (scene === 'pick') toPicker(lobbyOnline);
}

// ---- A match over the network (GDD 6, ADR-0009) ------------------------------------------
/** The seats the host's AI plays for a guest who left (GDD 6 rule 8d). */
const noStandIns: ReadonlySet<string> = new Set();
const hostStandIns = (): ReadonlySet<string> => onlineHost?.session.standingIn ?? noStandIns;

/** The seat of the room a lobby seat is (GDD 6 rule 4b): `p<i>`, as `playersOf` names its player. */
function roomSeats(): HookSeat[] {
  const d = onlineHost?.session.match;
  const late = lateRoom();
  return setup.seats.map((x, i) => {
    const guest = x.kind === 'online' ? x.guest ?? null : null;
    const away = guest !== null && onlineHost?.session.guests.find(g => g.id === guest)?.state === 'away';
    // A seat whose player was removed (rule 8d) is out of play, and cannot be joined again.
    const player = d?.players.find(p => p.id === `p${i}`);
    const playing = !!player && !player.left;
    return {
      id: `p${i}`, name: x.kind === 'empty' ? '' : hostNamed(x.name),
      kind: x.kind === 'human' ? 'local' : x.kind === 'online' ? 'guest' : x.kind,
      guest, away, wins: wins.get(seatKey(i)) ?? 0, playing,
      // In the room a free seat; mid-match one its guest left, or a free one while the Ruleset has room (GDD 1 rule 18).
      open: !d ? x.kind === 'empty' : (playing && away) || (x.kind === 'empty' && !player && late),
      // Its colour and figure (protocol 5): the guests draw the same pawns (GDD 31 rule 6b).
      look: x.kind === 'empty' ? null : lookOf(setup, i, lookChoicesNow()),
    };
  });
}

/**
 * True when a late player can still come in (GDD 1 rule 18): the match is on and the
 * Ruleset's player limits (GDD 14 rule 28) have room for one more human.
 */
function lateRoom(): boolean {
  const d = onlineHost?.session.match;
  if (!d || d.phase === 'over') return false;
  const inMatch = d.players.filter(p => !p.left);
  const humans = inMatch.filter(p => p.controller === 'human').length;
  return inMatch.length < (limits.maxPlayers ?? setup.seats.length) && humans < (limits.humans?.[1] ?? Infinity);
}

/** True when seat `i` is in the match on the table: a guest leaving it leaves it waiting (GDD 6 rule 8). */
const inPlay = (i: number): boolean => !!onlineHost?.session.match?.players.some(p => p.id === `p${i}`);

/** The room's seats as the host session reads and changes them: the lobby's setup. */
const roomHooks: RoomHooks = {
  seats: () => roomSeats(),
  sit: (guest, seat) => {
    const i = Number(seat.slice(1)), x = setup.seats[i];
    const g = onlineHost?.session.guests.find(y => y.id === guest);
    if (!x || !g || !/^p\d+$/.test(seat)) return false;
    // A free seat, or one whose guest left the match (rule 8); a seat of this device is the host's to change.
    if (!roomSeats()[i].open) return false;
    // Mid-match a free seat is a late join: a new player on the start tile, from the next round (GDD 1 rule 18).
    const d = onlineHost?.session.match;
    if (d && x.kind === 'empty') {
      if (!d.act({ type: 'command', by: 'host', command: { kind: 'join', player: { id: seat, name: g.name, controller: 'human' } } })) return false;
      onlineHost?.note('late_join');
    }
    const wasEmpty = setup.seats[i]?.kind === 'empty';
    let next = seatGuest(setup, limits, i, guest, g.name, inPlay);
    if (wasEmpty) next = pickRandomPackFigure(next, i, lookChoicesNow(), figureRng);
    changeSetup(next);
    return true;
  },
  stand: guest => changeSetup(freeGuest(setup, limits, guest, inPlay)),
  release: seat => {
    const i = Number(seat.slice(1)), x = setup.seats[i];
    if (x?.guest) changeSetup(freeGuest(setup, limits, x.guest));
  },
  wins: guest => wins.get(`g:${guest}`) ?? 0,
  defaultName: n => i18n.t('online_guest_name', { n }),
  // The lobby's choice, live on every guest's screen (GDD 6 rule 4c).
  setup: () => ({ pack: pack.manifest.id, ruleset: setup.ruleset, theme: tableTheme, playlist: setup.playlist }),
  // The pack the room plays: a guest plays it only with the same hash (GDD 6 rule 3d).
  pack: () => roomPackOf(pack),
  // Each guest chooses its seat's colour and figure; what another seat holds is refused (GDD 31 rule 6b).
  look: (guest, change) => {
    const i = setup.seats.findIndex(x => x.kind === 'online' && x.guest === guest);
    if (i < 0) return false;
    const before = setup;
    changeSetup(setLook(setup, i, { color: change.color, figure: change.figure as FigureRef | undefined }, lookChoicesNow()));
    return setup !== before;
  },
};

/** What a room tells of its pack (GDD 6 rule 3d): id, version, hash and its name in this page's language. */
function roomPackOf(p: Pack): RoomPack {
  return { id: p.manifest.id, version: p.manifest.version, hash: p.hash, name: (read(p.manifest.name).trim() || p.manifest.id).slice(0, 80) };
}

/** "You" means someone else on a guest's screen: a seat with that default name is "Host" online. */
function hostNamed(name: string): string {
  return standInNames.includes(name) ? i18n.t('online_host_name') : name;
}

/** Where seat `i`'s wins are kept: its guest's, or the seat's on this device. */
function seatKey(i: number): string {
  const x = setup.seats[i];
  return x?.kind === 'online' && x.guest ? `g:${x.guest}` : `s:${i}`;
}

/** Counts the match's win once (GDD 31 rule 13): its winner's, or everybody's still in the team that won (GDD 35 rule 25). */
function countWin(d: Director): void {
  if (!d.ranking || countedWin === d) return;
  countedWin = d;
  const winners = d.team ? (d.teamWon ? d.players.filter(p => !p.left).map(p => p.id) : []) : d.ranking.slice(0, 1);
  for (const id of winners) {
    const key = seatKey(Number(id.slice(1)));
    wins.set(key, (wins.get(key) ?? 0) + 1);
  }
}
let countedWin: Director | null = null;

/** The wins of the players in the results, by player id. */
function winsById(): Map<string, number> {
  return new Map(setup.seats.map((_, i) => [`p${i}`, wins.get(seatKey(i)) ?? 0]));
}

/** Opens an online room (GDD 6 rule 3b): this page is its director; the lobby is the room. */
function openRoom(): void {
  if (onlineHost) return;
  // A ghost challenge is played alone, never in a room (GDD 33 AC-13).
  if (!offered(pack, setup.ruleset, true)) changeSetup({ ...setup, ruleset: settledRuleset(pack, setup.ruleset, true) });
  wins.clear();
  const pageUrl = location.href.split('#')[0];
  const h = new OnlineHost(config.gameVersion, roomHooks, relay, pageUrl, () => roomChanged(), settings.value.debug);
  onlineHost = h;
  roomPublic = false;
  void h.open();
}

/** The bar of the room: the guests without a seat, the room's code and link. */
function roomBarView(): { present: ReturnType<HostSession['present']>; room: ReturnType<OnlineHost['view']> | null; public: boolean } {
  return { present: onlineHost?.session.present() ?? [], room: onlineHost?.view() ?? null, public: roomPublic };
}
function barHandlers(h: OnlineHost): { onRetry(): void; onPublic(on: boolean): void; onBan(guest: string): void } {
  return { onRetry: () => void h.open(), onPublic: on => { roomPublic = on; publishRoom(); }, onBan: guest => ban(h, guest) };
}

/** Bans a guest from the room, off its seat too (GDD 28 rule 11). */
function ban(h: OnlineHost, guest: string | null): void {
  if (guest !== null && h.session.ban(guest)) h.flush();
  roomChanged();
}

/**
 * The host's nudge (GDD 6 rule 8c): a seat played on another device that keeps the match
 * waiting `stall_seconds` gets a popup on the host's screen, "Go on for them".
 */
function nudgeHost(c: MatchController, d: Director): void {
  if (!onlineHost) return;
  const a = d.actor;
  const remote = c.state === 'caughtUp' && a !== null && a.controller === 'human' && !(localSeats?.has(a.id) ?? false) && !hostStandIns().has(a.id);
  if (!stall.step(STEP, remote ? `${a.id}@${d.log.length}` : null)) { hud.setNudge(null); return; }
  hud.setNudge(nameOf(a!.id), () => {
    const act = standInAction(d, config.ai);
    if (act) d.act(act);
    hud.setNudge(null);
    hud.hideCard();
  });
}

/** What this match is, to read (the "i" beside the clock): pack, mode, theme, clock, players, speed, room. */
function matchInfo(): { label: string; value: string }[] {
  const t = i18n.t.bind(i18n);
  const d = director;
  // A guest plays the host's match: its Mode and Ruleset (no playlist: the host keeps that).
  const list = !onlineGuest && playlistRun ? pack.playlists.get(playlistRun.id) : undefined;
  const ruleset = rulesetOf(pack, setup.ruleset);
  const rows = [
    { label: t('lobby_pack'), value: read(pack.manifest.name) },
    ...(list && playlistRun ? [{ label: t('pick_playlist'), value: t('results_playlist', { n: playlistRun.at + 1, total: playlistRun.order.length, name: read(list.name) }) }] : []),
    { label: t('lobby_theme'), value: read(currentTheme().name) },
    { label: t('lobby_clock'), value: describeClock(matchClockSetting, t) },
  ];
  if (d) rows.push({ label: t('lobby_players'), value: t('info_players', { n: d.players.length, ai: d.players.filter(p => p.controller === 'ai').length }) });
  if (!playingOnline()) rows.push({ label: t('lobby_turbo'), value: setup.turbo === 'off' ? t('speed_normal') : t(`turbo_${setup.turbo}`).split(':')[0] });
  const code = onlineHost?.view().code ?? (onlineGuest ? formatRoomCode(joinCode) : null);
  if (code) rows.push({ label: t('info_room'), value: code });
  return rows;
}

/** How many in the online room have no seat: they watch the match (GDD 6 rule 4b). */
function spectators(): number {
  return onlineHost?.session.present().length ?? onlineGuest?.session.present.length ?? 0;
}

/** Something the room shows changed: the lobby, or the room over the match, again. */
function roomChanged(): void {
  if (scene === 'lobby') showLobby();
  else if (scene === 'play') showRoom();
}

/** Draws the host's room over the match when a seat in play waits for its guest (GDD 6, rule 8). */
function showRoom(): void {
  const h = onlineHost;
  if (!h) return;
  const all = roomSeats();
  if (scene === 'play' && !roomInMatch && all.some(s => s.playing && s.away)) roomInMatch = true;
  if (!(scene === 'play' && roomInMatch)) return;
  const standIns = h.session.standingIn;
  const view = all.flatMap((s, i) => s.playing || s.open ? [{ id: s.id, name: s.name, kind: s.kind, away: s.away, open: s.open, playing: s.playing, standIn: standIns.has(s.id), ...seatLook(i) }] : []);
  hud.showRoom(view, roomBarView(), chosenView(), setup.playlist !== null, {
    ...barHandlers(h),
    onSeat: (guest, seat) => { h.session.seat(guest, seat); },
    onStandIn: (seat, on) => { h.session.standIn(seat, on); showRoom(); },
    onKick: seat => { if (h.session.kick(seat)) h.flush(); showRoom(); },
    onBanSeat: seat => ban(h, h.session.seats().find(s => s.id === seat)?.guest ?? null),
    onBack: () => closeRoomInMatch(),
  });
  if (holding()) showPause();
}

/** Closes the room the host has open over the match, back to the table or to everyone's pause. */
function closeRoomInMatch(): void {
  roomInMatch = false;
  hud.hideScreen();
  if (holding()) showPause();
}

/** Leaves any online room: the guests or the host are told, the links closed. */
function leaveOnline(): void {
  onlineHost?.close();
  onlineGuest?.close();
  onlineHost = null;
  onlineGuest = null;
  localSeats = null;
  roomInMatch = false;
}

/** The room server (ADR-0013): see `relayBase`. */
// `py build.py dev` and `serve` build with VITE_ROOM_SERVER=local: their rooms stay on this
// machine's server, not on the deployed one in data/config.json (ADR-0013 decision 7).
const relay = { base: relayBase(params.get('relay'), import.meta.env.VITE_ROOM_SERVER === 'local' ? '' : config.network.relayUrl, location) };

/**
 * The public rooms (GDD 6 rule 3c): read when "Play online" opens (it also says whether the
 * server answers and how many play), shown by "Public rooms" while fresh, read again on "Refresh".
 */
const lobbies = new LobbyCache(config.network.lobbyCacheSeconds * 1000, Date.now, () => fetchLobbies(relay.base));
/** The ghost challenges of this page (GDD 33): on the same server as the rooms. */
const challenges = new Challenges(new GhostClient(relay.base, config.ghost.requestSeconds * 1000), ghostStore, {
  gameVersion: config.gameVersion, lifeMs: serverConfig.ghosts.days * 86_400_000, retryMs: config.ghost.retrySeconds * 1000,
  now: Date.now, later: (f, ms) => { setTimeout(f, ms); },
  onChange: () => {
    if (scene === 'results') showGhostEnd();
    else if (scene === 'ghost') showGhostScreen();
    else if (scene === 'ghosts') showMyGhosts();
  },
});
addEventListener('online', () => void challenges.flush());

/** True when the host ticked "Public": the room is in the list. A new room starts private. */
let roomPublic = false;

/** The line under "Play online" for a read. */
function netStatus(r: LobbiesRead): Parameters<typeof hud.setNetStatus>[0] {
  // The count is of the rooms the list shows at first: those of this page's packs (protocol 5).
  return 'error' in r ? { state: 'down', error: r.error } : { state: 'up', players: r.playing.players, rooms: r.playing.rooms, publicRooms: roomsFor(r.rooms, packHashes(), true).length };
}

/** "Only my packs" on the public rooms (protocol 5): ticked on every new page. */
let onlyMyPacks = true;

/** The hashes of the packs this page has. */
function packHashes(): Set<string> {
  return new Set([...packs.values()].map(p => p.hash));
}

/** "Public rooms": what was read on "Play online" if fresh, else a new read; `fresh` always reads. */
function toPublicRooms(fresh = false): void {
  scene = 'publicrooms';
  offTable();
  const on = {
    onJoin: (code: string) => toJoin(code),
    onRefresh: () => toPublicRooms(true),
    onBack: () => toOnline(),
    onMine: (on: boolean) => { onlyMyPacks = on; toPublicRooms(); },
  };
  const mine = onlyMyPacks;
  const ready = lobbies.last && !fresh ? null : 'reading';
  if (ready) hud.showPublicRooms({ state: 'reading', mine }, on);
  void (fresh ? lobbies.refresh() : lobbies.get()).then(r => {
    if (scene !== 'publicrooms') return;
    if ('error' in r) { hud.showPublicRooms({ state: 'error', error: r.error, mine }, on); return; }
    const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(r.at);
    const rooms = roomsFor(r.rooms, packHashes(), mine).map(x => ({
      code: x.code, host: x.host, title: listedTitle(x.ruleset, x.title, x.pack?.hash), players: x.players, free: x.free, inMatch: x.inMatch,
      pack: x.pack ? `${x.pack.name} ${x.pack.version}` : null,
    }));
    hud.showPublicRooms({ state: 'ok', readAt: time, rooms, mine }, on);
  });
}

/** A listed room's "Mode · Ruleset": in this page's language when its pack has that Ruleset. */
function listedTitle(ruleset: string, title: string, hash?: string): string {
  const p = hash ? packByHash(hash) : undefined;
  if (!p) return title;
  const r = p.rulesets.get(ruleset);
  const mode = r ? p.modes.get(r.mode) : undefined;
  return r && mode ? `${read(mode.name)} · ${read(r.name)}` : title;
}

/** The host's listing for the server, every frame: only a change is sent (GDD 6 rule 3c). */
function publishRoom(): void {
  const h = onlineHost;
  if (!h) return;
  if (!roomPublic) { h.list(null); return; }
  const v = chosenView(), d = h.session.match;
  h.list(listingOf({
    seats: h.session.seats(), host: ownName() || i18n.t('online_host_name'), ruleset: setup.ruleset,
    title: `${v.title} ${v.detail}`.trim(), inMatch: d !== null && d.phase !== 'over', pack: roomPackOf(pack),
  }));
}

/** Opens the join screen for room `code` (GDD 6, rule 3): the player picks a name, then goes in. */
function toJoin(code: string): void {
  scene = 'join';
  offTable();
  // The hello carries only a name the player set: "You" would name someone else on the host's screen,
  // so without one the seat keeps the lobby's name.
  const g = new OnlineGuest(config.gameVersion, guestReplay, () => ownName(), d => guestMatch(d), () => showJoinScreen(), settings.value.debug,
    room => comebackToken(browserStore(), room, n => crypto.getRandomValues(new Uint8Array(n))));
  onlineGuest = g;
  joinCode = code;
  showJoinScreen();
}
/** The room the join screen is for. */
let joinCode = '';

/** An invite link of the peer-to-peer kind (`#join=`), which no longer works: the page says so. */
function toOldInvite(): void {
  scene = 'join';
  offTable();
  hud.showJoin({ state: 'error', code: '', link: '', info: null, waitHost: false, name: '', error: 'join_old_invite', you: null, present: [], inMatch: false, log: null, seats: [] }, {
    onName: () => {}, onGo: () => {}, onSit: () => {}, onStand: () => {},
    onBack: () => { history.replaceState(null, '', location.href.split('#')[0]); toMenu(); },
  });
}

/** The record the guest last replayed: its Setup gives the table's theme. */
let guestRecord: MatchRecord | null = null;
/** Builds the guest's replica from the host's record, with the bundled pack it names. */
function guestReplay(record: MatchRecord): Director {
  const p = packByHash(record.pack.hash);
  if (!p) throw new Error(`no pack ${record.pack.id} ${record.pack.hash}`);
  guestRecord = record;
  return replay(p, record);
}

/** A replica from the host: on the table, this guest's seat the only one played here. */
function guestMatch(d: Director): void {
  const g = onlineGuest!, r = guestRecord!;
  const p = packByHash(r.pack.hash)!;
  if (p !== pack) { pack = p; hud.setPack(p); watchFigures(p); }
  const code = r.setup ? parseSetupCode(r.setup) : null;
  const chosen = code ? resolveSetup(p, code.choice) : null;
  // GDD 19 rule 8: the host's clock, followed from its time commands.
  const ck = parseClock(r.config.clock);
  matchClockSetting = ck;
  dayClock = ck ? new MatchClock(ck, config.timeOfDay) : null;
  if (code) { setup = { ...setup, ruleset: code.choice.ruleset }; tableTheme = code.choice.theme; }
  ({ palette, director: directorColor, groups } = themeLook(tableTheme));
  hud.setPalette(directorColor, palette, groups);
  hud.setTheme(currentTheme().ui);
  // The host's theme brings its soundtrack too (GDD 23 rule 3).
  themeMusic();
  seed = r.seed;
  // A guest who watches plays no seat here (GDD 6 rule 8).
  const mine = g.session.seat;
  localSeats = new Set(mine ? [mine] : []);
  watchRoom = true;
  seats = d.players.map(x => {
    const i = Number(x.id.slice(1)) || 0;
    return { id: x.id, name: x.name, ...seatLook(i), human: x.id === mine, late: lateIds(d).has(x.id) };
  });
  beginMatch(d, chosen?.pack ?? p, { localSeats, ai: false, act: a => g.act(a), cardSeconds: config.network.cardSecondsOnline, standIn: () => new Set(g.session.seats.filter(s => s.standIn).map(s => s.id)) });
  // Came in mid-match: straight to where the match is, without replaying it (GDD 6 rule 8).
  controller?.catchUp();
}

/**
 * Draws the guest's screen: its reply code, then the room, where it takes a seat (GDD 6 rule 4b).
 * It comes back over the table when the link to the host is gone, when the host goes back to the
 * lobby, and, for a guest who watches, when a seat in play waits for a player (rule 8).
 */
function showJoinScreen(): void {
  const g = onlineGuest;
  if (!g) return;
  // Protocol 5: the room's pack, found here by its hash, is the one the guest's screen shows.
  const told = g.session.pack;
  if (told) {
    const here = packByHash(told.hash);
    if (!here) { leaveForPack(g, told); return; }
    if (here !== pack) { pack = here; hud.setPack(here); watchFigures(here); }
  }
  const error = guestError(g.session.state, g.session.reason, g.lost, g.relayError);
  const st = g.session.state;
  const offer = st === 'playing' && g.session.seat === null && watchRoom && g.session.seats.some(s => s.open);
  if ((scene === 'play' || scene === 'results') && (error || st === 'room')) { scene = 'join'; offTable(); }
  const over = scene === 'play' && (offer || guestRoomOpen);
  if (scene !== 'join' && !over) {
    if (scene === 'play' && !offer && hud.joinShown) { hud.hideScreen(); if (holding()) showPause(); }
    return;
  }
  const state = error ? 'error' : !g.started ? 'ask' : st === 'room' || st === 'playing' ? 'room' : 'connecting';
  const you = g.session.you;
  const mine = state === 'room' && you !== null ? g.session.seats.findIndex(s => s.guest === you) : -1;
  hud.showJoin({
    state, code: formatRoomCode(joinCode), link: roomLink(location.href, joinCode), info: guestSetupInfo(),
    // Back in the room while the host is still on the last match's results: wait for it (BUG-009).
    waitHost: scene === 'join' && st === 'playing' && g.session.hostInMatch,
    name: ownName(), error, you: g.session.you, present: g.session.present, inMatch: over, log: g.log,
    seats: g.session.seats.map((s, i) => ({ ...s, ...seatLook(seatNumber(s.id, i)) })),
    // The guest chooses its own seat's look (protocol 5); the host chooses the others.
    lookPicker: mine >= 0 ? lookPickerOf(g.session.seats.map((s, i) => (s.kind === 'empty' ? null : lookNow(seatNumber(s.id, i)))), i => i === mine) : null,
  }, {
    onLook: change => g.session.look(change),
    onLookPreview: (canvas, angle) => showLookPreview(canvas, seatNumber(g.session.seats[mine]?.id ?? '', mine), angle),
    onName: name => settings.set({ name: name.trim().slice(0, 16) }),
    onGo: () => g.join(joinCode, relay),
    onSit: seat => g.sit(seat),
    onStand: () => g.stand(),
    onBack: () => {
      if (over) { closeJoinInMatch(); return; }
      history.replaceState(null, '', location.href.split('#')[0]);
      toMenu();
    },
  });
  if (holding()) showPause();
}

/** Closes the room a guest has open over the match: from the pause menu it only closes; offered for a seat, it is not offered again. */
function closeJoinInMatch(): void {
  if (guestRoomOpen) guestRoomOpen = false; else watchRoom = false;
  hud.hideScreen();
  if (holding()) showPause();
}

/** The number of a room seat (`p2` → 2), or `fallback`. */
function seatNumber(id: string, fallback: number): number {
  return Number(id.slice(1)) || fallback;
}

/** The pack of this page with the files `hash` names (protocol 5), or undefined. */
function packByHash(hash: string): Pack | undefined {
  for (const p of packs.values()) if (p.hash === hash) return p;
  return undefined;
}

/** The pack of this page that is the joined room's, or undefined. */
function roomPackHere(): Pack | undefined {
  const told = onlineGuest?.session.pack;
  return told ? packByHash(told.hash) : undefined;
}

/** A room whose pack this page lacks: the guest goes back in once that pack is loaded (GDD 6 rule 3d). */
let rejoin: { readonly code: string; readonly pack: RoomPack } | null = null;

/** Leaves a room whose pack this page does not have, and says which pack it is. */
function leaveForPack(g: OnlineGuest, told: RoomPack): void {
  if (onlineGuest === g) onlineGuest = null;
  g.close();
  rejoin = { code: joinCode, pack: told };
  showMissingPack();
}

/** "This room plays «Name» 1.0.0", with "Load a pack" and "Back" (GDD 6 rule 3d). */
function showMissingPack(): void {
  const r = rejoin;
  if (!r) return;
  scene = 'join';
  offTable();
  const same = packs.get(r.pack.id);
  hud.showJoin({
    state: 'error', code: formatRoomCode(r.code), link: roomLink(location.href, r.code), info: null, waitHost: false, name: ownName(),
    error: null, you: null, present: [], inMatch: false, log: null, seats: [],
    missingPack: { name: r.pack.name, version: r.pack.version, differs: same?.manifest.version === r.pack.version },
  }, {
    onName: () => {}, onGo: () => {}, onSit: () => {}, onStand: () => {},
    onLoadPack: () => { scene = 'loadpack'; offTable(); hud.showLoadPack(); },
    onBack: () => { history.replaceState(null, '', location.href.split('#')[0]); toMenu(); },
  });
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

/** A seat as the table draws it: colours, archetype, pack figure and lift (GDD 31 rule 6b). */
function seatView(s: SeatInfo): SeatView {
  return { id: s.id, styleIndex: s.styleIndex, color: s.color, dark: s.dark, ...(s.figure ? { figure: s.figure } : {}), ...(s.lift !== undefined ? { lift: s.lift } : {}) };
}

/**
 * The sky tints the browser toolbar where supported, and the page that extends under the
 * system gesture bar in edge-to-edge mode. Both follow the theme's day and night.
 */
let browserBar = '';
function paintBrowserBar(hex: string): void {
  if (hex === browserBar) return;
  browserBar = hex;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
  meta.content = hex;
  document.documentElement.style.backgroundColor = hex;
  document.body.style.backgroundColor = hex;
}

/** Builds the 3D table of `table`, the pack played (its Mode's board: the quiz's wraps, GDD 34); on a browser that cannot create a WebGL context, shows the error screen and returns null. */
function makeBoard(table: Pack = pack): BoardScene | null {
  try {
    resetMiniatureQuality();
    const b = new BoardScene(canvas, config, table, seats.map(seatView), {
      cheap, localMiniatures, performance: settings.value.performance, theme: currentTheme(), themeId: tableTheme,
      figures: figureModels, onSky: paintBrowserBar, onStep: () => sounds.play('step'),
    });
    b.setDetailedMiniatures(detailedMiniatures());
    b.setNight(uiDark(), true);
    b.setStill(still());
    // A table rebuilt mid-match (a new theme) shows the tiles' states again (GDD 35 rule 27b).
    if (director) for (const [i, state] of director.unhealthyTiles) b.setTileState(i, state);
    if (race) b.setGhosts(raceGhosts.map(r => ({ name: r.name, ...ghostPawn(r.figure, table.figures.map(f => f.id), ARCHETYPE_COUNT) })));
    return b;
  } catch (err) {
    console.warn(err);
    showFatal(i18n.t('webgl_error_title'), [i18n.t('webgl_error_text')]);
    return null;
  }
}

/** Leaves any match for a screen over the table. */
function offTable(): void {
  hud.showTable(false);
  hud.setNudge(null);
  if (recolourDue && scene !== 'play') recolour();
  hud.hideCard();
  // Off the table the interface's switch is the hour again (GDD 19 rule 10).
  if (dayClock) { dayClock = null; hud.setClock(null); board?.setNight(uiDark(), lightAtOnce()); }
}

/** The main menu: the first screen, and where the pause menu's "Torna al menu principale" leads (GDD 22). */
function toMenu(): void {
  leaveOnline();
  rejoin = null;
  ghostWaiting = null;
  race = null;
  challenges.closeOpen();
  challenges.result = null;
  dropHash();
  wins.clear();
  const leftMatch = scene === 'play' || scene === 'results';
  scene = 'menu';
  offTable();
  // The lid's photograph wants the pawns at the start, not where the last match left them (GDD 22 rule 5).
  const redrawn = leftMatch && dressTable(true);
  if (redrawn || tablePlayed) applyTheme(true);
  hud.showMainMenu(menuView());
}

/** The lobby of a new local match, with the setup kept from the last one (GDD 31, rule 11). */
// ---- The first step of a new match (GDD 31 rule 1b) -----------------------------------------
/** True when the lobby is an online room's (GDD 6 rule 3b): its seats may be online. */
let lobbyOnline = false;
/** The picker's choice: a Mode with or without its Ruleset, or a playlist. */
let pick: { mode: string | null; ruleset: string | null; playlist: string | null } = { mode: null, ruleset: null, playlist: null };

/** The first step: Mode and Ruleset, or a playlist, starting from the lobby's last choice. */
function toPicker(online: boolean): void {
  if (!online) leaveOnline();
  lobbyOnline = online;
  playlistRun = null;
  playlistNext = null;
  pick = setup.playlist ? { mode: null, ruleset: null, playlist: setup.playlist }
    : { mode: rulesetOf(pack, setup.ruleset).mode, ruleset: settledRuleset(pack, setup.ruleset, online), playlist: null };
  scene = 'pick';
  offTable();
  showPicker();
}

/** Draws the picker with the pack's Modes, their Rulesets in lobby order, and the playlists. */
function showPicker(): void {
  const item = (x: { id: string; name: Text; description?: Text }) => ({ id: x.id, name: read(x.name), description: x.description ? read(x.description) : '' });
  const modes = [...pack.modes.values()].map(m => ({ ...item(m), kind: m.kind ?? 'pvp' as const, rulesets: rulesetIds(pack, m.id, lobbyOnline).map(id => ({ ...item(pack.rulesets.get(id)!), challenge: isChallenge(pack, id) })) })).filter(m => m.rulesets.length > 0);
  const playlists = [...pack.playlists.values()].map(p => ({ ...item(p), ...playlistPlan(p), tables: playlistTables(p) }));
  // The choice's own table first: it is the big picture.
  wantTables([...(pick.ruleset ? [pick.ruleset] : playlists.find(p => p.id === pick.playlist)?.tables ?? []), ...modes.map(m => m.rulesets[0].id)]);
  hud.showPicker({
    modes, playlists, ...pick, online: lobbyOnline, photo: tablePhoto,
  }, {
    // A Mode comes with its first Ruleset: one is always chosen.
    onMode: id => { pick = { mode: id, ruleset: pick.mode === id ? pick.ruleset : rulesetIds(pack, id, lobbyOnline)[0], playlist: null }; showPicker(); },
    onRuleset: id => { pick = { mode: rulesetOf(pack, id).mode, ruleset: id, playlist: null }; showPicker(); },
    onPlaylist: id => { pick = { mode: null, ruleset: null, playlist: id }; showPicker(); },
    onNext: () => pickNext(),
    // Back from the picker of an open room is back to its lobby; before the room, to "Play online".
    onBack: () => { if (onlineHost) backToLobby(); else if (lobbyOnline) toOnline(); else toMenu(); },
  });
}

/** The lobby's Back (GDD 31 rule 1b): the first step; from an online room, out of it to "Play online" (GDD 6). */
function lobbyBack(): void {
  if (onlineHost) toOnline();
  else toPicker(lobbyOnline);
}

/** Back to the lobby as it was, with no change. */
function backToLobby(): void {
  scene = 'lobby';
  offTable();
  showLobby();
}

/** "Next": the choice goes into the setup (a Mode alone brings its first Ruleset), then the lobby. */
function pickNext(): void {
  if (pick.playlist) {
    const first = pack.playlists.get(pick.playlist)!.entries[0];
    changeSetup({ ...setup, playlist: pick.playlist, ruleset: first.ruleset });
  } else if (pick.mode) {
    const ruleset = pick.ruleset ?? rulesetIds(pack, pick.mode, lobbyOnline)[0];
    changeSetup({ ...setup, playlist: null, ruleset });
  } else return;
  // The table may still wear a playlist's theme, or a host's: the lobby's own comes back.
  if (dressTable(false)) applyTheme(true);
  scene = 'lobby';
  // A local lobby has no online seats: they become empty (GDD 31 rule 1b). An online one is the room.
  if (!lobbyOnline && isOnline(setup)) changeSetup(localSeats_(setup));
  if (lobbyOnline) openRoom();
  // "Loading…" on the picker's button gets painted before the lobby is drawn (two frames: the
  // first runs before that paint), so a slow phone shows it at once instead of hanging.
  requestAnimationFrame(() => requestAnimationFrame(() => { if (scene === 'lobby') showLobby(); }));
}

/** "Play online": create a room and be its director, or join one with its code (GDD 6 rule 3b). */
function toOnline(): void {
  leaveOnline();
  // Out of a room its wins are gone (GDD 31 rule 13).
  wins.clear();
  scene = 'online';
  offTable();
  hud.showOnlineEntry(ownName(), {
    onName: name => keepName(name),
    onCreate: name => {
      if (!keepName(name)) return false;
      // The host's own seat takes the name, so the room shows it, not a stand-in (GDD 6 rule 3b).
      changeSetup(renameSeat(setup, limits, 0, ownName()));
      toPicker(true);
      return true;
    },
    onJoin: (text, name) => {
      const code = roomCodeFrom(text);
      if (code) { keepName(name); toJoin(code); }
      return code !== null;
    },
    onLobbies: () => toPublicRooms(),
    onBack: () => toMenu(),
  });
  // Read at once: the status line says whether the server answers, the list is ready for "Public rooms".
  void lobbies.prefetch().then(r => { if (scene === 'online') hud.setNetStatus(netStatus(r)); });
}

/**
 * The name this player goes by online: the one they typed and kept, or '' when they never
 * typed one (the local stand-in, "You", is not a name to show others).
 */
function ownName(): string {
  const n = settings.value.name.trim();
  return standInNames.includes(n) ? '' : n;
}

/** Keeps a typed name for next time (GDD 6 rule 3b); false when it is empty. */
function keepName(name: string): boolean {
  const n = name.trim().slice(0, 16);
  if (n) settings.set({ name: n });
  return n !== '';
}

function toLobby(): void {
  race = null;
  challenges.result = null;
  dropHash();
  // A guest's lobby is the room on its own screen; the host's room stays open, its guests in it (GDD 6 rule 4b).
  if (onlineGuest) { scene = 'join'; offTable(); showJoinScreen(); return; }
  if (onlineHost) {
    if (onlineHost.session.match) onlineHost.note('match_end');
    onlineHost.session.endMatch();
    playlistRun = null;
    playlistNext = null;
    roomInMatch = false;
    redress();
    backToLobby();
    return;
  }
  leaveOnline();
  lobbyOnline = false;
  playlistRun = null;
  playlistNext = null;
  redress();
  scene = 'lobby';
  offTable();
  showLobby();
}

/** After a match the table goes back to the lobby's theme; on "Random" it draws the next match's (GDD 31 rule 8). */
function redress(): void {
  if (dressTable(true)) applyTheme(true);
}

/** "Crediti & Readme". */
function toCredits(): void {
  scene = 'credits';
  offTable();
  const mf = pack.manifest;
  hud.showCredits({ name: read(mf.name), version: mf.version, authors: mf.authors ?? [], license: mf.license, description: mf.description ? read(mf.description) : '' }, musicCredits());
}

/**
 * True when a visible button has the keyboard focus: its own Enter clicks it, so the screen's
 * Enter waits. A button that was just hidden (the pause menu's quit) keeps the focus until the
 * browser next renders; it is not on screen, so it does not count.
 */
const buttonFocused = (): boolean => {
  const el = document.activeElement;
  return (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement) && el.getClientRects().length > 0;
};
/** The screen's main action: the pad's Start, or Enter when no button has it for itself. */
const goOn = (): boolean => pressed('PadStart') || (pressed('Enter') && !buttonFocused());

// ---- The time of day (GDD 19) ---------------------------------------------------------------
// dayClock and shownPeriod are declared with the match state above: applyUiTheme() reads them at boot.

/**
 * One step of the match's clock: the one who holds it (here, or the host) turns a new hour
 * into a `time` command (GDD 19 rule 7, ADR-0008 decision 6); every page draws its light.
 */
function tickDayClock(d: Director): void {
  if (!dayClock || d.phase === 'over') return;
  const tick = dayClock.advance(STEP);
  if (tick && !onlineGuest) d.act({ type: 'command', by: 'clock', command: { kind: 'time', minute: tick.minute, period: tick.period } });
  showDayClock(false);
}

/** The clock's light on the table and its hour on the chip; `instant` skips the fade. */
function showDayClock(instant: boolean): void {
  if (!dayClock) { hud.setClock(null); applyUiTheme(); return; }
  const night = dayClock.night;
  board?.setNight(night, instant || still());
  hud.setClock(formatMinute(dayClock.minute), night >= 0.5);
}

/** The loop of the statue's actor whose card was shown and whose prey has not moved yet (GDD 35 rule 27h). */
let statueLoop: GameEvent['loopId'] | null = null;

/** Puts one event on screen, when the controller says its turn has come. */
function show(e: GameEvent): void {
  const d = director!, b = board!;
  // A guest coming in mid-match: the match so far is drawn as it stands, not shown (GDD 6 rule 8).
  if (controller?.catching) { catchUpShow(e); return; }
  // The toasts read short on a phone, where there is no room to enjoy the pack's prose, or
  // when the player chose the short lines (playtest of 2026-12-15).
  const said = (): string | null => describe(e, nameOf, played ?? pack, i18n, read, hud.logShort || !logFits());
  const line = said();
  // Turbo 2 (GDD 30 rule 5b): the turns no human here plays show their moves and tags only. In turbo
  // only the cards an AI draws stay off the screen, and a message says what they were (rule 5).
  const quiet = controller?.quiet(e) ?? false, noCard = controller?.skipsCard(e) ?? false;
  // A card stays up for its countdown only: when anything else comes on screen (its
  // effects, the next roll) it has closed, so nothing moves under an open card (2026-12-06).
  // The clock's hour is no part of the turn: the card stays (rule 6b, playtest of 2026-12-25).
  if (closesCard(e.type) || noCard) hud.hideCard();
  if (e.type === 'eventShown') b.endLook(); // a card to read: nothing moves behind it
  lookClose(e, d, b);
  switch (e.type) {
    case 'loopStarted':
      written = [];
      hud.hideCard();
      hud.cards.hide();
      hud.cards.clear();
      hud.showDie(null);
      if (e.subject) b.setFocus(e.subject);
      break;
    case 'rolled':
      if (race) break; // the pawn takes its step by itself, with no die (GDD 33 rule 4)
      dieTimer = config.timing.rollSeconds;
      dieFace = e.dice[0];
      dieEdge = seats.find(s => s.id === e.playerId)?.color ?? null;
      hud.showDie(dieFace, !still(), dieEdge, detailedMiniatures() ? (still() ? 1 : 0) : undefined);
      sounds.play('roll');
      break;
    case 'moved':
      // The pawn hops as fast as the screen goes on, so it lands before the next event.
      b.movePawn(e.playerId, e.path, config.timing.hopSeconds / (controller?.pace ?? 1), e.cause);
      b.movePill(e.from, e.to);
      // GDD 35 rule 27h: the statue leaps at whom its actor drags back, now that the card has closed.
      if (e.loopId === statueLoop) { b.statueLeap(e.playerId); statueLoop = null; }
      break;
    case 'landed':
      if (e.tileType) { b.pulseTile(e.index); sounds.play('land'); }
      break;
    case 'eventShown': {
      const ev = d.eventOf(e.loopId);
      if (!ev || noCard) break;
      raceAt.n++;
      const forHuman = d.current?.id === e.loopId && d.pendingEvent === ev && localHuman(d.actor?.id);
      if (ev.cards) {
        // GDD 36 rules 9–10: the fan for the player here, a card face down for anybody else.
        const s = seats.find(x => x.id === e.targets[0]);
        if (forHuman) openHand(d); else if (s) { hud.hideCard(); write(() => hud.cards.tableShown, () => hud.cards.play(s, null)); }
        sounds.play('card');
        break;
      }
      const all = ev.target === 'all';
      const subject = all ? null : e.targets[0] ?? null;
      // A question wears its category's colour (GDD 34 rule 7).
      const qColor = questionColor(d, e.loopId);
      // A card for nobody in particular comes from an actor: its name and its group's colour (GDD 35 rule 7).
      const actor = subject ? null : actorOfEvent(played ?? pack, ev.id);
      // GDD 35 rule 27h: the statue of the actor that acts leaps at its prey when the prey moves; with no prey, at once.
      statueLoop = null;
      if (actor && (played ?? pack).rules.actors?.find(a => a.id === actor.id)?.statue) {
        if (cardEntries(d.log, d.log.indexOf(e)).some(x => x.type === 'moved')) statueLoop = e.loopId;
        else b.statueLeap(null);
      }
      const color = qColor ?? (subject ? seats.find(s => s.id === subject)?.color ?? directorColor
        : actor ? actor.color ?? hud.groupColor(actor.group) : directorColor);
      const choosing = controller?.aiChoice(e) ?? false;
      // Online, a card another device's player must answer waits for them: nothing to press here (GDD 6 rule 8c).
      const waiting = !forHuman && playingOnline() && subject !== null && controller?.humanAnswer(e) === true;
      // Online a card to OK closes by itself for everyone at once: a bar, no button (2026-12-14).
      const timed = controller?.timedCard(e) ?? false, targets = forHuman && !timed ? cardTargets(d) : [];
      const warnings = subject && ev.options && !qColor ? d.optionThresholds(ev, subject) : [];
      write(() => hud.cardShown, () => {
        const who = !subject ? (actor ? actorName(played ?? pack, actor.id, read, k => i18n.t(k)) : i18n.t('director')) : choosing ? i18n.t('ai_choosing', { name: nameOf(subject) }) : nameOf(subject);
        const mode: CardMode = timed ? { kind: 'read', who, timed: true }
          : forHuman ? { kind: 'answer', targets } : waiting ? { kind: 'wait', who: nameOf(subject) } : { kind: 'read', who };
        hud.showCard(ev, mode, color, warnings, subject, qColor !== null, heldNote(d, e.loopId), outcomeOf(e));
      });
      sounds.play(d.questionOf(e.loopId) ? 'ask' : 'card');
      break;
    }
    case 'answered': {
      // GDD 34 rule 16: the right answer green, a wrong pick red, for answer_reveal_seconds.
      const q = d.questionOf(e.loopId);
      if (!q || noCard) break;
      if (e.correct) raceAt.right++;
      write(() => hud.cardShown, () => hud.revealAnswer(q.right, e.index, said() ?? ''));
      sounds.play(e.correct ? 'right' : 'wrong');
      break;
    }
    case 'joined': {
      // GDD 1 rule 18: a late player's pawn on the start tile, its row with the "Late join" label.
      lateSeats(d);
      const s = seats.find(x => x.id === e.playerId)!;
      b.joinPawn(seatView(s));
      sounds.play('join');
      break;
    }
    case 'chose': {
      if (noCard) break;
      const ev = d.eventOf(e.loopId);
      const label = ev?.options?.[e.option]?.label;
      if (ev?.cards) {
        const s = seats.find(x => x.id === e.playerId);
        hud.cards.hide();
        handSent = 0;
        if (s && label) write(() => hud.cards.tableShown, () => hud.cards.play(s, { name: read(label), art: ev.options![e.option].art ?? null }));
        sounds.play('play');
        break;
      }
      write(() => hud.cardShown, () => {
        const chose = i18n.t('event_chose', { name: nameOf(e.playerId), label: label ? read(label) : '' });
        hud.markChoice(e.option, e.target !== undefined ? i18n.t('event_chose_for', { said: chose, target: nameOf(e.target) }) : chose);
      });
      break;
    }
    case 'strike': {
      // GDD 36 rule 10: the numbers beside the die, the blow on the enemy.
      const times = e.fury ? (played ?? pack).rules.cards?.fury?.times ?? 1 : 1;
      write(() => hud.cards.tableShown, () => hud.cards.strike(e.damage, e.steps, times));
      hud.cards.hit();
      b.statueHit(e.damage, e.fury);
      if (e.damage >= enemyLife) b.statueFall(); // the blow that takes the last of its life
      sounds.play(e.fury ? 'fury' : 'hit');
      break;
    }
    case 'teamResult':
      if (e.won && (played ?? pack).rules.win.type === 'defeat') b.statueFall();
      break;
    case 'attribute': {
      if (e.cause === 'fury' || race) break; // spent on the blow the screen just showed, or hidden in an async ghost challenge
      const activePack = played ?? pack;
      const def = activePack.attributes.get(e.attribute);
      let showedCollectible = false;
      if (activePack.manifest.collectible_model && e.value > 0 && e.value - e.applied <= 0) {
        const category = activePack.categories.find(c => c.attribute === e.attribute);
        if (category) showedCollectible = b.awardCollectible(e.entity, category.color);
      }
      // The long form, with the label, for a human's own pawn on a large screen (GDD 4, UI rules 2–4).
      const own = localHuman(e.entity);
      if (def && def.visible !== false && e.entity !== 'director' && !e.entity.startsWith('actor:')) {
        if (!showedCollectible) b.attributePill(e.entity, e.applied, def.icon ?? 'coin', read(def.label), own && !compactScreen());
        // Turbo 2 rushes the others' turns: only what happens to a player here sounds.
        if (e.applied !== 0 && (own || !quiet)) sounds.play(e.applied < 0 ? 'lose' : def.icon === 'flame' ? 'rage' : 'gain');
      }
      break;
    }
    case 'actorHeld':
      // GDD 35 rule 6b: its statue reels, caught.
      if ((played ?? pack).rules.actors?.find(a => a.id === e.actor)?.statue) b.statueCaught();
      break;
    case 'kicked':
      b.removePawn(e.playerId);
      break;
    case 'finished':
      sounds.play('arrive');
      break;
    case 'tileState':
      // GDD 35 rules 27b-27e: the tile's global look, at once, also when the log replays quietly.
      b.setTileState(e.tile, e.state === 'ok' ? null : e.state);
      break;
    case 'timeOfDay':
      // A guest's clock goes on from the host's hour (GDD 19 rule 8); the new period is told (rule 9).
      if (onlineGuest) dayClock?.sync(e.minute);
      if (e.period !== shownPeriod && !quiet) {
        tell(e);
        if (!hud.logActive) hud.toast(i18n.t(`time_${e.period}`));
      }
      shownPeriod = e.period;
      break;
  }
  shownRows.show(e);
  followEnemy(e);
  showCardMatch(d);
  // Alone against the ghosts there is no die to read, no token/attribute chase, nor a place on a table of one (GDD 33 rules 4 and 10).
  if (!race || !(e.type === 'rolled' || e.type === 'attribute' || e.type === 'finished' || e.type === 'matchOver')) say(e, line, quiet);
  hud.updatePlayers(shownRows.rows, d.current && controller ? currentViewPlayer() : null);
  showTeamMeter(d);
  updateTimeline();
}

/**
 * An event's line: into the log on a wide screen with the log on, the players' names apart
 * and an attribute's change under its cause (GDD 21 rule 7b); otherwise a toast (rule 7).
 */
function say(e: GameEvent, line: string | null, quiet: boolean): void {
  // The log keeps every line, also while it is off or on a phone: the results show it (rule 7c).
  if (e.type !== 'timeOfDay') tell(e); // the hour is told by whoever sees it change
  if (hud.logActive) return;
  // Turbo 2 says only what happens to a player here in another's turn (GDD 30 rule 5b).
  if (quiet && !happensHere(e)) return;
  const text = skippedCardLine(e) ?? line;
  if (!text) return;
  // The full line of a tile already ends with what it does; the short one gets it underneath.
  const effect = hud.logShort || !logFits() ? effectText(e, played ?? pack, read) : null;
  if (e.type === 'rolled') hud.toast(text, config.timing.rollSeconds + config.screenTiming.rollToastExtraSeconds);
  // The message stays as long as the match waits on it: a long tile is never a still, empty screen.
  else hud.toast(text, Math.max(config.screenTiming.toastSeconds, controller ? controller.duration(e) / controller.pace : 0), effect);
}

/** True when `e` moves, changes or stops a player of this device. */
function happensHere(e: GameEvent): boolean {
  const id = 'playerId' in e ? e.playerId : e.type === 'attribute' ? e.entity : null;
  return typeof id === 'string' && localHuman(id);
}

/** In turbo, the message in the place of an AI's card (GDD 30 rule 5): what it drew, or what it chose; null for any other event. */
function skippedCardLine(e: GameEvent): string | null {
  if (!controller?.skipsCard(e) || controller.quiet(e)) return null;
  const ev = director!.eventOf(e.loopId);
  if (!ev || (e.type === 'eventShown' && ev.options)) return null;
  const short = hud.logShort || !logFits() ? '_short' : '';
  if (e.type === 'eventShown') return i18n.t(`event_drew${short}`, { name: nameOf(e.targets[0]), title: read(ev.title) });
  if (e.type !== 'chose') return null;
  const label = ev.options?.[e.option]?.label;
  const said = i18n.t(`event_drew_chose${short}`, { name: nameOf(e.playerId), title: read(ev.title), label: label ? read(label) : '' });
  return e.target !== undefined ? i18n.t('event_chose_for', { said, target: nameOf(e.target) }) : said;
}

/**
 * An event's line for the log, in the language on the screen and in both forms, full and short: the
 * log's button switches between them. Null for an event the log says nothing of.
 */
function logLineOf(e: GameEvent): ToldLine | null {
  if (e.type === 'timeOfDay') {
    const segments: Segment[] = [{ kind: 'text', text: i18n.t(`time_${e.period}`) }];
    return { segments, short: segments, sub: false };
  }
  const p = played ?? pack;
  const group = (g: string): string => hud.groupLabel(g);
  const marked = describe(e, markedName, p, i18n, read) ?? cardLine(e, markedName, p, i18n, read, group);
  if (!marked) return null;
  const short = describe(e, markedName, p, i18n, read, true) ?? cardLine(e, markedName, p, i18n, read, group, true) ?? marked;
  return { segments: logSegments(e, marked, nameOf), short: logSegments(e, short, nameOf), sub: e.type === 'attribute' };
}

/** An event into the log, after a roll still held: the log keeps the order things happened in. */
function tell(e: GameEvent): void {
  const line = logLineOf(e);
  if (!line) return;
  flushRoll();
  // "X rolls Y" once the die has stopped on Y, not while it tumbles.
  if (e.type === 'rolled' && !still()) pendingRoll = e; else addLine(e, line);
}

/** The held roll's line, into the log now. */
function flushRoll(): void {
  if (!pendingRoll) return;
  const held = pendingRoll;
  pendingRoll = null;
  addLine(held, logLineOf(held)!);
}

/** An event's line into the log, and the event among those told. */
function addLine(e: GameEvent, line: ToldLine): void {
  told.push(e);
  if (told.length > config.hud.logKeptLines) told.shift();
  hud.logLine(line.segments, line.sub, line.short);
}

/**
 * The match on the screen in the language just chosen (GDD 5, rule 1): the card, the hand and the
 * chips that are up now, and the event log from its first line. Nothing outside a match.
 */
function retellMatch(): void {
  const d = director;
  if (!d || scene !== 'play') return;
  outcomeCache = null;
  // Who is up is asked before anything is drawn again: drawing a card brings it back.
  for (const w of written.filter(x => x.up())) w.draw();
  hud.retellLog(told.map(e => logLineOf(e)!));
  hud.updatePlayers(shownRows.rows, d.current && controller ? currentViewPlayer() : null);
  showTeamMeter(d);
  showCardMatch(d);
  showRace();
  showDayClock(true);
  updateTimeline();
  if (hud.fpsShown) hud.showFps(fpsMeter.reading);
}

/** `show` for an event of the match before this guest came in: its result only, no card, toast or sound. */
function catchUpShow(e: GameEvent): void {
  const d = director!, b = board!;
  if (e.type === 'loopStarted' && e.subject) b.setFocus(e.subject);
  if (e.type === 'moved') b.placePawn(e.playerId, e.to);
  if (e.type === 'joined') {
    lateSeats(d);
    const s = seats.find(x => x.id === e.playerId)!;
    b.joinPawn(seatView(s));
  }
  if (e.type === 'timeOfDay') { if (onlineGuest) dayClock?.sync(e.minute); shownPeriod = e.period; }
  if (e.type === 'kicked') b.removePawn(e.playerId);
  shownRows.show(e);
  followEnemy(e);
  showCardMatch(d);
  hud.updatePlayers(shownRows.rows, null);
}

/** The timeline as the screen shows it: up to the loop on screen, nothing ahead revealed. */
function updateTimeline(): void {
  const d = director!;
  lateSeats(d);
  hud.updateTimeline(d.timeline(3, 8, controller?.viewLoopId), d.round);
}

/** The player whose turn the screen is showing, or null on an event. */
function currentViewPlayer(): string | null {
  const view = controller?.viewLoopId;
  if (view === undefined) return null;
  const id = director!.turnLoop(view); // a hand of cards is its player's turn (GDD 36 rule 10)
  const started = director!.log.find(x => x.type === 'loopStarted' && x.loopId === id);
  return started && started.type === 'loopStarted' && started.kind === 'turn' ? started.subject : null;
}

/** True while a card to read holds the screen: its showing, or an AI's pick on it. */
function readingHold(hold: Hold | null): boolean {
  return hold?.event.type === 'eventShown' || hold?.event.type === 'chose';
}

// ---- One step of the game -----------------------------------------------------------------
const pauseKey = (): boolean => pressed('KeyP') || pressed('PadStart');
/** The keys of a match: turbo, skip a card, roll, OK and the answers. */
function playInput(c: MatchController, d: Director): void {
  if (!hit.size || overlayOf(hud.element)) return;
  if (pressed('KeyT')) toggleTurbo();
  // A control the player went to with the keys is pressed, and nothing else (GDD 24 rule 7b); the fan and the answers are below.
  const at = document.activeElement;
  if ((pressed('Space') || pressed('Enter')) && focusSeen && usable(at) && hud.element.contains(at) && !at.closest('.hand')) { useControl(at); return; }
  if ((pressed('Space') || pressed('Enter')) && hud.skippableCard && readingHold(c.hold)) c.skip();
  if (pressed('Space') || pressed('Enter')) {
    if (hud.cards.open) hud.cards.confirm();
    else if (d.phase === 'await_roll') humanAct('roll');
    else if (d.phase === 'await_ack' && humanAct('ack')) hud.hideCard();
    else if (d.phase === 'await_choice' && c.humanTurn) { byKey = true; hud.confirmAnswer(); }
  }
  // Up to four answers to a question (GDD 34 rule 13); an event has two to four options (GDD 9 rule 11).
  // An option that chooses a player opens the players, up to the most a match seats (GDD 35 rule 13).
  for (let k = 0; k < 9; k++) {
    if (!pressed(`Digit${k + 1}`) && !pressed(`Numpad${k + 1}`)) continue;
    if (hud.cards.open) hud.cards.tap(k);
    else if (!hud.pickKey(k) && k < 4) chooseOption(k);
  }
}

function step(): void {
  manualMs += STEP * 1000;
  pads.step(STEP);
  if (hud.optionsFrom) hud.setPadSeen(pads.seen());
  publishRoom();
  if (pressed('KeyM')) {
    muted = !muted; settings.set({ muted }); applyVolumes();
    hud.setMenuNotes(menuNotesNow());
    if (hud.optionsFrom) openOptions();
  }
  if (tickCountdown()) {
    // The start countdown holds the screen: nothing under it moves (GDD 22 rule 5g).
  } else if (scene === 'menu') {
    if (goOn()) toPicker(false);
  } else if (scene === 'pick') {
    if (pressed('Escape')) { if (onlineHost) backToLobby(); else if (lobbyOnline) toOnline(); else toMenu(); }
    else if (goOn()) pickNext();
  } else if (scene === 'online') {
    if (pressed('Escape')) toMenu();
  } else if (scene === 'publicrooms') {
    if (pressed('Escape')) toOnline();
  } else if (scene === 'ghost') {
    if (pressed('Escape')) leaveGhost();
  } else if (scene === 'ghosts') {
    if (pressed('Escape')) toMenu();
  } else if (scene === 'credits' || scene === 'loadpack') {
    if (pressed('Escape') || goOn()) toMenu();
  } else if (scene === 'options') {
    if (pressed('Escape')) toMenu();
  } else if (scene === 'lobby') {
    if (pressed('Escape') && hud.matchInfoShown) hud.closeMatchInfo(); // the "How to play" first (GDD 31 rule 1c)
    else if (pressed('Escape') && hud.lookOpen) hud.closeLook(); // GDD 31 rule 6b: Esc closes the look panel first
    else if (pressed('Escape')) lobbyBack();
    else if (goOn() && !hud.matchInfoShown && !hud.lookOpen) requestStart();
  } else if (scene === 'room' || scene === 'join') {
    if (pressed('Escape')) toMenu();
  } else if (scene === 'results') {
    // The results of a challenge do not close by mistake (GDD 33 rule 11).
    if (goOn() && !challenges.result) toLobby();
    else if (board?.closeLook) board.update(STEP); // the winner's shot goes on behind the results (GDD 18 rule 10)
  } else if (scene === 'play') {
    const c = controller!, d = director!;
    const wait = roomHold?.step(STEP, d.phase === 'paused');
    if (wait?.changed) showHold();
    if (wait?.alive) onlineHost?.session.roomChanged(); // the server closes a silent room (GDD 28 rule 10)
    if (holding()) { if (pressed('Escape') || pauseKey()) holdKey(); }
    // Esc over the options closes them, back to the pause menu (GDD 23 rule 6).
    else if (pressed('Escape') && hud.optionsFrom === 'pause') closeOptions();
    // Esc on a card's players goes back to its options (GDD 35 rule 13).
    else if (pressed('Escape') && !paused && hud.targetBack()) { /* back to the options */ }
    // Esc lowers the raised card (GDD 36 rule 9).
    else if (pressed('Escape') && !paused && hud.cards.lower()) { /* the fan stays open */ }
    // Esc over the match's settings closes them (the "i" beside the clock).
    else if (pressed('Escape') && hud.matchInfoShown) hud.closeMatchInfo();
    else if (pressed('Escape') || pauseKey()) setPaused(!paused);
    else if (pressed('PadCentre') && !paused) board!.returnToFocus();
    // I opens the match explained and closes it (GDD 22 rule 8c).
    else if (pressed('KeyI') && !paused) { if (hud.matchInfoShown) hud.closeMatchInfo(); else openMatchInfo(); }
    // L cycles the event log's look, as its switch does (GDD 21 rule 7b).
    else if (pressed('KeyL') && !paused) hud.setLogLook(nextLogLook(hud.logLook), true);
    if (hud.matchInfoShown) hud.setMatchInfoTime(matchSeconds());
    if (paused && race) { c.tickPaused(); showRace(); } // the clock of an open question does not stop (GDD 33 rule 5)
    if (paused && pauseStopsMatch()) { hit.clear(); return; } // nothing moves: not the match, the pawns, the die or the messages
    // A pause for everyone (GDD 28 rules 3 and 6): the table stands still, the room goes on.
    if (wait?.still) {
      onlineHost?.flush();
      hud.setSpectators(spectators());
      hud.setHeld(true, roomHold!.count, onlineHost !== null);
      hud.update(STEP);
      hit.clear();
      return;
    }
    if (!paused && !roomInMatch && !holding()) playInput(c, d);
    matchSteps++;
    tickDayClock(d);
    c.step(STEP * board!.timeScale);
    if (c.humanTurn) board!.endLook(); // somebody here must play: the camera is theirs
    onlineHost?.flush();
    hud.setSpectators(spectators());
    nudgeHost(c, d);
    const hold = c.hold;
    // A row shows the tile of arrival once the pawn is there (GDD 21 AC-05).
    if (shownRows.settle(hold?.event ?? null)) { hud.updatePlayers(shownRows.rows, d.current ? currentViewPlayer() : null); showCardMatch(d); }
    // The bar is the reading countdown: empty while an AI is still choosing, then it fills (2026-12-06).
    // A question's countdown, the same on every screen (GDD 34 rule 14).
    const clock = c.answerClock;
    if (clock) hud.setAnswerTimer(clock.left, clock.total);
    if (race) showRace();
    if (hud.readingCard) hud.setProgress(!readingHold(hold) ? 1 : c.aiChoice(hold!.event) ? 0 : hold!.elapsed / hold!.total);
    board!.update(STEP);
    if (dieTimer > 0) {
      dieTimer -= STEP;
      // With reduced motion the die shows its face at once, without tumbling (GDD 24 rule 3).
      const tumbling = dieTimer > 0 && !still();
      const progress = detailedMiniatures() ? (tumbling ? 1 - dieTimer / config.timing.rollSeconds : 1) : undefined;
      const face = tumbling && progress === undefined ? 1 + Math.floor(fxRng() * 6) : dieFace;
      hud.showDie(face, tumbling, dieEdge, progress);
    }
    if (dieTimer <= 0) flushRoll();
    // A card's die rolls by itself (GDD 36 rule 10): no button for it.
    hud.setRollEnabled(c.humanTurn && d.phase === 'await_roll' && !d.cardPlayed && !race, d.actor?.name ?? '');
    if (handSent > 0) handSent -= STEP;
    if (c.humanTurn && d.pendingEvent?.cards) {
      if (!hud.cards.open && handSent <= 0) openHand(d);
    } else if (c.humanTurn && d.phase !== 'await_roll' && !hud.cardShown && d.pendingEvent) {
      const qColor = questionColor(d, d.current?.id ?? null);
      hud.showCard(d.pendingEvent, { kind: 'answer', targets: cardTargets(d) }, qColor ?? seats[0].color, d.actor && !qColor ? d.optionThresholds(d.pendingEvent, d.actor.id) : [], d.actor?.id ?? null, qColor !== null, heldNote(d, d.current?.id ?? null));
    }
    hud.setFocusButton(board!.offFocus);
    if (c.state === 'done') {
      scene = 'results';
      setPaused(false);
      hud.showTable(false);
      hud.hideCard();
      if (!onlineGuest && !race) countWin(d);
      flushRoll();
      if (race) { const r = race; race = null; challenges.finish(r, d.log, c.answerTimes); }
      else hud.showResults(d.ranking!, rows(), matchSeconds(), onlineGuest ? null : playlistResults(), onlineGuest ? new Map() : winsById(), settings.value.debug, d.teamWon, teamWhy(d), damageDone(d));
      sounds.play(d.teamWon === false ? 'defeat' : 'win');
    }
  }
  hud.update(STEP);
  hit.clear();
}

/** The performance-mode hint (GDD 27, rule 10): once a visit, when a match's first seconds stutter. */
const frameWatch = new FrameWatch({ windowSeconds: config.performance.hintWindowSeconds, p95Ms: config.performance.hintP95Ms });
let sinceDraw = Infinity;
/** The frame-rate display's meter (GDD 27 rule 12): it runs always, the display shows it when asked. */
const fpsMeter = new FpsMeter(config.performance.fpsWindowSeconds);

/** Turns the performance mode on, saved, and on the table now. */
function performanceOn(): void {
  settings.set({ performance: true });
  board?.setPerformance();
  resetMiniatureQuality();
  board?.setDetailedMiniatures(false);
  resizer.fit();
}

/** Sample animated frames: start detailed and only step down to classic if sustained animation drops under ~30 FPS. */
function sampleMiniatureQuality(dt: number): void {
  if (!board || !localMiniatures || autoDecided || settings.value.performance || settings.value.miniatures !== 'auto') return;
  if (dt > 0.25) return; // ignore tab-switch or asset-decode pauses
  detailSeconds += dt;
  detailFrames++;
  if (dt > 0.034) slowDetailFrames++;
  if (detailSeconds < 6 || detailFrames < 60) return;
  const tooSlow = slowDetailFrames / detailFrames > 0.35;
  detailSeconds = detailFrames = slowDetailFrames = 0;
  if (!tooSlow) return;
  automaticDetail = false;
  autoDecided = true;
  board.setDetailedMiniatures(false);
}

/**
 * Draws the table: every frame while something moves, at most `idle_fps` a second while
 * nothing does (GDD 27, rule 8). In a match, the frame times feed the hint.
 */
function draw(dt = 0): void {
  judgeChallenges();
  if (!board) return;
  if (scene === 'play' && !paused && !holding() && !settings.value.performance && frameWatch.add(dt)) hud.showPerfHint();
  sinceDraw += dt;
  const idle = (tableStill() || (!board.busy && dieTimer <= 0)) && dragX === null && touches.size < 2;
  if (scene === 'play' && !paused && !idle && !document.hidden && dt > 0) sampleMiniatureQuality(dt);
  const due = drawDue(idle, sinceDraw, config.performance.idleFps);
  const reading = dt > 0 ? fpsMeter.add(dt, due) : null;
  if (reading && settings.value.show_fps) hud.showFps(reading);
  const lid = lidDue(board);
  if (!due && !lid) return;
  sinceDraw = 0;
  if (lid && board.photograph(lid, hud.lidRoom)) lidShot = { lid, table: board, size: framing(lid) };
  board.render();
}

/** The photograph on the main menu's lid (GDD 22 rule 5): the canvas, the table and the framing it was taken for. */
let lidShot: { lid: HTMLCanvasElement; table: BoardScene; size: string } | null = null;
/** What the picture is framed for: the lid's size and the room over its lettering, which a late font moves. */
const framing = (e: HTMLElement): string => `${e.clientWidth}x${e.clientHeight} ${hud.lidRoom.toFixed(2)}`;
/** The lid to photograph now: when the menu opens, and again when the table, its light or the lid's framing changes. */
function lidDue(table: BoardScene): HTMLCanvasElement | null {
  const lid = scene === 'menu' ? hud.lid : null;
  return lid && (table.changed || lidShot?.lid !== lid || lidShot.table !== table || lidShot.size !== framing(lid)) ? lid : null;
}

// ---- Screen size ---------------------------------------------------------------------------
const resizer = new Resizer((width, height) => {
  board?.resize(width, height);
  draw();
});

// ---- Camera drag and zoom: turning away or zooming shows "back to focus" --------------------
// One finger (or the mouse) turns the view; two fingers pinch to zoom; the wheel zooms too,
// only while a match is played and the scene itself is under the pointer (GDD 18 rules 4, 8).
let dragX: number | null = null;
const touches = new Map<number, { x: number; y: number }>();
const pinchSpan = (): number => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
const zooming = (): boolean => scene === 'play' && !paused && board !== null;
canvas.addEventListener('pointerdown', e => {
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragX = touches.size === 1 ? e.clientX : null; // a second finger starts a pinch, not a turn
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId);
  if (!t || !board) return;
  if (touches.size === 2) {
    const before = pinchSpan();
    t.x = e.clientX; t.y = e.clientY;
    if (zooming()) board.zoomBy(pinchZoom(before, pinchSpan()));
    return;
  }
  t.x = e.clientX; t.y = e.clientY;
  if (dragX === null) return;
  board.drag(e.clientX - dragX);
  dragX = e.clientX;
});
const lift = (e: PointerEvent): void => {
  touches.delete(e.pointerId);
  // The finger left on the glass after a pinch turns again from where it is.
  const rest = [...touches.values()];
  dragX = rest.length === 1 ? rest[0].x : null;
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', e => {
  if (!zooming()) return;
  e.preventDefault(); // the page does not scroll, nor (ctrl + wheel, a trackpad pinch) zoom
  board!.zoomBy(wheelZoom(e.deltaY, e.deltaMode, config.camera.wheelZoom));
}, { passive: false });

// ---- Loop: fixed step, frame time clamped (world/systems/loop.ts) --------------------------
const loop = new Loop(clock, STEP, step, draw);

install({
  get scene() { return scene; },
  get state() {
    return {
      scene, paused, seed, controller: controller?.state ?? null, humanTurn: controller?.humanTurn ?? false,
      hash: director?.hash ?? null,
      // GDD 6 rule 8: how far this screen has shown the match, and whose move it waits for.
      shown: controller?.shown ?? null, logLength: director?.log.length ?? 0, actor: director?.actor?.id ?? null,
      // GDD 14 rule 30: what is played, and where the playlist is.
      ruleset: setup.ruleset, theme: tableTheme, board: played?.board.length ?? null,
      playlist: playlistRun ? { id: playlistRun.id, at: playlistRun.at, order: playlistRun.order } : null,
      // GDD 19: the clock on this screen, the period the director reads, and the light on the table.
      time: { minute: dayClock ? Math.floor(dayClock.minute) : null, period: director?.timePeriod ?? null, night: board?.night ?? null,
        entries: director?.log.filter(e => e.type === 'timeOfDay').length ?? 0 },
      // GDD 24: what the accessibility settings do on this screen.
      access: { still: still(), readingScale: controller?.readingScale ?? null, palette: palette.map(p => p.color),
        hold: controller?.hold ? { type: controller.hold.event.type, total: controller.hold.total } : null },
      online: onlineHost ? { role: 'host', seats: onlineHost.session.seats(), present: onlineHost.session.present(), room: onlineHost.view(), guests: onlineHost.session.guests.map(({ token: _token, ...g }) => g), roomInMatch }
        : onlineGuest ? { role: 'guest', state: onlineGuest.session.state, seat: onlineGuest.session.seat, you: onlineGuest.session.you, seats: onlineGuest.session.seats, present: onlineGuest.session.present, started: onlineGuest.started, error: onlineGuest.relayError, lost: onlineGuest.lost } : null,
      wins: Object.fromEntries(wins),
      // GDD 33: the challenge being played, or its result and what the server said of it.
      race: race ? { code: race.code, ...raceAt, total: race.challenge.questions.length, ms: controller?.answeringMs ?? 0, ghosts: race.runs.length, order: race.challenge.questions } : null,
      get ghosts() { return board?.ghostLooks ?? null; },
      // GDD 28: the pause for everyone on this screen.
      roomHold: roomHold ? { state: roomHold.state, count: roomHold.count } : null,
      ghostResult: challenges.result ? { state: challenges.result.state, code: challenges.result.code, rows: challenges.result.board.length } : null,
      // GDD 35 rule 27b: the tiles' states on the table.
      tileLooks: board?.tileLooks ?? null,
      get tileMarks() { return board?.tileMarks ?? null; },
      // GDD 35 rules 27g–27i: the statue at the centre.
      statue: board?.statueLook ?? null,
      // GDD 36: the fan (its hand and the raised card) and each pawn's rage as the table draws it.
      hand: hud.cards.open && director ? { up: hud.cards.up, ...handOf(director) } : null, rage: board?.rageLevels ?? null, enemyLife,
      cardShown: hud.cardShown, offFocus: board?.offFocus ?? false, zoom: board?.zoom ?? 1, match: director?.snapshot() ?? null,
      render: board ? { calls: board.renderer.info.render.calls, triangles: board.renderer.info.render.triangles, frames: board.renderer.info.render.frame, pixelRatio: board.renderer.getPixelRatio(), shadows: board.renderer.shadowMap.enabled } : null,
      performance: settings.value.performance,
      fps: hud.fpsShown ? fpsMeter.reading : null,
      focus: board?.focusOnScreen() ?? null, pawns: board?.pawnIds ?? null, figurePawns: board?.figurePawnIds ?? null, tintedPawns: board?.tintedPawns ?? null,
      lookAngle: hud.lookOpen ? lookPreview?.angle ?? null : null,
      seconds: matchSeconds(),
      night: board?.night ?? 0,
      closeLook: board?.closeLook ?? null, sounds: sounds.heard, music: music.now, trackBanner: hud.trackShown, options: hud.optionsFrom,
      hold: controller?.hold ? { type: controller.hold.event.type, seq: controller.hold.event.seq, elapsed: controller.hold.elapsed, total: controller.hold.total } : null,
    };
  },
  press(code) { hit.add(code); },
  hold(code, on) { if (on) hit.add(code); },
  step(n = 1, drawIt = true) { for (let i = 0; i < n; i++) step(); if (drawIt) draw(); },
  get events() { return director?.log ?? []; },
  check: {
    rng: rngValues, matchHash: s => checkMatch(pack, s).hash, coopHash: s => coopCheckMatch(pack, s).hash,
    longest: (from, to) => longestCheck(pack, from, to),
    replayMs: s => replayMs(pack, s, () => performance.now()),
  },
  music: { ended: () => music.ended() },
});

// ---- Boot ----------------------------------------------------------------------------------
async function boot(): Promise<void> {
  if (checked.ok && import.meta.env.VITE_LOCAL_PACKS === '1') {
    const localPack = await loadLocalPacks();
    loadingStatus(i18n.t('loading_table'), 98, true);
    if (localPack) usePack(localPack, true);
    hit.clear();
  }
  const packUrl = checked.ok ? remotePackUrl(params.get('packUrl'), location.href) : null;
  if (packUrl) {
    const remotePack = await loadRemotePack(packUrl);
    loadingStatus(i18n.t('loading_table'), 98, true);
    if (remotePack) usePack(remotePack, true);
    hit.clear();
  }

  if (!checked.ok) {
    // AC-20: the problems, readable, and the game's version; the match does not start.
    const where = (p: Problem): string => [p.file, p.path].filter(Boolean).join(' › ');
    showFatal(i18n.t('pack_error_title', { pack: packId }), [
      ...checked.problems.filter(p => p.severity === 'error').map(p => `• ${p.message}${where(p) ? `  (${where(p)})` : ''}`),
      '', i18n.t('game_version', { version: config.gameVersion }),
    ]);
  } else {
    // A table behind the lobby, so the first screen already shows the board.
    applyTheme(true);
    if (board) {
      // ?scene=lobby opens the lobby directly (checks); the game starts at the main menu.
      const asked = hashRoom(location.hash), ghost = hashGhost(location.hash);
      if (ghost) toGhost(ghost);
      else if (/^#ghost=/i.test(location.hash)) toBrokenGhost();
      else if (asked === 'old') toOldInvite();
      else if (asked) toJoin(asked.code);
      else if (params.get('scene') === 'lobby') toLobby();
      // ?scene=online-lobby opens an online room's lobby with the last choice (checks; GDD 6 rule 3b).
      else if (params.get('scene') === 'online-lobby') { lobbyOnline = true; openRoom(); backToLobby(); }
      else toMenu();
      resizer.fit();
    }
  }
  if (manual) { draw(); endLoading(true); }
  else { loop.start(); requestAnimationFrame(() => requestAnimationFrame(() => endLoading(still()))); }
  // A challenge opened from its link while the page is already open changes the address only.
  addEventListener('hashchange', () => { const code = hashGhost(location.hash); if (code && scene !== 'play' && scene !== 'error') { stopCountdown(); toGhost(code); } });
  // What the server has not taken yet goes now, if it answers (GDD 33 AC-11).
  if (checked.ok) { ghostFit.watch(pack); void challenges.flush(); }
}

void boot();
