// The global director (design/gdd/director.md, GDD 1): the system's door. The match is in
// `director.ts`; the other files are its parts.

export { Director } from './director';
export { drawIndex, isOrder, shuffled, strikeDamage } from './draws';
export { replay, verify } from './record';
export { roundMatch } from './triggers';
export * from './types';
