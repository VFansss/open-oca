// The one place data/config.json, data/config_timing.json (every time in the game, in one
// file) and data/config_sounds.json (the sound effects) are read. The file's keys are snake_case and each
// tuning value is { value, min, max, step } (.claude/rules/data-files.md); this module
// maps them once into the camelCase types the code uses. A wire-format boundary.

import raw from '../data/config.json';
import rawTiming from '../data/config_timing.json';
import rawSounds from '../data/config_sounds.json';
import type { AiTuning } from './game/ai';
import type { GhostLimits } from './game/ghost';
import type { CoreGroupLooks } from './ui/group-look';
import type { Timing } from './play/match-controller';
import { toMinute, type TimeOfDayTuning } from './play/clock';
import type { PadTuning } from './play/gamepad';
import type { SoundMoment, SoundTuning } from './play/sounds';
import type { ClockSetting } from './game/pack';
import type { ShotFrequency, ShotKind, ShotRarity } from './play/camera-shots';
import type { ShotBounds, ShotShape, SpiralTuning } from './world/world';

/** A tuning value as stored in config.json. */
export interface Tunable { value: number; min: number; max: number; step: number }

/** A seat's colours. Its name is its character's (GDD 31 rule 3b), the first seat's the player's. */
export interface SeatStyle { color: string; dark: string }

/** Camera tuning. */
export interface CameraTuning {
  fov: number; distance: number; height: number; follow: number; dragSpeed: number; offFocus: number;
  /** The player's zoom (GDD 18 rule 8): bounds as distance factors, wheel speed, and the off-focus threshold (logarithms). */
  zoomMin: number; zoomMax: number; wheelZoom: number; offZoom: number;
}

/** GDD 35 rules 27g–27i: the statue at the centre of the table. */
export interface StatueTuning { frameShare: number; holeRadius: number; turnSpeed: number; leapSeconds: number; leapDistance: number; leapHeight: number; nightGlow: number; hitSeconds: number; fallSeconds: number }

/** The feedback pill over a pawn: how long it stays, how far it drifts per second, its colours. */
export interface FeedbackTuning {
  pillSeconds: number; pillDrift: number; goodColor: string; badColor: string; creamColor: string; inkColor: string;
}

/** How long the screen's own effects last, in seconds (config_timing.json, `screen`). */
export interface ScreenTiming {
  toastSeconds: number; rollToastExtraSeconds: number; tilePulseSeconds: number; tileRiskBlinkHz: number; timelineSlideSeconds: number;
  /** The scene's fade between day and night. */
  nightFadeSeconds: number;
  /** The soundtrack banner: how long it slides in (and out), how long it stays (GDD 23, rule 5). */
  trackBannerSlideSeconds: number;
  trackBannerHoldSeconds: number;
}

/** Frame budget on screen (design/gdd/performance.md, rules 5, 8 and 10). */
export interface PerformanceTuning {
  hintWindowSeconds: number; hintP95Ms: number; idleFps: number;
  /** How often the frame-rate display updates (rule 12). */
  fpsWindowSeconds: number;
  /** The performance mode's pixel-ratio ceiling and shadow map. */
  modePixelRatio: number; modeShadowMapSize: number;
}

/** The limits of a pack opened from a file (design/gdd/pack-loading.md, rule 3). */
export interface PackLimits {
  zipMb: number; files: number; fileMb: number; jsonMb: number; totalMb: number;
  /** A file expanding more than this many times is refused, when it expands past `ratioFromKb`. */
  compressionRatio: number; ratioFromKb: number;
}

/** The hidden debug mode's switch (GDD 22 rule 5d): taps on the game version in the main menu. */
export interface DebugTuning {
  /** Taps in a row that turn it on or off. */
  taps: number;
  /** The longest the taps may take, first to last. */
  tapWindowSeconds: number;
}

