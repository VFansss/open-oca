// The shape of every pack file (design/gdd/pack-format.md, rules 2–9; GDD 4 for
// attributes, GDD 10 for triggers; ADR-0002, Decision 3). Every object is strict:
// an unknown key is an error. The pack's TypeScript types come from here.

import { ZOD_JITLESS } from './zod-setup';
import * as z from 'zod/mini';

void ZOD_JITLESS;

/** Engine limit of every attribute value (GDD 4, F1). */
const LIMIT = 9999;

const int = (min: number, max: number) => z.int().check(z.minimum(min), z.maximum(max));
const id = z.string().check(z.regex(/^[a-z0-9_-]{1,40}$/));
const semver = z.string().check(z.regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/));

/** A text: one string in the pack's default language, or `{ "it": "…", "en": "…" }`. */
export const Text = z.union([z.string(), z.record(z.string().check(z.regex(/^[a-z]{2,3}$/)), z.string())]);
export type Text = z.infer<typeof Text>;

/** GDD 35 rule 27g: the statues the game builds itself (a pack's GLB may come later). */
export const STATUE_FIGURES = ['fox'] as const;

/** The engine's closed effect vocabulary (rule 4; GDD 35 rule 15 adds `flood` and `drain`, GDD 36 rule 4 `strike` and `deal`, GDD 35 rule 6b `hold`). */
export const EFFECT_TYPES = ['attribute', 'move', 'move_to', 'move_again', 'skip', 'trap', 'release', 'reroll', 'event', 'question', 'flood', 'drain', 'strike', 'deal', 'hold'] as const;

/** GDD 36 rule 3: the drawings a card of a hand can wear (built by the game, never files). */
export const CARD_ARTS = ['feet', 'beak', 'charge', 'pending_order', 'false_lead', 'loss_project'] as const;
/** The picture of a card (GDD 36 rule 9). */
export type CardArt = (typeof CARD_ARTS)[number];

/** GDD 35 rule 13: who a player effect touches; `self` (the default) is the loop's subject. */
export const WHO = ['self', 'chosen', 'others', 'all', 'leader', 'last'] as const;
/** GDD 35 rule 13: among whom `who: chosen` chooses. */
export const AMONG = ['free', 'trapped', 'any'] as const;
const who = { who: z.optional(z.enum(WHO)), among: z.optional(z.enum(AMONG)) };
/** GDD 35 rule 16: where `flood` and `drain` act. */
const Where = z.optional(z.enum(['random', 'ahead', 'near_subject']));

export const Effect = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('attribute'), attribute: id,
    delta: z.optional(int(-LIMIT, LIMIT)), min: z.optional(int(-LIMIT, LIMIT)), max: z.optional(int(-LIMIT, LIMIT)), set: z.optional(int(-LIMIT, LIMIT)),
    // GDD 35 rule 6: an attribute of that actor instead of a player's.
    actor: z.optional(id),
    ...who,
  }),
  z.strictObject({ type: z.literal('move'), by: z.optional(int(-999, 999)), min: z.optional(int(-999, 999)), max: z.optional(int(-999, 999)), ...who }),
  z.strictObject({ type: z.literal('move_to'), to: int(0, 9999), ...who }),
  z.strictObject({ type: z.literal('move_again'), ...who }),
  z.strictObject({ type: z.literal('skip'), turns: int(1, 99), ...who }),
  // `escape: even`: the trapped player rolls on their turn and comes out on an even number (2026-12-06).
  z.strictObject({ type: z.literal('trap'), escape: z.optional(z.enum(['even', 'odd'])), ...who }),
  // `release`: frees the subject from its trap, so a move after it takes the pawn out (cross-review S-1, 2026-12-06).
  z.strictObject({ type: z.literal('release'), ...who }),
  z.strictObject({ type: z.literal('reroll'), ...who }),
  z.strictObject({ type: z.literal('event'), group: id, ...who }),
  // GDD 34 rule 8: a question of a category, asked at the end of the effect list like an event.
  z.strictObject({ type: z.literal('question'), category: id, ...who }),
  // GDD 35 rule 15: one step down for `count` tiles (healthy → at risk → gone); `"level"` reads `rules.flood`.
  z.strictObject({ type: z.literal('flood'), count: z.union([int(1, 10), z.literal('level')]), where: Where }),
  // GDD 35 rule 15: `count` tiles at risk back to healthy.
  z.strictObject({ type: z.literal('drain'), count: int(1, 10), where: Where }),
  // GDD 36 rule 4: the subject's next roll of this turn hits the Ruleset's `cards.target` for `hit`
  // times the die (halves allowed, rounded up) and walks `steps` times the die (0: the pawn stays).
  z.strictObject({ type: z.literal('strike'), hit: z.number().check(z.minimum(0), z.maximum(10), z.multipleOf(0.5)), steps: int(0, 5) }),
  // GDD 36 rule 6: every card the player used is back in the hand.
  z.strictObject({ type: z.literal('deal'), ...who }),
  // GDD 35 rule 6b: that actor misses its next `times` moves, the one already planned included.
  z.strictObject({ type: z.literal('hold'), actor: id, times: int(1, 9) }),
]);
export type Effect = z.infer<typeof Effect>;

