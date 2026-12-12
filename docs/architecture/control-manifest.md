# Control Manifest

> **Engine**: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 (r186), Vitest 5.0.5, Playwright 1.64.1
> **Last Updated**: 2026-12-05
> **Manifest Version**: 2026-12-12
> **ADRs Covered**: ADR-0001, ADR-0002, ADR-0003
> **Status**: Active — regenerate with `/create-control-manifest update` when ADRs change

`Manifest Version` is the date this manifest was generated. Stories embed it when
they are written, and `/story-readiness` compares a story's version with this one
to find stories written against old rules. It always equals `Last Updated`: the
same date, for different readers.

This manifest is a programmer's quick reference taken from the Accepted ADRs, the
technical preferences and the engine reference docs. For the reason behind a rule,
read its ADR.

ADR-0001, 0002 e 0003 sono di livello Foundation; ADR-0004 (libreria del pack,
Mode e Ruleset) è di livello Core. Le sezioni Feature e Presentation sono vuote
finché non esistono ADR per quei livelli (ADR-0008 ritmo e log come bus,
ADR-0006 rendering mobile). Le regole sul confine tra cartelle
valgono per tutti i livelli e stanno nelle Global Rules.

---

## Foundation Layer Rules

*Applies to: regista e log, validatore dei pack, struttura del codice, avvio, toolchain*

### Required Patterns

**Regista, record e log (`src/game/director`, `src/game/rng`)**
- **Il record di partita è la fonte di verità** (`MatchRecord`: pack, configurazione, seed, azioni accettate); log e stato si ottengono rigiocandolo — source: ADR-0001
- **Il regista è una macchina pura e sincrona** con stato interno mutabile ma incapsulato; riceve un'azione e restituisce le nuove voci — source: ADR-0001
- **Ogni numero casuale viene dall'`Rng` iniettato**, creato da `MatchRecord.seed` (mulberry32); l'ordine di consumo è parte del contratto — source: ADR-0001
- **Il seed è un intero senza segno a 32 bit**: all'ingresso si applica `>>> 0` — source: ADR-0001
- **Ogni voce del log porta un hash a catena** (FNV-1a 64, sui byte UTF-8 via `TextEncoder`, calcolato con due metà a 32 bit e `Math.imul`) — source: ADR-0001
- **La forma canonica è un serializzatore scritto a mano** (chiavi in ordine alfabetico, senza spazi; solo interi sicuri, stringhe, booleani, `null`, liste, oggetti; rifiuta non interi, `NaN`, `Infinity`, `-0`) — source: ADR-0001
- **`pack.hash` è l'FNV-1a 64 di tutti i file in ordine di percorso**: testi (JSON, SVG) normalizzati NFC con fine riga LF, binari come byte grezzi; il JSON non si ricanonicalizza — source: ADR-0001, ADR-0002
- **I valori nel log sono interi** (attributi, posizioni, dadi); il float del generatore serve solo dentro `floor(r × n)` o `r < chance` — source: ADR-0001
- **Il regista itera solo su liste nell'ordine dichiarato** (posti, regole, effetti) — source: ADR-0001
- **Ogni ordinamento ha un comparatore totale** con spareggio per posto o indice dichiarato — source: ADR-0001
- **Le voci del log sono congelate dopo l'emissione** — source: ADR-0001
- **Le azioni dell'IA passano da `act()`** come quelle di un umano e finiscono nel record; il replay non riesegue l'IA — source: ADR-0001
- **La presentazione legge solo log e `state`** — source: ADR-0001