/** A match over the network (GDD 6, ADR-0009, ADR-0013). */
export interface NetworkTuning {
  /** The room server (ADR-0013), `https://…`; empty until it is deployed. */
  relayUrl: string;
  /** STUN (or TURN) server URLs the peers find their public address with. */
  iceServers: string[];
  /** Seconds a seat on another device may keep the match waiting before the host can move it on (GDD 6 rule 8c). */
  stallSeconds: number;
  /** "Public rooms" shows the list read on "Play online" while it is this young (GDD 6 rule 3c). */
  lobbyCacheSeconds: number;
  /** The longest the browser gathers addresses before the invite or reply code is written. */
  gatherSeconds: number;
  /**
   * Online, the seconds a card to OK holds every screen before it closes by itself (playtest of
   * 2026-12-14); 0 turns it off: the card waits for the OK as offline.
   */
  cardSecondsOnline: number;
  /** The countdown with the rules between "Play" and the match, offline and on every screen of a room (0: none). */
  startCountdownSeconds: number;
  /** The countdown on every screen before a match paused for everyone goes on (GDD 28 rule 7; 0: none). */
  resumeSeconds: number;
  /** How often the host of a paused room lets the server hear of it, or it would close it as silent (GDD 28 rule 10). */
  pauseAliveSeconds: number;
}

/** The time of day (GDD 19): the periods, the night curve, and the lobby's starting values. */
export interface TimeOfDayConfig extends TimeOfDayTuning {
  /** What the lobby shows first for each kind of clock. */
  readonly lobby: { readonly fixed: ClockSetting; readonly span: ClockSetting; readonly cycle: ClockSetting };
  /** The real minutes a span or a cycle may take, in the lobby. */
  readonly minutes: Tunable;
}

/** Graphics settings. */
export interface GraphicsTuning { shadows: boolean; shadowMapSize: number; maxPixelRatio: number }

/** Everything the game reads from config.json, typed. */
export interface GameConfig {
  seed: number;
  /** The game's version, checked against a pack's `game_version` (GDD 2, rule 2). */
  gameVersion: string;
  /** Where the source code lives: the credits screen links it (GDD 22). */
  sourceUrl: string;
  /** The bundled pack played when the page names none. */
  pack: string;
  /** A match over the network (GDD 6, ADR-0009). */
  network: NetworkTuning;
  /** The hidden debug mode's switch (GDD 22 rule 5d). */
  debug: DebugTuning;
  /** The time of day (GDD 19). */
  timeOfDay: TimeOfDayConfig;
  volume: number;
  /** The music's and the effects' volumes when nothing is saved (GDD 23 rule 6). */
  musicVolume: number;
  sfxVolume: number;
  aiCount: Tunable;
  /** The fewest players the lobby lets a match start with. */
  minPlayers: number;
  seats: SeatStyle[];
  directorColor: string;
  endColor: string;
  /** The no-entry sign over a turn that will be skipped (request 17). */
  skipColor: string;
  /** The engine's default look of each event group in the timeline; a pack theme overrides or extends it (GDD 32 rule 2b). */
  eventGroups: CoreGroupLooks;
  ai: AiTuning;
  timing: Timing;
  screenTiming: ScreenTiming;
  layout: SpiralTuning;
  camera: CameraTuning;
  /** The photograph of a Mode's table in the first step and in the lobby (GDD 31 rule 1b). */
  tablePhoto: { width: number; height: number; quality: number; fov: number; distance: number; eyeHeight: number; turn: number; nightLight: number };
  /** The photograph of the table on the main menu's lid (GDD 22 rule 5). */
  menuPhoto: { fov: number; distance: number; height: number; turn: number; lookHeight: number; pawnsX: number; nightLight: number };
  /** The camera's close looks in slow motion (GDD 18 rule 10). */
  cameraShots: CameraShotsConfig;
  feedback: FeedbackTuning;
  statue: StatueTuning;
  /** How many attributes a player's row shows before the rest folds into "+N". */
  hud: { attributesShown: number; playersVisiblePhone: number; playersVisibleDesktop: number; logMaxLines: number; logKeptLines: number; loseWarningSteps: number; dangerTiles: number };
  graphics: GraphicsTuning;
  /** GDD 33: the ghosts on the board at most, how solid they look and how long an answer's sign stays, how strict the suitability is (ADR-0015 decision 2) and its share of a frame, how long a call to the server may take and how often a result goes again. */
  ghost: { maxOnBoard: number; opacity: number; markSeconds: number; limits: GhostLimits; requestSeconds: number; retrySeconds: number; fitMsPerFrame: number };
  performance: PerformanceTuning;
  packLimits: PackLimits;
  accessibility: AccessibilityConfig;
  /** How a gamepad feels (GDD 24 rule 7). */
  gamepad: PadTuning;
  /** The sound effects: each moment's files and volume (GDD 23 rule 10). */
  sounds: SoundTuning;
}

