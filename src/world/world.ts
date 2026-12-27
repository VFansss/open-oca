// The 3D table's entry point: what main.ts and config.ts use from world/.
// components/ holds what is drawn (board, figures, layout), systems/ what
// keeps it running (renderer, loop, resizer). Only world/ imports three.

export { BoardScene, type SceneOptions, type SeatView } from './components/board-scene';
export type { ShotBounds, ShotShape } from './components/camera-shot';
export type { SpiralTuning } from './components/layout';
export { Loop, type LoopClock } from './systems/loop';
export { Resizer } from './systems/resizer';
