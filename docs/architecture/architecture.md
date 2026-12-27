# open-oca — Master Architecture

## Document Status

- Version: 4 (fine del Vertical Slice: ADR-0004–0014, quiz, coop e attori, figure dei pack, struttura reale delle cartelle)
- Last Updated: 2026-12-25
- Engine: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 (r186), Vitest 5.0.5, Playwright 1.64.1
- GDDs Covered: `director.md` (1), `pack-format.md` (2), `pack-loading.md` (3), `attributes.md` (4), `localization.md` (5), `network.md` (6), `event-triggers.md` (10), `modes-rulesets.md` (14), `lighting-time-of-day.md` (19), `performance.md` (27), `presentation-pacing.md` (30), `quiz-mode.md` (34), `coop-mode.md` (35); gli altri sistemi di `systems-index.md` solo come confini
- ADRs Referenced: ADR-0001–ADR-0015, tutti Accepted (ADR-0009 con la decisione 4 sostituita da ADR-0013)
- Ultima revisione: `architecture-review-2026-12-25.md`, CONCERNS senza bloccanti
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
| Zod 4.6.7 (ADR-0002) | MEDIO | Successivo al limite di conoscenza; verificato sui sorgenti nell'ADR; in `package.json` |
| `GLTFLoader` di `three/addons` (figure dei pack) | MEDIO | Usato da `world/components/pack-figures.ts`; non ancora in `docs/engine-reference/web/threejs.md` |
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
│  14 Map rotation · 15 Endless · 33 Ghost                              │
│  6 Regia di rete (host interim / headless) · 28 Ruoli                 │
│  34 Quiz · 35 Coop (attori, piena, vittoria di squadra)               │
├──────────────────────────────────────────────────────────────────────┤
│ CORE (TS puro, headless) — il motore delle regole                     │
│  1 Regista (coda, log, azioni) · 4 Attributi · 7 Tabellone            │
│  8 Dado e movimento · 13 Giocatori e posti                            │
├──────────────────────────────────────────────────────────────────────┤
│ FOUNDATION                                                            │
│  headless: 2 Formato + validatore · 3 Caricamento e override          │
│            5 Localizzazione (tabelle) · RNG + record di partita       │
│  browser:  25 Impostazioni (storage) · 26 Asset loader                │
│            trasporto di rete (relay WebSocket, poi WebRTC, per il 6)  │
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
- **Il 6 è diviso:** trasporto (relay WebSocket di ADR-0013, poi WebRTC) nel
  Foundation browser (`play/relay.ts`), protocollo e lockstep headless in
  `game/net/` (ADR-0009), server della stanza nel pacchetto `server/`.
- **34 e 35 non sono moduli a sé:** quiz e coop sono capacità del regista
  (effetti `question`, `flood`, `drain`, vittorie `collect` e `team`, attori di
  ADR-0014) accese dai dati del pack. Una modalità nuova è un Mode e un
  Ruleset, non un ramo del motore.

### Struttura delle cartelle (decisione 2026-12-05, stato al 2026-12-25)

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
  play/                   controller di partita, orologio e timeout, setup, playlist,
                          relay (rete), impostazioni, musica, misure fps
  game/                   logica headless, una cartella per sistema
    pack/ i18n/ rng/ hash/ director/ attributes/ board/ ai/ net/
server/                   server della stanza (ADR-0013): core/, cloudflare/, bun/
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
| `game/rng/`, `game/hash/` | Foundation | sì | D1 del GDD 1, hash di catena del log |
| `game/director/` | Core e Feature | sì | 1 con il record, e nella stessa cartella 8, 9, 10, 11, 13, 34, 35 |
| `game/attributes/`, `game/board/` | Core | sì | 4, 7 |
| `game/ai/` | Feature | sì | 12 |
| `game/net/` | Feature | sì | 6: protocollo, ospite, ospitato (ADR-0009) |
| `play/` | Feature (browser) | no | controller, orologio, 30 Ritmo (dentro `match-controller.ts`), 6 trasporto, 25 impostazioni |
| `ui/` | Presentazione | no | 20, 21, 22, 31, 32 |
| `world/` | Presentazione | no | 17, 18, 19, 23 |

`game/board/` (regole del tabellone) e `world/components/` (il suo modello 3D)
sono due cose diverse.

