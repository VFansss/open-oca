// The monitor's HTTP side (ADR-0013 decision 5), the same on both adapters: `GET /monitor` is
// the page, `/monitor/api/{live,summary,events}` the data, behind a bearer token. Pure: the
// adapter turns a request into these arguments and the answer into its own response.

import type { Monitor, Range } from './monitor';
import { MONITOR_PAGE } from './monitor-page';

/** An answer for the adapter to send. */
export interface ApiAnswer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

const json = (status: number, value: unknown): ApiAnswer => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(value) });
const RANGES: readonly Range[] = ['day', '7d', '30d'];
const MAX_EVENTS = 1000;

/** Compares two strings in time independent of where they first differ. */
function sameSecret(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/**
 * The monitor's door, answered without the monitor: the page, "off" without a token, 401 without
 * the right one. Null when the call may go on to the monitor (or `path` is not the monitor's). The
 * Cloudflare Worker asks it before the hub, so a bot hitting /monitor costs one request, not two.
 */
export function monitorGate(path: string, auth: string | null, token: string | undefined): ApiAnswer | null {
  if (path !== '/monitor' && !path.startsWith('/monitor/')) return null;
  if (!token) return json(404, { error: 'monitor_off' });
  // The page itself holds no data: it asks for the token and sends it with each call.
  if (path === '/monitor' || path === '/monitor/') return { status: 200, type: 'text/html; charset=utf-8', body: MONITOR_PAGE };
  if (!auth || !sameSecret(auth, `Bearer ${token}`)) return json(401, { error: 'token' });
  return null;
}

/**
 * Answers a request under `/monitor`, or null when `path` is not one. `token` is the server's
 * MONITOR_TOKEN: without one the monitor is off (404). `auth` is the Authorization header.
 */
export function monitorRequest(path: string, query: (name: string) => string | null, auth: string | null, monitor: () => Monitor, token: string | undefined): ApiAnswer | null {
  if (path !== '/monitor' && !path.startsWith('/monitor/')) return null;
  const door = monitorGate(path, auth, token);
  if (door) return door;
  const m = monitor();
  m.add({ requests: 1 });
  switch (path) {
    case '/monitor/api/live': return json(200, m.live());
    case '/monitor/api/summary': {
      const range = query('range') as Range;
      return RANGES.includes(range) ? json(200, m.summary(range)) : json(400, { error: 'range' });
    }
    case '/monitor/api/events': {
      const n = Math.min(MAX_EVENTS, Math.max(1, Number(query('n')) || 100));
      return json(200, m.recent(n));
    }
    default: return json(404, { error: 'not_found' });
  }
}
