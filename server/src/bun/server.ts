// The Bun adapter (ADR-0013 decision 6): the whole server in one process, the rooms in memory,
// the monitor on a SQLite file (`bun:sqlite`), WebSockets with Bun's own server. It is the
// server of development and of the game's online checks, and the way to host it on a machine
// of our own. Bun runs this TypeScript as it is: no build step.

import { Database } from 'bun:sqlite';
import type { Server, ServerWebSocket } from 'bun';
import type { ServerConfig } from '../core/config';
import { CORS, HEALTH, lobbiesAnswer, roomAnswer, roomPath } from '../core/http';
import { ghostAnswer, readGhostRequest, type HttpRequest } from '../core/ghost-http';
import { ghostRoute } from '../core/ghost-protocol';
import { Ghosts } from '../core/ghosts';
import { Hub } from '../core/hub';
import { Lobby } from '../core/lobby';
import { Monitor, type Sql } from '../core/monitor';
import { monitorCall, type ApiAnswer } from '../core/monitor-api';
import type { CloseReason } from '../core/protocol';
import { Room, type RoomPort, type Socket } from '../core/room';

/** How to start the server. */
export interface BunServerOptions {
  readonly config: ServerConfig;
  /** 0 picks a free port. */
  readonly port?: number;
  readonly host?: string;
  /** The monitor's SQLite file; `:memory:` keeps nothing. */
  readonly dbPath?: string;
  /** The monitor's bearer token; without one the monitor is off. */
  readonly monitorToken?: string;
  /** Behind a proxy (cloudflared, Caddy): the client's IP is in its headers. */
  readonly trustProxy?: boolean;
  /** How often rooms are checked for idleness, age and reports. */
  readonly tickMs?: number;
  readonly now?: () => number;
}

/** A running server. */
export interface RunningServer {
  /** `http://host:port`; the WebSockets are on `ws://host:port/rooms/<code>`. */
  readonly url: string;
  readonly hub: Hub;
  close(): Promise<void>;
}

/** What a WebSocket carries from its upgrade: its room, the query, and its socket for the core. */
interface Conn {
  readonly code: string;
  readonly key: string | null;
  readonly version: number;
  /** Refused before its room (the per-network limit): told why once open, then closed. */
  readonly refused?: CloseReason;
  socket?: Socket;
}

const SWEEP_MS = 60_000;

