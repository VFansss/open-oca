// design/gdd/screens.md (GDD 22) rule 5e — the main menu says what is not as usual, under "Options".
import { describe, expect, it } from 'vitest';
import { menuNotes, type MenuNoteSettings } from '../../../src/ui/menu-notes';

const usual: MenuNoteSettings = { reduce_motion: 'auto', muted: false, performance: false };

describe('the main menu\'s note', () => {
  it('is empty when everything is as usual', () => {
    expect(menuNotes(usual, false)).toEqual([]);
  });

  it('says reduced motion comes from the device when the setting follows it', () => {
    expect(menuNotes(usual, true)).toEqual(['menu_note_motion_device']);
  });

  it('says reduced motion without the device when the player chose it, and nothing when the player turned it off', () => {
    expect(menuNotes({ ...usual, reduce_motion: 'on' }, true)).toEqual(['menu_note_motion']);
    expect(menuNotes({ ...usual, reduce_motion: 'off' }, true)).toEqual([]);
  });

  it('lists the sound off and performance mode after the motion, in that order', () => {
    expect(menuNotes({ reduce_motion: 'auto', muted: true, performance: true }, true)).toEqual(['menu_note_motion_device', 'menu_note_muted', 'menu_note_performance']);
  });
});
