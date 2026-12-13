// design/gdd/lighting-time-of-day.md (GDD 19), rules 2–3: a Mode and a Ruleset may fix the
// match's clock; the Ruleset's value wins, and `null` gives the choice back to the lobby.
import { describe, expect, it } from 'vitest';
import { parseClock } from '../../../../src/game/pack';
import { validatePack, type Pack } from '../../../../src/game/pack/validate';
import { files, fixture, type FixtureDocs } from './fixture';

const OPTS = { gameVersion: '0.1.0', language: 'it' };
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function library(): Json {
  const d = fixture() as Json;
  return {
    'pack.json': { ...d['pack.json'], play: { ruleset: 'plain' } },
    'boards/main.json': d['board.json'],
    'tiles/main.json': d['tile_types.json'],
    'attributes/main.json': d['attributes.json'],
    'rules/main.json': d['rules.json'],
    'events/main.json': d['events.json'],
    'themes/classic/theme.json': d['themes/classic/theme.json'],
    'modes/classic.json': { id: 'classic', name: 'Classic', board: 'boards/main.json', tiles: 'tiles/', attributes: 'attributes/', rules: 'rules/main.json', events: 'events/', themes: 'themes/' },
    'rulesets/plain.json': { id: 'plain', name: 'Plain', mode: 'classic' },
  };
}
const check = (docs: FixtureDocs) => validatePack(files(docs), OPTS);
function valid(docs: FixtureDocs): Pack {
  const r = check(docs);
  if (!r.ok) throw new Error(JSON.stringify(r.problems, null, 2));
  return r.pack;
}

describe('the clock of a Mode and a Ruleset (GDD 19 rules 2–3)', () => {
  it('without a clock anywhere the lobby chooses: time is null', () => {
    expect(valid(library()).rulesets.get('plain')!.time).toBeNull();
  });

  it('a Mode clock reaches its Rulesets; a Ruleset clock replaces it; null gives the choice back', () => {
    const docs = library();
    docs['modes/classic.json'].time = { type: 'fixed', at: '21:00' };
    docs['rulesets/dusk.json'] = { id: 'dusk', name: 'Dusk', mode: 'classic', time: { type: 'span', from: '17:00', to: '22:00', minutes: 15 } };
    docs['rulesets/free.json'] = { id: 'free', name: 'Free', mode: 'classic', time: null };
    docs['rulesets/day.json'] = { id: 'day', name: 'Day', mode: 'classic', time: { type: 'cycle', from: '08:00', minutes: 20 } };
    const pack = valid(docs);
    expect(pack.modes.get('classic')!.time).toEqual({ type: 'fixed', at: '21:00' });
    expect(pack.rulesets.get('plain')!.time).toEqual({ type: 'fixed', at: '21:00' });
    expect(pack.rulesets.get('dusk')!.time).toEqual({ type: 'span', from: '17:00', to: '22:00', minutes: 15 });
    expect(pack.rulesets.get('free')!.time).toBeNull();
    expect(pack.rulesets.get('day')!.time).toEqual({ type: 'cycle', from: '08:00', minutes: 20 });
  });

  it('a wrong hour, a wrong type or a cycle of 0 minutes is an error at its path', () => {
    for (const time of [{ type: 'fixed', at: '24:00' }, { type: 'fixed', at: '9:00' }, { type: 'sometimes' }, { type: 'cycle', from: '08:00', minutes: 0 }, { type: 'span', from: '08:00', to: '09:00', minutes: -1 }]) {
      const docs = library();
      docs['rulesets/plain.json'].time = time;
      const r = check(docs);
      expect(r.ok, JSON.stringify(time)).toBe(false);
      expect(r.problems.filter(p => p.severity === 'error').every(p => p.file === 'rulesets/plain.json' && p.path.startsWith('time'))).toBe(true);
    }
  });

  it('parseClock takes a setting and refuses anything else (the lobby\'s saved choice)', () => {
    expect(parseClock({ type: 'cycle', from: '06:30', minutes: 24 })).toEqual({ type: 'cycle', from: '06:30', minutes: 24 });
    expect(parseClock({ type: 'cycle', from: '06:30' })).toBeNull();
    expect(parseClock('night')).toBeNull();
    expect(parseClock(null)).toBeNull();
  });
});