/**
 * A figure of `figures.json` (GDD 2 rule 13): its model is a `.glb` under `figures/`. `tint` is
 * the colour of the part that takes the player's colour, `tint_mask` the greyscale PNG that says
 * where it is (made by `npm run pack`, or by hand), `tint_tolerance` how near to `tint` a pixel
 * must be for `npm run pack` to take it (1–100, default 30).
 */
export const Figure = z.strictObject({
  id, name: Text, model: z.string(),
  tint: z.optional(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/))),
  tint_mask: z.optional(z.string()),
  tint_tolerance: z.optional(int(1, 100)),
});

export const Manifest = z.strictObject({
  collectible_model: z.optional(z.string().check(z.regex(/^collectibles\/[a-z0-9_-]+\.glb$/))),
  game_version: semver,
  id: z.string().check(z.regex(/^[a-z0-9_-]{3,40}$/)),
  version: semver,
  name: Text,
  subtitle: z.optional(Text),
  description: z.optional(Text),
  authors: z.optional(z.array(z.string())),
  license: z.string().check(z.minLength(1)),
  default_language: z.string().check(z.regex(/^[a-z]{2,3}$/)),
  base: z.optional(z.strictObject({ id: z.string().check(z.regex(/^[a-z0-9_-]{3,40}$/)), min_version: semver })),
  /** GDD 14 rule 23: the Ruleset the lobby offers first, and the order it lists the Modes in. */
  play: z.optional(z.strictObject({ ruleset: id, modes: z.optional(z.array(id)) })),
});
export type Manifest = z.infer<typeof Manifest>;

/** The seven trigger points (GDD 10, rule 2). */
export const TRIGGER_POINTS = ['match_start', 'round_start', 'loop_start', 'tile_landed', 'attribute_threshold', 'loop_end', 'round_end'] as const;

export const Launch = z.union([
  z.enum(['now', 'next']),
  z.strictObject({ in_loops: int(1, 99) }),
  z.strictObject({ in_rounds: int(1, 99) }),
  z.strictObject({ round: int(1, 9999) }),
]);
export type Launch = z.infer<typeof Launch>;

export const TriggerRule = z.strictObject({
  id,
  at: z.enum(TRIGGER_POINTS),
  group: id,
  launch: z.optional(Launch),
  for_each: z.optional(z.enum(['none', 'each', 'random'])),
  chance: z.optional(z.number().check(z.minimum(0), z.maximum(1))),
  round: z.optional(z.strictObject({ from: z.optional(int(1, 9999)), to: z.optional(int(1, 9999)), every: z.optional(int(1, 99)) })),
  tiles: z.optional(z.array(int(0, 9999))),
  tile_types: z.optional(z.array(id)),
  loop: z.optional(z.enum(['turn', 'event', 'command'])),
  time_of_day: z.optional(z.array(id)),
  attribute: z.optional(id),
  at_most: z.optional(int(-LIMIT, LIMIT)),
  at_least: z.optional(int(-LIMIT, LIMIT)),
  cooldown_rounds: z.optional(int(1, 99)),
  /** GDD 35 rule 20: only a subject that is free, or trapped. */
  subject: z.optional(z.enum(['free', 'trapped', 'any'])),
});
export type TriggerRule = z.infer<typeof TriggerRule>;

/**
 * How present the director is (GDD 10, "Presenza del regista"): every `every_loops` player
 * loops it draws a chance inside `presence` (percent, 0 never … 100 sure) and, on a hit,
 * plans an event of `group` right after the next loop.
 */
