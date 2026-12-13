# open-oca — Master Architecture

## Document Status

- Version: 3 (migrazione di ADR-0003 fatta: percorsi reali, `THREE.Timer` in `world/systems/`, QQ-08 risolta)
- Last Updated: 2026-12-05
- Engine: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 (r186), Vitest 5.0.5, Playwright 1.64.1
- GDDs Covered: `director.md` (1), `pack-format.md` (2), `attributes.md` (4), `event-triggers.md` (10); gli altri 29 sistemi di `systems-index.md` solo come confini e interfacce previste
- ADRs Referenced: ADR-0001 (Accepted), ADR-0002 (Accepted), ADR-0003 (Accepted)
- Cross-review GDD di riferimento: `design/gdd/gdd-cross-review-2026-12-05.md`, sesta passata, CONCERNS senza bloccanti
- TD-ARCHITECTURE: 2026-12-05 — skipped — lean mode
- LP-FEASIBILITY: 2026-12-05 — skipped — lean mode

## Engine Knowledge Gap Summary

Il modello conosce circa Vite 6.3, TypeScript 5.8, Vitest 3.1, three.js r176.
Ogni scelta in questi domini va verificata su `docs/engine-reference/web/`.

| Dominio | Rischio | Cosa cambia per questa architettura |
|---|---|---|
| Build (Vite 8) | ALTO | Rolldown e Oxc: `build.rolldownOptions` (non `rollupOptions`), niente `manualChunks`; la build in un file (`vite-plugin-singlefile` 2.3.3) include solo gli asset importati |
| Linguaggio (TypeScript 7) | ALTO | Compilatore nativo senza API JavaScript; default `strict`, `types: []`; `moduleResolution: bundler`; `baseUrl` è un errore. Strumenti che usano l'API (typescript-eslint) richiedono TS 6 accanto |
| Test (Vitest 5) | ALTO | Progetto singolo nel blocco `test` di `vite.config.ts` (ADR-0003; `projects` solo se servirà un ambiente DOM); `clearMocks` attivo; `vi.mock` solo al livello più esterno; output in `.vitest/` |
| Rendering (three.js r177–r186) | MEDIO | `THREE.Timer` al posto di `Clock`; `PCFShadowMap` al posto di `PCFSoftShadowMap`; `Object3D.dispose()`; `TextureSource` |
| Zod 4.6.7 (ADR-0002) | MEDIO | Successivo al limite di conoscenza; verificato sui sorgenti nell'ADR; non ancora in `package.json` |
| Playwright, API del browser (Web Audio, Pointer Events, WebRTC) | BASSO | Nessun cambio rilevante |

## System Layer Map

### Livelli

```
┌──────────────────────────────────────────────────────────────────────┐
│ PRESENTAZIONE (browser: three.js, DOM, Web Audio) — legge, non decide │
│  17 Rendering 3D · 18 Telecamera · 19 Luci · 20 Timeline · 21 HUD     │
│  22 Schermate · 23 Audio · 30 Ritmo · 31 Lobby · 32 Temi              │
│  16 Spettatore · 24 Accessibilità                                     │
├──────────────────────────────────────────────────────────────────────┤
│ FEATURE (TS puro, headless)                                           │
│  9 Imprevisti · 10 Regole di innesco · 11 Vittoria · 12 IA            │
│  14 Map rotation · 15 Endless · 29 Lancio del master · 33 Ghost       │
│  6 Regia di rete (host interim / headless) · 28 Ruoli                 │
├──────────────────────────────────────────────────────────────────────┤
│ CORE (TS puro, headless) — il motore delle regole                     │
│  1 Regista (coda, log, azioni) · 4 Attributi · 7 Tabellone            │
│  8 Dado e movimento · 13 Giocatori e posti                            │
├──────────────────────────────────────────────────────────────────────┤
│ FOUNDATION                                                            │
│  headless: 2 Formato + validatore · 3 Caricamento e override          │
│            5 Localizzazione (tabelle) · RNG + record di partita       │
│  browser:  25 Impostazioni (storage) · 26 Asset loader                │
│            trasporto di rete (WebRTC, per il 6)                       │
├──────────────────────────────────────────────────────────────────────┤
│ PIATTAFORMA: browser, WebGL / three.js r186, Web Audio, WebRTC, Vite 8 │
└──────────────────────────────────────────────────────────────────────┘
```

