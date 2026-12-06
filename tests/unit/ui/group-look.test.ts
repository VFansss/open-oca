// How the timeline shows an event group before its event is drawn (GDD 20 rule 5, GDD 32 rule 2b).
import { describe, expect, it } from 'vitest';
import raw from '../../../data/config.json';
import { contrast } from '../../../src/game/pack/color';
import { EVENT_GROUP_ICONS } from '../../../src/game/pack/validate';
import { groupLook, type CoreGroupLooks } from '../../../src/ui/group-look';

const CORE: CoreGroupLooks = {
  default: { icon: 'star' },
  events: { icon: 'chance', color: '#7a55c8' },
  bankruptcy: { icon: 'bankrupt', color: '#c8372d' },
};
const GREY = '#8a8fa3';
const strings: Record<string, string> = { group_default: 'Evento', group_events: 'Imprevisto', group_bankruptcy: 'Bancarotta' };
const label = (key: string): string | null => strings[key] ?? null;
const read = (t: unknown): string => (typeof t === 'string' ? t : (t as Record<string, string>).it);

describe('event group look', () => {
  it('uses the engine default of a conventional group when the pack says nothing', () => {
    expect(groupLook('events', CORE, undefined, GREY, label, read)).toEqual({ icon: 'chance', color: '#7a55c8', label: 'Imprevisto' });
  });

  it('gives an unknown group the generic look in the director grey', () => {
    expect(groupLook('ghosts', CORE, undefined, GREY, label, read)).toEqual({ icon: 'star', color: GREY, label: 'Evento' });
  });

  it('lets the pack override one field and keep the rest', () => {
    const theme = { events: { color: '#2f7d6b' } };
    expect(groupLook('events', CORE, theme, GREY, label, read)).toEqual({ icon: 'chance', color: '#2f7d6b', label: 'Imprevisto' });
  });

  it('lets the pack extend with a new group, icon and translated label', () => {
    const theme = { ghosts: { icon: 'bankrupt', label: { it: 'Fantasmi' } } };
    expect(groupLook('ghosts', CORE, theme, GREY, label, read)).toEqual({ icon: 'bankrupt', color: GREY, label: 'Fantasmi' });
  });

  it('ships engine defaults with known icons, readable on the openoca light panel', () => {
    const looks = (raw as unknown as { event_groups: CoreGroupLooks }).event_groups;
    expect(looks.default).toBeDefined();
    for (const [g, look] of Object.entries(looks)) {
      if (look.icon !== undefined) expect(EVENT_GROUP_ICONS as readonly string[], g).toContain(look.icon);
      if (look.color !== undefined) expect(contrast(look.color, '#fffaf2'), g).toBeGreaterThanOrEqual(3);
    }
  });
});
