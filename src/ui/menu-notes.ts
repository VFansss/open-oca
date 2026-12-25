// What the main menu says under "Options" when the game is not behaving as it usually does
// (GDD 22 rule 5e, request of 2026-12-25): reduced motion, and whether the device asked for it;
// the sound off; performance mode. Settings seen at a glance (text size, colours, contrast,
// light or dark) are not listed: the screen already shows them.

import type { ReduceMotion } from '../play/settings';

/** One line of the note, as a string key of data/ui_strings_*.json. */
export type MenuNote = 'menu_note_motion_device' | 'menu_note_motion' | 'menu_note_muted' | 'menu_note_performance';

/** The settings the note reads. */
export interface MenuNoteSettings {
  readonly reduce_motion: ReduceMotion;
  readonly muted: boolean;
  readonly performance: boolean;
}

/**
 * The note's entries, in a fixed order: empty when everything is as usual. Reduced motion says
 * where it comes from: the device (the setting on 'auto'), or the player's own choice.
 */
export function menuNotes(s: MenuNoteSettings, devicePrefersReduced: boolean): MenuNote[] {
  const out: MenuNote[] = [];
  if (s.reduce_motion === 'on') out.push('menu_note_motion');
  else if (s.reduce_motion === 'auto' && devicePrefersReduced) out.push('menu_note_motion_device');
  if (s.muted) out.push('menu_note_muted');
  if (s.performance) out.push('menu_note_performance');
  return out;
}
