// design/gdd/modes-rulesets.md (GDD 14), Acceptance Criteria AC-02, AC-08, AC-09, AC-10, rule 29;
// ADR-0004, Validation Criteria: the Setup, its code and its fingerprint on the shipped pack.
import { describe, expect, it } from 'vitest';
import { Director, replay } from '../../../../src/game/director';
import { eventCount, parseSetupCode, resolveSetup, setupFingerprint, tableOf } from '../../../../src/game/pack/setup';
import { validatePack, type Pack } from '../../../../src/game/pack/validate';
import { textIn } from '../../../../src/game/pack/text';
import { aiAction } from '../../../../src/game/ai';
import { makeRng } from '../../../../src/game/rng';
import { bundledPackFiles } from '../../../../src/play/bundled-pack';
import { seats } from '../fixtures';

const OPTS = { gameVersion: '0.1.0', language: 'it' };
const TUNING = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };

function openoca(edit?: (files: Map<string, Uint8Array>) => void): Pack {
  const files = bundledPackFiles('openoca');
  edit?.(files);
  const r = validatePack(files, OPTS);
  if (!r.ok) throw new Error(JSON.stringify(r.problems));
  return r.pack;
}

describe('the table of a Ruleset, for its picture (GDD 31 rule 1b)', () => {
  it('has the rules, the tiles and the board a match of that Ruleset plays on', () => {
    const pack = openoca();
    for (const [id, rs] of pack.rulesets) {
      const table = tableOf(pack, id), match = resolveSetup(pack, { ruleset: id, theme: rs.themes[0], players: 4 }).pack;
      expect(table.rules, id).toBe(match.rules);
      expect([table.board.id, table.board.length, table.board.wrap], id).toEqual([match.board.id, match.board.length, match.board.wrap]);
      expect([...table.board.tiles].map(([i, t]) => [i, t.type]), id).toEqual([...match.board.tiles].map(([i, t]) => [i, t.type]));
      expect([...table.tileTypes.keys()], id).toEqual([...match.tileTypes.keys()]);
    }
  });
});

/** An AI match on a Setup, to the end. */
function play(pack: Pack, ruleset: string, theme: string, seed: number): Director {
  const setup = resolveSetup(pack, { ruleset, theme, players: 4 });
  const d = new Director({ pack: setup.pack, players: seats(4).map(p => ({ ...p, controller: 'ai' as const })), seed, matchId: 'm', setup: setup.code });
  const ai = makeRng(99);
  d.start();
  for (let i = 0; i < 5000 && d.phase !== 'over'; i++) {
    const a = aiAction(d, ai, TUNING);
    if (!a || !d.act(a)) throw new Error(`stuck in ${d.phase}`);
  }
  return d;
}

describe('openoca in the library format (GDD 14 rule 29)', () => {
  it('has the Modes classic, coop (GDD 35), den (GDD 36, 2026-12-25), quiz (GDD 34, 2026-12-19) and sprint (the second map, 2026-12-13) and their Rulesets, director the default', () => {
    const pack = openoca();
    expect([...pack.modes.keys()]).toEqual(['classic', 'den', 'quiz', 'coop', 'sprint']);
    expect(pack.defaultRuleset).toBe('director');
    expect([...pack.rulesets.keys()].sort()).toEqual(['coop-all', 'coop-one', 'den', 'den-count', 'director', 'night-run', 'original', 'quiz', 'quiz-challenge', 'quiz-risk', 'sprint']);
    expect([...pack.playlists.keys()]).toEqual(['coop-bonanza', 'grand-tour', 'quick-mix', 'rivals']);
    expect(pack.rulesets.get('original')!.rules.director).toBeUndefined();
  });

  it('the counted hand has a fox with less life than the open one, at every number of players (GDD 36 rule 8)', () => {
    const pack = openoca();
    const life = (ruleset: string, players: number) => resolveSetup(pack, { ruleset, theme: 'openoca', players }).pack.attributes.get('life')!;
    expect(life('den', 3)).toMatchObject({ initial: 132, max: 132 });
    expect(life('den-count', 3)).toMatchObject({ initial: 119, max: 119 });
    for (let n = 1; n <= 6; n++) expect(life('den-count', n).initial).toBeLessThan(life('den', n).initial!);
  });

  it('F1: Japan counts 25 events with the director, 17 without', () => {
    const pack = openoca();
    expect(eventCount(pack, 'director', 'japan')).toBe(25);
    expect(eventCount(pack, 'original', 'japan')).toBe(17);
  });

  it('a theme\'s events carry its words over the common effects', () => {
    const pack = openoca();
    const ev = resolveSetup(pack, { ruleset: 'director', theme: 'japan', players: 4 }).pack.events.get('events')!;
    const common = pack.events.get('events')!;
    expect(ev[0].id).toBe(common[0].id);
    // GDD 2 rule 3b: English in events.json, Italian from events.it.json.
    expect(textIn(ev[0].title, 'en', 'en')).toBe('The shrine');
    expect(textIn(ev[0].title, 'it', 'en')).toBe('Il santuario');
    expect(ev[0].options!.map(o => o.effects)).toEqual(common[0].options!.map(o => o.effects));
  });

  it('AC-02: with original no log entry draws from the director group, over 20 seeds', () => {
    const pack = openoca();
    for (let seed = 1; seed <= 20; seed++) {
      const log = play(pack, 'original', 'japan', seed).log;
      expect(log.some(e => 'group' in e && e.group === 'director'), `seed ${seed}`).toBe(false);
    }
  });
});