/** SHA-256 in hex. */
const digest = async (text: string): Promise<string> => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
const random = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/** Starts the server; it listens once this returns. */
export function startServer(o: BunServerOptions): RunningServer {
  const cfg = o.config, now = o.now ?? Date.now;
  const db = new Database(o.dbPath ?? ':memory:');
  // What is deleted is overwritten too: an expired challenge leaves nothing in the file (ADR-0015 decision 9).
  db.run('PRAGMA secure_delete = ON');
  const sql: Sql = {
    exec: (text, ...params) => db.query(text).all(...params) as Record<string, unknown>[],
    size: () => (db.query('SELECT page_count * page_size AS n FROM pragma_page_count(), pragma_page_size()').get() as { n: number }).n,
  };
  const monitor = new Monitor(sql, cfg.monitor, now);
  // Without a monitor token the quotas' secret is drawn at each start: it only has to be out of the database.
  const pepper = o.monitorToken || Buffer.from(random(32)).toString('hex');
  const hub = new Hub(cfg, monitor, random, now, new Lobby(sql, cfg.lobby, now), new Ghosts(sql, cfg.ghosts, monitor, now, random, digest, pepper));
  const rooms = new Map<string, Room>();
  const port = (code: string): RoomPort => ({
    now,
    report: r => hub.report(r),
    save: () => {}, // the rooms live as long as the process
    tag: () => {},
    ended: () => rooms.delete(code),
    list: listing => hub.list(code, listing),
  });

  const ipOf = (req: Request, server: Server<Conn>): string => {
    if (o.trustProxy) {
      const cf = req.headers.get('cf-connecting-ip'), fwd = req.headers.get('x-forwarded-for');
      if (cf) return cf;
      if (fwd) return fwd.split(',')[0].trim();
    }
    return server.requestIP(req)?.address ?? 'unknown';
  };

  const socketOf = (ws: ServerWebSocket<Conn>): Socket => {
    ws.data.socket ??= {
      send: text => { ws.send(text); },
      close: (code, reason) => ws.close(code, reason),
    };
    return ws.data.socket;
  };
  const refuse = (ws: ServerWebSocket<Conn>, reason: CloseReason): void => {
    ws.send(JSON.stringify({ r: 'closed', reason }));
    ws.close(1008, reason);
  };

  /** A request under `/ghosts` (ADR-0015). */
  const ghost = async (req: Request, path: string, ip: string): Promise<Response> => {
    const r = await readGhostRequest(req as unknown as HttpRequest, path, cfg.ghosts);
    return respond(ghostAnswer(r === null ? { refused: 'not_found' } : 'refused' in r ? hub.ghosts.refuse(r.refused) : await hub.ghosts.handle(r, ip)));
  };

  const closeRoom = async (code: string): Promise<boolean> => {
    const room = rooms.get(code);
    room?.remove();
    return room !== undefined;
  };

  const server = Bun.serve<Conn>({
    port: o.port ?? 8787,
    hostname: o.host ?? '127.0.0.1',
    fetch(req, srv) {
      const url = new URL(req.url);
      if (req.method === 'OPTIONS') return respond({ status: 204, type: 'text/plain', body: '' });
      if (req.method === 'POST' && url.pathname === '/rooms') {
        const r = hub.createRoom(ipOf(req, srv), code => rooms.has(code));
        if (!('refused' in r)) rooms.set(r.code, Room.open(r, cfg, port(r.code)));
        return respond(roomAnswer(r));
      }
      if (req.method === 'GET' && url.pathname === '/health') return respond(HEALTH);
      if (req.method === 'GET' && url.pathname === '/lobbies') return respond(lobbiesAnswer(hub.lobbies()));
      if (ghostRoute(req.method, url.pathname)) return ghost(req, url.pathname, ipOf(req, srv));
      const code = roomPath(url.pathname);
      if (code && req.headers.get('upgrade')?.toLowerCase() === 'websocket') {
        // Refused connections are upgraded too, so the client reads why before the close.
        const limited = hub.connect(ipOf(req, srv));
        const data: Conn = { code, key: url.searchParams.get('key'), version: Number(url.searchParams.get('v')), ...(limited ? { refused: 'limit' as const } : {}) };
        return srv.upgrade(req, { data }) ? undefined : respond({ status: 400, type: 'text/plain', body: 'upgrade' });
      }
      return monitorCall(req.method, url.pathname, n => url.searchParams.get(n), req.headers.get('authorization'), () => hub, o.monitorToken, closeRoom)
        .then(answer => respond(answer ?? { status: 404, type: 'application/json', body: '{"error":"not_found"}' }));
    },
    websocket: {
      // A little over the room's limit, so the room itself refuses with its reason.
      maxPayloadLength: cfg.limits.messageMaxBytes + 1024,
      open(ws) {
        if (ws.data.refused) return refuse(ws, ws.data.refused);
        const room = rooms.get(ws.data.code);
        if (!room) return refuse(ws, 'not_found');
        room.connect(socketOf(ws), ws.data.key, ws.data.version);
      },
      message(ws, message) {
        if (typeof message === 'string') rooms.get(ws.data.code)?.message(socketOf(ws), message);
      },
      close(ws) {
        rooms.get(ws.data.code)?.disconnect(socketOf(ws));
      },
    },
  });

  let lastSweep = now();
  const timer = setInterval(() => {
    for (const room of [...rooms.values()]) room.tick();
    // On its minute, or as soon as a challenge expires (ADR-0015 decision 9).
    if (now() - lastSweep >= SWEEP_MS || (hub.ghosts.nextExpiry() ?? Infinity) <= now()) { hub.sweep(); lastSweep = now(); }
  }, o.tickMs ?? 5000);

  const host = server.hostname ?? '127.0.0.1';
  return {
    url: `http://${host.includes(':') ? `[${host}]` : host}:${server.port}`,
    hub,
    async close() {
      clearInterval(timer);
      await server.stop(true);
      db.close();
    },
  };
}

function respond(a: ApiAnswer): Response {
  return new Response(a.status === 204 ? null : a.body, { status: a.status, headers: { ...CORS, ...a.headers, 'Content-Type': a.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
