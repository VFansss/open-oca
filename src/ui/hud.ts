// The HTML layer over the 3D view: players, the timeline, the die, cards, the
// title and results screens. Display only: it never changes the match, it calls
// back with what the player asked for (src/main.ts turns that into actions).
// Implements design/game-brief.md: timeline at the bottom (on the left on a phone),
// one colour and icon per loop, a card when a loop is highlighted.

import { SHOT_FREQUENCIES, type ShotFrequency } from '../play/camera-shots';
import type { UiTheme } from '../play/settings';
import { MINIATURE_STYLES, type MiniatureStyle } from '../play/settings';
import type { GameConfig } from '../config';
import type { EventDef, Pack, Text, Theme, ThemeUi } from '../game/pack';
import { themeCss } from './theme-css';
import type { AiLevel, TimelineItem } from '../game/director';
import { RANDOM_THEME, type MatchSetup, type Speed } from '../play/match-setup';
import { crampedRows } from './cramped-rows';
import { keepPlace, PressGuard } from './keep-place';
import { fullscreenOffered, isFullscreen, pageFullscreen, toggleFullscreen, type FullscreenHost } from './fullscreen';
import { attributeChips, categoryTokenIcon, tokenSlots } from './attribute-chips';
import { attributeLabel } from './describe';
import { attributeGauge, GAUGE_CSS } from './gauge';
import { HAND_CSS, HandView } from './hand-view';
import type { Translator } from '../game/i18n';
import { HUD_CSS } from './hud-style';
import { MAIN_MENU_CSS, titleLength } from './main-menu-style';
import { PICKER_CSS, setNetStatus, setTablePhotos, showOnlineEntry, showPicker, kindTag, tablePicture, type ModeKind, type NetStatusView, type OnlineEntryHandlers, type PhotoOf, type PickerHandlers, type PickerView } from './mode-picker';
import { ONLINE_CSS, copiedNote, presentRow, roomBar, showHostRoom, showJoin, showPublicRooms, winsBadge, type PublicRoomsHandlers, type PublicRoomsView, wireRoomBar, type JoinHandlers, type JoinView, type RoomBarHandlers, type RoomBarView, type RoomHandlers, type RoomSeatView } from './online-screens';
import { attributeSvg, dieRotation, dieSvg, flagSvg, fullscreenSvg, globeSvg, groupSvg, infoSvg, moonSvg, noEntrySvg, noteSvg, pencilSvg, physicalDie, speakerSvg, pauseSvg, pawnIcon, pawnSvg, starSvg, sunSvg, tokenSvg, topBar } from './icons';
import type { TrackInfo } from '../play/music';
import type { FpsReading } from '../play/fps-meter';
import { formatDuration } from './duration';
import { groupLook } from './group-look';
import { html, setHtml, type SafeHtml } from './safe-html';
import { choicesOf, usable } from './focus-nav';
import { keyHint, keyText, optionHint, PAD_CSS, padGlyph, padText } from './pad-glyphs';
import type { PadChoice } from '../play/gamepad';
import { clockRows, wireClock, type ClockKind, type ClockView } from './clock-controls';
import type { ClockSetting } from '../game/pack';
import type { OutcomeLine } from '../play/card-outcome';
import { SETUP_CSS, howToPlayList, setupExplain, startRules, type HowToPlayView, type SetupInfo } from './setup-explain';
import { EventLogView, LOG_CSS, type LogViewHandlers, type ToldLine } from './event-log-view';
import { copyText, pageCopyWays } from './clipboard';
import type { Segment } from './event-log';
import { codeField, GHOST_CSS, showGhost, showGhostResults, showMyGhosts, wireCodeField, type GhostHandlers, type GhostResultsHandlers, type GhostResultsView, type GhostView, type MyGhost, type MyGhostsHandlers } from './ghost-screens';
import { answerTime } from '../play/ghost-board';
import type { EventLogLook, EventLogSize } from '../play/settings';

/** A seat as the HUD shows it. */
export interface SeatInfo {
  id: string; name: string; color: string; dark: string; styleIndex: number; human: boolean;
  /** The pack figure on its base, by id (GDD 31 rule 6b); absent, the archetype `styleIndex`. */
  figure?: string;
  /** That figure's photo, its 2D icon (GDD 13 rule 7); absent, the drawn archetype. */
  photo?: string;
  /** Its colour's index, unique on a table: a hair of height for its base. */
  lift?: number;
  /** Came in mid-match (GDD 1 rule 18): the panel and the ranking say "Late join"; the next match has no label. */
  late?: boolean;
}

/** A player's row in the panel. */
export interface PlayerRow { id: string; pos: number; skip: number; trapped: number | null; finishedRank: number | null; attrs: Record<string, number> }

/** The pause menu as it is now (GDD 22 rule 7, GDD 28 rules 2 and 4). */
export interface PauseView {
  /** The match stands still behind the menu (every player on this device); over the network it goes on. */
  readonly stopped: boolean;
  /** How long the match has lasted. */
  readonly seconds: number;
  /** An online room to go back to. */
  readonly room: boolean;
  /** In a ghost challenge, what leaving costs: the menu says it before it lets go. */
  readonly challenge: string | null;
  /** The match is paused for everyone, seen by who hosts or by a guest; null when it is not. */
  readonly all: 'host' | 'guest' | null;
  /** Who hosts may pause the match for everyone. */
  readonly offerAll: boolean;
}

/** What the player asked for. */
export interface HudCallbacks {
  onRoll(): void;
  /** An option picked; `target`, the player an option with `who: chosen` is given to (GDD 35 rule 13). */
  onChoose(option: number, target?: string): void;
  onAck(): void;
  onReturnFocus(): void;
  /** Starts the match with the lobby's setup. */
  onStart(): void;
  /** Lobby: the seat's pill, a player on this device ↔ the AI (GDD 31 rule 3). */
  onSeatKind(seat: number): void;
  /** Lobby: the seat's ✕, which empties it. */
  onSeatClear(seat: number): void;
  /** Lobby: "Add a player", the first empty seat. */
  onSeatAdd(): void;
  /** Lobby: a seat's new name. */
  onSeatName(seat: number, name: string): void;
  /** Lobby: an AI seat's level. */
  onSeatLevel(seat: number, level: AiLevel): void;
  /** A seat chose a colour (its index) or a figure (its reference) in the look panel (GDD 31 rule 6b). */
  onSeatLook(seat: number, change: { color?: number; figure?: string }): void;
  /** Draws seat `seat`'s pawn turning on `canvas`; the function returned stops and frees it. */
  onLookPreview(canvas: HTMLCanvasElement, seat: number, angle?: number): () => number;
  /** Lobby: the chosen theme. */
  onTheme(id: string): void;
  /** Lobby: "Change", back to the first step, Mode and Ruleset (GDD 31 rule 1b). */
  onChangeMode(): void;
  /** Lobby: a new kind of clock, "Ora del giorno" (GDD 19 rule 5): its starting values come with it. */
  onClockKind(kind: ClockKind): void;
  /** Lobby: the clock's hours or real minutes changed (GDD 19 rule 5). */
  onClock(clock: ClockSetting): void;
  /** Main menu: the chosen pack, among those available (GDD 3; the pack comes before the lobby). */
  onPack(id: string): void;
  /**
   * A pack zip opened from disk (GDD 3, rule 1). No screen offers it today: loading a pack waits
   * until the pack format is settled (decision 2026-12-12); the "Carica un pack" screen says so.
   */
  onLoadPack(file: File): void;
  /** The sun/moon switch of the main and pause menus: the interface light or dark (GDD 25, GDD 32 rule 8). */
  onUiTheme(ui: UiTheme): void;
  /** Results: a new match with the same lobby. */
  onRestart(): void;
  /** Results: back to the lobby. */
  onToLobby(): void;
  /** Ends the wait of a card shown to read. */
  onSkip(): void;
  /** Turns turbo mode on or off. */
  onTurbo(): void;
  /** Opens the pause menu (the pause button, top left). */
  onPause(): void;
  /** Pause menu: back to the match; in a pause for everyone, everyone back to it (the host only). */
  onResume(): void;
  /** Pause menu of the host of an online match: stops it on every screen (GDD 28 rule 2). */
  onPauseAll(): void;
  /** The lobby's Back: the first step in a local lobby; out of the room in an online one. */
  onLobbyBack(): void;
  /** The room over the match, from the pause menu: the host's, or a guest's own view of it (GDD 6 rule 8). */
  onOpenRoom(): void;
  /** The "i" beside the clock: what this match is, to read (GDD 22). */
  onMatchInfo(): void;
  /** Pause menu: leaves the match for the main menu. */
  onQuit(): void;
  /** The performance-mode hint's button (GDD 27, rule 10). */
  onPerformance(): void;
  /** Main menu: "Partita locale", to the first step of a new match. */
  onNewLocal(): void;
  /** Main menu: "Gioca online", create or join a room (GDD 6 rule 3b). */
  onOnline(): void;
  /** "Your challenges" (GDD 33 rule 12). */
  onMyGhosts(): void;
  /** Main menu: "Crediti & Readme". */
  onCredits(): void;
  /** Main menu: a tap on the game version (the debug mode's hidden switch, GDD 22 rule 5d). */
  onVersionTap(): void;
  /** Main menu: "Carica un pack", the screen of the ways to load one (GDD 3, rule 1). */
  onLoadPackScreen(): void;
  /** Lobby and credits: "Indietro", to the main menu. */
  onBack(): void;
  /** Main and pause menus: "Opzioni" (GDD 23 rule 6, GDD 22). */
  onOptions(): void;
  /** Options: "Indietro", to the menu it was opened from. */
  onOptionsBack(): void;
  /** Options and the pause menu's music button: a volume moved, 0–1. */
  onVolume(kind: VolumeKind, value: number): void;
  /** Options: all sound off or on (the same as the M key). */
  onMute(on: boolean): void;
  /** Options, "Grafica": the performance mode or the frame-rate display, on or off (GDD 27). */
  onGraphics(kind: GraphicsKind, on: boolean): void;
  /** Options, "Graphics": how often the camera takes a close look (GDD 18 rule 10). */
  onShots(frequency: ShotFrequency): void;
  onMiniatures(style: MiniatureStyle): void;
  /** Options, "Accessibility": one setting changed (GDD 24). */
  onAccess(patch: AccessPatch): void;
  /** Options, "Gamepad": whose symbols its buttons show (GDD 24 rule 7e). */
  onPadStyle(style: PadChoice): void;
  /** Options, "Language": the one chosen, null for the browser's (GDD 5 rule 1b). */
  onLanguage(id: string | null): void;
}

/** The accessibility settings the options change (GDD 24 rules 2-6). */
export interface AccessView {
  readonly text_scale: number;
  readonly reduce_motion: 'auto' | 'on' | 'off';
  readonly colorblind: boolean;
  readonly reading_scale: number;
  readonly high_contrast: boolean;
}

/** One accessibility setting changed. */
export type AccessPatch = Partial<AccessView>;

/** The choices the accessibility section offers (from config.json). */
export interface AccessChoices {
  readonly textScales: readonly number[];
  readonly readingScales: readonly number[];
}

/** The two graphics switches of the options (settings.md; GDD 27 rules 5, 12). */
export type GraphicsKind = 'performance' | 'show_fps';

/** The three volumes the player sets (settings.md; GDD 23 rule 6). */
export type VolumeKind = 'volume' | 'music_volume' | 'sfx_volume';

/** What the options screen shows: the saved volumes and the mute. */
export interface OptionsView {
  readonly camera_shots: ShotFrequency;
  readonly miniatures?: MiniatureStyle;
  readonly language: LanguageView;
  readonly volume: number;
  readonly music_volume: number;
  readonly sfx_volume: number;
  readonly muted: boolean;
  readonly performance: boolean;
  readonly show_fps: boolean;
  readonly access: AccessView;
  readonly choices: AccessChoices;
  /** Whose symbols the gamepad's buttons show, and what the browser says of it (GDD 24 rule 7). */
  readonly pad: { readonly style: PadChoice; readonly seen: PadSeenView };
}

/** The options' language list (GDD 5 rule 1b): the choice, null for the browser's; what the browser's comes to; every language, each by its own name. */
export interface LanguageView {
  readonly chosen: string | null;
  readonly browser: string;
  readonly all: readonly { readonly id: string; readonly name: string }[];
}

/** What the browser says of the gamepad, for the options (GDD 24 rule 7f). */
export interface PadSeenView {
  readonly name: string | null;
  readonly standard: boolean;
  readonly pressed: string;
}

/** The pack in use as the credits show it, in the player's language. */
export interface PackCredit {
  readonly name: string;
  readonly version: string;
  readonly authors: readonly string[];
  readonly license: string;
  /** The pack's description, or empty. */
  readonly description: string;
}

/** A track as the credits screen lists it (GDD 23 rule 8). */
export interface TrackCredit extends TrackInfo {
  readonly license: string;
  readonly source?: string;
}

/** What is about to be played: its words, how it is played (null for a playlist) and the Rulesets whose tables are its picture. */
export interface ChosenView {
  readonly title: string;
  readonly detail: string;
  readonly kind: ModeKind | 'async' | null;
  readonly tables: readonly string[];
}

/** What the lobby shows besides the setup: the themes, the seat colours, and whether it can start. */
export interface LobbyView {
  /** What the first step chose (GDD 31 rule 1b): "Classic · With the director", or the playlist's name. */
  readonly chosen: ChosenView;
  /** The photo of a Ruleset's table, if it is ready. */
  readonly photo: PhotoOf;
  /** The chosen Mode's "How to play", behind a button beside "Change" (GDD 31 rule 1c); null hides it. */
  readonly howToPlay: HowToPlayView | null;
  /** In an online room, the guests without a seat: they will watch (GDD 6 rule 4b). 0 hides the line. */
  readonly spectators: number;
  /** True in an online room's lobby: the title says so. */
  readonly online: boolean;
  /** The themes the Ruleset allows, each with its events (GDD 14 rule 17, F1). */
  readonly themes: readonly { readonly id: string; readonly name: string; readonly events: number }[];
  /** Each seat's pawn in its row: colours and the archetype its icon draws (GDD 31 rule 6b). */
  readonly looks: readonly { readonly color: string; readonly dark: string; readonly styleIndex: number; readonly photo?: string }[];
  /** What the look panel offers; null where looks are not chosen here (an online room, for now). */
  readonly lookPicker: LookPickerView | null;
  readonly canStart: boolean;
  /** True when "Add a player" shows: a seat is empty and the Ruleset has room (GDD 31 rule 3). */
  readonly canAdd: boolean;
  readonly minPlayers: number;
  /** The pack in play: chosen in the main menu, only shown here. */
  readonly packName: string;
  /** GDD 19: the Ruleset's clock, or the lobby's choice. */
  readonly clock: ClockView;
  /** GDD 14 rule 30: the playlist chosen in the first step and its matches. */
  readonly playlist: { readonly id: string; readonly how: string; readonly matches: readonly string[] } | null;
  /** The matches each seat's player has won while in this lobby (GDD 31 rule 13: only for boasting). */
  readonly wins: readonly number[];
  /** An online room's lobby (GDD 6 rule 4b): the bar of guests without a seat, and the room's code. */
  readonly room: LobbyRoom | null;
  /**
   * GDD 33 rule 1: the Ruleset is a ghost challenge. One seat, the player's own; `days` the server
   * keeps it; `named` once the player has written a name to show the others.
   */
  readonly challenge: { readonly days: number; readonly named: boolean; onCode(text: string): boolean } | null;
}

/** The look panel of the lobby (GDD 31 rule 6b): the grids, and per seat what it has and what is taken. */
export interface LookPickerView {
  /** The theme's colours, in grid order (their index is the look's colour). */
  readonly colors: readonly { readonly color: string; readonly dark: string }[];
  /** The figures, pack ones first: their reference, name, and the archetype that draws their icon (null: a pack figure). */
  readonly figures: readonly { readonly ref: string; readonly name: string; readonly styleIndex: number | null }[];
  /**
   * Per seat: its colour index and figure, those another occupied seat holds (greyed out), and
   * the photo of a pack figure in the seat's colour, by reference (GDD 13 rule 7): taken when
   * the panel opens, not when the lobby is drawn, since a photo is a render.
   */
  readonly seats: readonly {
    readonly color: number; readonly figure: string; readonly takenColors: readonly number[]; readonly takenFigures: readonly string[];
    photo(ref: string): string | undefined;
  }[];
}

/** What the look panel works on (GDD 31 rule 6b): seat names, the grids, what a choice does, and the turning pawn. */
interface LookTarget {
  readonly names: readonly string[];
  readonly picker: LookPickerView;
  pick(seat: number, change: { color?: number; figure?: string }): void;
  preview(canvas: HTMLCanvasElement, seat: number, angle?: number): () => number;
}

