// The Node adapter (ADR-0013 decision 6): the whole server in one process, the rooms in memory,
// the monitor on a SQLite file (`node:sqlite`), WebSockets with `ws`. It is the server of
// development and of the game's e2e checks, and the way to host it on a machine of our own.

import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerConfig } from '../core/config';
import { CORS, HEALTH, roomAnswer, roomPath } from '../core/http';
import { Hub } from '../core/hub';
import { Monitor, type Sql } from '../core/monitor';
import { monitorRequest, type ApiAnswer } from '../core/monitor-api';
import type { CloseReason } from '../core/protocol';
import { Room, type RoomPort, type Socket } from '../core/room';

/** How to start the server. */
export interface NodeServerOptions {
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
export interface NodeServer {
  /** `http://host:port`; the WebSockets are on `ws://host:port/rooms/<code>`. */
  readonly url: string;
  readonly hub: Hub;
  close(): Promise<void>;
}

const SWEEP_MS = 60_000;

/** Starts the server and resolves once it listens. */
export async function startServer(o: NodeServerOptions): Promise<NodeServer> {
  const cfg = o.config, now = o.now ?? Date.now;
  const db = new DatabaseSync(o.dbPath ?? ':memory:');
  const sql: Sql = { exec: (text, ...params) => db.prepare(text).all(...params) as Record<string, unknown>[] };
  const monitor = new Monitor(sql, cfg.monitor, now);
  const hub = new Hub(cfg, monitor, n => new Uint8Array(randomBytes(n)), now);
  const rooms = new Map<string, Room>();
  const port = (code: string): RoomPort => ({
    now,
    report: r => hub.report(r),
    save: () => {}, // the rooms live as long as the process
    tag: () => {},
    ended: () => rooms.delete(code),
  });

  const ipOf = (req: IncomingMessage): string => {
    if (o.trustProxy) {
      const cf = req.headers['cf-connecting-ip'], fwd = req.headers['x-forwarded-for'];
      if (typeof cf === 'string') return cf;
      if (typeof fwd === 'string') return fwd.split(',')[0].trim();
    }
    return req.socket.remoteAddress ?? 'unknown';
  };

  const http = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://local');
    if (req.method === 'OPTIONS') return reply(res, { status: 204, type: 'text/plain', body: '' });
    if (req.method === 'POST' && url.pathname === '/rooms') {
      const r = hub.createRoom(ipOf(req), code => rooms.has(code));
      if (!('refused' in r)) rooms.set(r.code, Room.open(r, cfg, port(r.code)));
      return reply(res, roomAnswer(r));
    }
    if (req.method === 'GET' && url.pathname === '/health') return reply(res, HEALTH);
    const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : null;
    const answer = req.method === 'GET' ? monitorRequest(url.pathname, n => url.searchParams.get(n), auth, () => monitor, o.monitorToken) : null;
    reply(res, answer ?? { status: 404, type: 'application/json', body: '{"error":"not_found"}' });
  });

  // A little over the room's limit, so the room itself refuses with its reason.
  const wss = new WebSocketServer({ noServer: true, maxPayload: cfg.limits.messageMaxBytes + 1024 });
  http.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://local');
    const code = roomPath(url.pathname);
    if (!code) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      const s: Socket = {
        send: text => { if (ws.readyState === WebSocket.OPEN) ws.send(text); },
        close: (c, reason) => ws.close(c, reason),
      };
      const refuse = (reason: CloseReason): void => { s.send(JSON.stringify({ r: 'closed', reason })); ws.close(1008, reason); };
      if (hub.connect(ipOf(req))) return refuse('limit');
      const room = rooms.get(code);
      if (!room) return refuse('not_found');
      ws.on('message', (data, binary) => { if (!binary) room.message(s, data.toString()); });
      ws.on('close', () => room.disconnect(s));
      room.connect(s, url.searchParams.get('key'), Number(url.searchParams.get('v')));
    });
  });

  let lastSweep = now();
  const timer = setInterval(() => {
    for (const room of [...rooms.values()]) room.tick();
    if (now() - lastSweep >= SWEEP_MS) { hub.sweep(); lastSweep = now(); }
  }, o.tickMs ?? 5000);

  await new Promise<void>(resolve => http.listen(o.port ?? 8787, o.host ?? '127.0.0.1', resolve));
  const addr = http.address() as AddressInfo;
  return {
    url: `http://${addr.address.includes(':') ? `[${addr.address}]` : addr.address}:${addr.port}`,
    hub,
    async close() {
      clearInterval(timer);
      for (const ws of wss.clients) ws.terminate();
      await new Promise<void>(resolve => { wss.close(() => resolve()); });
      await new Promise<void>(resolve => http.close(() => resolve()));
      db.close();
    },
  };
}

function reply(res: ServerResponse, a: ApiAnswer): void {
  res.writeHead(a.status, { ...CORS, 'Content-Type': a.type, 'Cache-Control': 'no-store' });
  res.end(a.body);
}