27 Prestazioni è un vincolo (budget per 17, 19, 23), non un modulo.

- **Il confine che conta è tra Presentazione e tutto il resto.** Foundation
  headless, Core e Feature non importano `three`, il DOM o `window`: la stessa
  logica gira nel browser, nei test, sul server headless e nei ghost.
- **7 e 8 stanno nel Core:** il regista non risolve un turno senza tabellone e
  movimento. **9 e 10 nel Feature:** riempiono con dati del pack i 7 punti di
  aggancio del regista.
- **Il 6 è diviso:** trasporto WebRTC nel Foundation (API di piattaforma),
  regia di rete (host a interim, risincronizzazione dal log) nel Feature.

### Struttura delle cartelle (decisione 2026-12-05)

La radice di `src/` segue i progetti three.js classici (*Discover three.js*:
`World/` con `components/` e `systems/`; *Three.js Journey*: `Utils/`). La
logica headless, che quei progetti non hanno, sta tutta in `game/`, divisa per
sistema.

```
src/
  main.ts                 avvio (ordine in Data Flow)
  world/                  3D, convenzione Discover three.js
    world.ts              punto d'ingresso della scena
    components/           tabellone, caselle, pedine, oggetti di scena
    systems/              renderer, loop (THREE.Timer → pacing.tick(dt)), resizer, camera, luci, audio
  ui/                     DOM: hud/, timeline/, screens/, lobby/, themes/
  play/                   controller di partita, orologio e timeout, pacing/; poi rete
  utils/                  sizes, resources (asset loader), settings (storage)
  game/                   logica headless, una cartella per sistema
    pack/ i18n/ rng/ director/ attributes/ board/ movement/ players/
    events/ triggers/ victory/ ai/
tests/
  unit/game/<sistema>/    stessa divisione per sistema di game/
  unit/world/ unit/play/ unit/ui/
  unit/architecture/      test del confine headless
  integration/            Playwright
```

| Cartella | Livello | Headless | Sistemi |
|---|---|---|---|
| `game/pack/` | Foundation | sì | 2, 3 |
| `game/i18n/` | Foundation | sì | 5 |
| `game/rng/` | Foundation | sì | D1 del GDD 1 |
| `game/director/` | Core | sì | 1 (con il record di partita) |
| `game/attributes/` | Core | sì | 4 |
| `game/board/`, `game/movement/`, `game/players/` | Core | sì | 7, 8, 13 |
| `game/events/`, `game/triggers/`, `game/victory/`, `game/ai/` | Feature | sì | 9, 10, 11, 12 |
| `play/` | Feature (browser) | no | controller, orologio, 30 Ritmo (`play/pacing/`), poi 6 e 28 |
| `utils/` | Foundation (browser) | no | 25, 26 |
| `ui/` | Presentazione | no | 20, 21, 22, 31, 32 |
| `world/` | Presentazione | no | 17, 18, 19, 23 |

`game/board/` (regole del tabellone) e `world/components/` (il suo modello 3D)
sono due cose diverse.

**Come si fa rispettare il confine headless** (ADR-0003; ⚠️ TypeScript 7 e
Vitest 5, rischio alto):

1. `tsconfig.headless.json` con `include: ["src/game"]`, `lib: ["ES2023"]` e
   `types: []`: DOM, `setTimeout`, `performance`, `console` e `TextEncoder` non
   esistono per i tipi. `Date` e `Math.random` invece compilano (verificato con
   `tsc` 7.0.2).
2. `tests/unit/architecture/`: un test Vitest legge i sorgenti, cerca le API
   vietate e fa rispettare le regole di import (solo `game/` dentro `game/`,
   `index.ts` come unica porta, nessun ciclo, `three` solo in `world/`).
