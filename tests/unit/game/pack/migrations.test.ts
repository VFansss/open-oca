// design/gdd/pack-format.md, rule 2 (compatibility); ADR-0002: format migrations, injectable for tests.
import { describe, expect, it } from 'vitest';
import { validatePack, type Migration } from '../../../../src/game/pack';
import type { JsonValue } from '../../../../src/game/pack/json';
import { fixture, files } from './fixture';

/** A pack for `version` whose rules use an old key the migrations rename: `chain` → `max_chain`, then a 0.3.0 touch. */
function oldPack(version: string): Map<string, Uint8Array> {
  const docs = fixture();
  (docs['pack.json'] as { game_version: string }).game_version = version;
  const rules = docs['rules.json'] as Record<string, unknown>;
  rules.chain = rules.max_chain;
  delete rules.max_chain;
  return files(docs);
}

function recorder(): { ran: string[]; migrations: Migration[] } {
  const ran: string[] = [];
  const rules = (docs: Map<string, JsonValue>) => docs.get('rules.json') as Record<string, JsonValue>;
  return {
    ran,
    // Written out of order on purpose: they must run by version.
    migrations: [
      { to: '0.3.0', migrate: () => { ran.push('0.3.0'); } },
      { to: '0.2.0', migrate: docs => { ran.push('0.2.0'); const r = rules(docs); r.max_chain = r.chain; delete r.chain; } },
    ],
  };
}

describe('format migrations', () => {
  it('without migrations given, the game\'s list (empty today) is used and a current pack is unchanged', () => {
    expect(validatePack(files(fixture()), { gameVersion: '0.1.0', language: 'it' }).ok).toBe(true);
  });

  it('a pack for 0.1.0 gets both, in version order, and validates; one for 0.2.5 gets only the second', () => {
    const a = recorder();
    expect(validatePack(oldPack('0.1.0'), { gameVersion: '0.3.0', language: 'it', migrations: a.migrations }).ok).toBe(true);
    expect(a.ran).toEqual(['0.2.0', '0.3.0']);
    const b = recorder();
    const docs = fixture();
    (docs['pack.json'] as { game_version: string }).game_version = '0.2.5';
    validatePack(files(docs), { gameVersion: '0.3.0', language: 'it', migrations: b.migrations });
    expect(b.ran).toEqual(['0.3.0']);
  });

  it('a pack at the current version gets none, and a migration never changes the pack files', () => {
    const c = recorder();
    const docs = fixture();
    (docs['pack.json'] as { game_version: string }).game_version = '0.3.0';
    validatePack(files(docs), { gameVersion: '0.3.0', language: 'it', migrations: c.migrations });
    expect(c.ran).toEqual([]);
    const old = oldPack('0.1.0');
    const before = new TextDecoder().decode(old.get('rules.json'));
    validatePack(old, { gameVersion: '0.3.0', language: 'it', migrations: recorder().migrations });
    expect(new TextDecoder().decode(old.get('rules.json'))).toBe(before);
  });
});