export const DirectorPresence = z.strictObject({
  presence: z.strictObject({ min: int(0, 100), max: int(0, 100) }),
  every_loops: int(1, 99),
  group: id,
});
export type DirectorPresence = z.infer<typeof DirectorPresence>;

/**
 * When an actor steps in by itself (GDD 35 rule 3): every `every` player loops (`per:
 * "player_loop"`, the default, counted at the end of a turn loop) or rounds (`per: "round"`,
 * counted at `round_end`), a chance drawn inside `chance` (percent); on a hit, an event of the
 * actor's group right after the next loop.
 */
export const ActorPresence = z.strictObject({
  chance: z.strictObject({ min: int(0, 100), max: int(0, 100) }),
  every: int(1, 99),
  per: z.optional(z.enum(['player_loop', 'round'])),
});
export type ActorPresence = z.infer<typeof ActorPresence>;

/**
 * An actor of a Ruleset (GDD 35 rules 1–2): an entity of the pack that acts on its own, with a
 * name, a presence and a group of events. The list's order is the order actors are evaluated in.
 */
export const Actor = z.strictObject({
  id,
  name: Text,
  icon: id,
  icon_image: z.optional(z.string().check(z.regex(/^actors\/[a-z0-9_-]+\.png$/))),
  collapse_models: z.optional(z.array(z.string().check(z.regex(/^actors\/[a-z0-9_-]+\.glb$/))).check(z.length(3))),
  color: z.optional(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/))),
  presence: z.optional(ActorPresence),
  group: id,
  from_round: z.optional(int(1, 9999)),
  // GDD 35 rules 27g–27j: a statue at the centre of the table, drawing only.
  statue: z.optional(z.strictObject({
    figure: z.enum(STATUE_FIGURES), height: z.number().check(z.minimum(2), z.maximum(20)),
    model: z.optional(z.string().check(z.regex(/^actors\/[a-z0-9_-]+\.glb$/))),
  })),
});
export type Actor = z.infer<typeof Actor>;

const Dice = z.strictObject({ count: int(1, 6), faces: int(2, 100) });
const Win = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('first') }),
  z.strictObject({ type: z.literal('percent'), value: z.number().check(z.gt(0), z.maximum(1)) }),
  // GDD 34 rule 21: whoever holds every category's token.
  z.strictObject({ type: z.literal('collect') }),
  // GDD 35 rules 22–25: the team wins when all (or one) arrive; it loses when an actor's attribute reaches `at_least`.
  z.strictObject({
    type: z.literal('team'), need: z.enum(['all', 'one']),
    lose: z.optional(z.strictObject({ actor: id, attribute: id, at_least: int(-LIMIT, LIMIT) })),
  }),
  // GDD 36 rule 1: the team wins when an actor's attribute falls to `at_most`; it loses when anybody arrives.
  z.strictObject({ type: z.literal('defeat'), actor: id, attribute: id, at_most: int(-LIMIT, LIMIT) }),
]);
/**
 * GDD 35 rules 14–19: the tiles' state. `level` names the actor attribute a `flood` with
 * `count: "level"` reads in `per_level` (level 1 is the first value); `ahead_span` is how far
 * ahead of the leader `where: ahead` reaches; a gone tile has `gone_effects` instead of its own.
 */
const Flood = z.strictObject({
  level: z.optional(z.strictObject({ actor: id, attribute: id })),
  per_level: z.optional(z.array(int(0, 10)).check(z.minLength(1), z.maxLength(20))),
  ahead_span: z.optional(int(1, 99)),
  gone_effects: z.array(Effect),
  /** Rule 18b: the steps it takes to cross a gone tile (1, the default, as any tile). */
  cross_cost: z.optional(int(1, 6)),
  /** Rule 18c: a tile at risk gives way, gone, under whoever stops on it. */
  collapse_on_landing: z.optional(z.boolean()),
});
/**
 * GDD 36 rules 4–7: a Mode played with a hand of cards. `target` is the actor's attribute a `strike`
 * takes from; `rest` how many of the player's next hands a used card sits out, or `until_empty`: it
 * comes back when the whole hand is used, or with a `deal`. `fury`: a strike of a player whose
 * `attribute` is `at_least` that much hits `times` as hard, then the attribute goes to `set`.
 */