3. Lo script `typecheck` esegue tre `tsc`: principale, headless e test
   (`tsconfig.tests.json`, che copre solo `tests/unit`: gli spec Playwright di
   `tests/integration` usano `node:path` e `window.game`, e li controlla
   Playwright stesso).

## Module Ownership

| Modulo | Possiede | Espone | Consuma | API del motore |
|---|---|---|---|---|
| `game/pack` | lettore JSON rigoroso, schemi, migrazioni, fusione base+derivato | `validatePack`, `loadPack`, tipo `Pack` congelato | file del pack (byte) | Zod 4.6.7 `zod/mini` (MEDIO, ADR-0002) |
| `game/i18n` | tabelle dei testi, segnaposto | traduzione da `code` + `params` | testi del gioco e del pack | — |
| `game/rng` | mulberry32 | `Rng` dal seed | seed del record | — |
| `game/director` | coda, pila dei sospesi, fasi, log sigillato, record | `Director`, `replay`, `verify` | pack, configurazione, sistemi Core e Feature | — |
| `game/attributes` | F1–F4, armatura delle soglie | funzioni pure | schema degli attributi | — |
| `game/board`, `movement`, `players` | caselle, cammino e rimbalzo, posti | funzioni pure | pack | — |
| `game/events`, `triggers`, `victory`, `ai` | estrazione, regole, fine partita, scelta dell'IA | funzioni pure; l'IA restituisce un'`Action` | stato del regista, `Rng` | — |
| `play/` | orologio, timeout, turno umano o IA, coda di presentazione | `MatchController`, `pacing` | `Director`, input, `dt` dal loop di `world/systems/` | — |
| `utils/` | dimensioni, caricamento asset, impostazioni | `sizes`, `resources`, `settings` | — | `ResizeObserver`, `localStorage` (BASSO) |
| `ui/` | solo la propria vista DOM | — | `pacing`, stato in sola lettura | DOM (BASSO) |
| `world/` | scena three.js, renderer, loop (`THREE.Timer`, chiama `pacing.tick(dt)`), camera, luci, audio | `World` | `pacing`, stato in sola lettura | `WebGLRenderer`, `setAnimationLoop`, `Timer`, `PCFShadowMap`, `Object3D.dispose()` (MEDIO, verificati su `threejs.md`) |

```
main ──► utils ──► game/pack ──► game/director ◄── play ◄── input / orologio / IA
                                    │  ▲
                                    ▼  │ (funzioni pure)
                game/attributes · board · movement · players
                game/events · triggers · victory · ai · rng · i18n
play/pacing ──► ui · world        (le viste leggono, non scrivono)
```

## Data Flow

```
input (pointer/tastiera)   loop di world/systems (dt)          IA
        │                               │ timeout               │ action
        └──────────────► play/MatchController ◄─────────────────┘
                                │ act(action, author)     (chiamata sincrona)
                                ▼
                       game/director/Director ── usa ──► attributes, board, movement,
                                │                       events, triggers, victory, rng
                                │ { accepted, entries: LogEntry[] }
                                ▼
                         play/pacing  (voci in fila con i tempi del GDD 30)
                                │ voce mostrata (callback, per frame)
                                ▼
                        world · ui  (render in setAnimationLoop)
```

1. **Frame.** Il regista non conosce i frame: risolve subito e restituisce le
   voci. Ogni frame il loop di `world/systems/` (`THREE.Timer`
   collegato a `document` per le schede nascoste) chiama `pacing.tick(dt)`,
   con delta limitato a 0,1 s; `play/` non importa `three`.
2. **Eventi.** Il log è l'unico bus: niente emitter globali. Le viste reagiscono
   alle voci del log mostrate dal ritmo, mai a chiamate dirette del regista.
3. **Salvataggio.** La partita è il record (`gameVersion`, pack `id` /
   `version` / `hash`, configurazione, seed, azioni accettate) in JSON, di
   `game/director` (ADR-0001): riprendere, rigiocare, rete e ghost rigiocano il
   record. Le impostazioni sono di `utils/settings`.
