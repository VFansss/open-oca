// The Cloudflare adapter (ADR-0013 decision 6): a Worker for the routes, one Durable Object per
// room (WebSocket Hibernation: an idle room costs no duration), one "hub" Durable Object with
// the limits per network and the monitor on its SQLite. The core decides; this file only
// carries requests, sockets and storage to it.

import { DurableObject, env as vars } from 'cloudflare:workers';
import raw from '../../config.json';
import { mapServerConfig, type RawServerConfig } from '../core/config';
import { CORS, HEALTH, lobbiesAnswer, roomAnswer, roomPath } from '../core/http';
import { ghostAnswer, readGhostRequest, type HttpRequest } from '../core/ghost-http';
import type { GhostRequest } from '../core/ghost-protocol';
import { Ghosts } from '../core/ghosts';
import { Hub } from '../core/hub';
import { networkOf, type LimitKind } from '../core/limits';
import { Lobby } from '../core/lobby';
import { Monitor } from '../core/monitor';
import { monitorCall, monitorGate, type ApiAnswer } from '../core/monitor-api';
import type { CloseReason, Listing, LobbiesAnswer } from '../core/protocol';
import { Room, type ConnInfo, type RoomReport, type RoomState, type Socket } from '../core/room';

/** config.json, with the blocks the variable `OCA_CONFIG` (JSON) gives in its place: a deployment's own limits, or a check's. */
const own = (vars as { OCA_CONFIG?: string }).OCA_CONFIG;
const cfg = mapServerConfig({ ...(raw as RawServerConfig), ...(own ? JSON.parse(own) as Partial<RawServerConfig> : {}) });
const HUB_NAME = 'hub';
const SWEEP_MS = 3_600_000;

interface Env {
  HUB: DurableObjectNamespace<HubObject>;
  ROOMS: DurableObjectNamespace<RoomObject>;
  MONITOR_TOKEN?: string;
  /**
   * The first filter, per network, before any Durable Object (wrangler.jsonc `ratelimits`).
   * Optional: without the binding the hub's own limits are the only ones.
   */
  LIMITER?: RateLimit;
}

const respond = (a: ApiAnswer): Response =>
  new Response(a.status === 204 ? null : a.body, { status: a.status, headers: { ...CORS, ...a.headers, 'Content-Type': a.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

const hex = (b: Uint8Array): string => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
/** SHA-256 in hex. */
const digest = async (text: string): Promise<string> => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
const random = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/** A WebSocket that only says why and closes: for a connection refused before its room. */
function refusal(reason: CloseReason): Response {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ r: 'closed', reason }));
  server.close(1008, reason);
  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    // A network past the limit is turned away here, before the hub or a room is woken: a bot
    // costs one Worker request per call, no Durable Object request and no storage write.
    if (env.LIMITER && !(await env.LIMITER.limit({ key: networkOf(ip) })).success) {
      return request.headers.get('Upgrade') === 'websocket' ? refusal('limit') : respond({ status: 429, type: 'application/json', body: '{"refused":"rate"}' });
    }
    const hub = env.HUB.get(env.HUB.idFromName(HUB_NAME));
    if (request.method === 'OPTIONS') return respond({ status: 204, type: 'text/plain', body: '' });
    if (request.method === 'POST' && url.pathname === '/rooms') {
      // A code already in use (one in 887 million) is drawn again once.
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await hub.createRoom(ip);
        if ('refused' in r) return respond(roomAnswer(r));
        if (await env.ROOMS.get(env.ROOMS.idFromName(r.code)).init(r)) return respond(roomAnswer(r));
      }
      return respond({ status: 503, type: 'application/json', body: '{"refused":"busy"}' });
    }
    if (request.method === 'GET' && url.pathname === '/health') return respond(HEALTH);
    if (request.method === 'GET' && url.pathname === '/lobbies') return respond(lobbiesAnswer(await hub.lobbies()));
    // Read and checked here (ADR-0015 decision 15): a malformed request never wakes the hub.
    const ghost = await readGhostRequest(request as unknown as HttpRequest, url.pathname, cfg.ghosts);
    if (ghost) return respond('refused' in ghost ? ghostAnswer(ghost) : await hub.ghost(ghost, ip));
    const code = roomPath(url.pathname);
    if (code && request.headers.get('Upgrade') === 'websocket') {
      if (await hub.admit(ip)) return refusal('limit');
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }
    if (url.pathname === '/monitor' || url.pathname.startsWith('/monitor/')) {
      // The page and the refusals are answered here: only a call with the token reaches the hub.
      const door = monitorGate(url.pathname, request.headers.get('Authorization'), env.MONITOR_TOKEN);
      return door ? respond(door) : hub.fetch(request);
    }
    return respond({ status: 404, type: 'application/json', body: '{"error":"not_found"}' });
  },
} satisfies ExportedHandler<Env>;

