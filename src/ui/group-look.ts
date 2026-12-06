// How the timeline shows an event group before its event is drawn: the engine's
// default look, overridden or extended by the pack theme field by field
// (design/gdd/themes.md rule 2b, design/gdd/timeline.md rule 5).

import type { Text, Theme } from '../game/pack';

/** One engine default: any field may be missing (colour: the theme's director grey). */
export interface CoreGroupLook { readonly icon?: string; readonly color?: string }

/** The engine defaults by group id, with `default` for any group not listed (data/config.json `event_groups`). */
export type CoreGroupLooks = { readonly default: CoreGroupLook } & Readonly<Record<string, CoreGroupLook>>;

/** What the timeline draws for a group. */
export interface GroupLook { readonly icon: string; readonly color: string; readonly label: string }

/**
 * The look of `group`: the pack theme's fields first, then the engine's look of that
 * group, then the engine's `default`; the colour falls back to the director grey and
 * the label to the strings `group_<id>`, then `group_default`.
 */
export function groupLook(
  group: string,
  core: CoreGroupLooks,
  theme: Theme['event_groups'] | undefined,
  directorGrey: string,
  label: (key: string) => string | null,
  read: (t: Text) => string,
): GroupLook {
  const base: CoreGroupLook = { ...core.default, ...(core[group] ?? {}) };
  const own = theme?.[group] ?? {};
  return {
    icon: own.icon ?? base.icon ?? 'star',
    color: own.color ?? base.color ?? directorGrey,
    label: own.label !== undefined ? read(own.label) : label(`group_${group}`) ?? label('group_default') ?? group,
  };
}