4. **Avvio.** settings → i18n → pack (caricamento e validazione; con errori ci
   si ferma) → lobby → `createDirector` → `MatchController` → `world` e `ui` →
   `start()`. Un solo thread, nessun worker.

## API Boundaries

I nomi sono quelli degli ADR, che li definiscono nel dettaglio.

```ts
// game/pack — ADR-0002
function validatePack(files: ReadonlyMap<string, Uint8Array>,
  opts: { gameVersion: string; language: string }): ValidationResult;
// loadPack (GDD 3, ADR da scrivere) apre cartella / zip / URL e chiama validatePack.

// game/director — ADR-0001
interface Director {
  start(): readonly LogEntry[];
  act(action: Action, author: string):
    { accepted: true; entries: readonly LogEntry[] } | { accepted: false; reason: string };
  readonly state: DirectorView;           // sola lettura
  readonly expecting: Expectation | null; // chi deve agire e con quale azione
}
function replay(pack: Pack, record: MatchRecord): { log: LogEntry[]; director: Director };
function verify(pack: Pack, record: MatchRecord, log: readonly LogEntry[]):
  { ok: true } | { ok: false; firstBadSeq: number };

// play/pacing — ADR-0008 (da scrivere)
interface Pacing { push(entries: readonly LogEntry[]): void; tick(dtSeconds: number): void; }
```

**Invarianti**

- Un `act` rifiutato non cambia lo stato e non scrive nel log.
- Le voci del log non cambiano mai; il pack validato è congelato.
- Il regista non legge orologio, DOM o rete; il `timeout` arriva da `play/`.
- Le viste non modificano mai lo stato.
- L'IA passa da `act` come un umano.

## ADR Audit

| ADR | Engine Compat | Version | GDD Linkage | Conflicts | Valid |
|---|---|---|---|---|---|
| ADR-0001 Regista headless, record e log sigillato | ✅ | ✅ | ✅ | Percorsi aggiornati; corretta l'affermazione su `Date` (ADR-0003) | ✅ |
| ADR-0002 Validatore dei pack | ✅ (MEDIO, Zod verificato) | ✅ | ✅ | Percorsi aggiornati; Zod non ancora in `package.json` | ✅ |
| ADR-0003 Struttura del codice, confine headless, toolchain | ✅ (ALTO, verificato con `tsc` 7.0.2) | ✅ | ✅ | Nessuno | ✅ |

### Copertura dei requisiti

27 requisiti, tutti provvisori (registro TR vuoto; `/architecture-review`
assegna gli ID permanenti).

