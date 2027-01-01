![Open Oca — 3D browser Game of the Goose with a Director, multiple themes, online rooms, and custom packs](media/banner.svg)

[![Play in your browser](https://img.shields.io/badge/%E2%96%B6%20play-in%20your%20browser-D46373?style=for-the-badge)](https://vfansss.github.io/open-oca/)
[![Build from source](https://img.shields.io/badge/build-from%20source-2F2740?style=for-the-badge)](BUILDING.md)
[![Online room server](https://img.shields.io/badge/online-room%20server-4B845D?style=for-the-badge)](server/README.md)
[![Support on PayPal](https://img.shields.io/badge/support-PayPal-0070BA?style=for-the-badge)](https://paypal.me/VFansss)

[![Build and deploy](https://github.com/VFansss/open-oca/actions/workflows/build.yml/badge.svg?branch=master)](https://github.com/VFansss/open-oca/actions/workflows/build.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-D46373)](LICENSE)
![TypeScript 7](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![three.js r186](https://img.shields.io/badge/three.js-r186-049EF4?logo=threedotjs&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Multiple themes with day and night](https://img.shields.io/badge/themes-multiple%20%7C%20day%20%26%20night-DFAD52)
![Languages: EN | IT](https://img.shields.io/badge/i18n-EN%20%7C%20IT-5CB874)

| Main menu | A surprise on the table |
| :---: | :---: |
| ![The main menu over the pastel 3D board](media/screenshots/screenshot-1.png) | ![A match: the fortune teller's card, the players on the left, the turn timeline at the bottom](media/screenshots/screenshot-2.png) |
| Neon cyberpunk, by night | The lobby |
| ![The neon cyberpunk theme at night, with the barman's bet](media/screenshots/screenshot-3.png) | ![The lobby: players, AI levels, theme and time of day](media/screenshots/screenshot-4.png) |
| Against the fox, in Sol y Socarrat | Quiz by the marina |
| ![The fox's den mode on the Sol y Socarrat patio, choosing a card from the hand](media/screenshots/screenshot-5.png) | ![The wise goose quiz mode on the Marina board, with a Nature question open](media/screenshots/screenshot-6.png) |

*Screenshots of **Open Oca** running directly in the browser.*

**Open Oca** is an independent, open-source 3D **Game of the Goose** built for the browser — the classic race along a spiral of tiles, brought to life on an interactive `three.js` tabletop. A **Director** throws events and choices onto the table, multiple themes transform the diorama, wording, and soundtrack by day and by night, and friends can join from anywhere with a room code.

| Field | Value |
| :--- | :--- |
| **Version** | `1.3.0` |
| **Play Online** | [vfansss.github.io/open-oca](https://vfansss.github.io/open-oca/) |
| **License** | [AGPL-3.0](LICENSE) |
| **Repository** | [github.com/VFansss/open-oca](https://github.com/VFansss/open-oca) |
| **Platforms** | Web (Desktop, Mobile, Tablet, Handheld — no installation required) |
| **Languages** | English, Italiano |
| **Tech Stack** | TypeScript 7, three.js r186, Vite 8, Zod 4, Cloudflare Workers / Bun relay |

---

## Table of Contents

- [How to Play](#how-to-play)
  - [Play in Your Browser](#play-in-your-browser)
  - [Local Match & Online Rooms](#local-match--online-rooms)
  - [Controls](#controls)
- [Modes, Rulesets & Playlists](#modes-rulesets--playlists)
- [Multiple Themes & Day/Night Cycle](#multiple-themes--daynight-cycle)
- [Custom Packs & 3D Pawns](#custom-packs--3d-pawns)
- [Accessibility](#accessibility)
- [Building from Source](#building-from-source)
- [Support the Project](#support-the-project)
- [Credits, Third-Party Libraries & Licensing](#credits-third-party-libraries--licensing)
- [Documentation](#documentation)

---

## How to Play

### Play in Your Browser

Open **[vfansss.github.io/open-oca](https://vfansss.github.io/open-oca/)** in any modern browser — desktop, phone, tablet, or handheld. Everything runs client-side with WebGL; nothing to install and no account required.

### Local Match & Online Rooms

- **Local match:** 2 to 6 players on one screen, mixing humans and AI (`Easy`, `Normal`, `Hard`). Pick a Mode and Ruleset — or a multi-match Playlist — then choose a theme and time of day.
- **Online rooms:** create a room and share its code or direct link, or browse the public lobby list. Latecomers can claim an open seat, disconnected players can reconnect to their seat, and the host can hand an absent seat to the AI in the meantime.
- **Self-hostable relay:** online rooms use a lightweight WebSocket + WebRTC signaling server that runs on Cloudflare Workers or locally with Bun (see [`server/README.md`](server/README.md)).

### Controls

Mouse, touch, and keyboard work everywhere:

| Action | Keyboard | Mouse / Touch |
| :--- | :--- | :--- |
| Roll die / Continue | `Space` or `Enter` | Tap / Click **Roll** or **Next** |
| Pick a card choice | `1`, `2` | Tap / Click choice |
| Toggle turbo speed | `T` | Tap **Turbo** |
| Pause / Menu | `Esc` | Tap **Pause** |
| Orbit & zoom the 3D table | — | Drag to rotate, wheel or pinch to zoom |

---

## Modes, Rulesets & Playlists

| Category | Included |
| :--- | :--- |
| **Modes** | **Classic** (the full spiral board), **Sprint** (shorter, faster race), and ***The wise goose*** (a round quiz board with 240 questions where six feathers win) |
| **Rulesets** | **Original rules**, ***With the director*** (surprises, wagers, and event cards thrown onto the table), and ***Night run*** |
| **Playlists** | ***Grand tour*** (every mode once), ***Coop bonanza*** (teams only), ***Short matches*** and ***Friends no more*** (everyone for themselves), each match on a random theme |

---

## Multiple Themes & Day/Night Cycle

Multiple built-in themes reshape the 3D landscape, tile palette, interface styling, event phrasing, and looping soundtrack — with both **day** and **night** lighting (following the interface, fixed, or cycling smoothly over a match). Built-in themes include:

| Theme | Soundtrack |
| :--- | :--- |
| **Pastel diorama** | *Town Theme RPG* — cynicmusic |
| **Neon cyberpunk** | *The Rush* — Thomas Bruno |
| **Dark fantasy** | *Dark Forest Theme* — cynicmusic |
| **Rice paper** | *Orient Peace Valley* — Tozan |
| **Christmas in the snow** | *Deck the Halls* — Dizzy Crow |
| **Deep space** | *Weltherrscher Theme 1* — YD |
| **Marina** | *Market on the Sea* — Jonathan Shaw |
| **Downtown** | *Urban Theme* — MintoDog |
| **Mountain city** | *Mountain Peak* — tcarisland |
| **Sol y Socarrat** | *OMW to beat the big bad* — glitchart (Fupi, outer123, Santiago Sánchez) |

Custom packs can add further themes with their own scenery, lighting, and music.

---

## Custom Packs & 3D Pawns

- **Data-driven packs:** boards, rulesets, events, quiz questions, themes, music, and 3D pawn figures all live in JSON/asset packs validated against Zod schemas (`assets/openoca/schema/`).
- **Load your own pack:** click **Load a pack** on the main menu or drop a `.zip` pack directly onto the window. Build a pack from a folder with `npm run pack`.
- **Customizable pawns:** each seat picks its color and figure in the lobby; custom packs can ship their own 3D models with a tintable player-color region.

---

## Accessibility

Built to stay comfortable across screens and players:

- Configurable **text size** and **reading time**
- **Reduced motion** mode
- **Colour-blind** palette and **high contrast** mode
- **Light** and **dark** interface themes

---

## Building from Source

All development, build, LAN hosting, and test flows are managed via [`build.py`](build.py) (stdlib-only Python 3) alongside Node.js 24+ (and Bun 1.4.5+ for the local room server).

```powershell
# Interactive numbered menu for setup, dev, LAN serve, build, and tests
py build.py

# 1. Install dependencies (game + room server)
py build.py setup

# 2. Start Vite dev server + local room server (add --lan for phones/devices)
py build.py dev

# 3. Build production dist/ (or --single for one self-contained HTML file)
py build.py build

# 4. Run unit and server tests
py build.py test
```

See [`BUILDING.md`](BUILDING.md) for all prerequisites, `npm` scripts, Playwright E2E suites, and GitHub Pages deployment details.

---

## Support the Project

Open Oca is free and open source. If you enjoy it, you can support its developer on [PayPal](https://paypal.me/VFansss).

Donations are optional and support ongoing open-source development.

---

## Credits, Third-Party Libraries & Licensing

**Open Oca** is licensed under the **[GNU Affero General Public License v3.0](LICENSE)** (`AGPL-3.0`).

- **[three.js](https://threejs.org)** (MIT) — 3D WebGL tabletop rendering.
- **[Vite](https://vite.dev)** (MIT) — Dev server and production bundling (`vite-plugin-singlefile` for single-file builds).
- **[Zod](https://zod.dev)** (MIT) — Runtime pack schema validation and JSON Schema export.
- **[fflate](https://github.com/101arrowz/fflate)** (MIT) — Fast in-browser ZIP pack loading.
- **Soundtrack** — Music by **cynicmusic**, **Thomas Bruno**, **Tozan**, **Dizzy Crow**, **YD**, **Jonathan Shaw** ([www.jshaw.co.uk](https://www.jshaw.co.uk)), **MintoDog**, **tcarisland**, and **glitchart** (Fupi, outer123, Santiago Sánchez) via [OpenGameArt](https://opengameart.org). Full per-track licenses and attributions are listed in [`CREDITS.md`](CREDITS.md) and [`assets/provenance.yaml`](assets/provenance.yaml).
- **Sound effects** — Dice, tokens, cards, buttons and quiz sounds by **[Kenney](https://kenney.nl)** (*Casino Audio* and *Interface Sounds*, CC0 1.0). No credit is required; we thank Kenney all the same, for these and for everything else given away for free.
- **Template origin** — Started from the **[Claude Code Game Studios](Donchitos-Claude-Code-Game-Studios-README.md)** template ([license](Donchitos-Claude-Code-Game-Studios-LICENSE)).

### AI-assisted development

Open Oca has been developed with **Claude Code**: **Claude Opus 5.5** for most of the work, **Claude Sonnet 5.5** for some of it.

---

## Documentation

- [`BUILDING.md`](BUILDING.md) — Prerequisites, `build.py`, npm scripts, tests, and deployment
- [`server/README.md`](server/README.md) — Online room server (Cloudflare Workers & Bun), HTTP API, and monitor
- [`CREDITS.md`](CREDITS.md) — Music, sound effects, software attributions, and licenses
- [`design/gdd/`](design/gdd/) — Game design documents, one per system (in Italian)
- [`docs/architecture/`](docs/architecture/) — Architecture notes and decision records (ADRs)
- [`media/README.md`](media/README.md) — Master logo (`media/logo.svg`), banner, screenshots, and regenerating `social-preview.png`
