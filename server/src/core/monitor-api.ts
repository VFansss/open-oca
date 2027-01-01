// The monitor's HTTP side (ADR-0013 decision 5), the same on both adapters: `GET /monitor` is
// the page, `/monitor/api/{live,summary,events,rooms,ghosts}` the data, behind a bearer token;
// `DELETE` on a room, a challenge or one of its ghosts takes it away (ADR-0015 decision 17).
// Pure: the adapter turns a request into these arguments and the answer into its own response.

import type { Hub } from './hub';
import type { Range } from './monitor';
import { MONITOR_PAGE, MONITOR_SCRIPT } from './monitor-page';

/** An answer for the adapter to send. */
export interface ApiAnswer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
  /** Headers besides those every answer has. */
  readonly headers?: Readonly<Record<string, string>>;
}

/**
 * The page runs its own script file and nothing else (ADR-0015 decision 15): were a player's name
 * ever to reach it as HTML, the browser would still run none of it, nor send the token anywhere.
 */
const PAGE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
};

const json = (status: number, value: unknown): ApiAnswer => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(value) });
const RANGES: readonly Range[] = ['day', '7d', '30d'];
const MAX_EVENTS = 1000;
/** The challenges the page lists at most; the total is in the live view. */
const MAX_GHOSTS = 500;
const GHOST = /^\/monitor\/api\/ghosts\/([2-9A-HJKMNP-Z]{4,12})$/;
const RUN = /^\/monitor\/api\/ghosts\/([2-9A-HJKMNP-Z]{4,12})\/runs\/([0-9]{1,16}-[0-9]{1,16})$/;
const RUN_VISIBILITY = /^\/monitor\/api\/ghosts\/([2-9A-HJKMNP-Z]{4,12})\/runs\/([0-9]{1,16}-[0-9]{1,16})\/(hide|show)$/;
const ROOM = /^\/monitor\/api\/rooms\/([2-9A-HJKMNP-Z]{4,12})$/;

/** Closes an open room, which only the adapter can reach; false when nothing answers for it. */
export type CloseRoom = (code: string) => Promise<boolean>;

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
  if (path === '/monitor' || path === '/monitor/') return { status: 200, type: 'text/html; charset=utf-8', body: MONITOR_PAGE, headers: PAGE_HEADERS };
  if (path === '/monitor/app.js') return { status: 200, type: 'text/javascript; charset=utf-8', body: MONITOR_SCRIPT };
  if (!auth || !sameSecret(auth, `Bearer ${token}`)) return json(401, { error: 'token' });
  return null;
}

/**
 * Answers a request under `/monitor`, or null when `path` is not one. `token` is the server's
 * MONITOR_TOKEN: without one the monitor is off (404). `auth` is the Authorization header.
 */
export function monitorRequest(path: string, query: (name: string) => string | null, auth: string | null, hub: () => Hub, token: string | undefined): ApiAnswer | null {
  if (path !== '/monitor' && !path.startsWith('/monitor/')) return null;
  const door = monitorGate(path, auth, token);
  if (door) return door;
  const h = hub(), m = h.monitor;
  m.add({ requests: 1 });
  const ghost = GHOST.exec(path);
  if (ghost) {
    const detail = h.ghosts.detail(ghost[1]);
    return detail ? json(200, detail) : json(404, { error: 'not_found' });
  }
  switch (path) {
    case '/monitor/api/live': return json(200, { ...m.live(), ghosts: h.ghosts.alive() });
    case '/monitor/api/summary': {
      const range = query('range') as Range;
      return RANGES.includes(range) ? json(200, m.summary(range)) : json(400, { error: 'range' });
    }
    case '/monitor/api/events': {
      const n = Math.min(MAX_EVENTS, Math.max(1, Number(query('n')) || 100));
      return json(200, m.recent(n));
    }
    // ADR-0015 decision 16: everything the server keeps, one by one.
    case '/monitor/api/rooms': return json(200, h.rooms());
    case '/monitor/api/ghosts': return json(200, h.ghosts.list(MAX_GHOSTS));
    default: return json(404, { error: 'not_found' });
  }
}

/**
 * Any request under `/monitor`, for both adapters: `GET` reads, `DELETE` takes away. Null when
 * `path` is not the monitor's, or the method is another. The page of another site cannot call it:
 * the token travels in a header, and the shared CORS answer allows no `DELETE`.
 */
export async function monitorCall(method: string, path: string, query: (name: string) => string | null, auth: string | null, hub: () => Hub, token: string | undefined, closeRoom: CloseRoom): Promise<ApiAnswer | null> {
  if (method === 'GET') return monitorRequest(path, query, auth, hub, token);
  if (method === 'PATCH') {
    const vis = RUN_VISIBILITY.exec(path);
    if (!vis) return null;
    const door = monitorGate(path, auth, token);
    if (door) return door;
    const h = hub();
    h.monitor.add({ requests: 1 });
    const hidden = vis[3] === 'hide';
    return h.ghosts.setRunHidden(vis[1], vis[2], hidden) ? json(200, { hidden }) : json(404, { error: 'not_found' });
  }
  if (method !== 'DELETE' || !path.startsWith('/monitor/api/')) return null;
  const door = monitorGate(path, auth, token);
  if (door) return door;
  const h = hub();
  h.monitor.add({ requests: 1 });
  const ghost = GHOST.exec(path), run = RUN.exec(path), room = ROOM.exec(path);
  if (run) {
    const result = h.ghosts.removeRun(run[1], run[2]);
    return result === 'launcher' ? json(409, { error: 'launcher' }) : gone(result === 'deleted');
  }
  if (ghost) return gone(h.ghosts.remove(ghost[1]));
  // A room that closes says so to the hub itself; one that nothing answers for is only forgotten.
  if (room) return gone(await closeRoom(room[1]) || h.forgetRoom(room[1]));
  return gone(false);
}

const gone = (deleted: boolean): ApiAnswer => (deleted ? json(200, { deleted }) : json(404, { error: 'not_found' }));