**Validatore dei pack (`src/game/pack`)**
- **Il validatore vive in `src/game/pack/`**, è sincrono, riceve `ReadonlyMap<percorso, Uint8Array>` e non propaga mai un'eccezione: un'eccezione interna diventa un problema `internal_error` — source: ADR-0002
- **I JSON passano dal parser rigoroso nostro**: UTF-8 stretto, chiavi doppie e `__proto__`/`constructor`/`prototype` rifiutati dopo gli escape Unicode, oggetti senza prototipo, profondità massima 64 — source: ADR-0002
- **Schemi con `zod/mini` 4.6.7, versione fissata esattamente**, ogni oggetto `strictObject`, con `z.config({ jitless: true })` in un modulo proprio importato per primo dal modulo degli schemi — source: ADR-0002
- **Ogni problema ha un `code` stabile e `params`**; il `message` si costruisce da quelli nella lingua del giocatore; nessun testo d'errore di Zod arriva a schermo; gli `invalid_union` si appiattiscono — source: ADR-0002
- **Le mappe indicizzate da un id del pack si ricostruiscono come `Map`** dopo lo schema; gli id si cercano solo con `Map` o `Object.hasOwn` — source: ADR-0002
- **I percorsi sono rifiutati** se contengono `..`, backslash, NUL, nomi non NFC o due nomi uguali a meno delle maiuscole — source: ADR-0002
- **Le firme dei file si controllano sui byte**: PNG (8 byte + `IHDR`), GLB (`glTF`, versione 2, lunghezza dichiarata uguale alla reale, nessun `uri` in `buffers` e `images`, nemmeno `data:`), WOFF2 (`wOF2`) — source: ADR-0002
- **Gli SVG passano da un tokenizzatore XML nostro e da un'allowlist** di elementi e attributi (fuori lista = errore) — source: ADR-0002
- **I problemi hanno un tetto di 1 000** con un ultimo problema `too_many_problems`; le stringhe del pack copiate nei `params` si troncano a 80 caratteri — source: ADR-0002
- **Il pack valido esce congelato in profondità**, con il suo `hash` — source: ADR-0002
- **I testi dei pack si mostrano solo con `textContent` o dentro il tag `html` di `src/ui/safe-html.ts`** (vale per tutto il codice; revisione 2026-12-12) — source: ADR-0002
- **Ogni migrazione è una funzione pura**, legata alla versione del gioco che ha cambiato il formato, applicata in catena — source: ADR-0002
- **`TextDecoder` (UTF-8 con `fatal: true`) e `TextEncoder`** sono le uniche API di piattaforma ammesse in `src/game/`, dichiarate solo in `src/game/platform.d.ts` — source: ADR-0001, ADR-0002, ADR-0003
- **Zod entra con `npm ci --ignore-scripts`** e lockfile committato — source: ADR-0002
- **Lo schema per l'editor** si esporta con `toJSONSchema` da uno script in `tools/` in `assets/openoca/schema/`, con import per nome — source: ADR-0002

**Struttura del codice e toolchain**
- **Tutta la logica headless sta in `src/game/<sistema>/`**; ogni sistema espone solo il suo `index.ts` — source: ADR-0003
- **Un tipo usato da due sistemi sta nel sistema di livello più basso** e si importa dal suo `index.ts` — source: ADR-0003
- **`src/game/` compila con `tsconfig.headless.json`** (`lib: ["ES2023"]`, `types: []`, `include: ["src/game"]`) — source: ADR-0001, ADR-0003
- **Il test d'architettura** (`tests/unit/architecture/`, `import.meta.glob` in modalità `?raw`) controlla API vietate, regole di import e cicli; la lista delle API vietate e l'allowlist dei pacchetti stanno in un solo file — source: ADR-0003
- **`main.ts` è l'unico punto che costruisce e collega gli oggetti** — source: ADR-0003
- **Un nuovo sistema nasce con la sua cartella, il suo `index.ts` e la sua cartella di test** (`tests/unit/game/<sistema>/`) — source: ADR-0003
- **`npm run typecheck`** = `tsc --noEmit && tsc -p tsconfig.headless.json --noEmit && tsc -p tsconfig.tests.json --noEmit`; `build` e `build:single` lo eseguono prima di `vite build` — source: ADR-0003
- **`tsc` si usa sempre con `-p`** — source: ADR-0003
- **Vitest 5: un solo progetto**, ambiente `node`, `test.include: ['tests/unit/**/*.test.ts']` in `vite.config.ts`; i test di `game/` non usano mock (iniezione delle dipendenze); `vi.mock` solo al livello più esterno del file — source: ADR-0003
- **Test d'integrazione in `tests/integration/`** (Playwright sulla build in un file) — source: ADR-0003