const ByPlayers = z.array(int(1, LIMIT)).check(z.minLength(1), z.maxLength(12));
const Cards = z.strictObject({
  /** GDD 36 rule 8: `by_players`, the target's life for 1, 2, … players in this Ruleset, over the attribute's own. */
  target: z.strictObject({ actor: id, attribute: id, by_players: z.optional(ByPlayers) }),
  rest: z.union([int(0, 3), z.literal('until_empty')]),
  fury: z.optional(z.strictObject({ attribute: id, at_least: int(-LIMIT, LIMIT), times: int(2, 5), set: int(-LIMIT, LIMIT) })),
});
const MaxRounds = z.nullable(int(1, 9999));
const MaxChain = int(1, 20);
const MinLeadLoops = int(0, 5);
/** GDD 34, Q2: seconds to think about a question, after reading it. */
const AnswerThink = z.number().check(z.minimum(1), z.maximum(15));
const HeldRerolls = int(0, 9);

export const Rules = z.strictObject({
  dice: Dice,
  win: Win,
  max_rounds: MaxRounds,
  exact_finish: z.boolean(),
  max_chain: MaxChain,
  min_lead_loops: z.optional(MinLeadLoops),
  triggers: z.array(TriggerRule),
  /** GDD 35 rule 9: the block of older packs; the loader turns it into the actor `director`. */
  director: z.optional(DirectorPresence),
  /** GDD 35 rule 1: who acts on their own, in evaluation order. */
  actors: z.optional(z.array(Actor)),
  /** GDD 35 rules 14–19: the tiles' state. */
  flood: z.optional(Flood),
  /** GDD 36 rules 4–7: the hand of cards. */
  cards: z.optional(Cards),
  /** GDD 34 rule 22: once every token is held, one more right answer wins. */
  final_question: z.optional(z.boolean()),
  /** GDD 34 rule 17: a right answer in one's own turn gives another roll. */
  correct_answer_rolls_again: z.optional(z.boolean()),
  /** GDD 34 rule 17b: right answers on a token already held that give another roll, at most, in one turn. */
  held_token_rerolls: z.optional(HeldRerolls),
  /** GDD 34 rule 15b: a wrong answer (or a timeout) on a token already held loses it. */
  held_token_lost_on_wrong: z.optional(z.boolean()),
  /** GDD 34 rule 17d: a question with nothing at stake (held token, no reroll, nothing to lose) is not asked. */
  skip_idle_questions: z.optional(z.boolean()),
  answer_think_seconds: z.optional(AnswerThink),
});
export type Rules = z.infer<typeof Rules>;

/** GDD 35 rule 10 and GDD 36 rule 1: a win the whole team shares: everyone (or one) home, or the enemy down. */
export function isTeamWin(win: Rules['win']): boolean {
  return win.type === 'team' || win.type === 'defeat';
}

/** GDD 4 rule 10: how an attribute is drawn. */
export const ATTRIBUTE_SHOWS = ['number', 'steps', 'bar'] as const;

export const Attribute = z.strictObject({
  id,
  label: Text,
  initial: int(-LIMIT, LIMIT),
  min: z.optional(int(-LIMIT, LIMIT)),
  max: z.optional(int(-LIMIT, LIMIT)),
  icon: id,
  model: z.optional(id),
  visible: z.optional(z.boolean()),
  /** GDD 4 rule 10: how the screen draws it: a number (the default), one notch per point, or a full bar; `max` is 100%. */
  show: z.optional(z.enum(ATTRIBUTE_SHOWS)),
  /** GDD 4 rule 11, GDD 36 rule 8: the starting value and the max with 1, 2, 3… players (the last one holds for more). */
  by_players: z.optional(ByPlayers),
  // GDD 35 rule 1: `actor:<id>` is an actor of the Ruleset.
  entities: z.optional(z.array(z.union([z.enum(['player', 'director']), z.string().check(z.regex(/^actor:[a-z0-9_-]{1,40}$/))]))),
});
export type Attribute = z.infer<typeof Attribute>;

/** `position` belongs to the engine: a pack may give it only a label and an icon (rule 8). */
export const PositionAttribute = z.strictObject({ id: z.literal('position'), label: Text, icon: id });
export type PositionAttribute = z.infer<typeof PositionAttribute>;