/** What an online room's lobby adds: the bar at the top, and what the host does with a guest. */
export interface LobbyRoom {
  readonly bar: RoomBarView;
  readonly on: RoomBarHandlers & {
    /** Puts a guest of the bar on the empty seat `seat`. */
    onAssign(seat: number, guest: string): void;
    /** Frees the seat of a guest: the guest goes back to the bar. */
    onFree(seat: number): void;
  };
}

/** GDD 14 rule 30: what the results say of a playlist: where it is, and the next match. */
export interface PlaylistView {
  readonly n: number;
  readonly total: number;
  readonly name: string;
  /** The next match in words ("Sprint · Japan"). */
  readonly next: string;
}

/** What the main menu shows: the pack in play and the others to choose from (GDD 22, GDD 3). */
export interface MenuView {
  /** The pack's name, the title when it is not the game's own pack. */
  readonly packName: string;
  readonly subtitle?: string;
  /** True for a pack other than the game's own: "Open Oca presents" over its name. */
  readonly presents: boolean;
  readonly packs: readonly { readonly id: string; readonly name: string }[];
  readonly packId: string;
  /** The problems of the last pack that failed to load. */
  readonly packProblems: readonly string[];
  /** The hidden debug mode is on: the version line says so (GDD 22 rule 5d). */
  readonly debug: boolean;
  /** What is not as usual, under "Options" (GDD 22 rule 5e): empty hides the line. */
  readonly notes: readonly string[];
  /** GDD 33 rule 12: true once there is a challenge in "Your challenges". */
  readonly myGhosts: boolean;
  /** The pack's Rulesets that asked for a ghost challenge and get none, and why (GDD 33 AC-14). */
  readonly packWarnings: readonly string[];
  /** What the pack holds, said on the box's side: the fewest and most players of its Rulesets, its Modes, its themes. */
  readonly inside: { readonly players: readonly [number, number]; readonly modes: number; readonly themes: number };
}

/** How a card is shown: for the human to answer, or only to read. */
/**
 * How a card is shown: to answer (this device's turn), to read (it advances on its own, "Skip"),
 * or to wait (online, another device's player must answer: nothing to press here, GDD 6 rule 8c).
 */
/**
 * How a card is shown: to answer (buttons), to read (a bar fills, "Next" skips; `timed`, online,
 * a card to OK that closes by itself for everyone at once: no button) or waiting for another device.
 */
/** One button of a card: its look, and what it does; `off`, shown but not pressable. */
interface CardAction { html: SafeHtml; cls: string; act: () => void; off?: boolean }

/** A player an option may be given to (GDD 35 rule 13). */
export interface CardTarget { readonly id: string; readonly name: string }
/**
 * How a card is shown. To answer, `targets[k]` lists the players option k may be given to: null
 * for an option that chooses nobody, empty for one with nobody to choose (then not pressable).
 */
export type CardMode = { kind: 'answer'; targets?: readonly (readonly CardTarget[] | null)[] } | { kind: 'read'; who: string; timed?: boolean } | { kind: 'wait'; who: string };

/** True on a phone-sized screen, where attributes take the short form (GDD 4, UI rule 2; hud-style.ts's breakpoint). */
export function compactScreen(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent?.appendChild(e);
  return e;
}