### Forbidden Approaches

- **Never usare `Math.random`, `Date`, `performance`, `setTimeout`, `setInterval`, `crypto`, `fetch`, `localStorage`, `window`, `document`, `navigator`, `requestAnimationFrame`, `console`, `async`, `await`, `Promise` in `src/game/`** — il caso viene solo dal seed e la logica è sincrona e headless; `Date` e `Math.random` compilano comunque, per questo c'è il test — source: ADR-0001, ADR-0003
- **Never importare DOM, `three` o moduli di `src/world`, `src/ui`, `src/play`, `src/utils` da `src/game/`** — source: ADR-0001, ADR-0003
- **Never far dipendere il regista dall'ordine di iterazione di un oggetto** letto da un pack — source: ADR-0001
- **Never cambiare stato, consumare numeri casuali o scrivere nel log per un'azione rifiutata** — source: ADR-0001
- **Never scrivere nel regista dalla presentazione** — source: ADR-0001
- **Never usare `BigInt` sul percorso caldo dell'hash** — source: ADR-0001
- **Never mettere float del generatore in un calcolo che finisce nel log** — source: ADR-0001
- **Never usare il checksum come seed**: una scelta diversa cambierebbe i dadi futuri di chi gioca la stessa mappa con lo stesso seed (decisione dell'utente) — source: ADR-0001
- **Never usare istantanee dello stato come base** della ricostruzione (al massimo come ottimizzazione sopra il record) — source: ADR-0001
- **Never usare un riduttore puro immutabile** (copie a ogni azione, più garbage collector su telefono) — source: ADR-0001
- **Never usare `JSON.parse` su un file di pack** — source: ADR-0002
- **Never cercare un id del pack in un oggetto semplice** — source: ADR-0002
- **Never usare Ajv / JSON Schema né Zod classico (`zod`, `zod/v4`)**: `new Function` contro la CSP, peso 22–93 kB contro ~7,5 kB — source: ADR-0002
- **Never scrivere `innerHTML`, `outerHTML`, `insertAdjacentHTML` o `document.write` fuori da `src/ui/safe-html.ts`** (test `html-sinks`) — source: ADR-0002
- **Never accettare nel SVG `<script>`, `<foreignObject>`, attributi `on*`, `href` esterni, `<!DOCTYPE>` o entità** — source: ADR-0002
- **Never importare un sistema di `game/` per percorso interno**, creare cicli tra sistemi o usare import senza effetto (`import './x'`) in `game/` — source: ADR-0003
- **Never usare alias di percorso**: import relativi — source: ADR-0003
- **Never usare ESLint / typescript-eslint** (non gira su TypeScript 7) — source: ADR-0003, `breaking-changes.md`
- **Never usare singleton globali per lo stato di gioco** — source: ADR-0003

### Performance Guardrails

- **Replay di una partita** (~5 000 voci, ~500 azioni): sotto i 100 ms su telefono medio (stima, da misurare) — source: ADR-0001
- **Log in memoria**: ~1–2 MB per partita — source: ADR-0001
- **Validazione di un pack completo**: sotto i 100 ms su telefono, zip escluso (AC-28) — source: ADR-0002
- **Peso di `zod/mini` nel bundle**: ≤ 10 kB gzip (~7,5 kB misurati) — source: ADR-0002
- **Hash a catena**: un FNV per voce, costo da misurare — source: ADR-0001
- **Determinismo**: stesso record → stesso log e stesso hash finale in Chromium, Firefox, WebKit (Playwright) e Node (Vitest) — source: ADR-0001

---

## Core Layer Rules

*Applies to: ciclo di gioco, sistemi del giocatore, fisica e collisioni*

### Required Patterns

- **La partita gioca un Setup risolto**: il regista riceve il `Pack` di `resolveSetup(pack, { ruleset, theme, players })`, mai il pack intero con gli eventi di tutti i temi — source: ADR-0004
- **Ogni combinazione Ruleset × tema si valida al caricamento**: `resolveSetup` non fallisce su un pack valido; un controllo nuovo sulla libreria va nel validatore, non nella lobby — source: ADR-0004
- **Riferimenti a cartella in ordine di percorso**, mai nell'ordine della mappa dei file — source: ADR-0004
- **Il record di partita salva il codice setup** (`MatchRecord.setup`, formato 2); il replay risolve di nuovo il Setup e rifiuta un'impronta diversa — source: ADR-0004

### Forbidden Approaches

- **Mai cambiare gli effetti di un evento comune da un tema**: un richiamo porta solo testi — source: ADR-0004 (GDD 14, regola 13)
- **Mai chiavi fuori dalla lista chiusa in un Ruleset** (`players`, `director`, `dice`, `win`, `max_rounds`, `exact_finish`, `max_chain`, `min_lead_loops`, `theme`) — source: ADR-0004

Le regole di `game/director`, `attributes`, `board`, `movement`, `players` che ricadono nel Foundation sono sopra.

---

## Feature Layer Rules

*Applies to: meccaniche secondarie, IA*

*Nessun ADR Accepted di livello Feature.*

---

## Presentation Layer Rules

*Applies to: rendering, audio, UI, VFX, shader, animazioni*

*Nessun ADR Accepted di livello Presentation (ADR-0008 e ADR-0006 da scrivere). Valgono le regole di confine delle Global Rules.*

---

## Global Rules (All Layers)

### Naming Conventions
| Element | Convention | Example | Source |
|---------|-----------|---------|--------|
| Classes (e tipi) | PascalCase | `GameHook` | `naming.classes` in project.yaml; ADR-0003 |
| Variables | camelCase | `newState()` | `naming.variables` in project.yaml |
| Signals/Events | `on_event_name` | — | `naming.signals` in project.yaml |
| Files | kebab-case | `rules.ts` | `naming.files` in project.yaml; ADR-0003 |
| Constants | SCREAMING_SNAKE | `STEP` | `naming.constants` in project.yaml; ADR-0003 |

⚠️ `technical-preferences.md` dà per i segnali `on<Event>`, `project.yaml` dice `on_event_name`. Vale `project.yaml` (fonte primaria); da allineare. Il progetto non usa segnali: il log è l'unico bus (`architecture.md`).

### Performance Budgets
| Target | Value | Source |
|--------|-------|--------|
| Framerate | non configurato (Pilastro 4: 60 fps su telefono) | `performance.*` assente in project.yaml; technical-preferences.md `[TO BE CONFIGURED]` |
| Frame budget | non configurato | idem |
| Draw calls | non configurato (QQ-06, ADR-0006) | idem |
| Memory ceiling | non configurato | idem |

I budget dei sistemi Foundation sono sotto Performance Guardrails.

### Approved Libraries / Addons
- `zod/mini` 4.6.7 — validazione degli schemi dei pack, unica dipendenza ammessa in `src/game/` — source: ADR-0002, ADR-0003 (non ancora in `package.json`: QQ-02)
- `three` 0.186.1 + `@types/three` 0.186.0 — solo in `src/world/` e nei suoi test — source: `VERSION.md`, ADR-0003
- `vite` 8.3.4, `typescript` 7.0.2, `vitest` 5.0.5, `@playwright/test` 1.64.1, `vite-plugin-singlefile` 2.3.3 — toolchain — source: `VERSION.md`
- `technical-preferences.md` non elenca librerie approvate.

### Forbidden APIs (Web, Vite 8.3.4 / TypeScript 7.0.2 / three.js r186)
These APIs are deprecated or removed for the pinned versions:
- **three.js:** `Clock` → `THREE.Timer`; `PCFSoftShadowMap` → `PCFShadowMap` o `VSMShadowMap`; `ColorManagement.fromWorkingColorSpace()` / `toWorkingColorSpace()` → `workingToColorSpace()` / `colorSpaceToWorking()`; `WebGLRenderer({ reverseDepthBuffer })` → `reversedDepthBuffer`; `RGBELoader` → `HDRLoader`; `RGBMLoader`; `SVGLoader.createShapes()` → `toShapes()`; `DRACOLoader.setDecoderConfig()`, `LWOLoader`, `VTKLoader`; `Source` → `TextureSource`
- **Vite:** `build.rollupOptions` / `worker.rollupOptions` → `rolldownOptions`; `esbuild: {}` → `oxc: {}`; `optimizeDeps.esbuildOptions` → `optimizeDeps.rolldownOptions`; `build.minify: 'esbuild'`; `output.manualChunks` → `codeSplitting`; `transformWithEsbuild` → `transformWithOxc`; `splitVendorChunkPlugin`; `server.hmr` (`protocol`, `host`, `port`) → `server.ws`
- **TypeScript:** `moduleResolution: node`/`node10`/`classic` → `bundler`; `baseUrl` (errore in TS 7) → `paths` relativi; `import … asserts {…}` → `import … with {…}`
- **Vitest:** `workspace` → `projects`; `maxThreads` / `maxForks` → `maxWorkers`; `test(name, fn, { … })` → `test(name, { … }, fn)`; `test.sequential` / `describe.sequential` (rimosso in 5)
- **Playwright:** `page.accessibility` → Axe; `videosPath` / `videoSize` → `recordVideo`
- **Non applicabili e lasciate fuori** (il progetto non usa Phaser, PixiJS né WebGPU): tutte le righe Phaser 4, PixiJS 8 e le righe `WebGPURenderer`, `PostProcessing`, `LightProbeGrid`. Se si adotta WebGPU, rigenerare il manifest.
- Source: `docs/engine-reference/web/deprecated-apis.md`

### Cross-Cutting Constraints
- **Confini di import** — source: ADR-0003, applicati dal test d'architettura:
  - `play/` importa `game/` (da `index.ts`) e `utils/`, mai `ui/`, `world/`, `three`
  - `ui/` importa `game/`, `play/`, `utils/`, mai `world/`, `three`
  - `world/` importa `game/`, `play/`, `utils/`, `three`, mai `ui/`
  - `utils/` non importa niente del progetto
  - `main.ts`, `config.ts`, `hook.ts` possono importare tutto
- **`world/` e `ui/` non si importano a vicenda**: comunicano tramite `play/` (stato e voci del log in sola lettura) — source: ADR-0003
- **`three` e `three/addons` solo in `world/` e nei suoi test**; il `THREE.Timer` del loop sta in `world/systems/` — source: ADR-0003, `threejs.md`
- **Il log è l'unico bus** tra logica e presentazione: niente emitter globali — source: ADR-0001, `architecture.md`
- **Gameplay values data-driven**: le regole vivono nei pack, mai nel codice — source: `coding-standards.md`, `architecture.md`
- **Vite 8:** configurazione com'è (`base: './'`, `publicDir: false`, `viteSingleFile` in modalità `single`); build in un file che include solo gli asset importati nel codice — source: ADR-0003, `current-best-practices.md`
- **Il delta del frame si limita a 0,1 s**, perché il primo frame dopo una scheda nascosta ha un delta enorme (`timer.connect(document)` e clamp) — source: `threejs.md`, `current-best-practices.md`