export const Relief = z.enum(['bonus', 'neutral', 'malus', 'blocking', 'by_destination']);

export const TileType = z.strictObject({
  name: Text,
  text: z.optional(Text),
  effects: z.array(Effect),
  look: id,
  relief: Relief,
});
export type TileType = z.infer<typeof TileType>;

/** `tile_types.json`: type id → type. */
export const TileTypes = z.record(id, TileType);

/** `attributes.json`: a list; each item is checked as `Attribute` or, for `position`, `PositionAttribute`. */
export const AttributesFile = z.array(z.unknown());

export const Board = z.strictObject({
  length: int(2, 9999),
  /** GDD 34 rule 1: no finish; after `length` comes tile 1 again. */
  wrap: z.optional(z.boolean()),
  tiles: z.record(z.string().check(z.regex(/^\d{1,4}$/)), z.strictObject({
    type: id,
    name: z.optional(Text),
    text: z.optional(Text),
    look: z.optional(id),
    effects: z.optional(z.array(Effect)),
  })),
});
export type Board = z.infer<typeof Board>;

export const EventDef = z.strictObject({
  id,
  title: Text,
  text: Text,
  target: z.enum(['current', 'all']),
  effects: z.optional(z.array(Effect)),
  options: z.optional(z.array(z.strictObject({ label: Text, effects: z.array(Effect), art: z.optional(z.enum(CARD_ARTS)) }))),
  /** GDD 36 rule 3: the options are a hand of cards: drawn as a fan, and a used one rests (`rules.cards.rest`). */
  cards: z.optional(z.boolean()),
  default: z.optional(z.int()),
});
export type EventDef = z.infer<typeof EventDef>;

/** The most options an event, or answers a question, can have (GDD 9 rule 11, GDD 34 rule 9). */
export const MAX_OPTIONS = 4;

const hexColor = z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/));

/** GDD 34 rule 7: a category of questions and the attribute of its token. */
export const Category = z.strictObject({
  id, name: Text, color: hexColor, attribute: id,
  token_image: z.optional(z.string().check(z.regex(/^collectibles\/[a-z0-9_-]+\.png$/))),
});
export type Category = z.infer<typeof Category>;
/** `categories/<file>.json`: a list of categories. */
export const Categories = z.array(Category);

/** GDD 34 rule 9: a question; the first answer is the right one, the game shuffles them. */
export const Question = z.strictObject({ id, category: id, text: Text, answers: z.array(Text).check(z.minLength(2), z.maxLength(MAX_OPTIONS)) });
export type Question = z.infer<typeof Question>;
/** `questions.json` of a Mode or of a Mode's theme: a list of questions. */
export const Questions = z.array(Question);

export const Events = z.record(id, z.array(EventDef));

/**
 * A theme's entry that calls a common event by its id (GDD 14 rule 25): only the theme's
 * words, one label per option of the common event; its effects stay the common ones.
 */
export const ThemeEventRef = z.strictObject({
  id,
  title: z.optional(Text),
  text: z.optional(Text),
  options: z.optional(z.array(Text)),
});
export type ThemeEventRef = z.infer<typeof ThemeEventRef>;

/** GDD 14 rule 19: a pack path to resources, a file or a folder ending in `/`. */
const refPath = z.string().check(z.regex(/^[a-z0-9_-][a-z0-9_\-./]{0,159}$/));
/** One reference or a list of them (GDD 14 rule 19). */
export const Ref = z.union([refPath, z.array(refPath).check(z.minLength(1))]);
export type Ref = z.infer<typeof Ref>;

/** A time of day, `HH:MM` on a 24-hour clock (GDD 19). */
const hhmm = z.string().check(z.regex(/^([01]\d|2[0-3]):[0-5]\d$/));
/** Real minutes, for a span or a whole day (GDD 19, Tuning Knobs). */
const realMinutes = z.number().check(z.minimum(0), z.maximum(1440));

/**
 * GDD 19 rule 2: the match's clock. `fixed` stays at one hour; `span` goes from one hour to
 * another in `minutes` real minutes, then stays; `cycle` starts at an hour and makes the
 * 24 hours in `minutes` real minutes, over and over.
 */
