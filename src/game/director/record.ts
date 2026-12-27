// A match played again from its record, and a received log checked against it (ADR-0001).

import { parseSetupCode, resolveSetup, setupFingerprint, type Pack } from '../pack';
import { chainHash, chainStart } from './chain';
import { Director } from './director';
import type { GameEvent, MatchRecord } from './types';

/**
 * Plays a record again from zero (ADR-0001). Throws when the pack is not the
 * recorded one, the files of its Setup changed (ADR-0004), or a recorded action is
 * refused or comes at another seq. `pack` is the whole pack; the record's setup code
 * picks the Ruleset and theme again.
 */
export function replay(pack: Pack, record: MatchRecord): Director {
  if (record.format !== 2) throw new Error(`replay: unknown record format ${String(record.format)}`);
  const m = pack.manifest;
  if (m.id !== record.pack.id || m.version !== record.pack.version || pack.hash !== record.pack.hash) {
    // GDD 3, rule 9: the message names both versions, and the bases a derived pack needs.
    const over = record.pack.bases?.length ? ` (over ${record.pack.bases.map(b => `${b.id} ${b.version}`).join(', ')})` : '';
    throw new Error(`replay: the record needs pack ${record.pack.id} ${record.pack.version}${over}, hash ${record.pack.hash}; this pack is ${m.id} ${m.version}, hash ${pack.hash}`);
  }
  let played = pack;
  if (record.setup !== null) {
    const code = parseSetupCode(record.setup);
    if (!code) throw new Error(`replay: not a setup code: ${record.setup}`);
    const fp = setupFingerprint(pack, code.choice.ruleset, code.choice.theme);
    // GDD 14, Edge Cases: same version, other files → setup_fingerprint_mismatch.
    if (fp !== code.fingerprint || !pack.rulesets.has(code.choice.ruleset)) throw new Error(`replay: setup_fingerprint_mismatch: the record played ${record.setup}, this pack gives ${fp}`);
    played = resolveSetup(pack, code.choice).pack;
  }
  const d = new Director({
    pack: played, players: record.config.players, seed: record.seed, matchId: record.config.matchId, timeOfDay: record.config.timeOfDay, clock: record.config.clock,
    ...(record.config.questions ? { questions: record.config.questions } : {}),
    ...(record.setup !== null ? { setup: record.setup } : {}),
  });
  d.start();
  for (const r of record.actions) {
    if (d.log.length !== r.atSeq) throw new Error(`replay: action recorded at seq ${r.atSeq} comes at ${d.log.length}`);
    if (!d.act(r.action)) throw new Error(`replay: action at seq ${r.atSeq} refused`);
  }
  return d;
}

/**
 * Checks a received log against its record: each entry's own chain and the replayed
 * one. Returns the first seq that differs, or ok (ADR-0001, Validation Criteria).
 */
export function verify(pack: Pack, record: MatchRecord, log: readonly GameEvent[]): { ok: true } | { ok: false; firstBadSeq: number } {
  let truth: readonly GameEvent[];
  try { truth = replay(pack, record).log; } catch { return { ok: false, firstBadSeq: 0 }; }
  let prev = chainStart(record.seed >>> 0, record.pack.hash, record.config, record.setup);
  const n = Math.max(log.length, truth.length);
  for (let i = 0; i < n; i++) {
    const got = log[i], want = truth[i];
    if (!got || !want || got.seq !== i) return { ok: false, firstBadSeq: i };
    const { h, ...rest } = got;
    prev = chainHash(prev, rest);
    if (h !== prev || h !== want.h) return { ok: false, firstBadSeq: i };
  }
  return { ok: true };
}