/** The accessibility options (GDD 24): the choices offered and the colour-blind palette. */
export interface AccessibilityConfig {
  /** The text sizes the options offer (rule 2). */
  textScales: readonly number[];
  /** The reading-time multipliers the options offer (rule 5). */
  readingScales: readonly number[];
  /** The players' colours with colour blindness, in seat order: Okabe–Ito (rule 4). */
  colorblindPlayers: readonly string[];
  /** The ink the dark variants of those colours are mixed with. */
  colorblindVariantInk: string;
}

/** The camera's shots: how rare, within what bounds, and the shape of each (GDD 18 rule 10). */
export interface CameraShotsConfig {
  rarity: Record<Exclude<ShotFrequency, 'off'>, ShotRarity>;
  bounds: ShotBounds;
  /** A jump back of at least this share of the board is a setback. */
  setbackShare: number;
  /** The hops at the end of the winning walk that the shot shows. */
  finishHops: number;
  kinds: Record<ShotKind, ShotShape>;
}

type Raw = typeof raw;
type RawTiming = typeof rawTiming;
type RawSounds = typeof rawSounds;

/** Maps the raw file into a GameConfig. Exported so tests can map a modified copy. */
export function mapConfig(r: Raw, rt: RawTiming = rawTiming, rs: RawSounds = rawSounds): GameConfig {
  const t = rt.match, sc = rt.screen, c = r.camera;
  return {
    seed: r.seed,
    gameVersion: r.game_version,
    sourceUrl: r.source_url,
    pack: r.pack,
    network: { relayUrl: r.network.relay_url, iceServers: r.network.ice_servers, gatherSeconds: r.network.gather_seconds.value, stallSeconds: r.network.stall_seconds.value, lobbyCacheSeconds: r.network.lobby_cache_seconds.value,
      cardSecondsOnline: r.network.card_seconds_online.value, startCountdownSeconds: r.network.start_countdown_seconds.value,
      resumeSeconds: r.network.resume_seconds.value, pauseAliveSeconds: r.network.pause_alive_minutes.value * 60 },
    debug: { taps: r.debug.taps.value, tapWindowSeconds: r.debug.tap_window_seconds.value },
    timeOfDay: {
      periods: r.time_of_day.periods.map(([from, id]) => ({ from: toMinute(from), id })),
      night: r.time_of_day.night.map(([at, v]) => [toMinute(at as string), v as number] as const),
      syncSeconds: r.time_of_day.sync_seconds.value,
      lobby: r.time_of_day.lobby as TimeOfDayConfig['lobby'],
      minutes: r.time_of_day.minutes,
    },
    volume: r.volume.value,
    sounds: {
      minGapSeconds: rs.min_gap_seconds.value,
      moments: Object.fromEntries(Object.entries(rs.moments).map(([m, s]) => [m, { files: s.files, volume: s.volume.value }])) as Record<SoundMoment, { files: string[]; volume: number }>,
    },
    musicVolume: r.music_volume.value,
    sfxVolume: r.sfx_volume.value,
    aiCount: r.ai_count,
    minPlayers: r.min_players.value,
    seats: r.seats,
    directorColor: r.director_color,
    endColor: r.end_color,
    skipColor: r.skip_color,
    eventGroups: r.event_groups as CoreGroupLooks,
    ai: {
      tileWorth: r.ai.tile_worth.value, skipCost: r.ai.skip_cost.value,
      rerollWorth: r.ai.reroll_worth.value, normalMistake: r.ai.normal_mistake.value,
      quizNormal: [r.ai.quiz_normal_min.value, r.ai.quiz_normal_max.value],
      quizHard: [r.ai.quiz_hard_min.value, r.ai.quiz_hard_max.value],
      coop: { progress: r.ai.coop_progress.value, rescue: r.ai.coop_rescue.value, cost: r.ai.coop_cost.value },
      cards: { tileDamage: r.ai.cards_tile_damage.value, margin: r.ai.cards_margin.value, danger: r.ai.cards_danger.value },
    },
    timing: {
      hopSeconds: t.hop_seconds.value, rollSeconds: t.roll_seconds.value, cardSeconds: t.card_seconds.value,
      directorCardSeconds: t.director_card_seconds.value, eventSeconds: t.event_seconds.value,
      loopSeconds: t.loop_seconds.value, attributeSeconds: t.attribute_seconds.value,
      thinkSeconds: t.think_seconds.value, endSeconds: t.end_seconds.value,
      readingWordsPerSecond: t.reading_words_per_second.value, readingExtraSeconds: t.reading_extra_seconds.value,
      turboSpeed: t.turbo_speed.value, hyperSpeed: t.hyper_speed.value, aiChoiceSeconds: t.ai_choice_seconds.value,
      tileWordsPerSecond: t.tile_words_per_second.value, tileMaxSeconds: t.tile_max_seconds.value,
      questionWordsPerSecond: t.question_words_per_second.value, answerRevealSeconds: t.answer_reveal_seconds.value,
      aiAnswerSeconds: t.ai_answer_seconds.value,
      handSeconds: t.hand_seconds.value, cardPlaySeconds: t.card_play_seconds.value, strikeSeconds: t.strike_seconds.value,
    },
    screenTiming: {
      toastSeconds: sc.toast_seconds.value, rollToastExtraSeconds: sc.roll_toast_extra_seconds.value,
      tilePulseSeconds: sc.tile_pulse_seconds.value, tileRiskBlinkHz: sc.tile_risk_blink_hz.value, timelineSlideSeconds: sc.timeline_slide_seconds.value,
      nightFadeSeconds: sc.night_fade_seconds.value,
      trackBannerSlideSeconds: sc.track_banner_slide_seconds.value, trackBannerHoldSeconds: sc.track_banner_hold_seconds.value,
    },
    layout: { spacing: r.layout.spacing.value, ringGap: r.layout.ring_gap.value, innerRadius: r.layout.inner_radius.value },
    cameraShots: {
      rarity: { rare: { chance: r.camera_shots.rare.chance.value, gapSeconds: r.camera_shots.rare.gap_seconds.value }, often: { chance: r.camera_shots.often.chance.value, gapSeconds: r.camera_shots.often.gap_seconds.value } },
      bounds: { inSeconds: r.camera_shots.in_seconds.value, outSeconds: r.camera_shots.out_seconds.value, edge: r.camera_shots.edge.value, viewReach: r.camera_shots.view_reach.value },
      setbackShare: r.camera_shots.setback_share.value,
      finishHops: r.camera_shots.finish_hops.value,
      kinds: Object.fromEntries(Object.entries(r.camera_shots.kinds).map(([k, s]) => [k, { seconds: s.seconds.value, slow: s.slow.value, distance: s.distance.value, height: s.height.value, turn: s.turn.value }])) as Record<ShotKind, ShotShape>,
    },
    tablePhoto: {
      width: r.table_photo.width.value, height: r.table_photo.height.value, quality: r.table_photo.quality.value, fov: r.table_photo.fov.value,
      distance: r.table_photo.distance.value, eyeHeight: r.table_photo.eye_height.value, turn: r.table_photo.turn.value, nightLight: r.table_photo.night_light.value,
    },
    menuPhoto: {
      fov: r.menu_photo.fov.value, distance: r.menu_photo.distance.value, height: r.menu_photo.height.value,
      turn: r.menu_photo.turn.value, lookHeight: r.menu_photo.look_height.value, pawnsX: r.menu_photo.pawns_x.value, nightLight: r.menu_photo.night_light.value,
    },
    camera: {
      fov: c.fov.value, distance: c.distance.value, height: c.height.value, follow: c.follow.value,
      dragSpeed: c.drag_speed.value, offFocus: c.off_focus.value,
      zoomMin: c.zoom_min.value, zoomMax: c.zoom_max.value, wheelZoom: c.wheel_zoom.value, offZoom: c.off_zoom.value,
    },
    hud: {
      attributesShown: r.hud.attributes_shown.value,
      playersVisiblePhone: r.hud.players_visible_phone.value, playersVisibleDesktop: r.hud.players_visible_desktop.value,
      logMaxLines: r.hud.log_max_lines.value, logKeptLines: r.hud.log_kept_lines.value,
      loseWarningSteps: r.hud.lose_warning_steps.value, dangerTiles: r.hud.danger_tiles.value,
    },
    feedback: {
      pillSeconds: sc.pill_seconds.value, pillDrift: r.feedback.pill_drift.value,
      goodColor: r.feedback.good_color, badColor: r.feedback.bad_color,
      creamColor: r.feedback.cream_color, inkColor: r.feedback.ink_color,
    },
    statue: {
      frameShare: r.statue.frame_share.value, holeRadius: r.statue.hole_radius.value, turnSpeed: r.statue.turn_speed.value,
      leapSeconds: r.statue.leap_seconds.value, leapDistance: r.statue.leap_distance.value, leapHeight: r.statue.leap_height.value, nightGlow: r.statue.night_glow.value,
      hitSeconds: r.statue.hit_seconds.value, fallSeconds: r.statue.fall_seconds.value,
    },
    graphics: {
      shadows: r.graphics.shadows, shadowMapSize: r.graphics.shadow_map_size,
      maxPixelRatio: r.graphics.max_pixel_ratio.value,
    },
    packLimits: {
      zipMb: r.pack_limits.zip_mb, files: r.pack_limits.files, fileMb: r.pack_limits.file_mb, jsonMb: r.pack_limits.json_mb,
      totalMb: r.pack_limits.total_mb, compressionRatio: r.pack_limits.compression_ratio, ratioFromKb: r.pack_limits.ratio_from_kb,
    },
    ghost: {
      maxOnBoard: r.ghost.max_on_board.value, opacity: r.ghost.opacity.value, markSeconds: r.ghost.mark_seconds.value,
      limits: { pairs: r.ghost.pairs.value, sameLuckMin: r.ghost.same_luck_min.value, skillMin: r.ghost.skill_min.value },
      requestSeconds: r.ghost.request_seconds.value, retrySeconds: r.ghost.retry_seconds.value, fitMsPerFrame: r.ghost.fit_ms_per_frame.value,
    },
    performance: {
      hintWindowSeconds: r.performance.hint_window_seconds.value, hintP95Ms: r.performance.hint_p95_ms.value,
      idleFps: r.performance.idle_fps.value, fpsWindowSeconds: r.performance.fps_window_seconds.value, modePixelRatio: r.performance.mode_pixel_ratio.value,
      modeShadowMapSize: r.performance.mode_shadow_map_size,
    },
    gamepad: {
      stickPress: r.gamepad.stick_press.value, stickRest: r.gamepad.stick_rest.value,
      repeatAfter: r.gamepad.repeat_after_seconds.value, repeatEvery: r.gamepad.repeat_every_seconds.value,
      turnPixels: r.gamepad.turn_pixels.value, scrollPixels: r.gamepad.scroll_pixels.value, zoomRate: r.gamepad.zoom_rate.value,
    },
    accessibility: {
      textScales: r.accessibility.text_scales, readingScales: r.accessibility.reading_scales,
      colorblindPlayers: r.accessibility.colorblind_players, colorblindVariantInk: r.accessibility.colorblind_variant_ink,
    },
  };
}

/** The game's configuration. */
export const config: GameConfig = mapConfig(raw);