/** The front door and the monitor: one for the whole server. */
export class HubObject extends DurableObject<Env> {
  private readonly hub: Hub;
  private lastSweep = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = { exec: (text: string, ...params: (string | number | null)[]) => ctx.storage.sql.exec(text, ...params).toArray() as Record<string, unknown>[], size: () => ctx.storage.sql.databaseSize };
    const monitor = new Monitor(sql, cfg.monitor, Date.now);
    // Without a monitor token the quotas' secret lasts as long as this instance: it only has to be out of the database.
    const pepper = env.MONITOR_TOKEN || hex(random(32));
    this.hub = new Hub(cfg, monitor, random, Date.now, new Lobby(sql, cfg.lobby, Date.now), new Ghosts(sql, cfg.ghosts, monitor, Date.now, random, digest, pepper));
  }

  /** A request under `/ghosts`, already read and checked by the Worker (ADR-0015). */
  async ghost(r: GhostRequest, ip: string): Promise<ApiAnswer> {
    const answer = ghostAnswer(await this.hub.ghosts.handle(r, ip));
    if (r.op === 'new') await this.wakeAtExpiry();
    return answer;
  }

  /** An expired challenge is deleted on its day even if nobody calls the server again (decision 9). */
  override async alarm(): Promise<void> {
    this.hub.sweep();
    await this.wakeAtExpiry();
  }

  private async wakeAtExpiry(): Promise<void> {
    const at = this.hub.ghosts.nextExpiry();
    // An alarm is a storage write: set only when none is waiting. All challenges live as long, so the first set is the first to expire.
    if (at !== null && (await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(at);
  }

  /** A new room for `ip`, or the limit that refused it. */
  createRoom(ip: string): RoomState | { refused: LimitKind } {
    if (Date.now() - this.lastSweep >= SWEEP_MS) { this.hub.sweep(); this.lastSweep = Date.now(); }
    return this.hub.createRoom(ip);
  }

  /** May `ip` open a connection? Null when yes. (`connect` is the base class's sockets API.) */
  admit(ip: string): LimitKind | null {
    return this.hub.connect(ip);
  }

  /** A room's report (counted as one request: it is one). */
  report(r: RoomReport): void {
    this.hub.monitor.add({ requests: 1 });
    this.hub.report(r);
  }

  /** Room `code` public with `listing`, or private (GDD 6 rule 3c). */
  list(code: string, listing: Listing | null): void {
    this.hub.list(code, listing);
  }

  /** `GET /lobbies`: the public rooms. */
  lobbies(): LobbiesAnswer {
    return this.hub.lobbies();
  }

  /** `/monitor` and its API. */
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const closeRoom = (code: string): Promise<boolean> => this.env.ROOMS.get(this.env.ROOMS.idFromName(code)).remove();
    const a = await monitorCall(request.method, url.pathname, n => url.searchParams.get(n), request.headers.get('Authorization'), () => this.hub, this.env.MONITOR_TOKEN, closeRoom);
    return respond(a ?? { status: 404, type: 'application/json', body: '{"error":"not_found"}' });
  }
}

