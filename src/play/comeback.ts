// The comeback token (GDD 6 rule 8d): one random secret per room code, kept in this browser.
// A guest who left a seat in play and opens the room again sends it in its hello, and the
// host puts it back on that seat at once. Nobody else ever sees it.

import type { KeyValueStore } from './settings';

const KEY = 'open-oca.comeback';
/** Rooms remembered: the latest ones, enough for a long evening. */
const ROOMS_KEPT = 20;
const BYTES = 16;

/** This browser's token for room `code`, made with `random` the first time and kept in `store`. */
export function comebackToken(store: KeyValueStore | null, code: string, random: (n: number) => Uint8Array): string {
  let kept: Record<string, string> = {};
  try { kept = JSON.parse(store?.getItem(KEY) ?? '{}') as Record<string, string>; } catch { kept = {}; }
  if (typeof kept !== 'object' || kept === null) kept = {};
  const known = kept[code];
  if (typeof known === 'string' && known.length === BYTES * 2) return known;
  const token = [...random(BYTES)].map(b => b.toString(16).padStart(2, '0')).join('');
  const rooms = Object.entries(kept).filter(([k]) => k !== code).slice(-(ROOMS_KEPT - 1));
  try { store?.setItem(KEY, JSON.stringify(Object.fromEntries([...rooms, [code, token]]))); } catch { /* full or blocked: this visit only */ }
  return token;
}