**Scarto dal piano del 2026-12-05.** Le cartelle `movement/`, `players/`,
`events/`, `triggers/` e `victory/` non sono mai nate: quelle regole vivono in
`game/director/`, che non le espone. Dal 2026-12-27 la cartella è divisa in parti
(QQ-09): `index.ts` è la porta, `director.ts` il flusso della partita, il resto sta in
`plan`, `timeline`, `triggers`, `targets`, `questions`, `victory`, `draws`, `chain`,
`record`, `loops` e `types`. `utils/`
non esiste: `settings` sta in `play/`, il caricamento dei file nel pack. Il
confine headless e le regole di import di ADR-0003 sono rispettati (test
d'architettura verde); la dimensione del regista è debito tecnico, non una
violazione. Va spezzato quando un sistema nuovo (ghost, ruoli) ne ha bisogno.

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
| `game/director` | coda, pila dei sospesi, fasi, log sigillato, record; movimento, eventi, inneschi, vittoria, domande del quiz, attori e piena della coop | `Director`, `replay`, `verify` | pack, configurazione, `attributes`, `board`, `rng` | — |
| `game/attributes` | F1–F4, armatura delle soglie | funzioni pure | schema degli attributi | — |
| `game/board` | caselle, cammino, rimbalzo, giro del tabellone | funzioni pure | pack | — |
| `game/ai` | scelta dell'IA, precisione nel quiz | l'IA restituisce un'`Action` | stato del regista, `Rng` | — |
| `game/net` | messaggi, lockstep, benvenuto con record | ospite e ospitato | `Director`, trasporto iniettato | — |
| `game/pack` (figure) | lettura di `figures.json`, controllo dei `.glb` | `readFigures`, `FIGURE_LIMITS` | byte dei modelli | — |
| `play/` | orologio, timeout, turno umano o IA, ritmo di presentazione, relay, impostazioni | `MatchController` | `Director`, input, `dt` dal loop di `world/systems/` | `WebSocket`, `RTCPeerConnection`, `localStorage` (BASSO) |
| `server/` | stanze, relay, limiti, monitoraggio | `core/` con adattatori Cloudflare e Bun | — | Workers, Durable Objects, Bun (ADR-0013) |
| `ui/` | solo la propria vista DOM | — | `pacing`, stato in sola lettura | DOM (BASSO) |
| `world/` | scena three.js, renderer, loop (`THREE.Timer`, chiama `pacing.tick(dt)`), camera, luci, audio, figure dei pack | `World` | `pacing`, stato in sola lettura | `WebGLRenderer`, `setAnimationLoop`, `Timer`, `PCFShadowMap`, `Object3D.dispose()` (MEDIO, verificati su `threejs.md`); `GLTFLoader` (MEDIO, da aggiungere a `threejs.md`) |

```
main ──► play ──► game/pack ──► game/director ◄── play ◄── input / orologio / IA / rete
                                    │  ▲
                                    ▼  │ (funzioni pure)
                game/attributes · board · ai · rng · hash · i18n
play/MatchController ──► ui · world        (le viste leggono, non scrivono)
play/relay ◄──► server/ (relay)  ·  game/net ◄──► play/relay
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
// loadPack (GDD 3, ADR-0005) apre cartella / zip / URL e chiama validatePack.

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

// play/match-controller — ADR-0008: il ritmo di presentazione sta nel controller,
// che tiene l'orologio, manda `timeout` e mostra le voci con i tempi del GDD 30.

// game/director — ADR-0014: un'azione con bersaglio (attori della coop)
type TargetedAction = { option: number; target: string };
```

**Invarianti**

- Un `act` rifiutato non cambia lo stato e non scrive nel log.
- Le voci del log non cambiano mai; il pack validato è congelato.
- Il regista non legge orologio, DOM o rete; il `timeout` arriva da `play/`.
- Le viste non modificano mai lo stato.
- L'IA passa da `act` come un umano.
- Gli attori (ADR-0014) sono presenze del regista, non autori: tirano con lo
  stesso `Rng` e scrivono nel log come il regista della classica.

## ADR Audit

| ADR | Engine Compat | Version | GDD Linkage | Conflicts | Valid |
|---|---|---|---|---|---|
| ADR-0001 Regista headless, record e log sigillato | ✅ | ✅ | ✅ | Percorsi aggiornati; corretta l'affermazione su `Date` (ADR-0003) | ✅ |
| ADR-0002 Validatore dei pack | ✅ (MEDIO, Zod verificato) | ✅ | ✅ | Percorsi aggiornati; Zod non ancora in `package.json` | ✅ |
| ADR-0003 Struttura del codice, confine headless, toolchain | ✅ (ALTO, verificato con `tsc` 7.0.2) | ✅ | ✅ | Cartelle pianificate non nate (vedi Struttura); regole rispettate | ✅ |
| ADR-0004 Libreria del pack, Mode e Ruleset, Setup | ✅ | ✅ | ✅ | Nessuno; la lista chiusa delle chiavi è cresciuta con quiz e coop | ✅ |
| ADR-0005 Caricamento dei pack (fflate) | ✅ | ✅ | ✅ | Nessuno | ✅ |
| ADR-0006 Rendering mobile | ✅ (MEDIO) | ✅ | ✅ | Decisione 6 "niente GLB" superata dalle figure: aggiornata il 2026-12-25 | ✅ |
| ADR-0007 Formato della localizzazione | ✅ | ✅ | ✅ | Nessuno | ✅ |
| ADR-0008 Log come bus e ritmo | ✅ | ✅ | ✅ | Nessuno | ✅ |
| ADR-0009 Rete P2P lockstep | ✅ | ✅ | ✅ | Decisione 4 sostituita da ADR-0013 (dichiarato) | ✅ |
| ADR-0010 Ora del giorno nel log | ✅ | ✅ | ✅ | Nessuno | ✅ |
| ADR-0011 Playlist | ✅ | ✅ | ✅ | Nessuno | ✅ |
| ADR-0012 Ingresso in corsa | ✅ | ✅ | ✅ | Nessuno | ✅ |
| ADR-0013 Server della stanza | ✅ | ✅ | ✅ | Nessuno | ✅ |
| ADR-0014 Attori | ✅ (BASSO) | ✅ | ✅ | Estende ADR-0001; protocollo 6 | ✅ |

### Copertura dei requisiti

54 requisiti con ID permanenti in `tr-registry.yaml`; la matrice completa è in
`requirements-traceability.md`. 39 coperti da un ADR Accepted, 15 da regole
specificate nei GDD (algoritmi del regista, del quiz e della piena), nessuna
lacuna.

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
10. **ADR-0013 — Il server della stanza: relay, poi diretto, limiti e monitoraggio (GDD 6)** — accettato 2026-12-13 ([adr-0013-relay-server.md](adr-0013-relay-server.md)); sostituisce la decisione 4 di ADR-0009. Codice in `server/` (pacchetto a sé, adattatori Cloudflare e Bun).

11. **ADR-0014 — Gli attori: più presenze nel regista (GDD 35)** — accettato 2026-12-25 ([adr-0014-actors.md](adr-0014-actors.md)); estende ADR-0001, protocollo 6.

**Prossimi, prima del sistema che riguardano (Alpha):**

- ✅ **Ghost challenge (GDD 33)**: [ADR-0015](adr-0015-ghost-challenge.md), accettata
  il 2026-12-26 (idoneità simulata, classifica sul server per 21 giorni, un tentativo); costruita (1.4.0).
- ~~**Ruoli e autorità (GDD 28) e server headless**~~: i ruoli sono costruiti (1.5.0) senza
  cambiare l'autorità, che resta di chi ospita; il server headless è annullato (utente, 2026-12-26).
- ~~**Mode 3, carte in mano (PvP)**~~: tagliata il 2026-12-25, la sostituisce la
  tana della volpe (GDD 36), che non ha stato nascosto né azioni nuove.

**Rimandabili:** accessibilità, audio oltre la musica.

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
| QQ-02 | ~~Zod 4.6.7 in `package.json`~~ Risolta: in `package.json` | — | ADR-0002 |
| QQ-03 | ~~Serve un linter?~~ Risolta: nessun ESLint per ora (non gira su TS 7); i controlli sono `tsc` e il test d'architettura | — | ADR-0003 |
| QQ-07 | `vite.config.ts` e `playwright.config.ts` non sono controllati da nessun `tsconfig` (servirebbe `@types/node`) | Bassa | ADR-0003 |
| QQ-08 | ~~Lettura dei sorgenti con `import.meta.glob` `?raw`?~~ Risolta: funziona con Vite 8 e Vitest 5 (`tests/unit/architecture/source.ts`, 2026-12-05) | — | ADR-0003 |
| QQ-09 | I livelli interni di `game/` restano una convenzione; il regista contiene ormai Core e Feature in un file. Spezzarlo, e quando? | Media | **risolta il 2026-12-27**: il regista è diviso in 13 file nella sua cartella, con la stessa interfaccia pubblica; 792 partite di confronto identiche prima e dopo |
| QQ-04 | ~~Tempi del ritmo e ritardo dell'IA: dati del pack o impostazioni?~~ Risolta in ADR-0008 | — | ADR-0008 |
| QQ-05 | Soggetto degli imprevisti rinviati in un evento `all` (W6-2 / H9 della cross-review) | Media | GDD 1 / GDD 9 |
| QQ-06 | Budget di draw call e triangoli per i 60 fps su mobile; le figure GLB non sono ancora misurate a parte | Media | ADR-0006, GDD 27 |
| QQ-10 | `control-manifest.md` copre solo ADR-0001–0003 | Bassa | `/create-control-manifest update`, se torneranno le storie |
| QQ-11 | `GLTFLoader` (r186) non è in `docs/engine-reference/web/threejs.md` | Bassa | prossima verifica della reference |