describe('the setup code (GDD 14 rule 27)', () => {
  it('reads like openoca@1.0.0:classic:director:japan:p4~<8 hex>', () => {
    const s = resolveSetup(openoca(), { ruleset: 'director', theme: 'japan', players: 4 });
    expect(s.code).toMatch(/^openoca@1\.0\.0:classic:director:japan:p4~[0-9a-f]{8}$/);
  });

  it('AC-08: written and read back, gives the same choice for every Ruleset × theme × 2–6 players of openoca', () => {
    const pack = openoca();
    let n = 0;
    for (const rs of pack.rulesets.values()) for (const theme of rs.themes) for (let players = 2; players <= 6; players++) {
      const s = resolveSetup(pack, { ruleset: rs.id, theme, players });
      const back = parseSetupCode(s.code)!;
      expect(back.choice).toEqual({ ruleset: rs.id, theme, players });
      expect(back).toMatchObject({ pack: { id: 'openoca', version: '1.0.0' }, mode: rs.mode, fingerprint: s.fingerprint });
      n++;
    }
    expect(n).toBe(11 * 9 * 5); // 11 Rulesets (quiz-risk, coop-all and coop-one on 2026-12-22, den and den-count on 2026-12-25, quiz-challenge on 2026-12-26) × 9 themes (three more on 2026-12-21) × 2–6 players
  });

  it('anything else is not a setup code', () => {
    for (const bad of ['', 'openoca@1.0:classic:director:japan:p4~5e3d07c2', 'openoca@1.0.0:classic:director:japan:p0~5e3d07c2', 'openoca@1.0.0:classic:director:japan:p4~5E3D07C2', 'openoca@1.0.0:classic:director:p4~5e3d07c2']) {
      expect(parseSetupCode(bad), bad).toBeNull();
    }
  });

  it('AC-09: a change to Space\'s theme.json changes the fingerprint with Space, not with Japan', () => {
    const before = openoca();
    const after = openoca(files => {
      const path = 'themes/space/theme.json';
      const j = JSON.parse(new TextDecoder().decode(files.get(path)!)) as { name: string };
      j.name = 'Space profondo';
      files.set(path, new TextEncoder().encode(JSON.stringify(j)));
    });
    expect(setupFingerprint(after, 'director', 'japan')).toBe(setupFingerprint(before, 'director', 'japan'));
    expect(setupFingerprint(after, 'director', 'space')).not.toBe(setupFingerprint(before, 'director', 'space'));
    expect(after.hash).not.toBe(before.hash); // the full pack hash sees every file
  });

  it('a theme the Ruleset does not allow resolves to its default theme', () => {
    const pack = openoca();
    const s = resolveSetup(pack, { ruleset: 'director', theme: 'nessuno', players: 3 });
    expect(s.choice.theme).toBe(pack.rulesets.get('director')!.themes[0]);
  });
});

describe('a record names its Setup (ADR-0004; GDD 14 AC-10)', () => {
  it('replays to the same log, the Setup resolved again from its code', () => {
    const pack = openoca();
    const d = play(pack, 'original', 'christmas', 5);
    const rec = d.record('0.1.0');
    expect(rec.format).toBe(2);
    expect(rec.setup).toMatch(/^openoca@1\.0\.0:classic:original:christmas:p4~/);
    expect(replay(pack, rec).log).toEqual(d.log);
  });

  it('AC-10: a record whose fingerprint differs from the loaded pack\'s is refused with setup_fingerprint_mismatch', () => {
    const pack = openoca();
    const rec = play(pack, 'director', 'japan', 3).record('0.1.0');
    const forged = { ...rec, setup: rec.setup!.replace(/~[0-9a-f]{8}$/, '~00000000') };
    expect(() => replay(pack, forged)).toThrow(/setup_fingerprint_mismatch/);
  });
});
