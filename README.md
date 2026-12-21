<p align="center">
  <img src="media/banner.svg" alt="Open Oca — the game of the goose, with surprises" width="100%" />
</p>

<p align="center">
  <a href="https://vfansss.github.io/open-oca/"><img src="https://img.shields.io/badge/%E2%96%B6%20play-in%20your%20browser-E8838F?style=for-the-badge" alt="Play in your browser" /></a>
</p>

<p align="center">
  <a href="https://github.com/VFansss/open-oca/actions/workflows/build.yml"><img src="https://github.com/VFansss/open-oca/actions/workflows/build.yml/badge.svg?branch=master" alt="Build and deploy" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/VFansss/open-oca?color=blue" alt="License: AGPL-3.0" /></a>
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white" alt="TypeScript 7" />
  <img src="https://img.shields.io/badge/three.js-r186-049EF4?logo=threedotjs&logoColor=white" alt="three.js r186" />
  <img src="https://img.shields.io/badge/i18n-EN%20%7C%20IT-5CB874" alt="Languages: EN | IT" />
</p>

| Main menu | A surprise on the table |
| :-: | :-: |
| <a href="media/screenshots/screenshot-1.png"><img src="media/screenshots/screenshot-1.png" width="400" alt="The main menu over the pastel board" /></a> | <a href="media/screenshots/screenshot-2.png"><img src="media/screenshots/screenshot-2.png" width="400" alt="A match: the fortune teller's card, the players on the left, the turns at the bottom" /></a> |
| Neon cyberpunk, by night | The lobby |
| <a href="media/screenshots/screenshot-3.png"><img src="media/screenshots/screenshot-3.png" width="400" alt="The neon cyberpunk theme at night, with the barman's bet" /></a> | <a href="media/screenshots/screenshot-4.png"><img src="media/screenshots/screenshot-4.png" width="400" alt="The lobby: players, AI levels, theme and time of day" /></a> |

**Open Oca** is the game of the goose, the classic race on a spiral of tiles, played on a 3D table in your browser. A *director* throws surprises on the table, every theme changes the landscape, the words and the music, and friends can join from anywhere with a room code. It is open source under the **GNU Affero General Public License v3.0**.

| | |
| :--- | :--- |
| **Version** | `1.2.0` |
| **Play** | <https://vfansss.github.io/open-oca/> |
| **License** | `AGPL-3.0` |
| **Languages** | English, Italiano |

---

## How to Play

Open <https://vfansss.github.io/open-oca/>. It runs on a desktop, a phone or a handheld; nothing to install.

- **Local match**: two to six players on one screen, each a human or an AI (easy, normal, hard). Pick a Mode and a Ruleset, or a playlist of matches, then a theme.
- **Play online**: create a room and send its code or link, or browse the public rooms. Friends who arrive late take a free seat; whoever drops out can come back to their seat, and meanwhile the host can let the AI play it.
- **Controls**: `Space` or `Enter` rolls and goes on, `1` and `2` choose, `T` turbo, `Esc` pause; drag to turn the view. Mouse and touch work everywhere.

## What's in it

- **Modes and Rulesets**: Classic, Sprint and *The wise goose*, a quiz on a round board where six feathers win, with 240 questions; the Original rules, *With the director* and *Night run*; playlists such as *Grand tour* and *Quick mix*.
- **Nine themes**: Pastel diorama, Neon cyberpunk, Dark fantasy, Rice paper, Christmas in the snow, Deep space, Marina, Downtown and Mountain city, each with its landscape, interface, words and soundtrack, by day and by night.
- **Accessibility**: text size, reading time, reduced motion, colour-blind colours, high contrast, light and dark interface.
- **Pawns**: each seat picks its colour and figure in the lobby; a pack can bring its own 3D figures, with a part in the player's colour.
- **Packs**: the board, rules, events, questions, themes and figures are data, checked against a schema. Load your own pack from a zip file (its button, or drop it on the screen); `npm run pack` builds one from a folder. Loading a pack from a link is coming.

---

## Building from Source

```powershell
py build.py
```

A menu builds the game, serves it on your network and runs the room server. Prerequisites, every command, the tests and the deploy are in [`BUILDING.md`](BUILDING.md).

## Documentation

- [`BUILDING.md`](BUILDING.md) — Prerequisites, `build.py`, npm scripts, tests, deploy
- [`server/README.md`](server/README.md) — The room server for online play: Cloudflare Worker or Bun, HTTP API, monitor
- [`CREDITS.md`](CREDITS.md) — Music, software and their licenses
- [`design/gdd/`](design/gdd/) — Game design documents, one per system (in Italian)
- [`docs/architecture/`](docs/architecture/) — Architecture and decision records (ADRs)

## Acknowledgements

- **[three.js](https://threejs.org)** (MIT) for the 3D table, **[Vite](https://vite.dev)** (MIT) for the build, **[Zod](https://zod.dev)** (MIT) for the pack schemas, **[fflate](https://github.com/101arrowz/fflate)** (MIT) for zipped packs.
- The soundtrack is by **cynicmusic**, **Thomas Bruno**, **Tozan**, **Dizzy Crow**, **YD**, **Jonathan Shaw** ([www.jshaw.co.uk](https://www.jshaw.co.uk)), **MintoDog** and **tcarisland**, from [OpenGameArt](https://opengameart.org); see [`CREDITS.md`](CREDITS.md).
- The project started from the **[Claude Code Game Studios](Donchitos-Claude-Code-Game-Studios-README.md)** template ([license](Donchitos-Claude-Code-Game-Studios-LICENSE)).

### AI-assisted development

Open Oca has been developed with **Claude Code**: **Claude Opus 5.5** for most of the work, **Claude Sonnet 5.5** for some of it.