/** One room. Its sockets survive hibernation; the room is rebuilt from storage and their tags. */
export class RoomObject extends DurableObject<Env> {
  private room: Room | null = null;
  private state: RoomState | null = null;
  private readonly sockets = new WeakMap<WebSocket, Socket>();
  private reports: RoomReport[] = [];
  /** The listing to pass to the hub after this event (undefined: none). */
  private listing: Listing | null | undefined = undefined;
  /** The alarm set, as far as this instance knows (undefined: not read yet). */
  private alarmAt: number | null | undefined = undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.state = (await ctx.storage.get<RoomState>('state')) ?? null; });
  }

  /** Starts the room; false when this code is already a room. */
  async init(state: RoomState): Promise<boolean> {
    if (this.state) return false;
    this.state = state;
    this.room = Room.open(state, cfg, this.port());
    await this.settle();
    return true;
  }

  /** Closed from the monitor; false when it is not open. */
  async remove(): Promise<boolean> {
    const room = this.current();
    if (!room) return false;
    room.remove();
    await this.settle();
    return true;
  }

  /** A WebSocket for this room: accepted with hibernation, then the room decides. */
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const room = this.current();
    if (!room) {
      server.send(JSON.stringify({ r: 'closed', reason: 'not_found' }));
      server.close(1008, 'not_found');
    } else {
      room.connect(this.socket(server), url.searchParams.get('key'), Number(url.searchParams.get('v')));
      await this.settle();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const room = this.current();
    if (!room || typeof message !== 'string') return;
    room.message(this.socket(ws), message);
    await this.settle();
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.current()?.disconnect(this.socket(ws));
    await this.settle();
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  override async alarm(): Promise<void> {
    this.alarmAt = null;
    this.current()?.tick();
    await this.settle();
  }

  /** The room, rebuilt after hibernation from its saved state and its sockets' tags. */
  private current(): Room | null {
    if (this.room) return this.room;
    if (!this.state) return null;
    const open = this.ctx.getWebSockets().map(ws => [this.socket(ws), ws.deserializeAttachment() as ConnInfo] as [Socket, ConnInfo]);
    this.room = new Room(this.state, cfg, this.port(), open);
    return this.room;
  }

  private socket(ws: WebSocket): Socket {
    let s = this.sockets.get(ws);
    if (!s) {
      s = {
        send: text => { try { ws.send(text); } catch { /* already closed */ } },
        close: (code, reason) => { try { ws.close(code, reason); } catch { /* already closed */ } },
      };
      this.sockets.set(ws, s);
      this.wsOf.set(s, ws);
    }
    return s;
  }

  private readonly wsOf = new WeakMap<Socket, WebSocket>();

  private port() {
    return {
      now: Date.now,
      report: (r: RoomReport) => { this.reports.push(r); },
      save: (s: RoomState) => { this.state = s; void this.ctx.storage.put('state', s); },
      tag: (s: Socket, info: ConnInfo) => { this.wsOf.get(s)?.serializeAttachment(info); },
      ended: () => { this.state = null; void this.ctx.storage.deleteAll(); },
      list: (l: Listing | null) => { this.listing = l; },
    };
  }

  /** After each event: the reports go to the hub, the next alarm is set (or the room is gone). */
  private async settle(): Promise<void> {
    const reports = this.reports.splice(0), listing = this.listing;
    this.listing = undefined;
    if (reports.length || listing !== undefined) {
      const hub = this.env.HUB.get(this.env.HUB.idFromName(HUB_NAME));
      // The listing first: a closing room's last report then takes it off the list.
      const code = this.room?.code ?? this.state?.code;
      if (listing !== undefined && code) await hub.list(code, listing);
      for (const r of reports) await hub.report(r);
    }
    const room = this.room;
    if (!room || room.ended) { await this.ctx.storage.deleteAlarm(); this.alarmAt = null; this.room = null; return; }
    // An alarm is a storage write: moved only when it must ring sooner. One that rings early
    // finds nothing to do and sets the next.
    if (this.alarmAt === undefined) this.alarmAt = await this.ctx.storage.getAlarm();
    const next = room.nextTick();
    if (this.alarmAt === null || next < this.alarmAt) {
      await this.ctx.storage.setAlarm(next);
      this.alarmAt = next;
    }
  }
}
