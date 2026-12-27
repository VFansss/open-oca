# Open Oca — room server

The server of online rooms ([ADR-0013](../docs/architecture/adr-0013-relay-server.md),
[GDD 6](../design/gdd/network.md)): room codes, the WebSocket relay, the signals for the
direct WebRTC link, limits, and the monitor; and the ghost challenges
([ADR-0015](../docs/architecture/adr-0015-ghost-challenge.md)). It never reads the game's
messages and stores no IP and no message. The only names it keeps are those of a ghost
challenge's players, with their answers and times, for 21 days (`ghosts.days`).

```
src/core/        pure TypeScript: protocol, room, limits, hub, ghosts, monitor (+ its page and API)
src/bun/         Bun adapter: one process, Bun.serve, bun:sqlite  — dev, e2e, self-hosting
src/cloudflare/  Cloudflare adapter: Worker + Durable Objects (room, hub)  — production
tests/           core, Bun (in its own process), and the scenario both adapters share
config.json      limits and monitor settings (GDD 6 tuning knobs)
```

## Commands

| | |
|---|---|
| `npm test` | core and Bun adapter (needs `bun` on the PATH) |
| `npm run test:cloudflare` | the shared scenario against `wrangler dev` (local, no account); not in the CI: run it with `npm run typecheck` before a deploy |
| `npm run typecheck` | core, Bun, Cloudflare and tests |
| `npm run dev:bun` | Bun server on `http://127.0.0.1:8787`, restarted on each change; settings from `.env` |
| `npm run dev:cloudflare` | `wrangler dev`, settings from `.dev.vars` |
| `npm start` | Bun server, as in production (`bun src/bun/main.ts`: no build, no dependencies) |
| `npm run deploy` | `wrangler deploy` (needs `npx wrangler login` once) |

`.env` (Bun) and `.dev.vars` (wrangler), not committed, hold `MONITOR_TOKEN=…` for the dev servers.
The tooling (Vitest, TypeScript, wrangler) runs on Node; the server itself on Bun 1.4.5+.

## HTTP

| | |
|---|---|
| `POST /rooms` | a new room: `{code, hostKey}` (429 a limit, 503 the daily ceiling) |
| `GET /rooms/<code>` (WebSocket) | the relay; `?key=` for the host, `?v=` the relay version |
| `GET /lobbies` | the public rooms with a seat to take, newest first, and `playing: {rooms, players}` now (GDD 6 rule 3c) |
| `POST /ghosts` | a challenge played by who launches it: `{code, expires}` |
| `GET /ghosts/<code>` | the challenge and its leaderboard, without anybody's choices |
| `POST /ghosts/<code>/start` | takes the one attempt of a GUID: the ghosts to run against (409 `already_played`, `full`) |
| `POST /ghosts/<code>/finish`, `…/board` | the result; the leaderboard for a GUID, with everybody's choices once it has finished |
| `GET /health` | `{ok: true}` |
| `/monitor`, `/monitor/api/*` | the monitor (below) |

## Bun settings (environment)

`PORT` (8787) · `HOST` (127.0.0.1; 0.0.0.0 in a container) · `OCA_CONFIG` (config.json) ·
`OCA_DB` (monitor.sqlite) · `MONITOR_TOKEN` (none: monitor off) · `TRUST_PROXY` (1 behind
cloudflared or a reverse proxy: the client IP is read from its headers) · `TICK_MS` (5000: how
often rooms are checked).

## Monitor

`GET /monitor` is the page (Live, Rooms, Challenges, Today, 7 days, 30 days, last events); it
asks for the token once. Data: `/monitor/api/live`, `/monitor/api/rooms`, `/monitor/api/ghosts`
(`/<code>` for one with all its ghosts), `/monitor/api/summary?range=day|7d|30d`,
`/monitor/api/events?n=`, with `Authorization: Bearer <MONITOR_TOKEN>`. The page also takes away a
challenge, one of its ghosts, or an open room (a second press confirms): `DELETE` on
`/monitor/api/ghosts/<code>`, `/monitor/api/ghosts/<code>/runs/<id>`, `/monitor/api/rooms/<code>`.
On Cloudflare the token is a secret: `npx wrangler secret put MONITOR_TOKEN`. Use a long random one
(`openssl rand -hex 32`): it opens everything the server keeps, and deletes it.

## Cloudflare settings

The variable `OCA_CONFIG` (JSON) puts its blocks in place of config.json's, for a deployment with
its own limits. The checks use it for challenges that live a few seconds.

## In front of everything (Cloudflare)

The Worker turns away a network past 60 calls a minute (`ratelimits` in `wrangler.jsonc`, answered
429 before any Durable Object), and answers the monitor page and its 401s itself: only a call with
the token reaches the hub. A bot still uses one Worker request per call; only a WAF rule on a
domain of our own stops it before the Worker.
