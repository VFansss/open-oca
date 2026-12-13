# Open Oca — room server

The server of online rooms ([ADR-0013](../docs/architecture/adr-0013-relay-server.md),
[GDD 6](../design/gdd/network.md)): room codes, the WebSocket relay, the signals for the
direct WebRTC link, limits, and the monitor. It never reads the game's messages and stores
no IP, name or message.

```
src/core/        pure TypeScript: protocol, room, limits, hub, monitor (+ its page and API)
src/node/        Node adapter: one process, ws, node:sqlite  — dev, e2e, self-hosting
src/cloudflare/  Cloudflare adapter: Worker + Durable Objects (room, hub)  — production
tests/           core, Node, and the scenario both adapters share
config.json      limits and monitor settings (GDD 6 tuning knobs)
```

## Commands

| | |
|---|---|
| `npm test` | core and Node adapter |
| `npm run test:cloudflare` | the shared scenario against `wrangler dev` (local, no account) |
| `npm run typecheck` | core, Node, Cloudflare and tests |
| `npm run dev:node` | Node server on `http://127.0.0.1:8787`, settings from `.dev.vars` |
| `npm run dev:cloudflare` | `wrangler dev`, settings from `.dev.vars` |
| `npm run build:node` | `dist/node.mjs`: one file, no `node_modules` needed |
| `npm run deploy` | `wrangler deploy` (needs `npx wrangler login` once) |

`.dev.vars` (not committed) holds `MONITOR_TOKEN=…` for both dev servers.

## Node settings (environment)

`PORT` (8787) · `HOST` (127.0.0.1; 0.0.0.0 in a container) · `OCA_CONFIG` (config.json) ·
`OCA_DB` (monitor.sqlite) · `MONITOR_TOKEN` (none: monitor off) · `TRUST_PROXY` (1 behind
cloudflared or a reverse proxy: the client IP is read from its headers).

## Monitor

`GET /monitor` is the page (Live, Today, 7 days, 30 days, last events); it asks for the token
once. Data: `/monitor/api/live`, `/monitor/api/summary?range=day|7d|30d`,
`/monitor/api/events?n=`, with `Authorization: Bearer <MONITOR_TOKEN>`. On Cloudflare the token
is a secret: `npx wrangler secret put MONITOR_TOKEN`.