/** The HUD. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly packImages = new Map<string, string>();
  private readonly side: HTMLElement;
  private readonly players: HTMLElement;
  /** "Spectators: n" under the players, online, when someone watches (GDD 6 rule 4b). */
  private readonly watchers: HTMLElement;
  private readonly turbo: HTMLButtonElement;
  private readonly timeline: HTMLElement;
  private readonly pauseBtn: HTMLElement;
  /** The match's hour (GDD 19 rule 9), beside the pause button; hidden without a clock. */
  private readonly clockChip: HTMLElement;
  /** GDD 35 rule 27: the team's danger, as a row of steps (the flood's water toward its mark). */
  private readonly teamChip: HTMLElement;
  /** GDD 33, UI Requirements: the question of a ghost challenge, the right answers and the time so far. */
  private readonly raceChip: HTMLElement;
  private raceShown = false;
  /** Redraws of the lobby that would swallow the click under way wait for it. */
  private readonly press: PressGuard;
  /** GDD 33 rule 8: what leaving the match costs, said by the pause menu before it lets go; null when nothing. */
  private quitWarning: string | null = null;
  private teamShown = false;
  private readonly topInfo: HTMLElement;
  private readonly infoBtn: HTMLElement;
  /** The match's settings, to read (the "i" beside the clock). */
  private readonly info: HTMLElement;
  private readonly youMark: HTMLElement;
  private readonly nowMark: HTMLElement;
  /** The start countdown, over everything (GDD 22 rule 5g); made when first shown. */
  private countdownEl: HTMLElement | null = null;
  /** The 3, 2, 1 before a match paused for everyone goes on (GDD 28 rule 7); made when first shown. */
  private resumeEl: HTMLElement | null = null;
  /** The host's popup when a seat on another device keeps the match waiting (GDD 6 rule 8c). */
  private readonly nudge: HTMLElement;
  private clockShown = false;
  private readonly menu: HTMLElement;
  /** The timeline's moving strip: it slides so the current loop stays centred. */
  private readonly track: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly die: HTMLElement;
  private readonly roll: HTMLButtonElement;
  /** The action zone: the main button at the bottom, the others stacked above it. */
  private readonly actions: HTMLElement;
  private readonly card: HTMLElement;
  private readonly toastEl: HTMLElement;
  /** The event log at the top right of a wide screen (GDD 21 rule 7b); made by `initLog`. */
  private log: EventLogView | null = null;
  /** The hand of cards, the card on the table and the enemy's bars (GDD 36). */
  readonly cards: HandView;
  /** Read aloud by a screen reader only: whose turn it is (GDD 24 rule 9). */
  private readonly live: HTMLElement;
  private readonly perfHint: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly focusBtn: HTMLButtonElement;
  private readonly screen: HTMLElement;
  /** Whether the interface is drawn dark (the sun/moon switches show it). */
  private dark = false;
  /** The chosen theme's interface rules, after the HUD's own. */
  private readonly themeStyle: HTMLStyleElement;
  private seats: SeatInfo[] = [];
  private palette: { director: string; players: { color: string; dark: string }[]; groups?: Theme['event_groups'] } | null = null;
  private items: TimelineItem[] = [];
  private rows: PlayerRow[] = [];
  /** Rows whose "+N" was opened: they show every visible attribute. */
  private readonly expanded = new Set<string>();
  private turnId: string | null = null;
  private openKey: string | null = null;
  private toastTimer = 0;
  private round = 0;
  /** The soundtrack banner (GDD 23 rule 5), and how long it has left on screen. */
  private readonly banner: HTMLElement;
  private bannerTimer = 0;
  /** The pause menu's music button and its slider (GDD 23 rule 7). */
  /** The music volume the note buttons show (0–1). */
  private musicLevel = 0;
  /** The level the mute button turns the music back on at: the last one above 0, else the default. */
  private musicRestore = 0;
  /** GDD 35 rule 13: per option of the card to answer, the players it may be given to. */
  private cardTargets: readonly (readonly CardTarget[] | null)[] = [];
  /** The players' step of a card, while open: the option and its players. */
  private targetStep: { option: number; list: readonly CardTarget[] } | null = null;
  private cardColor = '';
  private lastCard: Parameters<Hud['showCard']> | null = null;
  /** What the options' gamepad lines say now, to write them only when they change. */
  private padSeenKey = '';
  /** True while the options screen is open. */
  private options: 'menu' | 'pause' | null = null;
  /** The seat whose look panel is open in the lobby (GDD 31 rule 6b), its preview's stop, and the lobby it belongs to. */
  private lookSeat: number | null = null;
  private stopPreview: (() => number) | null = null;
  private lookLoadCancel: (() => void) | null = null;
  /** How far the preview had turned when a choice redrew the panel: the new one goes on from there. */
  private previewAngle: number | undefined;
  /** What the look panel works on: the lobby's seats, or the guest's own seat in its room. */
  private lookState: LookTarget | null = null;

  constructor(
    host: HTMLElement,
    private readonly cfg: GameConfig,
    private pack: Pack,
    private readonly tr: Translator,
    /** A pack text in the player's language. */
    private readonly read: (t: Text) => string,
    private readonly cb: HudCallbacks,
    /** The page's full-screen switch (rule 10e); a fake in the checks. */
    private readonly fs: FullscreenHost = pageFullscreen(),
  ) {
    const style = el('style', '', document.head);
    style.textContent = HUD_CSS + ONLINE_CSS + PICKER_CSS + SETUP_CSS + LOG_CSS + GAUGE_CSS + HAND_CSS + GHOST_CSS + PAD_CSS + MAIN_MENU_CSS;
    this.themeStyle = el('style', '', document.head);
    this.root = el('div', 'hud', host);
    // The left column: the players, and under them the turbo switch (systems-index, request 2).
    this.side = el('div', 'side', this.root);
    this.players = el('div', 'players', this.side);
    // "YOU" beside this device's player and "NOW" sliding to the player whose turn it is (playtest
    // of 2026-12-14: whose turn it is was not clear). Outside the rows, which are drawn again.
    this.youMark = el('span', 'mark you hidden', this.side);
    this.nowMark = el('span', 'mark now hidden', this.side);
    this.youMark.setAttribute('aria-hidden', 'true');
    this.nowMark.setAttribute('aria-hidden', 'true');
    new ResizeObserver(() => this.placeMarks()).observe(this.players);
    this.watchers = el('div', 'watchers hidden', this.side);
    this.turbo = el('button', 'turbo', this.side);
    this.turbo.addEventListener('click', () => this.cb.onTurbo());
    this.setTurbo('off');
    this.timeline = el('div', 'timeline', this.root);
    this.track = el('div', 'track', this.timeline);
    this.track.style.setProperty('--slide', `${cfg.screenTiming.timelineSlideSeconds}s`);
    // Shown again, resized or turned (phone): centre without sliding.
    new ResizeObserver(() => {
      this.centre(false);
      // "Back to focus" sits just above the timeline on a wide screen (playtest of 2026-12-14).
      this.root.style.setProperty('--tlh', `${this.timeline.offsetHeight}px`);
    }).observe(this.timeline);
    this.detail = el('div', 'detail hidden', this.root);
    this.die = el('div', 'die hidden', this.root);
    this.actions = el('div', 'actions', this.root);
    // The zone's height, for what sits above it on a phone: the message and "Back to focus" (rule 5).
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.root.style.setProperty('--zone', `${this.actions.offsetHeight}px`)).observe(this.actions);
    }
    this.roll = el('button', 'roll hidden', this.actions);
    this.roll.addEventListener('click', () => this.cb.onRoll());
    this.cards = new HandView(this.root, tr, option => this.cb.onChoose(option));
    this.card = el('div', 'card hidden', this.root);
    this.toastEl = el('div', 'toast hidden', this.root);
    // A screen reader hears the messages and the cards as they come (GDD 24 rule 9).
    this.toastEl.setAttribute('role', 'status');
    this.card.setAttribute('aria-live', 'polite');
    this.live = el('div', 'srlive', this.root);
    this.live.setAttribute('aria-live', 'assertive');
    this.perfHint = el('div', 'perfhint hidden', this.root);
    this.perfHint.setAttribute('role', 'status');
    setHtml(this.perfHint, html`<span></span><button class="on"></button><button class="no">✕</button>`);
    this.perfHint.querySelector('.on')!.addEventListener('click', () => { this.perfHint.classList.add('hidden'); this.cb.onPerformance(); });
    this.perfHint.querySelector('.no')!.addEventListener('click', () => this.perfHint.classList.add('hidden'));
    // The frame-rate display (GDD 27 rule 12), bottom right, off unless the options turn it on.
    this.fps = el('div', 'fps hidden', this.root);
    this.fps.setAttribute('aria-hidden', 'true');
    this.focusBtn = el('button', 'focus hidden', this.root);
    this.focusBtn.addEventListener('click', () => this.cb.onReturnFocus());
    this.screen = el('div', 'screen hidden', this.root);
    this.press = new PressGuard(this.screen);
    this.detail.addEventListener('click', () => this.closeDetail());
    // The game menu: a pause button top left, and its panel over the table (request 19).
    this.pauseBtn = el('button', 'pausebtn hidden', this.root);
    this.pauseBtn.addEventListener('click', () => this.cb.onPause());
    // Beside the pause button: the match's hour (GDD 19 rule 9) and the "i" of the match's settings.
    this.topInfo = el('div', 'topinfo hidden', this.root);
    this.clockChip = el('div', 'clockchip hidden', this.topInfo);
    this.teamChip = el('div', 'teamchip hidden', this.topInfo);
    this.raceChip = el('div', 'racechip hidden', this.topInfo);
    this.infoBtn = el('button', 'infobtn', this.topInfo);
    setHtml(this.infoBtn, html`${infoSvg()}${padGlyph('view')}`);
    this.infoBtn.addEventListener('click', () => this.cb.onMatchInfo());
    // Right of the "i": the full-screen switch, in a browser tab only (rule 10e).
    if (fullscreenOffered(this.fs)) this.bindFullscreen(el('button', 'fsbtn', this.topInfo));
    document.addEventListener('fullscreenchange', () => this.root.querySelectorAll<HTMLButtonElement>('.fsbtn').forEach(b => this.paintFullscreen(b)));
    this.info = el('div', 'screen sheet matchinfo hidden', this.root);
    this.info.setAttribute('role', 'dialog');
    this.info.setAttribute('aria-modal', 'true');
    this.info.addEventListener('click', e => { if (e.target === this.info) this.closeMatchInfo(); });
    this.nudge = el('div', 'nudge hidden', this.root);
    this.nudge.setAttribute('role', 'alert');
    this.menu = el('div', 'screen menu hidden', this.root);
    this.menu.setAttribute('role', 'dialog');
    this.menu.setAttribute('aria-modal', 'true');
    this.menu.setAttribute('aria-labelledby', 'pausetitle');
    setHtml(this.menu, html`<div class="panel"><h2 id="pausetitle"></h2>
      <p class="sub"></p>
      <p class="duration"></p>
      <button class="primary resume"></button>
      <button class="pauseall hidden"></button>
      <button class="options"></button>
      <button class="openroom hidden"></button>
      <p class="quitwarning" role="alert" hidden></p>
      <button class="quit"></button>
      <p class="help"></p>${this.uiToggle()}${this.musicQuick()}</div>`);
    this.bindUiToggle(this.menu);
    this.bindMusicQuick(this.menu);
    this.menu.querySelector('.resume')!.addEventListener('click', () => this.cb.onResume());
    this.menu.querySelector('.pauseall')!.addEventListener('click', () => this.cb.onPauseAll());
    this.menu.querySelector('.options')!.addEventListener('click', () => this.cb.onOptions());
    this.menu.querySelector('.openroom')!.addEventListener('click', () => this.cb.onOpenRoom());
    this.menu.querySelector('.quit')!.addEventListener('click', () => {
      const says = this.menu.querySelector<HTMLElement>('.quitwarning')!;
      if (this.quitWarning === null || !says.hidden) { this.cb.onQuit(); return; }
      // The first press says what is lost, the second leaves (GDD 33 rule 8).
      says.textContent = this.quitWarning;
      says.hidden = false;
      this.menu.querySelector('.quit')!.textContent = this.tr.t('ghost_quit_sure');
    });
    // The soundtrack banner: badge, title, artist, album (GDD 23 rule 5); last, so it is on top.
    this.banner = el('div', 'trackbanner', this.root);
    this.banner.setAttribute('role', 'status');
    this.banner.style.setProperty('--slide', `${cfg.screenTiming.trackBannerSlideSeconds}s`);
    setHtml(this.banner, html`<span class="tb-badge">${noteSvg()}</span><span class="tb-text"><b class="tb-title"></b><span class="tb-artist"></span><span class="tb-album"></span></span><span class="tb-tag" aria-hidden="true"></span>`);
    this.relabel();
  }

  /**
   * Writes the interface's fixed texts in the current language: at the start, and again when the
   * player changes it (GDD 5, rule 1). A screen is drawn anew by whoever shows it, and so is what
   * a match has on the table: here only what it left written is forgotten, or it would seem up to date.
   */
  relabel(): void {
    const t = this.tr.t.bind(this.tr);
    const say = (from: HTMLElement, sel: string, key: string): void => { from.querySelector(sel)!.textContent = t(key); };
    const name = (b: HTMLElement, key: string): void => { b.setAttribute('aria-label', t(key)); b.title = t(key); };
    setHtml(this.roll, html`${dieSvg(5, '#6b5844')}<span>${t('roll')}</span>${keyHint(t('roll_hint'), 'confirm')}`);
    say(this.perfHint, 'span', 'perf_hint');
    say(this.perfHint, '.on', 'perf_hint_on');
    this.perfHint.querySelector('.no')!.setAttribute('aria-label', t('perf_hint_close'));
    this.focusBtn.textContent = t('back_to_focus');
    setHtml(this.pauseBtn, html`${pauseSvg()}${keyHint(t('pause_hint'), 'start')}`);
    name(this.pauseBtn, 'pause');
    name(this.infoBtn, 'info_open');
    say(this.menu, '.pauseall', 'pause_all');
    say(this.menu, '.options', 'pause_options');
    say(this.menu, '.openroom', 'pause_room');
    say(this.menu, '.quit', 'quit_to_menu');
    setHtml(this.menu.querySelector<HTMLElement>('.help')!, keyText(t('pause_help'), t('pause_help_pad')));
    name(this.menu.querySelector<HTMLElement>('.musicbtn')!, 'music_quick');
    this.menu.querySelector('.musicpop')!.setAttribute('aria-label', t('music_quick'));
    this.menu.querySelector('.musicpop input')!.setAttribute('aria-label', t('options_music'));
    this.paintMusicQuick(this.menu);
    this.root.querySelectorAll<HTMLButtonElement>('.uitoggle').forEach(b => this.paintUiToggle(b));
    this.root.querySelectorAll<HTMLButtonElement>('.fsbtn').forEach(b => this.paintFullscreen(b));
    say(this.banner, '.tb-tag', 'music_tag');
    this.setTurbo(this.turbo.dataset.speed as Speed, !this.turbo.hidden);
    this.cards.relabel();
    this.log?.relabel();
    const watching = Number(this.watchers.dataset.n ?? 0);
    delete this.watchers.dataset.n;
    this.setSpectators(watching);
    for (const chip of [this.clockChip, this.teamChip, this.raceChip]) { delete chip.dataset.time; delete chip.dataset.key; }
    // Made again when they are next asked for; a message that is passing is let go.
    this.resumeEl?.remove();
    this.resumeEl = null;
    this.setNudge(null);
    this.toastTimer = 0;
    this.toastEl.classList.add('hidden');
  }

  /**
   * A new track starts (GDD 23 rule 5): the banner slides in, stays, and slides out the way
   * it came. On a wide screen it shows title, artist and album; on a phone only the title.
   */
  showTrack(info: TrackInfo): void {
    this.banner.querySelector('.tb-title')!.textContent = info.title;
    this.banner.querySelector('.tb-artist')!.textContent = info.artist;
    this.banner.querySelector('.tb-album')!.textContent = info.album ?? '';
    this.banner.classList.toggle('noalbum', !info.album);
    this.banner.classList.add('in');
    const t = this.cfg.screenTiming;
    this.bannerTimer = t.trackBannerSlideSeconds + t.trackBannerHoldSeconds;
  }

  /** True while the soundtrack banner is in (or sliding in). */
  get trackShown(): boolean { return this.banner.classList.contains('in'); }

  /** The music volume the note buttons (main menu, pause) show, `v` 0–1: their sliders and words. */
  setMusicQuick(v: number): void {
    this.musicLevel = v;
    if (v > 0) this.musicRestore = v;
    this.root.querySelectorAll<HTMLElement>('.musicbtn').forEach(b => this.paintMusicQuick(b.parentElement!));
  }

  /** The music volume the mute button turns on at when no level above 0 was seen (config default). */
  setMusicDefault(v: number): void { if (this.musicRestore === 0) this.musicRestore = v; }

  /** The note button and its music slider, left of the sun/moon switch (GDD 23 rule 7). */
  private musicQuick(): SafeHtml {
    const t = this.tr.t.bind(this.tr);
    return html`<button class="musicbtn" aria-expanded="false" aria-label="${t('music_quick')}" title="${t('music_quick')}">${noteSvg()}</button>
      <div class="musicpop hidden" role="group" aria-label="${t('music_quick')}">
        <input type="range" min="0" max="100" step="5" aria-label="${t('options_music')}"><output></output>
        <button class="musicmute" aria-pressed="false"></button>
      </div>`;
  }

  private bindMusicQuick(parent: HTMLElement): void {
    const btn = parent.querySelector<HTMLButtonElement>('.musicbtn')!, pop = parent.querySelector<HTMLElement>('.musicpop')!;
    btn.addEventListener('click', () => {
      const open = pop.classList.toggle('hidden') === false;
      btn.setAttribute('aria-expanded', String(open));
      if (open) pop.querySelector('input')!.focus();
    });
    pop.querySelector('input')!.addEventListener('input', e => {
      const v = Number((e.target as HTMLInputElement).value) / 100;
      this.setMusicQuick(v);
      this.cb.onVolume('music_volume', v);
    });
    pop.querySelector('.musicmute')!.addEventListener('click', () => {
      const v = this.musicLevel > 0 ? 0 : this.musicRestore;
      this.setMusicQuick(v);
      this.cb.onVolume('music_volume', v);
    });
    this.paintMusicQuick(parent);
  }

  private paintMusicQuick(parent: HTMLElement): void {
    const v = this.musicLevel;
    parent.querySelector<HTMLInputElement>('.musicpop input')!.value = String(Math.round(v * 100));
    parent.querySelector('.musicpop output')!.textContent = v > 0 ? this.tr.t('options_percent', { value: Math.round(v * 100) }) : this.tr.t('music_off');
    parent.querySelector('.musicbtn')!.classList.toggle('off', v === 0);
    const mute = parent.querySelector<HTMLElement>('.musicmute')!, label = this.tr.t(v > 0 ? 'music_mute' : 'music_unmute');
    mute.setAttribute('aria-pressed', String(v === 0));
    mute.setAttribute('aria-label', label);
    mute.title = label;
    setHtml(mute, speakerSvg(v === 0));
  }

  /**
   * "Opzioni" (GDD 23 rule 6): the general, music and effects volumes and the mute, saved as
   * they move. Opened from the main menu, or from the pause menu over the paused match.
   */
  showOptions(view: OptionsView, from: 'menu' | 'pause'): void {
    const t = this.tr.t.bind(this.tr);
    this.options = from;
    if (from === 'pause') this.menu.classList.add('hidden');
    const row = (kind: VolumeKind, label: string): SafeHtml => {
      const v = Math.round(view[kind] * 100);
      return html`<label class="vol"><span>${label}</span><input type="range" min="0" max="100" step="5" value="${v}" data-kind="${kind}"><output>${t('options_percent', { value: v })}</output></label>`;
    };
    const toggle = (kind: GraphicsKind, label: string, hint: string): SafeHtml =>
      html`<label class="toggle"><input type="checkbox" data-kind="${kind}"${view[kind] ? ' checked' : ''}><span>${label}<small>${hint}</small></span></label>`;
    setHtml(this.screen, html`
      <div class="panel framed optionspanel" role="dialog" aria-modal="true" aria-label="${t('options_title')}">
        ${topBar(t('back'), t('options_title'))}
        <div class="optcols"><div class="optcol">
        <section><h2 class="lang">${globeSvg()}${t('options_language')}</h2>
        <label class="langpick pick"><span>${t('options_language_pick')}</span><select><option value=""${view.language.chosen === null ? ' selected' : ''}>${t('options_language_auto', { language: view.language.browser })}</option>${view.language.all.map(l =>
          html`<option value="${l.id}" lang="${l.id}"${l.id === view.language.chosen ? ' selected' : ''}>${l.name}</option>`)}</select></label></section>
        <section><h2>${t('options_audio')}</h2>
        ${row('volume', t('options_volume'))}
        ${row('music_volume', t('options_music'))}
        ${row('sfx_volume', t('options_sfx'))}
        <label class="mute"><input type="checkbox"${view.muted ? ' checked' : ''}><span>${t('options_mute')}</span><kbd>${t('options_mute_hint')}</kbd></label></section>
        <section><h2>${t('options_graphics')}</h2>
        ${toggle('performance', t('options_performance'), t('options_performance_hint'))}
        ${toggle('show_fps', t('options_show_fps'), t('options_show_fps_hint'))}
        ${view.miniatures ? html`<label class="miniaturepick pick"><span>${t('options_miniatures')}</span><select>${MINIATURE_STYLES.map(style =>
          html`<option value="${style}"${style === view.miniatures ? ' selected' : ''}>${t(`options_miniatures_${style}`)}</option>`)}</select></label>` : ''}
        <label class="shotpick pick"><span>${t('options_shots')}<small>${t('options_shots_hint')}</small></span><select>${SHOT_FREQUENCIES.map(f =>
          html`<option value="${f}"${f === view.camera_shots ? ' selected' : ''}>${t(`options_shots_${f}`)}</option>`)}</select></label></section>
        </div><div class="optcol">
        <section><h2>${t('options_access')}</h2>
        ${this.accessRows(view)}</section>
        <section><h2>${t('options_pad')}</h2>
        <label class="padpick pick"><span>${t('options_pad_style')}</span><select>${(['auto', 'xbox', 'playstation', 'nintendo'] as const).map(s =>
          html`<option value="${s}"${s === view.pad.style ? ' selected' : ''}>${t(`pad_style_${s}`)}</option>`)}</select></label>
        <div class="padseen"></div>
        <ul class="padlegend bypad">${['confirm', 'back', 'move', 'answers', 'turbo', 'log', 'info', 'start', 'view', 'focus'].map(k => html`<li>${padText(t(`pad_does_${k}`))}</li>`)}</ul></section>
        </div></div>
        <p class="help">${keyText(t('options_help'), t('options_help_pad'))}</p>
      </div>`);
    this.screen.querySelectorAll<HTMLInputElement>('.vol input').forEach(input => input.addEventListener('input', () => {
      const v = Number(input.value) / 100;
      input.nextElementSibling!.textContent = t('options_percent', { value: Math.round(v * 100) });
      this.cb.onVolume(input.dataset.kind as VolumeKind, v);
    }));
    this.screen.querySelector<HTMLInputElement>('.mute input')!.addEventListener('change', e => this.cb.onMute((e.target as HTMLInputElement).checked));
    this.screen.querySelectorAll<HTMLInputElement>('.toggle:not(.access) input').forEach(input => input.addEventListener('change', () => {
      this.cb.onGraphics(input.dataset.kind as GraphicsKind, input.checked);
    }));
    this.screen.querySelectorAll<HTMLSelectElement>('.access select').forEach(sel => sel.addEventListener('change', () => {
      const k = sel.dataset.kind!;
      this.cb.onAccess({ [k]: k === 'reduce_motion' ? sel.value : Number(sel.value) } as AccessPatch);
    }));
    this.screen.querySelectorAll<HTMLInputElement>('.access input').forEach(input => input.addEventListener('change', () => {
      this.cb.onAccess({ [input.dataset.kind!]: input.checked } as AccessPatch);
    }));
    this.screen.querySelector<HTMLSelectElement>('.shotpick select')!.addEventListener('change', e => this.cb.onShots((e.target as HTMLSelectElement).value as ShotFrequency));
    this.screen.querySelector<HTMLSelectElement>('.miniaturepick select')?.addEventListener('change', e => this.cb.onMiniatures((e.target as HTMLSelectElement).value as MiniatureStyle));
    this.screen.querySelector<HTMLSelectElement>('.padpick select')!.addEventListener('change', e => this.cb.onPadStyle((e.target as HTMLSelectElement).value as PadChoice));
    this.screen.querySelector<HTMLSelectElement>('.langpick select')!.addEventListener('change', e => this.cb.onLanguage((e.target as HTMLSelectElement).value || null));
    this.screen.querySelector('.back')!.addEventListener('click', () => this.cb.onOptionsBack());
    this.padSeenKey = '';
    this.setPadSeen(view.pad.seen);
    this.screen.classList.remove('hidden');
    this.screen.querySelector<HTMLInputElement>('.vol input')!.focus();
  }

  /** The focus on the language list, where the player left it: a change draws the options again. */
  focusLanguage(): void { this.screen.querySelector<HTMLElement>('.langpick select')?.focus(); }

  /**
   * The options' lines on the gamepad (GDD 24 rule 7f): its name and what is pressed on it now, or
   * why there may be none. Nothing with the options closed.
   */
  setPadSeen(p: PadSeenView): void {
    const box = this.options ? this.screen.querySelector<HTMLElement>('.padseen') : null, key = `${p.name}|${p.standard}|${p.pressed}`;
    if (!box || key === this.padSeenKey) return;
    this.padSeenKey = key;
    const t = this.tr.t.bind(this.tr);
    setHtml(box, p.name === null
      ? html`<p>${t('pad_none')}</p>${isSecureContext ? '' : html`<p class="padwarn">${t('pad_insecure')}</p>`}`
      : html`<p><b>${p.name}</b></p>${p.standard ? '' : html`<p class="padwarn">${t('pad_unmapped')}</p>`}<p>${p.pressed ? t('pad_pressed', { buttons: p.pressed }) : t('pad_pressed_none')}</p>`);
  }

  /** The options' accessibility rows (GDD 24): text size, motion, colours, reading time, contrast. */
  private accessRows(view: OptionsView): SafeHtml {
    const t = this.tr.t.bind(this.tr);
    const a = view.access;
    const pick = (kind: string, label: string, opts: [string, string][], cur: string): SafeHtml =>
      html`<label class="access pick"><span>${label}</span><select data-kind="${kind}">${opts.map(([v, l]) =>
        html`<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`)}</select></label>`;
    const flag = (kind: 'colorblind' | 'high_contrast', label: string, hint: string): SafeHtml =>
      html`<label class="access toggle"><input type="checkbox" data-kind="${kind}"${a[kind] ? ' checked' : ''}><span>${label}<small>${hint}</small></span></label>`;
    const pct = (x: number): string => t('options_percent', { value: Math.round(x * 100) });
    return html`
      ${pick('text_scale', t('options_text_scale'), view.choices.textScales.map(x => [String(x), pct(x)]), String(a.text_scale))}
      ${pick('reading_scale', t('options_reading'), view.choices.readingScales.map(x => [String(x), t('options_times', { value: x })]), String(a.reading_scale))}
      ${pick('reduce_motion', t('options_motion'), [['auto', t('options_motion_auto')], ['on', t('options_motion_on')], ['off', t('options_motion_off')]], a.reduce_motion)}
      ${flag('colorblind', t('options_colorblind'), t('options_colorblind_hint'))}
      ${flag('high_contrast', t('options_contrast'), t('options_contrast_hint'))}`;
  }

  /**
   * The accessibility look (GDD 24 rules 2, 3, 6): the text size, reduced motion and high
   * contrast, as attributes on the HUD's root that the styles read.
   */
  setAccess(textScale: number, reduceMotion: boolean, highContrast: boolean): void {
    this.root.style.setProperty('--text-scale', String(textScale));
    this.root.toggleAttribute('data-big', textScale !== 1);
    this.root.toggleAttribute('data-still', reduceMotion);
    this.root.toggleAttribute('data-contrast', highContrast);
  }

  /** Where the open options screen came from, or null when it is closed. */
  get optionsFrom(): 'menu' | 'pause' | null { return this.options; }

  /** Closes the options screen opened over the pause menu, back to that menu. */
  closeOptions(): void {
    this.options = null;
    this.hideScreen();
  }

  /** Shows the pause menu, or hides it with null. The focus moves only when it has to. */
  showPauseMenu(view: PauseView | null): void {
    const t = this.tr.t.bind(this.tr), find = (s: string): HTMLElement => this.menu.querySelector<HTMLElement>(s)!;
    const fresh = !this.pauseMenuShown;
    this.menu.classList.toggle('hidden', !view);
    this.quitWarning = view?.challenge ?? null;
    find('.quitwarning').hidden = true;
    find('.quit').textContent = t('quit_to_menu');
    find('.musicpop').classList.add('hidden');
    find('.musicbtn').setAttribute('aria-expanded', 'false');
    if (!view) { if (this.options === 'pause') this.closeOptions(); return; }
    const { all } = view;
    find('h2').textContent = t(all ? 'pause_all_title' : 'pause_title');
    find('.sub').textContent = t(all ? `pause_all_${all}` : view.challenge !== null ? 'pause_challenge' : view.stopped ? 'pause_stopped' : 'pause_running');
    find('.duration').textContent = t('match_duration', { time: formatDuration(view.seconds) });
    find('.resume').textContent = t(all ? 'resume_all' : 'resume');
    // Only the host takes a match paused for everyone up again (GDD 28 rule 4).
    find('.resume').classList.toggle('hidden', all === 'guest');
    find('.help').classList.toggle('hidden', all === 'guest');
    find('.pauseall').classList.toggle('hidden', !view.offerAll);
    find('.openroom').classList.toggle('hidden', !view.room);
    const at = document.activeElement;
    if (fresh || !at || !this.menu.contains(at) || at.classList.contains('hidden')) find(all === 'guest' ? '.options' : '.resume').focus();
  }

  /**
   * The match paused for everyone, or about to go on (GDD 28 rules 5 and 7): the cards, the
   * answers and the log, which tells the question too, are off the screen; `count` is the
   * countdown's number, null while there is none; with `host` the countdown can be stopped.
   */
  setHeld(on: boolean, count: number | null = null, host = false): void {
    this.root.toggleAttribute('data-held', on);
    if (count === null) { this.resumeEl?.classList.add('hidden'); return; }
    if (!this.resumeEl) {
      this.resumeEl = el('div', 'screen resuming', this.root);
      setHtml(this.resumeEl, html`<div class="panel"><small>${this.tr.t('resume_in')}</small><span class="num" role="timer" aria-live="polite"></span>
        <button class="pauseall">${this.tr.t('pause_all')}</button></div>`);
      this.resumeEl.querySelector('.pauseall')!.addEventListener('click', () => this.cb.onPauseAll());
    }
    this.resumeEl.querySelector('.pauseall')!.classList.toggle('hidden', !host);
    this.resumeEl.classList.remove('hidden');
    const num = this.resumeEl.querySelector('.num')!, text = String(count);
    if (num.textContent !== text) num.textContent = text;
  }

  /** True while the pause menu is open. */
  get pauseMenuShown(): boolean { return !this.menu.classList.contains('hidden'); }

  /**
   * The pack theme's colours: the director's grey, the players' colours (GDD 2, rule 9)
   * and the theme's own looks of the event groups (GDD 32, rule 2b).
   */
  setPalette(director: string, players: { color: string; dark: string }[], groups?: Theme['event_groups']): void {
    this.palette = { director, players, groups };
  }

  /** Sets the seats of a new match and clears the table UI. */
  setSeats(seats: SeatInfo[]): void {
    this.seats = seats;
    this.items = [];
    this.openKey = null;
    this.hideCard();
    this.closeDetail();
    this.die.classList.add('hidden');
  }

  /** A seat for a player who came in mid-match (GDD 1 rule 18), keeping everything on screen. */
  addSeat(seat: SeatInfo): void {
    if (!this.seats.some(s => s.id === seat.id)) this.seats = [...this.seats, seat];
  }

  /** Shows or hides the in-match parts (players, timeline, the event log). */
  showTable(on: boolean): void {
    for (const e of [this.side, this.timeline, this.pauseBtn, this.topInfo]) e.classList.toggle('hidden', !on);
    this.log?.show(on);
    if (!on) this.closeMatchInfo();
    this.clockChip.classList.toggle('hidden', !on || !this.clockShown);
    this.teamChip.classList.toggle('hidden', !on || !this.teamShown);
    this.raceChip.classList.toggle('hidden', !on || !this.raceShown);
    if (!on) { this.showPauseMenu(null); this.setHeld(false); }
    if (!on) { this.roll.classList.add('hidden'); this.focusBtn.classList.add('hidden'); this.die.classList.add('hidden'); this.clearAnswers(); this.cards.hide(); this.cards.clear(); this.cards.setEnemy(null); }
  }

  // ── Screens ──────────────────────────────────────────────────────────────────────

  /**
   * The main menu (GDD 22, request of 2026-12-06): the way into everything else. Today a new
   * local match and the credits; later online matches, scores, packs loaded on the fly.
   */
  showMainMenu(view: MenuView): void {
    const t = this.tr.t.bind(this.tr);
    this.options = null;
    const title = view.presents
      ? html`<p class="presents">${t('menu_presents')}</p><h1 data-text="${view.packName}" data-long="${titleLength(view.packName)}">${view.packName}</h1>`
      : html`<h1 data-text="Open Oca" data-long="0">Open Oca</h1>`;
    // The title already names the pack ("Open Oca", or the pack under "Open Oca presents"):
    // a chooser shows only when there is more than one pack to choose from.
    const packs = view.packs.length > 1
      ? html`<select class="pack" aria-label="${t('lobby_pack')}">${view.packs.map(p => html`<option value="${p.id}"${p.id === view.packId ? ' selected' : ''}>${p.name}</option>`)}</select>`
      : '';
    setHtml(this.screen, html`
      <div class="panel title mainmenu">
        <header class="lid"><canvas class="lidphoto" aria-hidden="true"></canvas>${title}<p class="sub">${view.subtitle ?? t('title_subtitle')}</p></header>
        <div class="menubody">
        <nav class="entries">
          <button class="primary newlocal">${t('menu_new_local')}</button>
          <button class="primary toonline">${t('menu_online')}</button>
          ${view.myGhosts ? html`<button class="entry myghostsbtn">${t('ghost_mine')}</button>` : ''}
          <button class="entry tooptions">${t('menu_options')}</button>
          <button class="menunotes${view.notes.length ? '' : ' hidden'}">${view.notes.join(' · ')}</button>
          <button class="entry toloadpack">${t('menu_load_pack')}</button>
          <button class="entry tocredits">${t('menu_credits')}</button>
        </nav>
        ${packs ? html`<div class="packarea">${packs}</div>` : ''}
        ${view.packProblems.length ? html`<div class="packproblems" role="alert"><b>${t('lobby_pack_invalid')}</b><ul>${view.packProblems.map(p => html`<li>${p}</li>`)}</ul></div>` : ''}
        ${view.packWarnings.length ? html`<div class="packproblems warnings"><b>${t('pack_warnings')}</b><ul>${view.packWarnings.map(p => html`<li>${p}</li>`)}</ul></div>` : ''}
        <p class="help">${keyText(t('menu_help'), t('menu_help_pad'))}</p>
        </div>
        <footer class="boxside">
          <p class="inside">${this.boxFacts(view)}</p>
          <p class="version">${t('game_version', { version: this.cfg.gameVersion })}${view.debug ? html` · <b class="debugon">${t('debug_on')}</b>` : ''}</p>
        </footer>
        ${this.uiToggle()}${this.musicQuick()}
      </div>`);
    this.screen.querySelector('.mainmenu .version')!.addEventListener('click', () => this.cb.onVersionTap());
    this.bindUiToggle(this.screen);
    this.bindMusicQuick(this.screen);
    this.screen.querySelector('.newlocal')!.addEventListener('click', () => this.cb.onNewLocal());
    this.screen.querySelector('.toonline')!.addEventListener('click', () => this.cb.onOnline());
    this.screen.querySelector('.myghostsbtn')?.addEventListener('click', () => this.cb.onMyGhosts());
    this.screen.querySelector('.tocredits')!.addEventListener('click', () => this.cb.onCredits());
    this.screen.querySelector('.tooptions')!.addEventListener('click', () => this.cb.onOptions());
    this.screen.querySelector('.mainmenu .menunotes')!.addEventListener('click', () => this.cb.onOptions());
    this.screen.querySelector<HTMLSelectElement>('.mainmenu .pack')?.addEventListener('change', e => this.cb.onPack((e.target as HTMLSelectElement).value));
    this.screen.querySelector('.toloadpack')!.addEventListener('click', () => this.cb.onLoadPackScreen());
    this.screen.classList.remove('hidden');
  }

  /** What the pack holds, for the box's side: players, modes, themes. One mode or one theme is not worth saying. */
  private boxFacts(view: MenuView): string {
    const t = this.tr.t.bind(this.tr);
    const { players: [min, max], modes, themes } = view.inside;
    return [
      min === max ? t('menu_box_players_one', { n: max }) : t('menu_box_players', { min, max }),
      ...(modes > 1 ? [t('menu_box_modes', { n: modes })] : []),
      ...(themes > 1 ? [t('menu_box_themes', { n: themes })] : []),
    ].join(' · ');
  }

  /** Redraws the main menu's note under "Options" (GDD 22 rule 5e), when the menu is on screen. */
  setMenuNotes(notes: readonly string[]): void {
    const line = this.screen.querySelector<HTMLElement>('.mainmenu .menunotes');
    if (!line) return;
    const text = notes.join(' · ');
    if (line.textContent !== text) line.textContent = text;
    line.classList.toggle('hidden', notes.length === 0);
  }

  /**
   * "Carica un pack" (GDD 22 rule 5b): two ways a pack comes in, side by side. "Da un file"
   * works: the "Choose a zip" button or a zip dropped on the screen goes to `onLoadPack`,
   * and the column says "Opening…" meanwhile. "Da un link" is still coming.
   */
  showLoadPack(): void {
    const t = this.tr.t.bind(this.tr);
    setHtml(this.screen, html`
      <div class="panel framed loadpackpanel">
        ${topBar(t('back'), t('loadpack_title'))}
        <p class="sub">${t('loadpack_intro')}</p>
        <div class="ways">
          <section class="fromdisk">
            <h2>${t('loadpack_disk_title')}</h2>
            <p>${t('loadpack_disk_body')}</p>
            <button class="primary pickzip">${t('loadpack_disk_pick')}</button>
            <input type="file" accept=".zip,application/zip" aria-label="${t('loadpack_disk_pick')}">
          </section>
          <section class="fromurl">
            <h2>${t('loadpack_url_title')} <span class="soon">${t('loadpack_soon')}</span></h2>
            <p>${t('loadpack_url_body')}</p><code>${t('loadpack_url_example')}</code>
          </section>
        </div>
        <p class="help">${keyText(t('credits_help'), t('credits_help_pad'))}</p>
      </div>`);
    const column = this.screen.querySelector<HTMLElement>('.fromdisk')!;
    const input = column.querySelector<HTMLInputElement>('input[type=file]')!;
    const take = (file: File | undefined): void => {
      if (!file) return;
      const busy = document.createElement('p');
      busy.className = 'opening';
      busy.setAttribute('role', 'status');
      busy.textContent = t('loadpack_disk_opening');
      column.querySelector('.pickzip')!.replaceWith(busy);
      this.cb.onLoadPack(file);
    };
    column.querySelector('.pickzip')!.addEventListener('click', () => input.click());
    input.addEventListener('change', () => take(input.files?.[0]));
    // Dropping a zip anywhere on the screen does the same; the column lights up while it is over
    // it. Set as properties, so showing this screen again replaces them; once the column is gone
    // they only keep the browser from opening a dropped file in place of the game.
    const scr = this.screen;
    scr.ondragover = e => { e.preventDefault(); if (column.isConnected) column.classList.add('over'); };
    scr.ondragleave = e => { if (!scr.contains(e.relatedTarget as Node | null)) column.classList.remove('over'); };
    scr.ondrop = e => { e.preventDefault(); column.classList.remove('over'); if (column.isConnected && column.querySelector('.pickzip')) take(e.dataTransfer?.files[0]); };
    this.screen.querySelector('.back')!.addEventListener('click', () => this.cb.onBack());
    this.screen.classList.remove('hidden');
  }

  /** "Crediti & Readme": what the game is, where its code lives, what it is made with. */
  showCredits(pack: PackCredit, music: readonly TrackCredit[] = []): void {
    const t = this.tr.t.bind(this.tr);
    const url = this.cfg.sourceUrl;
    // The soundtrack's authors, with the licence and the page each track comes from (GDD 23 rule 8).
    const tracks = music.map(m => {
      const line = t('credits_track', { title: m.title, artist: m.artist, album: m.album ? t('credits_album', { album: m.album }) : '', license: m.license });
      const link = m.source ? html` <a href="${m.source}" target="_blank" rel="noopener noreferrer">${m.source.replace(/^https:\/\//, '')}</a>` : '';
      return html`<li>${line}${link}</li>`;
    });
    // Two columns (playtest of 2026-12-14): the game on the left, the pack on the right; one
    // under the other on a phone. The pack's soundtrack runs under both, in two columns of its
    // own: with nine tracks (2026-12-21) the panel would not fit a 720 px screen otherwise.
    setHtml(this.screen, html`
      <div class="panel framed creditspanel">
        ${topBar(t('back'), t('credits_title'))}
        <div class="creditcols">
          <section class="game"><h2>Open Oca</h2>
            <p class="readme">${t('credits_readme')}</p>
            <p><a class="source" href="${url}" target="_blank" rel="noopener noreferrer">${t('credits_source')}</a><br><small>${url}</small></p>
            <p class="sub">${t('credits_made')}<br><span class="sounds">${t('credits_sounds')} <a href="https://kenney.nl" target="_blank" rel="noopener noreferrer">kenney.nl</a></span><br>${t('credits_font')}</p>
            <p class="version">${t('game_version', { version: this.cfg.gameVersion })}</p>
          </section>
          <section class="pack"><h2>${t('credits_pack_title')}</h2>
            <p class="packname"><b>${pack.name}</b> <small>${t('credits_pack_version', { version: pack.version })}</small></p>
            ${pack.authors.length ? html`<p class="authors">${t('credits_authors', { names: pack.authors.join(', ') })}</p>` : ''}
            ${pack.description ? html`<p class="about">${pack.description}</p>` : ''}
            <p class="license">${t('credits_license', { license: pack.license })}</p>
          </section>
          ${tracks.length ? html`<section class="soundtrack"><h2>${t('credits_music')}</h2><ul class="music">${tracks}</ul></section>` : ''}
        </div>
        <p class="help">${keyText(t('credits_help'), t('credits_help_pad'))}</p>
      </div>`);
    this.screen.querySelector('.back')!.addEventListener('click', () => this.cb.onBack());
    this.screen.classList.remove('hidden');
  }

  /**
   * The lobby (system 31): two columns on a wide screen, the players on the left and the
   * match options (turbo, theme) on the right, one under the other on a phone; "Gioca" in
   * its own row at the bottom, under both. Redrawn after each change.
   */
  showLobby(setup: MatchSetup, view: LobbyView): void {
    const t = this.tr.t.bind(this.tr);
    const levels: AiLevel[] = ['easy', 'normal', 'hard'];
    // GDD 31 rule 3 (decision of 2026-12-20): only the taken seats show, each row with the same
    // places from the right: ✕ to empty it, the pill (on this device ↔ AI), the AI's level left of it.
    const rows = setup.seats.flatMap((x, i) => {
      if (x.kind === 'empty') return [];
      const c = view.looks[i];
      const level = x.kind === 'ai'
        ? html`<select class="level" data-i="${i}" aria-label="${t('lobby_level')}">${levels.map(l => html`<option value="${l}"${l === x.aiLevel ? ' selected' : ''}>${t(`ai_${l}`)}</option>`)}</select>`
        : '';
      // A guest's seat (GDD 6 rule 4b): its name is the guest's; its ✕ frees it, the guest goes back to the bar.
      const kind = x.kind === 'online'
        ? html`<span class="kind online">${t('seat_online')}</span>`
        : html`<button class="kind" data-i="${i}">${t(`seat_${x.kind}`)}</button>`;
      const clear = i === 0
        ? html`<span class="clear" aria-hidden="true"></span>`
        : html`<button class="clear${x.kind === 'online' ? ' free' : ''}" data-i="${i}" aria-label="${t(x.kind === 'online' ? 'room_free_seat' : 'lobby_clear_seat', { name: x.name })}" title="${t(x.kind === 'online' ? 'room_free_seat' : 'lobby_clear_seat', { name: x.name })}">✕</button>`;
      // GDD 31 rule 6b: the pawn opens the look panel of its seat; a guest's seat is the guest's to choose.
      const pawn = view.lookPicker && x.kind !== 'online'
        ? html`<button class="look" data-i="${i}" aria-label="${t('look_open', { name: x.name })}" title="${t('look_open', { name: x.name })}">${pawnIcon(c.styleIndex, c.color, c.dark, c.photo)}${pencilSvg()}</button>`
        : pawnIcon(c.styleIndex, c.color, c.dark, c.photo);
      // A ghost challenge has one seat, a player's (GDD 33 rule 1): the pawn and the name alone, nothing to switch or to empty.
      return [html`<li class="seat k-${x.kind}${view.challenge ? ' solo' : ''}" style="--c:${c.color}">
        ${pawn}
        <input class="name" data-i="${i}" value="${view.challenge?.named === false ? '' : x.name}" maxlength="16" aria-label="${t('lobby_name')}"${view.challenge ? html` placeholder="${t('join_name_hint')}"` : ''}${x.kind === 'online' ? ' disabled' : ''}>
        ${view.challenge ? '' : html`${winsBadge(view.wins[i] ?? 0, t)}<span class="levelslot">${level}</span>${kind}${clear}`}</li>`];
    });
    // Under the list: "Add a player" takes the first empty seat; online, the host can seat a guest of the bar there (GDD 6 rule 4b).
    const free = setup.seats.findIndex(x => x.kind === 'empty');
    const present = view.room?.bar.present ?? [];
    const assign = view.room && free >= 0 && present.length
      ? html`<select class="assign" data-i="${free}" aria-label="${t('room_assign')}"><option value="">${t('room_assign')}</option>${present.map(g => html`<option value="${g.id}">${g.name}</option>`)}</select>`
      : '';
    const addRow = view.canAdd || assign
      ? html`<div class="addrow">${view.canAdd ? html`<button class="entry addseat">＋ ${t('lobby_add_seat')}</button>` : ''}${assign}</div>`
      : '';
    // GDD 14 rule 17: the theme says how many events it brings ("Carta di riso · 25 eventi").
    const named = (th: LobbyView['themes'][number]): string => `${th.name} · ${t(th.events === 1 ? 'lobby_events_one' : 'lobby_events', { n: th.events })}`;
    const themes = view.themes.length > 1
      ? html`<label class="row"><span>${t('lobby_theme')}</span><select class="theme"><option value="${RANDOM_THEME}"${setup.theme === RANDOM_THEME ? ' selected' : ''}>${t('theme_random')}</option>${view.themes.map(th => html`<option value="${th.id}"${th.id === setup.theme ? ' selected' : ''}>${named(th)}</option>`)}</select></label>`
      : html`<p class="row"><span>${t('lobby_theme')}</span><b>${view.themes[0] ? named(view.themes[0]) : ''}</b></p>`;
    // GDD 31 rule 1b: Mode and Ruleset (or the playlist) were chosen in the first step; "Change" goes back to it.
    const pl = view.playlist;
    const rotation = pl
      ? html`<div class="row playlistrow"><span>${pl.how}</span><ol class="matches">${pl.matches.map(m => html`<li>${m}</li>`)}</ol></div>`
      : '';
    // Only what the player may change shows: a theme the Ruleset fixes, or one theme alone, is not a choice.
    const themeRow = pl || view.themes.length < 2 ? '' : themes;
    // Redrawn after each change: it stays where the player was working, not back at the top.
    const wasLobby = !this.screen.classList.contains('hidden') && this.screen.querySelector('.lobby:not(.picker)') !== null;
    const controls = view.challenge ? 'ghost_controls' : view.online ? 'title_controls_online' : 'title_controls';
    const draw = (): void => setHtml(this.screen, html`
      <div class="panel lobby framed">
        ${topBar(t('back'), t(view.challenge ? 'ghost_new' : view.online ? 'lobby_title_online' : 'lobby_title'))}
        ${view.room ? roomBar(view.room.bar, t) : ''}
        <div class="chosenrow">${tablePicture(view.chosen.tables, view.photo)}<div class="chosenwords"><b class="chosen">${view.chosen.title}</b>${view.chosen.detail ? html` <span>${view.chosen.detail}</span>` : ''} ${view.chosen.kind ? kindTag(view.chosen.kind, t) : html`<span class="kindtag">${t('pick_playlist')}</span>`}
            <p class="packrow"><span>${t('lobby_pack')}</span> <b>${view.packName}</b></p></div>
          <div class="chosenbtns"><button class="entry change">${t('lobby_change')}</button>${view.howToPlay ? html`<button class="entry howtobtn">${t('howto_open')}</button>` : ''}</div></div>
        <div class="cols${view.howToPlay ? ' withhow' : ''}">
          <section class="col players-col">
            <h2>${t('lobby_players')}</h2>
            ${view.lookPicker ? html`<p class="lookhint">${t('lobby_look_hint')}</p>` : ''}
            ${view.room ? presentRow(view.room.bar.present, t, null, true) : ''}
            <ul class="seats">${rows}</ul>
            ${view.challenge ? html`<p class="bad noname" role="alert" hidden>${t('ghost_name_needed')}</p>${codeField(t)}` : ''}
            ${addRow}
            ${view.spectators > 0 ? html`<p class="watchers">${t('spectators', { n: view.spectators })}</p>` : ''}
          </section>
          <section class="col options-col">
            <h2>${t('lobby_options')}</h2>
            ${view.online || view.challenge ? '' : html`<div class="row"><span>${t('lobby_turbo')}</span>${turboButton(setup.turbo, t, '', 'speed_normal')}<small class="speedhint">${t(`speed_hint_${setup.turbo}`)}</small></div>`}
            ${rotation}${themeRow}
            ${view.clock.fixed ? '' : clockRows(view.clock, t)}
          </section>
          ${view.howToPlay ? html`<section class="col howto-col"><h2>${t('howto_open')}</h2><div class="howtobox" tabindex="0">${howToPlayList(view.howToPlay.items)}</div></section>` : ''}
        </div>
        ${view.challenge ? html`<p class="help privacy">${t('ghost_privacy', { days: view.challenge.days })}</p>` : ''}
        <footer class="startrow pinned">
          <p class="help${view.canStart ? '' : ' need'}">${view.canStart ? keyText(t(controls), t(`${controls}_pad`)) : t('lobby_need', { n: view.minPlayers })}</p>
          <button class="primary start"${view.canStart ? '' : ' disabled'}>${t('title_play')}</button>
        </footer>
      </div>`);
    if (wasLobby) keepPlace(this.screen, draw); else draw();
    // The online room has the menu's corner: music, sun/moon, full screen (playtest of 2026-12-15).
    if (view.online) this.addCorner(this.screen.querySelector<HTMLElement>('.lobby > .topbar')!);
    const each = <T extends HTMLElement>(sel: string, ev: string, f: (el: T, i: number) => void): void =>
      this.screen.querySelectorAll<T>(sel).forEach(e => e.addEventListener(ev, () => f(e, Number(e.dataset.i))));
    each<HTMLButtonElement>('.seat button.kind', 'click', (_, i) => this.cb.onSeatKind(i));
    each<HTMLButtonElement>('.seat .clear:not(.free)', 'click', (_, i) => this.cb.onSeatClear(i));
    this.screen.querySelector('.addseat')?.addEventListener('click', () => this.cb.onSeatAdd());
    if (view.challenge) wireCodeField(this.screen, text => view.challenge!.onCode(text));
    const room = view.room;
    if (room) {
      wireRoomBar(this.screen, room.on);
      each<HTMLButtonElement>('.seat .free', 'click', (_, i) => room.on.onFree(i));
      each<HTMLSelectElement>('.addrow .assign', 'change', (e, i) => { if (e.value) room.on.onAssign(i, e.value); });
    }
    each<HTMLInputElement>('.seat .name', 'change', (e, i) => this.cb.onSeatName(i, e.value));
    each<HTMLSelectElement>('.seat .level', 'change', (e, i) => this.cb.onSeatLevel(i, e.value as AiLevel));
    each<HTMLButtonElement>('.seat .look', 'click', (_, i) => this.openLook(i));
    // The panel stays open across the redraws a choice makes, while its seat is occupied;
    // coming to the lobby from another screen it is closed.
    const open = wasLobby ? this.lookSeat : null;
    this.closeLook(false);
    this.lookSeat = null;
    this.lookState = view.lookPicker
      ? { names: setup.seats.map(x => x.name), picker: view.lookPicker, pick: (i, change) => this.cb.onSeatLook(i, change), preview: (canvas, i, angle) => this.cb.onLookPreview(canvas, i, angle) }
      : null;
    if (open !== null && setup.seats[open] && setup.seats[open].kind !== 'empty' && setup.seats[open].kind !== 'online') this.openLook(open);
    this.screen.querySelector<HTMLSelectElement>('.theme')?.addEventListener('change', e => this.cb.onTheme((e.target as HTMLSelectElement).value));
    this.screen.querySelector('.lobby .change')!.addEventListener('click', () => this.cb.onChangeMode());
    const how = view.howToPlay;
    if (how) this.screen.querySelector('.lobby .howtobtn')!.addEventListener('click', () => this.showHowToPlay(how));
    wireClock(this.screen, view.clock, k => this.cb.onClockKind(k), c => this.cb.onClock(c));
    this.screen.querySelector('.lobby .turbo')?.addEventListener('click', () => this.cb.onTurbo());
    this.screen.querySelector('.start')!.addEventListener('click', () => this.cb.onStart());
    this.screen.querySelector('.lobby .back')!.addEventListener('click', () => this.cb.onLobbyBack());
    this.screen.classList.remove('hidden');
  }

  /** Runs `redraw` now, or right after the click under way, which it would otherwise swallow. */
  afterPress(redraw: () => void): void { this.press.run(redraw); }

  /** GDD 33 rule 1: a challenge needs a name to show the others: the lobby asks for it. */
  askName(): void {
    this.screen.querySelector<HTMLElement>('.lobby .noname')?.removeAttribute('hidden');
    this.screen.querySelector<HTMLElement>('.lobby .seat .name')?.focus();
  }

  /** A ghost challenge received or reopened (GDD 33 rule 7). */
  showGhost(view: GhostView, on: GhostHandlers): void { this.closeLook(); this.options = null; showGhost(this.screen, this.tr, view, on); }

  /** The results of a ghost challenge (GDD 33 rules 6, 10, 11). */
  showGhostResults(view: GhostResultsView, on: GhostResultsHandlers): void { showGhostResults(this.screen, this.tr, view, on); }

  /** "Your challenges" (GDD 33 rule 12). */
  showMyGhosts(list: readonly MyGhost[], on: MyGhostsHandlers): void { this.options = null; showMyGhosts(this.screen, this.tr, list, on); }

  /** GDD 33, UI Requirements: which question it is, how many right and the answering time so far; null outside a challenge. */
  setRace(v: { readonly n: number; readonly total: number; readonly right: number; readonly ms: number } | null): void {
    this.raceShown = v !== null;
    this.raceChip.classList.toggle('hidden', !v || this.pauseBtn.classList.contains('hidden'));
    if (!v) return;
    const time = answerTime(v.ms, this.tr.t('decimal_mark')).slice(0, -2), key = `${v.n}|${v.total}|${v.right}|${time}`;
    if (this.raceChip.dataset.key === key) return;
    this.raceChip.dataset.key = key;
    this.raceChip.setAttribute('aria-label', this.tr.t('ghost_race', { n: v.n, total: v.total, right: v.right, time }));
    setHtml(this.raceChip, html`<span class="long">${this.tr.t('ghost_question', { n: v.n, total: v.total })}</span><span class="short">${v.n}/${v.total}</span><span class="ok">✓ ${v.right}</span><span>${time}</span>`);
  }

  /** True while the lobby's look panel is open: Esc closes it, not the lobby. */
  get lookOpen(): boolean { return this.lookSeat !== null; }

  /**
   * The look panel of seat `i` (GDD 31 rule 6b): the pawn turning, the grid of colours and the
   * grid of figures. What another occupied seat holds is greyed out and cannot be chosen; a
   * choice redraws the lobby, which opens the panel again on the same seat.
   */
  openLook(i: number): void {
    const target = this.lookState, picker = target?.picker, seat = picker?.seats[i], lobby = this.screen.querySelector<HTMLElement>('.panel.lobby');
    if (!target || !picker || !seat || !lobby) return;
    this.closeLook(false);
    const t = this.tr.t.bind(this.tr);
    const name = target.names[i] ?? '';
    const colors = picker.colors.map((c, k) => {
      const taken = seat.takenColors.includes(k), on = k === seat.color;
      return html`<button class="swatch${on ? ' on' : ''}" data-k="${k}" style="--c:${c.color};--d:${c.dark}" aria-pressed="${String(on)}" aria-label="${t('look_color', { n: k + 1 })}"${taken ? ` disabled title="${t('look_taken')}"` : ''}></button>`;
    });
    const c = picker.colors[seat.color];
    const packFigs = picker.figures.filter(f => f.styleIndex === null);
    const figures = picker.figures.map(f => {
      const taken = seat.takenFigures.includes(f.ref), on = f.ref === seat.figure;
      const icon = f.styleIndex === null
        ? html`<span class="packfig" aria-hidden="true">★</span>`
        : pawnSvg(f.styleIndex, c.color, c.dark);
      return html`<button class="fig${on ? ' on' : ''}" data-ref="${f.ref}" aria-pressed="${String(on)}"${taken ? ` disabled title="${t('look_taken')}"` : ''}>${icon}<span>${f.name}</span></button>`;
    });
    const box = document.createElement('div');
    box.className = 'lookpanel';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', t('look_title', { name }));
    setHtml(box, html`
      <div class="lookcard">
        <h3>${t('look_title', { name })}</h3>
        <div class="lookbody">
          <div class="lookstage">
            <canvas class="lookpreview" width="180" height="180"></canvas>
            <div class="lookzoom">
              <button type="button" class="zoomout" aria-label="${t('look_zoom_out')}">−</button>
              <button type="button" class="zoomin" aria-label="${t('look_zoom_in')}">+</button>
            </div>
          </div>
          <div class="lookgrids">
            <h4>${t('look_colors')}</h4><div class="swatches">${colors}</div>
            <h4><span>${t('look_figures')}</span>${packFigs.length > 0 ? html`<span class="lookloading" aria-live="polite">${t('look_loading')}</span>` : ''}</h4><div class="figs">${figures}</div>
          </div>
        </div>
        <button class="primary lookdone">${t('look_done')}</button>
      </div>`);
    lobby.append(box);
    this.lookSeat = i;
    box.querySelectorAll<HTMLButtonElement>('.swatch:not([disabled])').forEach(b => b.addEventListener('click', () => target.pick(i, { color: Number(b.dataset.k) })));
    box.querySelectorAll<HTMLButtonElement>('.fig:not([disabled])').forEach(b => b.addEventListener('click', () => target.pick(i, { figure: b.dataset.ref! })));
    box.querySelector('.lookdone')!.addEventListener('click', () => this.closeLook());
    const previewCanvas = box.querySelector<HTMLCanvasElement>('.lookpreview')!;
    const zoomOut = box.querySelector<HTMLButtonElement>('.zoomout')!;
    const zoomIn = box.querySelector<HTMLButtonElement>('.zoomin')!;
    zoomOut.addEventListener('click', () => previewCanvas.dispatchEvent(new CustomEvent('preview-zoom', { detail: { delta: -0.2 } })));
    zoomIn.addEventListener('click', () => previewCanvas.dispatchEvent(new CustomEvent('preview-zoom', { detail: { delta: 0.2 } })));
    previewCanvas.addEventListener('preview-zoom-state', e => {
      const { min, max } = (e as CustomEvent<{ min: boolean; max: boolean }>).detail;
      zoomOut.disabled = min;
      zoomIn.disabled = max;
    });
    box.addEventListener('click', e => { if (e.target === box) this.closeLook(); }); // a click outside the card
    box.querySelector<HTMLButtonElement>('.swatch.on, .lookdone')?.focus({ preventScroll: true });

    // Defer WebGL preview & pack figure thumbnails across animation frames so the panel paints immediately.
    let cancelled = false, raf = 0, nextIdx = 0;
    this.lookLoadCancel = () => { cancelled = true; cancelAnimationFrame(raf); };
    const loadNext = (): void => {
      if (cancelled || !box.isConnected) return;
      if (!this.stopPreview) {
        const canvas = box.querySelector<HTMLCanvasElement>('.lookpreview');
        if (canvas) this.stopPreview = target.preview(canvas, i, this.previewAngle);
      }
      const end = Math.min(nextIdx + 3, packFigs.length);
      for (; nextIdx < end; nextIdx++) {
        const f = packFigs[nextIdx];
        const photo = seat.photo(f.ref);
        if (!photo) continue;
        const btn = box.querySelector<HTMLButtonElement>(`.fig[data-ref="${CSS.escape(f.ref)}"]`);
        const slot = btn?.querySelector('.packfig');
        if (slot) {
          const tmp = document.createElement('span');
          setHtml(tmp, pawnIcon(0, c.color, c.dark, photo));
          if (tmp.firstElementChild) slot.replaceWith(tmp.firstElementChild);
        }
      }
      if (nextIdx < packFigs.length) {
        raf = requestAnimationFrame(loadNext);
      } else {
        box.querySelector('.lookloading')?.remove();
        this.lookLoadCancel = null;
      }
    };
    raf = requestAnimationFrame(loadNext);
  }

  /** Closes the look panel; `forget` false keeps which seat it was on, for the redraw that reopens it. */
  closeLook(forget = true): void {
    this.lookLoadCancel?.();
    this.lookLoadCancel = null;
    const angle = this.stopPreview?.();
    this.stopPreview = null;
    // A redraw keeps the turn (playtest of 2026-12-20); closing the panel starts the next one afresh.
    if (forget) this.previewAngle = undefined;
    else if (angle !== undefined) this.previewAngle = angle;
    this.screen.querySelector('.lookpanel')?.remove();
    if (forget) {
      const seat = this.lookSeat;
      this.lookSeat = null;
      if (seat !== null) this.screen.querySelector<HTMLButtonElement>(`.seat .look[data-i="${seat}"]`)?.focus({ preventScroll: true });
    }
  }

  /** The first step of a new match: Mode and Ruleset, or a playlist (GDD 31 rule 1b). */
  showPicker(view: PickerView, on: PickerHandlers): void {
    this.options = null;
    showPicker(this.screen, this.tr, view, on);
  }

  /** The photos of the tables that are ready now, in the first step or in the lobby on screen (GDD 31 rule 1b). */
  setTablePhotos(photo: PhotoOf): void { setTablePhotos(this.screen, photo); }

  /** "Play online": the player's name, then create a room or join one (GDD 6 rule 3b). */
  showOnlineEntry(name: string, on: OnlineEntryHandlers): void {
    this.options = null;
    showOnlineEntry(this.screen, this.tr, name, on);
  }

  /** The status line of "Play online": checking, up with how many play, or down (GDD 6 rule 3c). */
  setNetStatus(v: NetStatusView): void {
    setNetStatus(this.screen, this.tr, v);
  }

  /** "Public rooms" (GDD 6 rule 3c): the list, read once and then only on "Refresh". */
  showPublicRooms(view: PublicRoomsView, on: PublicRoomsHandlers): void {
    this.options = null;
    showPublicRooms(this.screen, this.tr, view, on);
  }

  /** The host's online room over the match (GDD 6 rule 8): the bar, and the seats in play, one left by its guest to give. */
  showRoom(seats: readonly RoomSeatView[], bar: RoomBarView, chosen: { title: string; detail: string }, playlist: boolean, on: RoomHandlers): void {
    showHostRoom(this.screen, this.tr, seats, bar, { ...chosen, playlist }, on);
  }

  /**
   * The guest's join screen (GDD 6). In the room the guest's pawn opens the look panel of its
   * seat (protocol 5); the panel stays open across the redraws each room message makes.
   */
  showJoin(view: JoinView, on: JoinHandlers): void {
    const wasRoom = !this.screen.classList.contains('hidden') && this.screen.querySelector('.panel.join') !== null;
    const open = wasRoom ? this.lookSeat : null;
    this.closeLook(false);
    this.lookSeat = null;
    showJoin(this.screen, this.tr, view, on);
    const mine = view.lookPicker ? view.seats.findIndex(s => s.guest === view.you && view.you !== null) : -1;
    this.lookState = mine >= 0 && view.lookPicker && on.onLook && on.onLookPreview
      ? { names: view.seats.map(s => s.name), picker: view.lookPicker, pick: (_, change) => on.onLook!(change), preview: (canvas, _, angle) => on.onLookPreview!(canvas, angle) }
      : null;
    this.screen.querySelectorAll<HTMLButtonElement>('.join .seat .look').forEach(b => b.addEventListener('click', () => this.openLook(Number(b.dataset.i))));
    if (open !== null && open === mine) this.openLook(open);
    // The room before the match has the menu's corner too; over the match the pause menu has it.
    if (!view.inMatch) this.addCorner(this.screen.querySelector<HTMLElement>('.join > .topbar')!);
  }

  /** The corner of the main menu (music, sun/moon, full screen), added to `panel` and wired. */
  private addCorner(panel: HTMLElement): void {
    const box = document.createElement('div');
    setHtml(box, html`${this.uiToggle()}${this.musicQuick()}`);
    panel.append(...box.childNodes);
    this.bindUiToggle(panel);
    this.bindMusicQuick(panel);
    this.setMusicQuick(this.musicLevel);
  }

  /** True while the guest's screen is on show. */
  get joinShown(): boolean { return !this.screen.classList.contains('hidden') && this.screen.querySelector('.join') !== null; }

  /**
   * The theme's interface (GDD 32 rule 11): its palette for the light and the dark
   * interface, and its font. Without one, the art bible's.
   */
  setTheme(ui: ThemeUi | undefined): void {
    this.themeStyle.textContent = themeCss(ui);
    this.root.dataset.theme = ui ? 'own' : '';
  }

  /** Switches to another pack: its attributes and texts from now on. */
  setPack(pack: Pack): void {
    if (pack === this.pack) return;
    for (const url of this.packImages.values()) URL.revokeObjectURL(url);
    this.packImages.clear();
    this.pack = pack;
  }

  packImage(path?: string): string | undefined {
    if (!path) return undefined;
    const cached = this.packImages.get(path);
    if (cached) return cached;
    const bytes = this.pack.file(path);
    if (!(bytes instanceof Uint8Array)) return undefined;
    const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'image/png' }));
    this.packImages.set(path, url);
    return url;
  }

  /** Draws the interface light or dark (GDD 32, rule 8), and turns the sun/moon switches to match. */
  setDark(dark: boolean): void {
    this.dark = dark;
    this.root.dataset.ui = dark ? 'dark' : 'light';
    this.root.querySelectorAll<HTMLButtonElement>('.uitoggle').forEach(b => this.paintUiToggle(b));
  }

  /** The sun/moon switch: shows the light in use; a press asks for the other one. */
  private uiToggle(): SafeHtml {
    return html`<button class="uitoggle"></button>${fullscreenOffered(this.fs) ? html`<button class="fsbtn corner"></button>` : ''}`;
  }

  private bindFullscreen(b: HTMLButtonElement): void {
    this.paintFullscreen(b);
    b.addEventListener('click', () => { void toggleFullscreen(this.fs); });
  }

  private paintFullscreen(b: HTMLButtonElement): void {
    const on = isFullscreen(this.fs);
    const label = this.tr.t(on ? 'fullscreen_exit' : 'fullscreen_enter');
    setHtml(b, fullscreenSvg(on));
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', String(on));
    b.title = label;
  }

  private bindUiToggle(parent: HTMLElement): void {
    const b = parent.querySelector<HTMLButtonElement>('.uitoggle')!;
    const fs = parent.querySelector<HTMLButtonElement>('.fsbtn.corner');
    if (fs) this.bindFullscreen(fs);
    this.paintUiToggle(b);
    b.addEventListener('click', () => this.cb.onUiTheme(this.dark ? 'light' : 'dark'));
  }

  private paintUiToggle(b: HTMLButtonElement): void {
    const label = this.tr.t(this.dark ? 'ui_to_light' : 'ui_to_dark');
    setHtml(b, this.dark ? moonSvg() : sunSvg());
    b.setAttribute('aria-label', label);
    b.title = label;
    b.setAttribute('aria-pressed', String(this.dark));
  }

  /**
   * A quiz's tokens in a row or the results (GDD 34 rules 7 and 24): one per category,
   * coloured when held; nothing outside the quiz.
   */
  private tokensStrip(values: Readonly<Record<string, number>>, results = false): SafeHtml | '' {
    const slots = tokenSlots(this.pack.categories, values, this.read);
    if (slots.length === 0) return '';
    const held = slots.filter(x => x.held).length;
    const icons = slots.map(x => categoryTokenIcon(this.pack, x.id));
    const label = this.tr.t(icons.every(icon => icon === 'car') ? 'tokens_count_car' : 'tokens_count', { n: held, total: slots.length });
    return html`<span class="tokens${results ? ' collection' : ''}" role="img" aria-label="${label}" title="${label}">${slots.map((x, i) => {
      const picture = results && x.held ? this.packImage(this.pack.categories[i].token_image) : undefined;
      return html`<span title="${x.name}">${picture ? html`<img src="${picture}" alt="">` : tokenSvg(icons[i], x.color, x.held)}</span>`;
    })}</span>`;
  }

  /** The final ranking; in `debug` mode, an "Event log" button opens the match's log beside it. */
  /**
   * The end of a match. `teamWon`, in a team's match (GDD 35 rule 25), is its result: the title says
   * it, and the players are listed with no places, each home or where they stopped.
   */
  showResults(ranking: string[], rows: PlayerRow[], seconds: number, playlist: PlaylistView | null = null, wins: ReadonlyMap<string, number> = new Map(), debug = false, teamWon: boolean | null = null, why: string | null = null, did: ReadonlyMap<string, string> = new Map()): void {
    const t = this.tr.t.bind(this.tr);
    const team = teamWon !== null;
    // Against an enemy nobody is home at the end of the board: there all lose (GDD 36 rule 1).
    const safe = this.pack.rules.win.type !== 'defeat';
    const attr = [...this.pack.attributes.values()].find(a => a.visible !== false);
    // In the quiz the tokens take the first attribute's place (GDD 34 rule 24).
    const quiz = this.pack.categories.length > 0;
    const list = ranking.map((id, k) => {
      const s = this.seat(id), r = rows.find(x => x.id === id)!;
      const score = quiz ? this.tokensStrip(r.attrs, true) : attr ? `${r.attrs[attr.id] ?? 0} ${this.read(attr.label).toLowerCase()}` : '';
      if (team) {
        const home = safe && r.finishedRank !== null;
        const at = home ? t('results_team_home') : r.trapped !== null ? t('results_team_trapped', { pos: r.pos }) : t('tile_label', { pos: r.pos });
        const where = did.has(id) ? `${did.get(id)} · ${at}` : at;
        return html`<li style="--c:${s.color}"${home ? html` class="home"` : ''}><b>${home ? '✓' : '·'}</b>${pawnIcon(s.styleIndex, s.color, s.dark, s.photo)}<span>${s.name}${s.late ? html` <small class="late">${t('late_join')}</small>` : ''}${winsBadge(wins.get(id) ?? 0, t)}</span>
        <em>${where}</em></li>`;
      }
      return html`<li style="--c:${s.color}"><b>${k + 1}</b>${pawnIcon(s.styleIndex, s.color, s.dark, s.photo)}<span>${s.name}${s.late ? html` <small class="late">${t('late_join')}</small>` : ''}${winsBadge(wins.get(id) ?? 0, t)}</span>
        <em>${score} · ${t('tile_label', { pos: r.pos })}</em></li>`;
    });
    // In debug mode only, the match's log opens on the right of the ranking, to read again and
    // copy (GDD 21 rule 7c, playtest of 2026-12-15): closed until "Event log" is pressed.
    const log = debug && this.log?.plainText() ? this.log : null;
    const standings = html`<ol>${list}</ol>`;
    const title = team ? t(teamWon ? 'results_team_won' : 'results_team_lost') : t('results_title');
    setHtml(this.screen, html`<div class="panel results${log ? ' haslog' : ''}${team ? (teamWon ? ' team won' : ' team lost') : ''}"><h2>${title}</h2>
      ${why ? html`<p class="why">${why}</p>` : ''}
      ${playlist ? html`<p class="playlistpos">${t('results_playlist', { n: playlist.n, total: playlist.total, name: playlist.name })}</p>` : ''}
      <p class="duration">${t('match_duration', { time: formatDuration(seconds) })}</p>
      ${log ? html`<div class="resultcols"><div>${standings}</div><section class="matchlog" hidden><header><small>${t('log_title')}</small>
        <button class="copylog" data-toast="${t('log_copied')}">${t('log_copy')}</button></header>
        <ol class="loglines">${log.listMarkup()}</ol></section></div>` : standings}
      <div class="startrow">${log ? html`<button class="entry showlog" aria-expanded="false">${t('results_show_log')}</button>` : ''}<button class="entry tolobby">${t('results_lobby')}</button>
      <button class="primary restart">${playlist ? t('results_next', { name: playlist.next }) : t('results_restart')}</button></div><p class="help">${keyText(t('results_hint'), t('results_hint_pad'))}</p></div>`);
    this.screen.querySelector('.restart')!.addEventListener('click', () => this.cb.onRestart());
    this.screen.querySelector('.tolobby')!.addEventListener('click', () => this.cb.onToLobby());
    const showBtn = this.screen.querySelector<HTMLElement>('.showlog');
    showBtn?.addEventListener('click', () => {
      const open = showBtn.getAttribute('aria-expanded') !== 'true';
      showBtn.setAttribute('aria-expanded', String(open));
      this.screen.querySelector('.results')!.classList.toggle('withlog', open);
      this.screen.querySelector<HTMLElement>('.matchlog')!.hidden = !open;
    });
    const copyBtn = this.screen.querySelector<HTMLElement>('.copylog');
    if (copyBtn && log) copyBtn.addEventListener('click', () => {
      void copyText(log.plainText(), pageCopyWays()).then(ok => { if (ok) copiedNote(copyBtn.dataset.toast!); });
    });
    this.screen.classList.remove('hidden');
  }

  /** Hides the title or results screen. */
  hideScreen(): void { this.screen.classList.add('hidden'); this.screen.replaceChildren(); }

  // ── Table ────────────────────────────────────────────────────────────────────────

  /** Redraws the players panel; `turnId` is the player whose loop is on screen. */
  /**
   * Shows the host's popup: `name` keeps the match waiting; "Go on for them" calls `onGo`.
   * Null hides it.
   */
  setNudge(name: string | null, onGo: () => void = () => {}): void {
    if (name === null) { this.nudge.classList.add('hidden'); delete this.nudge.dataset.name; return; }
    if (this.nudge.dataset.name === name && !this.nudge.classList.contains('hidden')) return;
    this.nudge.dataset.name = name;
    const t = this.tr.t.bind(this.tr);
    setHtml(this.nudge, html`<p>${t('nudge_text', { name })}</p><button class="primary nudgego">${t('nudge_go')}</button>`);
    this.nudge.querySelector('.nudgego')!.addEventListener('click', () => onGo());
    this.nudge.classList.remove('hidden');
  }

  /**
   * Shows what this match is, to read: its playlist, Mode and Ruleset explained, a label and a
   * value per row, and how long the match has lasted (`setMatchInfoTime` keeps it running);
   * "Close" or Esc closes it (GDD 22 rule 8c).
   */
  showMatchInfo(rows: readonly { readonly label: string; readonly value: string }[], info: SetupInfo, seconds: number): void {
    const t = this.tr.t.bind(this.tr);
    setHtml(this.info, html`<div class="panel"><h2>${t('info_title')}</h2>
      ${setupExplain(info, t, true)}
      <dl><dt>${t('info_elapsed')}</dt><dd class="elapsed">${formatDuration(seconds)}</dd>${rows.map(r => html`<dt>${r.label}</dt><dd>${r.value}</dd>`)}</dl>
      <button class="primary close">${t('info_close')}</button></div>`);
    this.info.querySelector('.close')!.addEventListener('click', () => this.closeMatchInfo());
    this.info.classList.remove('hidden');
    this.info.querySelector<HTMLElement>('.close')!.focus({ preventScroll: true });
  }

  /**
   * A Mode's "How to play" (GDD 31 rule 1c), over the screen it is opened from: its paragraphs,
   * each under its title. "Close", Esc or a click outside closes it.
   */
  showHowToPlay(view: HowToPlayView): void {
    const t = this.tr.t.bind(this.tr);
    setHtml(this.info, html`<div class="panel howtopanel"><h2>${t('howto_title', { mode: view.name })}</h2>
      ${howToPlayList(view.items)}
      <button class="primary close">${t('info_close')}</button></div>`);
    this.info.querySelector('.close')!.addEventListener('click', () => this.closeMatchInfo());
    this.info.classList.remove('hidden');
    this.info.querySelector<HTMLElement>('.close')!.focus({ preventScroll: true });
  }

  /** Updates how long the match has lasted, on the "i" when it is open. */
  setMatchInfoTime(seconds: number): void {
    const cell = this.info.querySelector('.elapsed');
    const text = formatDuration(seconds);
    if (cell && cell.textContent !== text) cell.textContent = text;
  }

  /**
   * The start countdown (GDD 22 rule 5g), over every screen: the seconds left with a bar on the
   * left (in one line at the top of a phone), how to play on the right, and how to see it again
   * during the match. Nothing under it can be pressed. Call `setCountdown` on every step; `hideCountdown` ends it.
   */
  showCountdown(info: SetupInfo | null): void {
    const t = this.tr.t.bind(this.tr);
    if (!this.countdownEl) {
      this.countdownEl = el('div', 'screen countdown', this.root);
      this.countdownEl.setAttribute('role', 'dialog');
      this.countdownEl.setAttribute('aria-modal', 'true');
      this.countdownEl.style.zIndex = '50';
      this.countdownEl.addEventListener('keydown', e => { if (e.key === 'Tab') e.preventDefault(); }); // the focus stays on the rules
    }
    this.countdownEl.setAttribute('aria-label', t('countdown_title'));
    setHtml(this.countdownEl, html`<div class="panel">
      <div class="count"><small>${t('countdown_in')}</small><span class="num" aria-live="polite"></span><div class="bar"><span></span></div></div>
      <div class="rules" tabindex="0">${info ? startRules(info, t) : html`<p class="sub">${t('countdown_wait')}</p>`}</div>
      <p class="hint"><i aria-hidden="true">i</i><span>${keyText(t('countdown_hint'), t('countdown_hint_pad'))}</span></p></div>`);
    this.countdownEl.classList.remove('hidden');
    this.countdownEl.querySelector<HTMLElement>('.rules')!.focus({ preventScroll: true }); // off the button that started it; the arrows scroll
  }

  /** The countdown's seconds left (shown rounded up) and how much of it has passed, 0 to 1. */
  setCountdown(seconds: number, fraction: number): void {
    const box = this.countdownEl;
    if (!box) return;
    const num = box.querySelector<HTMLElement>('.num')!, text = String(Math.ceil(Math.max(0, seconds) - 1e-6)); // 4.0000001 left after 3 s of 1/60 steps is 4
    if (num.textContent !== text) num.textContent = text;
    box.querySelector<HTMLElement>('.bar span')!.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
  }

  /** Ends the countdown. */
  hideCountdown(): void { this.countdownEl?.classList.add('hidden'); }

  /** True while the countdown is on screen. */
  get countdownShown(): boolean { return !!this.countdownEl && !this.countdownEl.classList.contains('hidden'); }

  /** Closes the match's settings. */
  closeMatchInfo(): void { this.info.classList.add('hidden'); }

  /** True while the match's settings are shown. */
  get matchInfoShown(): boolean { return !this.info.classList.contains('hidden'); }

  /** How many in the room watch without a seat: shown under the players only when there are some. */
  setSpectators(n: number): void {
    if (this.watchers.dataset.n === String(n)) return;
    this.watchers.dataset.n = String(n);
    this.watchers.textContent = n > 0 ? this.tr.t('spectators', { n }) : '';
    this.watchers.classList.toggle('hidden', n === 0);
  }

  updatePlayers(rows: PlayerRow[], turnId: string | null): void {
    this.rows = rows;
    this.turnId = turnId;
    const t = this.tr.t.bind(this.tr);
    const compact = compactScreen();
    const humans = this.seats.filter(x => x.human).length;
    // Too many players for the screen: the one on screen, the leader, then the next in turn (GDD 21, rule 2b).
    const limit = compact ? this.cfg.hud.playersVisiblePhone : this.cfg.hud.playersVisibleDesktop;
    const pick = crampedRows(rows, turnId, this.viewer(rows, turnId), limit);
    const shown = pick.ids.map(id => rows.find(r => r.id === id)!);
    const gap = html`<div class="playersgap" role="note" aria-label="${t('players_hidden_label', { n: pick.hidden })}"><span aria-hidden="true">⋮</span> ${t('players_hidden', { n: pick.hidden })}</div>`;
    setHtml(this.players, html`${shown.map((r, k) => {
      const s = this.seat(r.id);
      const max = this.expanded.has(r.id) ? Infinity : this.cfg.hud.attributesShown;
      const { chips, more } = this.raceShown
        ? { chips: [], more: 0 }
        : attributeChips([...this.pack.attributes.values()], r.attrs, { own: s.human, compact, max }, this.read, this.pack.categories);
      const attrs = this.raceShown
        ? ''
        : html`${this.tokensStrip(r.attrs)}${chips.map(c => html`<span class="attr${c.label ? ' long' : ''}">${c.label && !c.gauge ? html`<span class="lb">${c.label}</span> ` : ''}${c.gauge ? attributeGauge(c.value, c.gauge, t('attribute_gauge', { label: c.label ?? this.read(this.pack.attributes.get(c.id)!.label), value: c.value, max: c.gauge.max })) : html`<b>${c.value}</b>`}${attributeSvg(c.icon)}</span>`)}${more > 0 ? html`<button class="more" data-id="${r.id}" aria-label="${t('more_attributes', { n: more })}">+${more}</button>` : ''}`;
      const status = r.finishedRank ? t('status_finished', { rank: r.finishedRank })
        : r.trapped !== null ? t('status_trapped') : r.skip > 0 ? t('status_skip') : '';
      return html`<div class="player${r.id === turnId ? ' turn' : ''}" data-id="${r.id}" style="--c:${s.color};--d:${s.dark}">
        ${pawnIcon(s.styleIndex, s.color, s.dark, s.photo)}
        <div class="who"><b>${s.name}</b>${s.human && humans === 1 ? html` <i>(${t('you')})</i>` : ''}${s.late ? html` <small class="late">${t('late_join')}</small>` : ''}<small>${t('tile_label', { pos: r.pos })}${status ? ` · ${status}` : ''}</small></div>
        <div class="attrs">${attrs}</div></div>${k === pick.gapAfter ? gap : ''}`;
    })}`);
    for (const b of this.players.querySelectorAll<HTMLButtonElement>('button.more')) {
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        this.expanded.add(b.dataset.id!);
        this.updatePlayers(this.rows, this.turnId);
      });
    }
    this.youMark.textContent = t('mark_you');
    this.nowMark.textContent = t('mark_now');
    this.placeMarks();
  }

  /**
   * Puts "YOU" beside the row of the one human on this device and "NOW" beside the row whose turn
   * it is, right of the rows on a wide screen and left of them on a phone (the rows are on the
   * right there). On the same row "NOW" sits on "YOU": it is your turn.
   */
  private placeMarks(): void {
    const humans = this.seats.filter(x => x.human);
    const you = humans.length === 1 ? humans[0].id : null;
    const left = window.matchMedia('(max-width: 700px)').matches;
    const place = (mark: HTMLElement, id: string | null): void => {
      const row = id === null ? null : this.players.querySelector<HTMLElement>(`.player[data-id="${CSS.escape(id)}"]`);
      mark.classList.toggle('hidden', !row);
      if (!row) return;
      const y = row.offsetTop + row.offsetHeight / 2 - mark.offsetHeight / 2;
      const x = left ? row.offsetLeft - mark.offsetWidth - 6 : row.offsetLeft + row.offsetWidth + 12;
      mark.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    };
    place(this.youMark, you);
    place(this.nowMark, this.turnId);
    this.nowMark.classList.toggle('onyou', you !== null && you === this.turnId);
  }

  /**
   * The human the players panel always keeps (GDD 21, rule 2b): the one playing, else the
   * next human in turn after the player on screen; null when no human plays.
   */
  private viewer(rows: readonly PlayerRow[], turnId: string | null): string | null {
    const human = (id: string): boolean => this.seats.some(x => x.id === id && x.human);
    const start = Math.max(0, rows.findIndex(r => r.id === turnId));
    return [...rows.slice(start), ...rows.slice(0, start)].find(r => human(r.id))?.id ?? null;
  }

  /** Redraws the timeline. */
  updateTimeline(items: TimelineItem[], round: number): void {
    this.items = items;
    this.round = round;
    // Where the loops on screen are now, to slide from there to the new layout.
    const before = new Map([...this.track.querySelectorAll<HTMLElement>('.loop')].map(b => [b.dataset.key!, b.getBoundingClientRect()]));
    this.track.replaceChildren();
    const t = this.tr.t.bind(this.tr);
    const firstFuture = items.find(i => i.status === 'future' || i.status === 'projected');
    for (const it of items) {
      const b = el('button', `loop ${it.kind} ${it.status}${it.skipped ? ' skipped' : ''}`, this.track);
      const { color, icon, label } = this.look(it);
      b.style.setProperty('--c', color);
      // "ora" over the current loop, "futuro" over the first one to come (systems-index, request 3).
      const tag = it.status === 'current' ? t('timeline_now') : it === firstFuture ? t('timeline_future') : '';
      // A turn its player will not play carries a no-entry sign (request 17).
      const no = it.skipped ? html`<span class="no" aria-hidden="true">${noEntrySvg(this.cfg.skipColor)}</span>` : '';
      setHtml(b, html`${tag ? html`<span class="tag">${tag}</span>` : ''}<span class="ic">${icon}</span><span class="lb">${label}</span>${no}`);
      b.title = it.skipped ? `${label} — ${t('turn_skipped')}` : label;
      b.dataset.key = it.key;
      if (it.group !== undefined) b.dataset.group = it.group;
      b.addEventListener('click', ev => { ev.stopPropagation(); this.toggleDetail(it.key); });
    }
    if (this.openKey) {
      if (items.some(i => i.key === this.openKey)) this.showDetail(this.openKey); else this.closeDetail();
    }
    this.centre(true, before);
  }

  /**
   * Moves the track so the current loop (or, without one, the next) sits in the middle
   * of the timeline: across on a wide screen, down on a phone. With `slide`, the track
   * first jumps back to where the loops were (`before`), then glides to the new place.
   */
  private centre(slide: boolean, before?: Map<string, DOMRect>): void {
    const loops = [...this.track.querySelectorAll<HTMLElement>('.loop')];
    const anchor = this.track.querySelector<HTMLElement>('.loop.current')
      ?? this.track.querySelector<HTMLElement>('.loop.future, .loop.projected') ?? loops[loops.length - 1];
    if (!anchor || this.timeline.clientWidth === 0) return;
    const vertical = getComputedStyle(this.track).flexDirection === 'column';
    const target = vertical
      ? this.timeline.clientHeight / 2 - (anchor.offsetTop + anchor.offsetHeight / 2)
      : this.timeline.clientWidth / 2 - (anchor.offsetLeft + anchor.offsetWidth / 2);
    const at = (v: number): string => (vertical ? `translateY(${v}px)` : `translateX(${v}px)`);
    this.track.classList.remove('slide');
    this.track.style.transform = at(target);
    // FLIP: a loop seen before and now is put back where it was, then slides.
    const seen = slide && before ? [anchor, ...loops].find(b => before.has(b.dataset.key!)) : undefined;
    if (!seen) return;
    const was = before!.get(seen.dataset.key!)!, now = seen.getBoundingClientRect();
    const delta = vertical ? was.top - now.top : was.left - now.left;
    if (Math.abs(delta) < 0.5) return;
    this.track.style.transform = at(target + delta);
    void this.track.offsetWidth; // apply the start before the transition is switched on
    this.track.classList.add('slide');
    this.track.style.transform = at(target);
  }

  /** Shows the roll button when the human may roll. */
  setRollEnabled(on: boolean, name = ''): void {
    // The roll button appearing is the human's turn: a screen reader says it once (GDD 24 rule 9).
    if (on && this.roll.classList.contains('hidden')) this.live.textContent = this.tr.t('turn_yours', { name });
    this.roll.classList.toggle('hidden', !on);
  }

  /** Shows the roller's colour. Progress rotates the detailed die through its six faces. */
  showDie(face: number | null, rolling = false, edge: string | null = null, progress?: number): void {
    if (face === null) { this.die.classList.add('hidden'); return; }
    const physical = progress !== undefined;
    if (physical) {
      if (!this.die.classList.contains('physical')) setHtml(this.die, physicalDie());
      this.die.style.setProperty('--die-seat', edge ?? '#82658c');
      this.die.querySelector<HTMLElement>('.die-cube')!.style.transform = dieRotation(face, progress);
      if (!rolling) this.die.querySelector('.die-value')!.textContent = String(face);
    } else setHtml(this.die, dieSvg(face, '#4a3f52', edge));
    this.die.classList.toggle('physical', physical);
    this.die.classList.remove('hidden');
    this.die.classList.toggle('rolling', rolling);
    this.die.setAttribute('role', 'img');
    this.die.setAttribute('aria-label', rolling ? this.tr.t('die_rolling') : this.tr.t('die_result', { value: face }));
  }

  /**
   * Shows a card: to answer (buttons) or to read. Every action the card offers is
   * also in the action zone, bottom right, with the same key: one place to look,
   * either place to press (consistency request, 2026-12-06).
   */
  /**
   * Shows an event card in `color`; `subject`, the player it is for, has their face over the
   * card's top edge on a screen with room (request of 2026-12-20): the pack figure's photo or
   * the archetype's drawing. An event for everyone has none. A `question` (GDD 34) has its countdown;
   * `note`, a line under its title (what a token already held puts at stake, GDD 34 rules 15b, 17b).
   */
  showCard(card: EventDef, mode: CardMode, color: string, warnings: readonly (readonly string[])[] = [], subject: string | null = null, question = false, note: string | null = null,
    outcome: readonly OutcomeLine[] = []): void {
    this.lastCard = [card, mode, color, warnings, subject, question, note, outcome];
    const read = (x: Text): string => this.read(x);
    const t = this.tr.t.bind(this.tr);
    // An option that sets off a threshold rule says so, with that group's name and colour (GDD 9; cross-review D2-1).
    const warn = (k: number): SafeHtml[] => (warnings[k] ?? []).map(g => {
      const look = this.groupInfo(g);
      return html`<span class="warn" style="--w:${look.color}" title="${t('option_warning', { group: look.label })}">⚠ ${look.label}</span>`;
    });
    this.card.style.setProperty('--c', color);
    const targets = mode.kind === 'answer' ? mode.targets ?? [] : [];
    this.cardTargets = targets;
    this.targetStep = null;
    this.cardColor = color;
    const actions: CardAction[] = mode.kind === 'answer'
      ? card.options
        ? card.options.map((o, k) => ({
          html: html`${optionHint(k)}${read(o.label)}${warn(k)}`, cls: 'opt',
          off: targets[k]?.length === 0,
          act: () => { if (targets[k]) this.openTargets(k, read(o.label)); else this.cb.onChoose(k); },
        }))
        : [{ html: html`${keyHint(t('ok_hint'), 'confirm')}${t('ok')}`, cls: 'opt ok', act: () => this.cb.onAck() }]
      // Another device's player answers it: nothing to press here.
      : mode.kind === 'wait' ? []
      // Online, a card to OK closes by itself for everyone at once: nothing to press (2026-12-14).
      : mode.timed || question ? []
      // A card to read advances on its own: a bar fills, "Avanti" skips (systems-index, request 2).
      : [{ html: html`${keyHint(t('skip_hint'), 'confirm')}${t('skip')}`, cls: 'skip', act: () => this.cb.onSkip() }];
    // On a card to read, someone else's options are listed, not pressable: the pick is marked when it comes.
    const choices = mode.kind !== 'answer' && card.options
      ? html`<ol class="choices">${card.options.map((o, k) => html`<li data-k="${k}"><kbd>${k + 1}</kbd>${read(o.label)}${warn(k)}</li>`)}</ol>` : '';
    const who = mode.kind === 'read' ? html`<p class="who">${mode.who}</p>`
      : mode.kind === 'wait' ? html`<p class="who waiting">${t('card_waiting', { name: mode.who })}</p>` : '';
    // A question has its countdown, whoever answers it (GDD 34 rule 14); another card to read, its reading bar.
    const bar = question ? html`<div class="bar timer"><span></span></div>`
      : mode.kind === 'read' ? html`<div class="bar"><span></span></div>` : '';
    const secs = question ? html`<span class="secs" aria-hidden="true"></span>` : '';
    const s = subject ? this.seats.find(x => x.id === subject) : undefined;
    const face = s ? html`<div class="face">${pawnIcon(s.styleIndex, s.color, s.dark, s.photo)}</div>` : '';
    this.card.classList.toggle('withface', s !== undefined);
    // The body scrolls on a short screen, not the card: a scrolling card would cut the face over its edge.
    setHtml(this.card, html`${face}<div class="body"><h3>${read(card.title)}${secs}</h3>${note ? html`<p class="note">${note}</p>` : ''}<p>${read(card.text)}</p>${outcome.length ? html`<ul class="outcome">${outcome.map(l => html`<li class="${l.danger}">${l.text}</li>`)}</ul>` : ''}${choices}${who}<div class="opts"></div>${bar}</div>`);
    this.card.classList.toggle('question', question);
    this.renderActions(actions, question);
    this.card.classList.remove('hidden');
  }

  /**
   * Puts a card's actions in the card and in the action zone, bottom right (2026-12-06); on a narrow or
   * short screen the card's copy is hidden: twice took too much of a phone (GDD 22 rule 5, 2026-12-14).
   */
  private renderActions(actions: readonly CardAction[], question: boolean): void {
    this.clearAnswers();
    const inCard = this.card.querySelector<HTMLElement>('.opts')!;
    inCard.replaceChildren();
    actions.forEach((a, k) => {
      // A question's answers stay in the card only, one under the other, also on a phone (GDD 34 Edge Cases).
      for (const host of question ? [inCard] : [inCard, this.actions]) {
        const b = el('button', `${host === this.actions ? 'act ' : ''}${a.cls}${k === 0 && !a.off ? ' main' : ''}`, host);
        b.style.setProperty('--c', this.cardColor);
        setHtml(b, a.html);
        if (a.off) b.disabled = true;
        else b.addEventListener('click', a.act);
      }
    });
  }

  /**
   * GDD 35 rule 13: option `k` gives something to a player of the team's choice; the card's buttons
   * become those players, with "Back" to the options. `label`, the option's words, stays as the title of the step.
   */
  private openTargets(k: number, label: string): void {
    const list = this.cardTargets[k];
    if (!list?.length) return;
    const t = this.tr.t.bind(this.tr);
    this.targetStep = { option: k, list };
    this.card.querySelector('.pickfor')?.remove();
    const opts = this.card.querySelector<HTMLElement>('.opts')!;
    const head = document.createElement('p');
    head.className = 'pickfor';
    head.textContent = t('card_pick_target', { option: label });
    opts.before(head);
    const actions: CardAction[] = list.map((p, n) => ({
      html: html`${optionHint(n)}${p.name}`, cls: 'opt target', act: () => this.cb.onChoose(k, p.id),
    }));
    actions.push({ html: html`${keyHint(t('back_hint'), 'back')}${t('back')}`, cls: 'opt back', act: () => this.closeTargets() });
    this.renderActions(actions, false);
    this.card.querySelector<HTMLButtonElement>('.opts button')?.focus({ preventScroll: true });
  }

  /** Back from the players to the card's options. */
  private closeTargets(): void {
    if (!this.targetStep || !this.lastCard) return;
    const [card, mode, color, warnings, subject, question, note, outcome] = this.lastCard;
    this.showCard(card, mode, color, warnings, subject, question, note, outcome);
  }

  /**
   * A number key on a card to answer whose options choose a player (GDD 35 rule 13): on the
   * players' step it picks the n-th player, on the options it opens that option's players. False
   * when the key is not for this step, so the caller treats it as a plain option.
   */
  pickKey(n: number): boolean {
    if (this.cardHidden()) return false;
    if (this.targetStep) {
      const p = this.targetStep.list[n];
      if (p) this.cb.onChoose(this.targetStep.option, p.id);
      return true;
    }
    const list = this.cardTargets[n];
    if (list === undefined || list === null) return false;
    this.card.querySelectorAll<HTMLButtonElement>('.opts button')[n]?.click();
    return true;
  }

  /**
   * Enter, Space or the pad's confirm on a card with answers (GDD 24 rule 7b): with none in focus it
   * marks the first one that can be chosen, so that nobody answers by pressing on; the next press chooses it.
   */
  confirmAnswer(): void {
    const answers = [...choicesOf(this.root)?.querySelectorAll<HTMLElement>('.opt') ?? []].filter(usable);
    const at = answers.find(b => b === document.activeElement);
    if (at) at.click(); else answers[0]?.focus({ preventScroll: true });
  }

  /** The interface's root: where the focus moves (GDD 24 rule 7c). */
  get element(): HTMLElement { return this.root; }

  /** "Back" on the players' step (Escape): true when it went back. */
  targetBack(): boolean {
    if (!this.targetStep || this.cardHidden()) return false;
    this.closeTargets();
    return true;
  }

  private cardHidden(): boolean { return this.card.classList.contains('hidden'); }

  /** Marks the option an AI picked on a card shown to read, and says who picked what. */
  markChoice(option: number, label: string): void {
    const who = this.card.querySelector('.who');
    if (who) who.textContent = label;
    this.card.querySelectorAll<HTMLElement>('.choices li').forEach(li => li.classList.toggle('picked', Number(li.dataset.k) === option));
  }

  /**
   * The question's countdown (GDD 34 rule 14): the bar empties as `left` of `total` seconds
   * run out, and the seconds show beside the title. Nothing without a question on screen.
   */
  setAnswerTimer(left: number, total: number): void {
    const fill = this.card.querySelector<HTMLElement>('.bar.timer span');
    if (!fill) return;
    fill.style.width = `${Math.round(Math.min(1, Math.max(0, total > 0 ? left / total : 0)) * 100)}%`;
    const secs = this.card.querySelector<HTMLElement>('.secs');
    const text = String(Math.ceil(left));
    if (secs && secs.textContent !== text) secs.textContent = text;
    this.card.classList.toggle('hurry', left <= 3);
  }

  /** A question answered on this device: its buttons stop working, until the reveal comes. */
  lockAnswers(): void {
    this.card.querySelectorAll<HTMLButtonElement>('.opts button').forEach(b => { b.disabled = true; });
  }

  /**
   * The answer revealed (GDD 34 rule 16): the right one green, a wrong pick red, the timer gone;
   * `label` says who answered what.
   */
  revealAnswer(right: number, chosen: number | null, label: string): void {
    this.card.classList.add('revealed');
    this.card.classList.remove('hurry');
    const mark = (node: HTMLElement, k: number): void => {
      node.classList.toggle('right', k === right);
      node.classList.toggle('wrong', k === chosen && k !== right);
    };
    this.card.querySelectorAll<HTMLButtonElement>('.opts button').forEach((b, k) => { b.disabled = true; mark(b, k); });
    this.card.querySelectorAll<HTMLElement>('.choices li').forEach(li => mark(li, Number(li.dataset.k)));
    const who = this.card.querySelector('.who') ?? el('p', 'who', this.card.querySelector('.opts')!.parentElement!);
    who.textContent = label;
    this.card.querySelector('.bar.timer')?.remove();
    this.card.querySelector('.secs')?.remove();
  }

  /** Fills the card's progress bar to `fraction` (0–1); null leaves it empty. */
  setProgress(fraction: number | null): void {
    const fill = this.card.querySelector<HTMLElement>('.bar span');
    if (fill) fill.style.width = `${Math.round(Math.min(1, Math.max(0, fraction ?? 0)) * 100)}%`;
  }

  /**
   * Shows the turbo's state on the button under the players: "Turbo", "Turbo ⚡" or "Turbo ⚡⚡".
   * `shown` false hides it: online everyone plays at normal speed (GDD 6 rule 3b).
   */
  setTurbo(speed: Speed, shown = true): void {
    this.turbo.hidden = !shown;
    const b = turboButton(speed, k => this.tr.t(k), this.tr.t('turbo_hint'));
    const tmp = document.createElement('div');
    setHtml(tmp, b);
    const fresh = tmp.firstElementChild!;
    this.turbo.className = fresh.className;
    this.turbo.dataset.speed = speed;
    this.turbo.title = fresh.getAttribute('title') ?? '';
    this.turbo.setAttribute('aria-label', fresh.getAttribute('aria-label') ?? '');
    this.turbo.replaceChildren(...fresh.childNodes);
  }

  /** True when the card on screen is one to read, which advances on its own: its bar fills. */
  get readingCard(): boolean { return this.cardShown && this.card.querySelector('.bar:not(.timer)') !== null; }

  /** True when the card on screen has "Next": a card to read that the player may skip. */
  get skippableCard(): boolean { return this.cardShown && this.card.querySelector('.skip') !== null; }

  /** Hides the card and its answers. */
  hideCard(): void { this.targetStep = null; this.card.classList.add('hidden'); this.card.classList.remove('question', 'revealed', 'hurry'); this.clearAnswers(); }

  private clearAnswers(): void {
    this.actions.querySelectorAll('.act').forEach(b => b.remove());
  }

  /** True when a card is on screen. */
  get cardShown(): boolean { return !this.card.classList.contains('hidden'); }

  /** A short line at the top, gone after a few seconds. */
  /**
   * The match's hour on the chip (GDD 19 rule 9): `HH:MM` and the period's icon; null hides it.
   * Written only when the text changes, so a frame that keeps the minute touches nothing.
   */
  setClock(time: string | null, night = false): void {
    this.clockShown = time !== null;
    const table = !this.pauseBtn.classList.contains('hidden');
    this.clockChip.classList.toggle('hidden', !this.clockShown || !table);
    if (time === null || this.clockChip.dataset.time === `${time}${night}`) return;
    this.clockChip.dataset.time = `${time}${night}`;
    this.clockChip.setAttribute('aria-label', this.tr.t('clock_chip', { time }));
    setHtml(this.clockChip, html`${night ? moonSvg() : sunSvg()}<span>${time}</span>`);
  }

  /**
   * GDD 35 rule 27: the danger the team plays against, beside the clock: the attribute's icon and
   * label, `value` of `max` steps filled; the last step before the mark wears the warning. Null hides it.
   */
  setTeamMeter(view: { icon: string; label: string; value: number; max: number } | null): void {
    this.teamShown = view !== null;
    const table = !this.pauseBtn.classList.contains('hidden');
    this.teamChip.classList.toggle('hidden', !this.teamShown || !table);
    if (!view) return;
    const key = `${view.icon}|${view.label}|${view.value}|${view.max}`;
    if (this.teamChip.dataset.key === key) return;
    this.teamChip.dataset.key = key;
    const value = Math.max(0, Math.min(view.max, view.value));
    this.teamChip.classList.toggle('danger', value >= view.max - 1);
    this.teamChip.setAttribute('aria-label', this.tr.t('team_meter', { label: view.label, value, max: view.max }));
    this.teamChip.title = this.tr.t('team_meter', { label: view.label, value, max: view.max });
    const steps = Array.from({ length: view.max }, (_, k) => html`<i class="${k < value ? 'on' : ''}"></i>`);
    setHtml(this.teamChip, html`${attributeSvg(view.icon)}<span class="lb">${view.label}</span><span class="steps" aria-hidden="true">${steps}</span><span class="n">${value}/${view.max}</span>`);
  }

  /**
   * Makes the event log (GDD 21 rule 7b) with the saved look and size; the handlers save
   * the switch's look and a dragged size. Called once, after the settings are read.
   */
  initLog(look: EventLogLook, size: EventLogSize | null, top: number | null, handlers: LogViewHandlers, short = false): void {
    const colors = (id: string): { light: string; dark: string } | null => {
      const s = this.seats.find(x => x.id === id);
      return s ? { light: s.color, dark: s.dark } : null;
    };
    this.log = new EventLogView(this.root, this.tr, colors, handlers, this.cfg.hud.logMaxLines, this.cfg.hud.logKeptLines, look, size, top, short);
    this.log.show(!this.pauseBtn.classList.contains('hidden'));
  }

  /** True when the match's lines go to the log, not to the toasts: it is on and the screen is wide. */
  get logActive(): boolean { return this.log?.active ?? false; }

  /** The log's look. */
  get logLook(): EventLogLook { return this.log?.current ?? 'off'; }

  /** Sets the log's look; `save` passes it to the handler, as the switch does. */
  setLogLook(look: EventLogLook, save = false): void { this.log?.setLook(look, save); }

  /** True when the log's lines are in their short form (its button, playtest of 2026-12-15). */
  get logShort(): boolean { return this.log?.isShort ?? false; }

  /** A line on top of the log, with its short form; `sub` for an attribute's change under its cause. */
  logLine(segments: readonly Segment[], sub = false, short: readonly Segment[] = segments): void { this.log?.add(segments, sub, short); }

  /** The match's log told again from its first line, in another language (GDD 5, rule 1). */
  retellLog(lines: readonly ToldLine[]): void { this.log?.retell(lines); }

  /** Empties the log, at a new match. */
  clearLog(): void { this.log?.clear(); }

  /** A message for a few seconds; `effect`, what it brings, on a line of its own under it (GDD 21 rule 7). */
  toast(text: string, seconds = this.cfg.screenTiming.toastSeconds, effect: string | null = null): void {
    setHtml(this.toastEl, effect ? html`<b>${text}</b><span class="effect">${effect}</span>` : html`${text}`);
    this.toastEl.classList.remove('hidden');
    this.toastTimer = seconds;
  }

  /** Shows the "back to focus" button. */
  /**
   * The frame-rate display (GDD 27 rule 12): frames per second and the longest frame of the
   * last window, "a riposo" when the idle cap held frames back. Null hides it.
   */
  showFps(reading: FpsReading | null): void {
    this.fps.classList.toggle('hidden', reading === null);
    if (!reading) return;
    const text = this.tr.t('fps_readout', { fps: reading.fps, ms: reading.worstMs });
    this.fps.textContent = reading.idle ? `${text} · ${this.tr.t('fps_idle')}` : text;
  }

  /** True while the frame-rate display is on screen. */
  get fpsShown(): boolean { return !this.fps.classList.contains('hidden'); }

  /** Shows the hint that suggests the performance mode; it stays until answered. */
  showPerfHint(): void { this.perfHint.classList.remove('hidden'); }

  setFocusButton(on: boolean): void { this.focusBtn.classList.toggle('hidden', !on); }

  /** Advances the HUD's own timers. */
  update(dt: number): void {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner.classList.remove('in');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }
  }

  // ── Timeline detail ──────────────────────────────────────────────────────────────

  private toggleDetail(key: string): void {
    if (this.openKey === key) this.closeDetail(); else this.showDetail(key);
  }

  private showDetail(key: string): void {
    const it = this.items.find(i => i.key === key);
    if (!it) return this.closeDetail();
    const t = this.tr.t.bind(this.tr);
    const { color, icon, label } = this.look(it);
    let body: SafeHtml;
    if (it.kind === 'end') {
      body = html`<h3>${t('end_title')}</h3><p>${t('end_text', { round: it.round, left: Math.max(0, it.round - this.round) })}</p>`;
    } else if (it.kind !== 'turn') {
      const read = (x: Text): string => this.read(x);
      body = it.event ? html`<h3>${read(it.event.title)}</h3><p>${read(it.event.text)}</p>`
        : html`<h3>${it.kind === 'event' ? label : t('surprise')}</h3><p>${t('surprise_text', { name: it.subject ? this.seat(it.subject).name : t('everyone') })}</p>`;
    } else {
      const r = this.rows.find(x => x.id === it.subject);
      const state = it.skipped ? t('turn_skipped') : it.status === 'past' ? t('status_played') : it.status === 'current' ? t('status_playing') : t('status_waiting');
      const attrs = r && !this.raceShown ? [...this.pack.attributes.values()].filter(a => a.visible !== false).map(a => `${attributeLabel(this.pack, a.id, this.read)} ${r.attrs[a.id] ?? 0}`).join(' · ') : '';
      body = html`<h3>${t('turn_of', { name: label })}</h3><p>${t('event_round', { round: it.round })} · ${state}</p>${r ? html`<p>${t('tile_label', { pos: r.pos })}${attrs ? ` · ${attrs}` : ''}</p>` : ''}`;
    }
    this.detail.style.setProperty('--c', color);
    setHtml(this.detail, html`<span class="ic">${icon}</span>${body}`);
    this.detail.classList.remove('hidden');
    this.openKey = key;
    this.track.querySelectorAll('.loop').forEach(b => b.classList.toggle('open', (b as HTMLElement).dataset.key === key));
  }

  private closeDetail(): void {
    this.openKey = null;
    this.detail.classList.add('hidden');
    this.track.querySelectorAll('.loop.open').forEach(b => b.classList.remove('open'));
  }

  private look(it: TimelineItem): { color: string; icon: SafeHtml; label: string } {
    const t = this.tr.t.bind(this.tr);
    if (it.kind === 'end') return { color: this.cfg.endColor, icon: flagSvg(this.cfg.endColor), label: t('end') };
    if (it.kind !== 'turn') {
      const grey = this.palette?.director ?? this.cfg.directorColor;
      // An event loop shows its group, never its event, until the event is drawn (GDD 20, rule 5).
      if (it.kind === 'event' && it.group !== undefined) {
        const g = this.groupInfo(it.group);
        const actor = this.pack.rules.actors?.find(a => a.group === it.group && a.icon_image);
        const portrait = this.packImage(actor?.icon_image);
        return { color: g.color, icon: groupSvg(g.icon, g.color, portrait), label: actor && portrait ? this.read(actor.name) : g.label };
      }
      // A question shows its category's colour, token and name (GDD 34 rule 7).
      const cat = it.category !== undefined ? this.pack.categories.find(c => c.id === it.category) : undefined;
      if (cat) return { color: cat.color, icon: tokenSvg(categoryTokenIcon(this.pack, cat.id), cat.color, true), label: this.read(cat.name) };
      return { color: grey, icon: starSvg(grey), label: t('director') };
    }
    const s = this.seat(it.subject!);
    return { color: s.color, icon: pawnIcon(s.styleIndex, s.color, s.dark, s.photo), label: s.name };
  }

  /** An event group's colour: core default, then the theme's own (GDD 32, rule 2b). */
  groupColor(group: string): string { return this.groupInfo(group).color; }

  /** An event group's icon, by name. */
  groupIcon(group: string): string { return this.groupInfo(group).icon; }

  /** An event group's name as the player reads it ("Bankruptcy", or the theme's own). */
  groupLabel(group: string): string { return this.groupInfo(group).label; }

  /** How an event group looks: core defaults, then the theme's own (GDD 32, rule 2b). The label is plain text. */
  private groupInfo(group: string): { icon: string; color: string; label: string } {
    return groupLook(group, this.cfg.eventGroups, this.palette?.groups, this.palette?.director ?? this.cfg.directorColor,
      k => (this.tr.has(k) ? this.tr.t(k) : null), this.read);
  }

  private seat(id: string): SeatInfo {
    return this.seats.find(s => s.id === id)!;
  }

  /** The share of the lid over its lettering, where the photograph shows its subject. */
  get lidRoom(): number {
    const lid = this.lid?.getBoundingClientRect(), text = this.lid?.parentElement?.querySelector('h1')?.getBoundingClientRect();
    return lid && text && lid.height > 0 ? (text.top - lid.top) / lid.height : 1;
  }

  /** The main menu's lid, where the table's photograph goes; null on every other screen. */
  get lid(): HTMLCanvasElement | null { return this.screen.classList.contains('hidden') ? null : this.screen.querySelector<HTMLCanvasElement>('.lidphoto'); }
}

const BOLT = html`<svg class="bolt" viewBox="0 0 12 16" aria-hidden="true"><path d="M7 0 1 9h4l-1 7 6-9H6z" fill="currentColor"/></svg>`;

/**
 * The turbo button (GDD 30 rule 5, GDD 21 rule 8): "Turbo" when off, one bolt in turbo, two in
 * Turbo 2; a press goes to the next state. `hint` is the key, shown on large screens. `offKey`
 * names the off state's text: the lobby reads "Normale" there (decision 2026-12-07).
 */
export function turboButton(speed: Speed, t: (key: string) => string, hint = '', offKey = 'turbo'): SafeHtml {
  const bolts = speed === 'hyper' ? [BOLT, BOLT] : speed === 'turbo' ? [BOLT] : [];
  const label = t(`turbo_${speed}`);
  return html`<button class="turbo${speed === 'off' ? '' : ' on'}${speed === 'hyper' ? ' hyper' : ''}" data-speed="${speed}" aria-label="${label}" title="${label}"><span>${t(speed === 'off' ? offKey : 'turbo')}</span>${bolts.length ? html`<span class="bolts">${bolts}</span>` : ''}${hint ? keyHint(hint, 'rt') : ''}</button>`;
}
