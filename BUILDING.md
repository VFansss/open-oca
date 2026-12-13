# Building Open Oca

Everything below is for developers. Players only need the [How to Play](README.md#how-to-play) section of the README.

## Prerequisites

- **Node.js 24** (any of `^22.12 || ^24 || >=26`) for the game and all the tooling.
- **Python 3** for `build.py` (standard library only).
- **Bun 1.4.5+** for the local room server (online play on this machine or the LAN). Not needed with `--cloud`.

```powershell
py build.py setup     # npm install for the game and server/
py build.py info      # tools, versions, this machine's addresses
```

## Build orchestrator (`build.py`) — recommended

```powershell
py build.py           # a numbered menu
```

| Command | What it does |
| :--- | :--- |
| `py build.py dev` | Vite dev server (reloads on save) + the room server, this machine only |
| `py build.py dev --lan` | The same, open to the other devices (home network, Tailscale) |
| `py build.py serve --lan` | Builds `dist/`, serves it on port 8080 + the room server |
| `py build.py serve --lan --watch` | The same, rebuilt on save; the room server restarts on save |
| `py build.py serve --lan --cloud` | Builds and serves the game, rooms on the deployed server |
| `py build.py relay --lan` | The room server alone |
| `py build.py build` | `dist/` (`--single` for `dist-single/`, one self-contained HTML file) |
| `py build.py test` | Unit + server tests (`test online` for the online e2e) |

With `--lan`, the other devices open the printed address (the Tailscale name works too) and join a room with its code. The room link carries the address the page was opened at, so open it by this machine's name, not `localhost`.

`dev` and `serve` keep the rooms on this machine (port 8787). `--cloud`, and every other build, use the deployed server in [`data/config.json`](data/config.json) (`network.relay_url`). Ports 5173, 8080 and 8787 must be free: `build.py` says which one is busy.

## npm scripts

| Script | What it does |
| :--- | :--- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck, then `dist/` (what GitHub Pages serves) |
| `npm run build:single` | Typecheck, then `dist-single/index.html`: the whole game in one file, used by the e2e tests |
| `npm run typecheck` | The game, the headless core and the tests |
| `npm run test:unit` | Vitest |
| `npm run test:e2e` | Playwright, on `dist-single/` |
| `npm run test:e2e:online` | The online e2e, with a local Bun room server |
| `npm run smoke` | The `@boot` checks only |
| `npm run schema` | Writes the packs' JSON Schemas to `assets/openoca/schema/` |

## Layout

```
src/game/      the headless core: director, rules, AI, pack validation, network sessions (no DOM)
src/play/      the match on a page: controller, input, rooms, lobbies
src/ui/        the HUD and the screens (HTML/CSS over the table)
src/world/     the 3D table (three.js)
data/          game config and the interface's strings (ui_strings_en.json, _it)
assets/        the built-in pack (boards, rules, events, themes, music) and its schemas
server/        the room server (see server/README.md)
tests/         unit/ (Vitest) and integration/ (Playwright)
```

Gameplay values live in `data/config.json` and in the pack, never in the code. English is the base language; `_it` files and `*.it.json` pack files are the Italian translation.

## Tests

```powershell
npm run test:unit                 # unit tests
npm run test:e2e                  # e2e on the single-file build
npm run test:e2e:online           # online e2e (needs Bun)
cd server; npm test               # room server: core and Bun adapter
cd server; npm run test:cloudflare  # the same scenario against wrangler dev
```

Screenshots the e2e tests take go to `production/qa/evidence/`.

## Deploy

- **The game**: every push to `master` builds `dist/` and deploys it to GitHub Pages ([`build.yml`](.github/workflows/build.yml)). A `v*` tag uploads the single-file build as an artifact.
- **The room server**: `cd server; npm run deploy` publishes the Cloudflare Worker (`npx wrangler login` once). Deploy the server **before** the game when the protocol changes: an older server drops what it does not know. Self-hosting with Bun: [`server/README.md`](server/README.md).

Hosts and guests must run the same game version (`game_version` in `data/config.json`).