export const ClockSetting = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('fixed'), at: hhmm }),
  z.strictObject({ type: z.literal('span'), from: hhmm, to: hhmm, minutes: realMinutes }),
  z.strictObject({ type: z.literal('cycle'), from: hhmm, minutes: realMinutes.check(z.minimum(1)) }),
]);
export type ClockSetting = z.infer<typeof ClockSetting>;

/**
 * GDD 14 rule 20b: "How to play" stays short, read at a glance in a lobby column: at most this
 * many paragraphs, each title and text at most this many characters (longer is a warning).
 */
export const HOW_TO_PLAY_MAX = 6;
export const HOW_TO_PLAY_TITLE_CHARS = 24;
export const HOW_TO_PLAY_TEXT_CHARS = 140;
/** "How to play": a few short paragraphs, each with its title: the roles and the rules that matter. */
const HowToPlayList = z.array(z.strictObject({ title: Text, text: Text })).check(z.minLength(1), z.maxLength(HOW_TO_PLAY_MAX));

/** GDD 14 rule 20: a Mode, what is played. `extends` is resolved before this shape is checked. */
export const ModeDef = z.strictObject({
  id,
  name: Text,
  description: z.optional(Text),
  how_to_play: z.optional(HowToPlayList),
  board: refPath,
  tiles: Ref,
  attributes: Ref,
  rules: refPath,
  events: Ref,
  themes: Ref,
  /** GDD 19 rule 3: the Mode's clock; without it the lobby chooses. */
  time: z.optional(ClockSetting),
  /** GDD 34 rule 7: the categories file the Mode's questions belong to. */
  categories: z.optional(refPath),
  /** GDD 34 rule 4: the attribute that counts laps on a board that wraps. */
  laps_attribute: z.optional(id),
  /** GDD 35 rule 10: everyone against everyone (`pvp`, the default) or one team (`coop`). */
  kind: z.optional(z.enum(['pvp', 'coop'])),
});
export type ModeDef = z.infer<typeof ModeDef>;

/** The rule keys a Ruleset may change (GDD 14 rule 21, decision 5): a closed list. */
export const RULESET_RULE_KEYS = ['director', 'actors', 'flood', 'cards', 'dice', 'win', 'max_rounds', 'exact_finish', 'max_chain', 'min_lead_loops', 'final_question', 'correct_answer_rolls_again', 'held_token_rerolls', 'held_token_lost_on_wrong', 'skip_idle_questions', 'answer_think_seconds'] as const;
/** Every key a Ruleset file may have. */
export const RULESET_KEYS: readonly string[] = ['id', 'name', 'description', 'mode', 'how_to_play', 'extends', 'players', 'theme', 'time', 'ghost_challenge', ...RULESET_RULE_KEYS];
/** GDD 33 rule 3: the Ruleset keys the game sets itself when `ghost_challenge` names a number of questions. */
export const GHOST_FIXED_KEYS: readonly string[] = ['players', ...RULESET_RULE_KEYS.filter(k => k !== 'answer_think_seconds')];

/**
 * ADR-0015 decisions 1 and 4: a request for a ghost challenge, which the game grants only when
 * its own simulated matches say the Ruleset suits it. `questions`: a challenge of that many
 * questions of the Mode, on a board the game builds; `true`: the Ruleset as it is.
 */
export const GhostChallenge = z.union([z.literal(true), z.strictObject({ questions: int(5, 40) })]);
export type GhostChallenge = z.infer<typeof GhostChallenge>;

const span = z.array(int(0, 99)).check(z.minLength(2), z.maxLength(2));