| Req ID | Requisito | Copertura | Stato |
|---|---|---|---|
| TR-director-001 | Macchina TS pura: niente orologio, DOM, rete | ADR-0001 | ✅ |
| TR-director-002 | Determinismo, mulberry32 con vettori di prova | ADR-0001 | ✅ |
| TR-director-003 | Log solo in aggiunta, ricostruzione rigiocando | ADR-0001 | ✅ |
| TR-director-004 | Coda, 4 momenti, sospesi, proiezione D3 | GDD 1 (algoritmo specificato) | ✅ GDD |
| TR-director-005 | Azioni con autore, rifiuto senza traccia, `timeout` da fuori | ADR-0001 | ✅ |
| TR-director-006 | `max_chain`, annidamenti, confini di fine lista, evento `all` | GDD 1 regola 8 | ✅ GDD |
| TR-director-007 | 7 punti di innesco, controllo della fine | GDD 1 regole 13–14 | ✅ GDD |
| TR-director-008 | Fasi e stato `suspended` | ADR-0001 (`expecting`) | ✅ |
| TR-pack-format-001 | Cartella o zip, allowlist, firme, SVG | ADR-0002 (zip: ADR-0005) | ✅ |
| TR-pack-format-002 | Lettore JSON rigoroso | ADR-0002 | ✅ |
| TR-pack-format-003 | Semver e migrazioni | ADR-0002 | ✅ |
| TR-pack-format-004 | Pack completi e derivati, fusione | — | ❌ ADR-0005 |
| TR-pack-format-005 | Vocabolario chiuso di 9 effetti | ADR-0002 | ✅ |
| TR-pack-format-006 | Lista completa dei problemi, messaggio da `code` | ADR-0002 | ✅ |
| TR-pack-format-007 | Controlli colore D1–D6 | ADR-0002 | ✅ |
| TR-pack-format-008 | Sola lettura, `id` e `version` registrati | ADR-0001, ADR-0002 | ✅ |
| TR-attributes-001 | Attributi interi dichiarati | ADR-0002 | ✅ |
| TR-attributes-002 | F1–F3, voce di cambio nel log | ADR-0001 | ✅ |
| TR-attributes-003 | Soglie F4 ai confini di fine lista | GDD 4, GDD 1 regola 8 | ✅ GDD |
| TR-attributes-004 | `position` del motore | GDD 4 regola 7 | ✅ GDD |
| TR-attributes-005 | Pillole HUD, forma lunga e corta, "+N" | — | ❌ `/ux-design` (non un ADR) |
| TR-event-triggers-001 | Ordine delle regole, caso consumato in ordine | ADR-0001 | ✅ |
| TR-event-triggers-002 | Soggetto, `for_each` | GDD 10 | ✅ GDD |
| TR-event-triggers-003 | Ricarica per soggetto | GDD 10 | ✅ GDD |
| TR-event-triggers-004 | `launch` e anticipo T4 | GDD 10, GDD 1 D3 | ✅ GDD |
| TR-event-triggers-005 | `triggerFired`, timeline col gruppo | GDD 10 (presentazione: ADR-0008) | ✅ GDD |
| TR-event-triggers-006 | Schema validato dal GDD 2 | ADR-0002 | ✅ |

15 coperti da ADR, 10 da regole già specificate nei GDD, 2 lacune.

## Required ADRs

**Prima di iniziare il codice (Foundation e Core):**

1. ✅ **ADR-0003 — Struttura del codice, confine headless e toolchain**
   (scritto, Accepted). Cartelle di questo documento, `tsconfig.headless.json`,
   test d'architettura, Vitest 5 a progetto singolo, build in un file con
   Vite 8 e TypeScript 7 (⚠️ ALTO). I percorsi di ADR-0001 e ADR-0002 sono
   stati aggiornati.
2. **ADR-0004 — Libreria del pack, Mode e Ruleset, Setup e codice setup**
   (scritto e Accepted il 2026-12-12). GDD 14: libreria di risorse, Mode e
   Ruleset, eventi del tema, Setup con la forma di `Pack`, `MatchRecord`
   formato 2. Copre TR-modes-rulesets-001…006.
2b. **ADR-0008 — Log come bus e ritmo di presentazione** — scritto 2026-12-13 ([adr-0008-log-bus-presentation-pacing.md](adr-0008-log-bus-presentation-pacing.md)) (prima prenotato come
   ADR-0004, rinumerato il 2026-12-12). Regista → ritmo → viste; chi tiene
   l'orologio e manda `timeout`; ritardo delle azioni dell'IA. Sblocca i GDD
   20, 21, 30.

**Prima del sistema che riguardano:**

3. **ADR-0005 — Caricamento dei pack e override (GDD 3)** — scritto 2026-12-13 ([adr-0005-pack-loading.md](adr-0005-pack-loading.md)): libreria zip, pack da
   URL, fusione base e derivato. Copre TR-pack-format-004.
4. **ADR-0006 — Rendering mobile con three.js r186** — scritto 2026-12-13 ([adr-0006-mobile-rendering.md](adr-0006-mobile-rendering.md)): `WebGLRenderer`, budget
   dei 60 fps, ombre, formato e compressione dei GLB (⚠️ MEDIO).
