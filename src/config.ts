// The one place data/config.json is read. The file's keys are snake_case and each
// tuning value is { value, min, max, step } (.claude/rules/data-files.md); this module
// maps them once into the camelCase types the code uses. A wire-format boundary.

import raw from '../data/config.json';
import type { AiTuning } from './game/ai';
import type { Timing } from './play/match-controller';
import type { SpiralTuning } from './world/world';

/** A tuning value as stored in config.json. */
export interface Tunable { value: number; min: number; max: number; step: number }

/** A seat's look: its name and colours. */
export interface SeatStyle { name: string; color: string; dark: string }

/** Camera tuning. */
export interface CameraTuning {
  fov: number; distance: number; height: number; follow: number; dragSpeed: number; offFocus: number;
}

/** The feedback pill over a pawn: how long it stays, how far it drifts per second, its colours. */
export interface FeedbackTuning {
  pillSeconds: number; pillDrift: number; goodColor: string; badColor: string; creamColor: string; inkColor: string;
}

/** Graphics settings. */
export interface GraphicsTuning { shadows: boolean; shadowMapSize: number; maxPixelRatio: number }

/** Everything the game reads from config.json, typed. */
export interface GameConfig {
  seed: number;
  /** The game's version, checked against a pack's `game_version` (GDD 2, rule 2). */
  gameVersion: string;
  /** The bundled pack played when the page names none. */
  pack: string;
  volume: number;
  aiCount: Tunable;
  /** The fewest players the lobby lets a match start with. */
  minPlayers: number;
  seats: SeatStyle[];
  directorColor: string;
  endColor: string;
  /** The no-entry sign over a turn that will be skipped (request 17). */
  skipColor: string;
  ai: AiTuning;
  timing: Timing;
  layout: SpiralTuning;
  camera: CameraTuning;
  feedback: FeedbackTuning;
  /** How many attributes a player's row shows before the rest folds into "+N". */
  hud: { attributesShown: number };
  graphics: GraphicsTuning;
}

type Raw = typeof raw;

/** Maps the raw file into a GameConfig. Exported so tests can map a modified copy. */
export function mapConfig(r: Raw): GameConfig {
  const t = r.timing, c = r.camera;
  return {
    seed: r.seed,
    gameVersion: r.game_version,
    pack: r.pack,
    volume: r.volume.value,
    aiCount: r.ai_count,
    minPlayers: r.min_players.value,
    seats: r.seats,
    directorColor: r.director_color,
    endColor: r.end_color,
    skipColor: r.skip_color,
    ai: {
      tileWorth: r.ai.tile_worth.value, skipCost: r.ai.skip_cost.value,
      rerollWorth: r.ai.reroll_worth.value, normalMistake: r.ai.normal_mistake.value,
    },
    timing: {
      hopSeconds: t.hop_seconds.value, rollSeconds: t.roll_seconds.value, cardSeconds: t.card_seconds.value,
      directorCardSeconds: t.director_card_seconds.value, eventSeconds: t.event_seconds.value,
      loopSeconds: t.loop_seconds.value, attributeSeconds: t.attribute_seconds.value,
      thinkSeconds: t.think_seconds.value, endSeconds: t.end_seconds.value,
      readingWordsPerSecond: t.reading_words_per_second.value, readingExtraSeconds: t.reading_extra_seconds.value,
      turboSpeed: t.turbo_speed.value, aiChoiceSeconds: t.ai_choice_seconds.value,
    },
    layout: { spacing: r.layout.spacing.value, ringGap: r.layout.ring_gap.value, innerRadius: r.layout.inner_radius.value },
    camera: {
      fov: c.fov.value, distance: c.distance.value, height: c.height.value, follow: c.follow.value,
      dragSpeed: c.drag_speed.value, offFocus: c.off_focus.value,
    },
    hud: { attributesShown: r.hud.attributes_shown.value },
    feedback: {
      pillSeconds: r.feedback.pill_seconds.value, pillDrift: r.feedback.pill_drift.value,
      goodColor: r.feedback.good_color, badColor: r.feedback.bad_color,
      creamColor: r.feedback.cream_color, inkColor: r.feedback.ink_color,
    },
    graphics: {
      shadows: r.graphics.shadows, shadowMapSize: r.graphics.shadow_map_size,
      maxPixelRatio: r.graphics.max_pixel_ratio.value,
    },
  };
}

/** The game's configuration. */
export const config: GameConfig = mapConfig(raw);