/** GDD 14 rule 21: a Ruleset, with which rules. `extends` is resolved before this shape is checked. */
export const RulesetDef = z.strictObject({
  id,
  name: Text,
  description: z.optional(Text),
  /** In place of the Mode's, for a Ruleset played another way (GDD 14 rule 20b). */
  how_to_play: z.optional(HowToPlayList),
  mode: id,
  players: z.optional(z.strictObject({ total: z.optional(span), humans: z.optional(span) })),
  theme: z.optional(z.strictObject({ default: z.optional(id), allowed: z.optional(z.array(id).check(z.minLength(1))) })),
  /** GDD 19 rule 3: over the Mode's clock; `null` lets the lobby choose again. */
  time: z.optional(z.nullable(ClockSetting)),
  /** GDD 33: asks for a ghost challenge; `null` takes the parent's away. */
  ghost_challenge: z.optional(z.nullable(GhostChallenge)),
  director: z.optional(z.nullable(DirectorPresence)),
  actors: z.optional(z.nullable(z.array(Actor))),
  flood: z.optional(z.nullable(Flood)),
  cards: z.optional(z.nullable(Cards)),
  dice: z.optional(Dice),
  win: z.optional(Win),
  max_rounds: z.optional(MaxRounds),
  exact_finish: z.optional(z.boolean()),
  max_chain: z.optional(MaxChain),
  min_lead_loops: z.optional(MinLeadLoops),
  final_question: z.optional(z.boolean()),
  correct_answer_rolls_again: z.optional(z.boolean()),
  held_token_rerolls: z.optional(HeldRerolls),
  held_token_lost_on_wrong: z.optional(z.boolean()),
  skip_idle_questions: z.optional(z.boolean()),
  answer_think_seconds: z.optional(AnswerThink),
});
export type RulesetDef = z.infer<typeof RulesetDef>;

/** The orders a playlist plays its matches in (GDD 14 rule 30). */
export const PLAYLIST_ORDERS = ['sequence', 'shuffle'] as const;

/**
 * GDD 14 rule 30: a playlist, matches one after another like a game's rotation. Each entry
 * names a Ruleset and, if it wants, the theme to play it with; without one it is random.
 */
export const PlaylistDef = z.strictObject({
  id,
  name: Text,
  description: z.optional(Text),
  order: z.optional(z.enum(PLAYLIST_ORDERS)),
  entries: z.array(z.strictObject({ ruleset: id, theme: z.optional(id) })).check(z.minLength(1), z.maxLength(50)),
});
export type PlaylistDef = z.infer<typeof PlaylistDef>;

const hex = z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/));

/** The landscapes the engine can build around the table (GDD 32 rule 10): names, never models. */
export const DECOR_KINDS = ['meadow', 'city', 'deadwood', 'sakura', 'asteroids', 'christmas', 'marina', 'downtown', 'mountains', 'patio'] as const;
/** The interface fonts a theme can pick (GDD 32 rule 11): system font stacks, nothing downloaded. */
export const UI_FONTS = ['rounded', 'serif', 'mincho', 'mono', 'condensed'] as const;

const unit = z.number().check(z.minimum(0), z.maximum(1));
const intensity = z.number().check(z.minimum(0), z.maximum(8));

/** One light setting of the scene: the sky (also the fog), the sky and ground light, the sun. */
export const SceneLight = z.strictObject({
  sky: hex,
  hemi_sky: hex,
  hemi_ground: hex,
  hemi: intensity,
  sun: hex,
  sun_intensity: intensity,
});
export type SceneLight = z.infer<typeof SceneLight>;

export const ThemeScene = z.strictObject({
  decor: z.optional(z.enum(DECOR_KINDS)),
  /** The theme's optional textured goose marker, relative to its folder. */
  goose_model: z.optional(z.string().check(z.regex(/^[a-z0-9_-]+\.glb$/))),
  /** The landscape's three colours: main, second, accent. */
  decor_colors: z.optional(z.tuple([hex, hex, hex])),
  ground: z.optional(hex),
  table: z.optional(hex),
  /** Tile colours by key: `start`, `finish`, a tile look (`goose`, `well`, …) or a relief (`bonus`, `malus`, …). */
  tiles: z.optional(z.record(id, hex)),
  day: z.optional(SceneLight),
  night: z.optional(SceneLight),
  /** Glowing light: rims on the table and the tiles, glowing decor, halos and coloured lights, stronger at night. */
  neon: z.optional(z.strictObject({
    colors: z.array(hex).check(z.minLength(1), z.maxLength(6)),
    day: unit,
    night: unit,
    lights: z.int().check(z.minimum(0), z.maximum(6)),
    tile_rims: z.optional(z.boolean()),
    /** The glowing ring around the table; on unless false. */
    table_rim: z.optional(z.boolean()),
  })),
});
export type ThemeScene = z.infer<typeof ThemeScene>;

/** The interface's colours for one light; the validator holds every text pair to 4.5:1. */
export const UiPalette = z.strictObject({
  panel: hex,
  surface: hex,
  ink: hex,
  muted: hex,
  line: hex,
  accent: hex,
  accent_ink: hex,
  roll: hex,
  roll_ink: hex,
  veil: hex,
});
export type UiPalette = z.infer<typeof UiPalette>;

