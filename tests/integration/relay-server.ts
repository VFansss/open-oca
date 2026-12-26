// The room server for the online checks (ADR-0013): server/'s Bun adapter in its own process,
// on a free port, with the monitor in memory. Its per-network limits are raised: every page of
// a check comes from 127.0.0.1, so the real limits would refuse the checks themselves.
import type { RawServerConfig } from '../../server/src/core/config';
import { rawConfig, startBun, type BunProcess } from '../../server/tests/adapters/bun-process';

/** Starts a room server; `url` is what the page takes as `?relay=`. With `monitorToken` its monitor is on; `ghosts` changes its challenges' settings. */
export function startRelay(o: { monitorToken?: string; ghosts?: Partial<RawServerConfig['ghosts']> } = {}): Promise<BunProcess> {
  const r = rawConfig();
  return startBun({ monitorToken: o.monitorToken, config: { ...r, limits: { ...r.limits, rooms_per_ip_per_hour: 10_000, open_rooms_per_ip: 1000, connections_per_ip_per_minute: 10_000 },
    ghosts: { ...r.ghosts, calls_per_ip_per_minute: 10_000, ...o.ghosts } } });
}
