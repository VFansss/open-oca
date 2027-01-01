// The pack format and its validator (design/gdd/pack-format.md, GDD 2; ADR-0002).
// A pack holds numbers and text, never code (pillar 3, anti-pillar "niente script
// nei pack"). The rest of the game reads packs only through this file.

export type { Problem, Severity } from './problems';
export { problemMessage } from './problems';
export type { PackFile, PackFiles, RemoteFile } from './container';
export type {
  Actor, ActorPresence, Attribute, Board as BoardDef, CardArt, Category, Effect, EventDef, Launch, Question, Manifest, PositionAttribute, Rules, Text, Theme, ThemeMusic, ThemeScene, ThemeUi, SceneLight, TileType, TriggerRule, UiPalette,
} from './schema';
export type { ClockSetting } from './schema';
export { parseClock } from './clock';
export { ATTRIBUTE_SHOWS, CARD_ARTS, DECOR_KINDS, EFFECT_TYPES, FILE_SCHEMAS, isTeamWin, MAX_OPTIONS, MUSIC_ORDERS, TRIGGER_POINTS, UI_FONTS } from './schema';
export { textIn } from './text';
export { IMPLICIT_ID, MAX_EXTENDS_DEPTH, PLAYER_COLOR_COUNT, TIMES_OF_DAY, musicPath, packHash, reliefAt, validatePack } from './validate';
export type { Migration, Pack, PackBoard, PackMode, PackPlaylist, PackRuleset, PackTile, Relief, ValidateOptions, ValidationResult } from './validate';
export { SETUP_FINGERPRINT_HEX, attributesFor, eventCount, parseSetupCode, resolveSetup, rulesetOf, setupCode, setupFingerprint, tableOf } from './setup';
export type { Setup, SetupChoice, SetupCode } from './setup';
export { darkVariant, luminance } from './color';
export { loadPack, MAX_DERIVED_LEVELS } from './load';
export { FIGURE_LIMITS, FIGURES_FILE, imageSize, inspectGlb, type GlbInfo, type PackFigure } from './figures';
export { themedPack } from './themed';
export { parseHex, TINT_TOLERANCE, tintMask } from './tint';
export type { BaseRef, LoadOptions, LoadResult } from './load';