5. **ADR-0007 — Formato delle tabelle di localizzazione (GDD 5)** — scritto 2026-12-13 ([adr-0007-localization-format.md](adr-0007-localization-format.md)).
6. **ADR-0009 — Rete P2P lockstep (GDD 6)** — accettato 2026-12-13 ([adr-0009-network-p2p-lockstep.md](adr-0009-network-p2p-lockstep.md)).
7. **ADR-0010 — L'ora del giorno come comando nel log (GDD 19)** — accettato 2026-12-13 ([adr-0010-time-of-day-clock.md](adr-0010-time-of-day-clock.md)).
8. **ADR-0011 — Playlist fuori dal regista, seconda mappa come Mode (GDD 14 regola 30)** — accettato 2026-12-13 ([adr-0011-playlists.md](adr-0011-playlists.md)).
9. **ADR-0012 — Ingresso in corsa come comando `join` (GDD 1 regola 18)** — accettato 2026-12-13 ([adr-0012-late-join.md](adr-0012-late-join.md)).
10. **ADR-0013 — Il server della stanza: relay, poi diretto, limiti e monitoraggio (GDD 6)** — accettato 2026-12-13 ([adr-0013-relay-server.md](adr-0013-relay-server.md)); sostituisce la decisione 4 di ADR-0009. Codice in `server/` (pacchetto Node a sé, adattatori Cloudflare e Node).

**Rimandabili:** rete P2P WebRTC e host a interim (v1), salvataggio delle
impostazioni, audio, accessibilità.

## Architecture Principles

1. **La logica è headless.** Tutto `src/game/` è TypeScript puro, sincrono,
   senza DOM né three.js: gira nel browser, nei test, sul server e nei ghost.
2. **Il record è la fonte di verità.** Stesso pack, configurazione, seed e
   azioni → stesso log; il log è l'unico bus tra logica e presentazione.
3. **Le regole vivono nei dati.** Una regola nel codice invece che nel pack va
   spostata nel pack (Pilastro 3); il motore offre capacità generiche
   (Pilastro 5); i pack non eseguono codice.
4. **Le viste leggono, non scrivono.** `world/` e `ui/` mostrano le voci del log
   con i tempi del ritmo; ogni cambio passa da `act`.
5. **60 fps su mobile.** Un effetto che li costa si semplifica o si spegne su
   mobile (Pilastro 4); la build in un file funziona da link.

## Open Questions

| ID | Domanda | Priorità | Si risolve in |
|---|---|---|---|
| QQ-01 | ~~Libreria zip per i pack da link~~ Risolta: fflate 0.8.2 | — | ADR-0005 |
| QQ-02 | Zod 4.6.7 va aggiunto a `package.json` e alle versioni fissate di `VERSION.md` | Alta | ADR-0002 (accettazione) |
| QQ-03 | ~~Serve un linter?~~ Risolta: nessun ESLint per ora (non gira su TS 7); i controlli sono `tsc` e il test d'architettura | — | ADR-0003 |
| QQ-07 | `vite.config.ts` e `playwright.config.ts` non sono controllati da nessun `tsconfig` (servirebbe `@types/node`) | Bassa | ADR-0003 |
| QQ-08 | ~~Lettura dei sorgenti con `import.meta.glob` `?raw`?~~ Risolta: funziona con Vite 8 e Vitest 5 (`tests/unit/architecture/source.ts`, 2026-12-05) | — | ADR-0003 |
| QQ-09 | I livelli interni di `game/` (Foundation, Core, Feature) restano una convenzione: imporli, con regista e sistemi Feature iniettati? | Media | quando c'è il codice del regista (ADR-0003) |
| QQ-04 | Tempi del ritmo e ritardo dell'IA: dati del pack o impostazioni? | Media | ADR-0008, GDD 30 |
| QQ-05 | Soggetto degli imprevisti rinviati in un evento `all` (W6-2 / H9 della cross-review) | Media | GDD 1 / GDD 9 |
| QQ-06 | Budget di draw call e triangoli per i 60 fps su mobile | Media | ADR-0006, GDD 27 |
