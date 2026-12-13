// A clock setting read from anywhere outside a pack (GDD 19 rule 4): the lobby's saved
// choice, a match record. The shape is the pack's own, so the two never differ.

import { ClockSetting } from './schema';

/** The value as a clock setting, or null when it is not one. */
export function parseClock(v: unknown): ClockSetting | null {
  const r = ClockSetting.safeParse(v);
  return r.success ? r.data : null;
}