export const ThemeUi = z.strictObject({
  font: z.optional(z.enum(UI_FONTS)),
  light: z.optional(UiPalette),
  dark: z.optional(UiPalette),
});
export type ThemeUi = z.infer<typeof ThemeUi>;

const Words = z.strictObject({ name: z.optional(Text), text: z.optional(Text) });
export const ThemeTexts = z.strictObject({
  events: z.optional(z.record(id, z.strictObject({ title: z.optional(Text), text: z.optional(Text), options: z.optional(z.array(Text)) }))),
  tile_types: z.optional(z.record(id, Words)),
  tiles: z.optional(z.record(z.string().check(z.regex(/^\d{1,4}$/)), Words)),
  /** GDD 32 rule 12b: tile names for one board (by its file name), in place of `tiles` on that board. */
  boards: z.optional(z.record(id, z.record(z.string().check(z.regex(/^\d{1,4}$/)), Words))),
  attributes: z.optional(z.record(id, z.strictObject({ label: Text }))),
});
export type ThemeTexts = z.infer<typeof ThemeTexts>;

/** GDD 23 rule 3: how a theme's playlist goes on after a track: from the first in order, or at random. */
export const MUSIC_ORDERS = ['sequence', 'shuffle'] as const;

/** A name shown as it is (a track, an artist, an album): not translated. */
const credit = z.string().check(z.minLength(1), z.maxLength(80));

/** GDD 23 rule 2: a theme's soundtrack, each track with the credits the banner and the credits screen show. */
export const ThemeMusic = z.strictObject({
  order: z.optional(z.enum(MUSIC_ORDERS)),
  tracks: z.array(z.strictObject({
    /** The audio file, from the theme's folder (`music/town.mp3`). */
    file: z.string().check(z.regex(/^[a-z0-9_\-./]{1,120}$/)),
    title: credit,
    artist: credit,
    album: z.optional(credit),
    /** The licence the author gave, as written (`CC0 1.0`). */
    license: credit,
    /** Where the track comes from, for the credits. */
    source: z.optional(z.string().check(z.regex(/^https:\/\/[^\s]{1,300}$/))),
  })).check(z.minLength(1), z.maxLength(32)),
});
export type ThemeMusic = z.infer<typeof ThemeMusic>;

/** The colour keys the validator reads in `theme.json` (rule 9); GDD 32 may add keys, never rename these. */
export const Theme = z.strictObject({
  name: Text,
  colors: z.strictObject({
    players: z.array(z.strictObject({ color: hex })),
    variant_ink: hex,
    table_frame: hex,
    tile_plain: hex,
    panel_light: hex,
    background: hex,
    director: hex,
    forced_dark_sky: hex,
    dark: z.optional(z.boolean()),
  }),
  /** GDD 32 rule 10: the landscape, the lights by day and by night, the neon. Absent: the art bible's meadow. */
  scene: z.optional(ThemeScene),
  /** GDD 32 rule 11: the interface's palette for the light and the dark interface, and its font. */
  ui: z.optional(ThemeUi),
  /** GDD 32 rule 12: the theme's own words for events, tiles and attributes; never their rules. */
  texts: z.optional(ThemeTexts),
  /** GDD 23: the theme's soundtrack. Absent: no music with this theme. */
  music: z.optional(ThemeMusic),
  /**
   * GDD 32 rule 2b: how the timeline shows an event group before its event is drawn.
   * Each field overrides the engine's default look (data/config.json `event_groups`).
   */
  event_groups: z.optional(z.record(id, z.strictObject({
    icon: z.optional(id),
    color: z.optional(hex),
    label: z.optional(Text),
  }))),
});
export type Theme = z.infer<typeof Theme>;

/**
 * The shape of each pack file by its name, for the editor schemas `npm run schema`
 * writes (ADR-0002, Decision 7). Here `attributes.json` lists each item's real shape;
 * the validator checks those items one by one instead.
 */
export const FILE_SCHEMAS = {
  pack: Manifest,
  rules: Rules,
  attributes: z.array(z.union([PositionAttribute, Attribute])),
  tile_types: TileTypes,
  board: Board,
  events: Events,
  theme: Theme,
  categories: Categories,
  questions: Questions,
} as const;
