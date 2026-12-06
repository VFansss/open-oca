# ADR-0003: Struttura del codice, confine headless e toolchain

## Status
Accepted

## Date
2026-12-05

## Last Verified
2026-12-05

## Decision Makers
Utente (struttura delle cartelle, regole di import, alias, configurazione di Vitest), Claude (stesura e prove con `tsc` 7.0.2)

## Summary
Il confine "la logica non conosce DOM, three.js, orologio o rete" (ADR-0001) oggi non lo fa rispettare niente, e la struttura di `src/` non segue quella dei progetti three.js. Decisione: radice di `src/` come i progetti three.js (`main.ts`, `world/`, `ui/`, `play/`, `utils/`), tutta la logica headless in `src/game/<sistema>/`, e il confine imposto da un `tsconfig.headless.json` più un test d'architettura sugli import e sulle API vietate.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2, Vitest 5.0.5 |
| **Domain** | Core |
| **Layer** | Foundation |
| **Knowledge Risk** | HIGH — TypeScript 7 (compilatore nativo, senza API JavaScript), Vite 8 (Rolldown e Oxc), Vitest 5 sono tutti successivi al limite di conoscenza |
| **References Consulted** | `docs/engine-reference/web/VERSION.md`, `breaking-changes.md`, `deprecated-apis.md`, `current-best-practices.md`; prove con `tsc` 7.0.2 installato, 2026-12-05 |
| **Post-Cutoff APIs Used** | `tsc -p <file>` con un secondo `tsconfig`; `types: []` (già il default di TS 6 e 7); `moduleResolution: bundler`; configurazione `test` di Vitest 5 dentro `vite.config.ts` (nessuna opzione rimossa) |
| **Verification Required** | Vedi Validation Criteria: `tsc -p tsconfig.headless.json` fallisce su `document`, `setTimeout`, `performance`; il test d'architettura fallisce sulle violazioni; `npm run build` e `build:single` senza avvisi di opzioni deprecate di Vite 8 |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (il confine headless e le API vietate che questo ADR fa rispettare) |
| **Enables** | ADR-0004 (`play/` e il ritmo), ADR-0005 (caricamento dei pack in `game/pack/`), ADR-0006 (`world/`) |
| **Blocks** | Epic "struttura del codice e migrazione del prototipo" della 0.1.0; ogni storia che crea o sposta file sotto `src/` |
| **Ordering Note** | Accettare prima della prima storia che crea o sposta file; ADR-0001 e ADR-0002 vanno aggiornati nei percorsi nello stesso passo |

## Context

### Problem Statement
Il prototipo ha già `src/game/` senza grafica, ma niente lo garantisce: un `import` di three.js o un `Math.random` in `game/` compilerebbe e passerebbe i test. L'ADR-0001 chiede un `tsconfig` proprio e un test, l'ADR-0002 una cartella `src/game/pack/`; nessun documento dice come sono organizzate le altre cartelle, chi può importare chi, né come si configurano insieme Vite 8, TypeScript 7 e Vitest 5. Va deciso prima che le storie creino file, perché spostarli dopo costa.

### Constraints
- La logica deve girare nel browser, in Node (test), su un server headless e nei ghost (concept, Pilastro 3 e 5).
- TypeScript 7 non ha API JavaScript: typescript-eslint non gira, quindi nessuna regola di import via ESLint senza installare TS 6 accanto (`breaking-changes.md`).
- La build in un solo file (`vite-plugin-singlefile` 2.3.3) deve restare l'oggetto dei test Playwright.
- Convenzioni del progetto (`project.yaml`): file in kebab-case, classi PascalCase.
- Un solo sviluppatore: i controlli devono essere automatici e poco costosi da mantenere.

### Requirements
- La struttura è riconoscibile a chi conosce i progetti three.js (*Discover three.js*, *Three.js Journey*).
- Chi fa cosa è leggibile dalle cartelle: un sistema, una cartella.
- Il confine headless è verificato dal compilatore e da un test, non solo scritto.
- La migrazione del prototipo avviene a passi piccoli con i test verdi a ogni passo.

## Decision

### Struttura di `src/`

```
src/
  main.ts          punto di composizione: crea e collega tutto
  config.ts        tarature da data/config.json e data/config_timing.json (può importare da tutto)
  hook.ts          aggancio per i controlli di pagina (può importare da tutto)
  world/           3D, convenzione Discover three.js
    world.ts       punto d'ingresso della scena
    components/    tabellone, caselle, pedine, oggetti di scena
    systems/       renderer, loop (THREE.Timer), resizer, camera, luci, audio
  ui/              DOM: hud/, timeline/, screens/, lobby/, themes/
  play/            MatchController, orologio e timeout, pacing/; poi la rete
  utils/           sizes, resources (caricamento degli asset), settings
  game/            logica headless, una cartella per sistema
    <sistema>/     index.ts = unica API pubblica del sistema
    platform.d.ts  dichiara solo TextEncoder e TextDecoder
```

Sistemi in `game/` oggi: `pack`, `i18n`, `rng`, `director`, `attributes`, `board`, `movement`, `players`, `events`, `triggers`, `victory`, `ai`. Quelli dei GDD futuri (6, 14, 15, 28, 29, 33) si aggiungono come `game/<sistema>/` quando hanno un GDD. `game/board/` (regole del tabellone) e `world/components/` (il suo modello 3D) sono cose diverse. Nessun alias di percorso: import relativi. Un alias con `paths` sarebbe possibile anche senza `baseUrl` (rimosso in TypeScript 7), ma andrebbe dichiarato due volte (`tsconfig` e Vite); è una scelta, non un vincolo.

### Regole di import (fatte rispettare da `tests/unit/architecture/`)

| Chi | Può importare | Non può importare |
|---|---|---|
| `game/<sistema>` | altri `game/<sistema>` solo dal loro `index.ts`; pacchetti dell'allowlist (`zod/mini`: dipendenza futura dell'ADR-0002, non ancora in `package.json`) | qualunque cosa fuori da `game/`; `three`; altri pacchetti |
| `play/` | `game/` (da `index.ts`), `utils/` | `ui/`, `world/`, `three` |
| `ui/` | `game/`, `play/`, `utils/` | `world/`, `three` |
| `world/` | `game/`, `play/`, `utils/`, `three` | `ui/` |
| `utils/` | niente di `game/`, `play/`, `ui/`, `world/` | tutto il resto del progetto |
| `main.ts`, `config.ts`, `hook.ts` | tutto | — |

Inoltre: **nessun ciclo** tra i sistemi di `game/`. Un tipo usato da due sistemi sta nel sistema di livello più basso e si importa dal suo `index.ts`. I livelli interni a `game/` (Foundation, Core, Feature) restano una convenzione di architettura; si decide se imporli quando c'è il codice del regista e dei sistemi Feature (Open Question).

### Confine headless

1. `tsconfig.headless.json` (estende `tsconfig.json`; `include` viene sostituito):

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "lib": ["ES2023"], "types": [] },
  "include": ["src/game"]
}
```

   Con questa configurazione non esistono per i tipi DOM, `setTimeout`, `performance`, `crypto`, `structuredClone`, `TextEncoder` e **`console`** (verificato con `tsc` 7.0.2). **`Date` e `Math.random` invece compilano**: il compilatore non basta. `console` resta vietata in `game/`: l'unica uscita della logica è il log della partita.
2. `src/game/platform.d.ts` dichiara solo `TextEncoder` e `TextDecoder` (ADR-0001 per l'hash, ADR-0002 per i pack). Non confligge con la libreria DOM del `tsconfig` principale (verificato), ma `skipLibCheck: true` fa saltare il controllo di quel file: va tenuto minimo.
3. Il test d'architettura legge i sorgenti con `import.meta.glob` in modalità `?raw` (così non serve `@types/node`), toglie commenti e stringhe, e fallisce se in `src/game/` trova: `Math.random`, `Date`, `performance`, `setTimeout`, `setInterval`, `crypto`, `fetch`, `localStorage`, `window`, `document`, `navigator`, `requestAnimationFrame`, `console`, `async`, `await`, `Promise`. Le parole contano solo come nomi globali (confini di parola, non dopo un punto). Controlla anche le regole di import della tabella e i cicli.
4. **Come il test legge gli import:** prima di togliere le stringhe estrae gli specificatori, perché altrimenti sparirebbero. Contano come archi: `import`, `import type`, `export … from`, `export * from` e `import()` con stringa letterale (anche i tipi: altrimenti un `index.ts` di soli tipi nasconderebbe un ciclo). Un import senza effetto (`import './x'`) è un errore in `game/`. I file `.json` sono foglie. `./dir` si risolve in `dir/index.ts`; i `.d.ts` non sono nodi. Il grafo è tra cartelle di sistema e il ciclo si cerca con una visita in profondità. Non vede accessi dinamici (`globalThis['Date']`, `import(variabile)`): limite accettato.
5. Nessun ESLint per ora: `typescript-eslint` non gira su TypeScript 7.

### Toolchain

- `package.json`: nuovo script `typecheck` = `tsc --noEmit && tsc -p tsconfig.headless.json --noEmit && tsc -p tsconfig.tests.json --noEmit`; `build` e `build:single` diventano `npm run typecheck && vite build` (e `… --mode single`). Con TypeScript 7 si usa sempre `-p`: `tsc file.ts` in una cartella con `tsconfig` è un errore.
- `tsconfig.tests.json` (nuovo): estende `tsconfig.json`, `include: ["tests"]`. Oggi nessun `tsconfig` controlla i test (12 file). I test importano `vitest` in modo esplicito e il test d'architettura non usa `node:fs`, quindi non serve `@types/node`. **Restano non controllati** `vite.config.ts` e `playwright.config.ts` (usano `node:`): accettato finché non si aggiunge `@types/node` (Open Question).
- Vite 8: la configurazione resta com'è (`base: './'`, `publicDir: false`, `outDir`, `viteSingleFile` in modalità `single`). **Never** usare `build.rollupOptions`, `worker.rollupOptions`, `esbuild: {}`, `optimizeDeps.esbuildOptions`, `output.manualChunks`, `splitVendorChunkPlugin`: sono rimossi o deprecati in Vite 7 e 8 (`deprecated-apis.md`).
- Vitest 5: **un solo progetto**, ambiente `node` (è il default), `test.include: ['tests/unit/**/*.test.ts']` in `vite.config.ts`, come oggi (82 test verdi). `projects` si aggiunge solo se servirà un ambiente DOM. I test di `game/` non usano mock (iniezione delle dipendenze); dove servono, `vi.mock` solo al livello più esterno del file (Vitest 5: `clearMocks` è attivo di default). `.vitest/` è già in `.gitignore`.
- Test: stessa divisione del codice, `tests/unit/game/<sistema>/`, `tests/unit/world/`, `tests/unit/architecture/`; i test d'integrazione restano in `tests/integration/` (Playwright sulla build in un file).

### Implementation Guidelines
- Ogni sistema di `game/` **must** esporre solo `index.ts`; **must never** essere importato per percorso interno da un altro sistema.
- `three` **must** comparire solo in `world/` e nei suoi test; `three/addons` idem.
- `world/` e `ui/` **must never** importarsi a vicenda: comunicano tramite `play/` (stato e voci del log in sola lettura).
- `main.ts` **must** essere l'unico posto che costruisce gli oggetti e li collega (nessun singleton globale).
- Nuovi file: kebab-case; classi e tipi PascalCase; costanti SCREAMING_SNAKE.
- Un nuovo sistema **must** nascere con la sua cartella, il suo `index.ts` e la sua cartella di test.
- La lista delle API vietate e l'allowlist dei pacchetti **must** stare in un solo file del test d'architettura.

## Alternatives Considered

### Alternative 1: Cartelle piatte per sistema sotto `src/`
- **Description**: `director/`, `pack/`, `scene/`, `camera/`, `hud/`… tutte al primo livello.
- **Pros**: chi fa cosa è evidente a colpo d'occhio.
- **Cons**: non è la convenzione dei progetti three.js; il confine headless diventa una lista di cartelle nel `tsconfig`, facile da dimenticare quando se ne aggiunge una.
- **Rejection Reason**: l'utente vuole uniformarsi ai progetti three.js e il confine deve essere una cartella sola.

### Alternative 2: Radici per livello (`engine/`, `play/`, `view/`)
- **Description**: tre radici, con i sistemi dentro.
- **Pros**: livelli espliciti, confine headless = `engine/`.
- **Cons**: non è la convenzione three.js; sposta il 3D dentro `view/` e perde `world/components|systems`.
- **Rejection Reason**: scartata dall'utente a favore della struttura three.js.

### Alternative 3: Regole solo scritte, senza controlli
- **Description**: documentare i confini in questo ADR e in `CLAUDE.md`.
- **Pros**: nessun costo di manutenzione.
- **Cons**: il compilatore non blocca `Date` né `Math.random` (verificato); i confini si erodono con la prima scorciatoia.
- **Rejection Reason**: l'ADR-0001 chiede esplicitamente un controllo automatico.

## Consequences

### Positive
- Il confine headless è verificato a ogni `npm run build` e a ogni test.
- Struttura riconoscibile da chi conosce i progetti three.js; un sistema = una cartella = una cartella di test.
- Nessuna dipendenza nuova (niente ESLint, niente librerie DOM per i test).

### Negative
- Più cartelle e un `index.ts` per sistema da mantenere.
- La scansione delle API vietate è testuale: non vede un accesso dinamico (`globalThis['Date']`).
- Due `tsconfig` da tenere allineati.
- La migrazione del prototipo costa un passo prima delle nuove funzioni.

## Risks
- **`platform.d.ts` non controllato** (`skipLibCheck: true`): mitigazione — solo due classi, scritto una volta, rivisto in revisione.
- **Falsi positivi della scansione** (per esempio la parola `Date` in un nome): mitigazione — comparatore con confini di parola, commenti e stringhe esclusi; si affina con casi reali, senza commenti `allow` che erodono la regola.
- **Cicli tra regista e sistemi Feature**: il GDD 1 chiama le regole del GDD 10, che leggono lo stato del regista. Mitigazione — i tipi condivisi stanno nel sistema più basso; se non basta, le dipendenze si iniettano (Open Question).
- **Vitest 5**: `clearMocks` di default e `vi.mock` solo al livello più esterno; mitigazione — i test di `game/` non usano mock.
- **Lettura dei sorgenti con `import.meta.glob` `?raw`** nel test d'architettura: non verificata con Vite 8 e Vitest 5; mitigazione — prima cosa da provare nel passo 1 della migrazione; alternativa `node:fs` con `@types/node`.
- **Configurazioni non controllate** (`vite.config.ts`, `playwright.config.ts`): un errore emerge solo a runtime; accettato, e oggi funzionano.
- **Strumenti che richiedono l'API JavaScript di TypeScript**: oggi nessuno in uso; se ne serve uno, si installa TS 6 accanto (`breaking-changes.md`).

## GDD Requirements Addressed

| GDD System | Requirement | How This ADR Addresses It |
|------------|-------------|--------------------------|
| director.md | Regola 1: nessun orologio, DOM o rete | `tsconfig.headless.json` senza DOM e test sulle API vietate |
| director.md | Regola 17: stesso input, stesso log | `Math.random`, `Date` e API asincrone vietate in `game/` |
| event-triggers.md | Regola 6: caso consumato in ordine fisso | Unica fonte di casualità: l'`Rng` iniettato (ADR-0001) |
| attributes.md | Dependencies: calcoli puri, nessuna dipendenza dal regista | Regola `index.ts` e divieto di cicli tra sistemi |
| pack-format.md | Regole 1 e 10: validatore sincrono, solo dati | `game/pack/` senza API di piattaforma oltre `TextDecoder` |
| game-concept.md | Technical Considerations: logica headless per il server dedicato | `game/` importa solo `game/` |

## Performance Implications
- **CPU**: nessuno a runtime.
- **Memory**: nessuno.
- **Load Time**: nessuno; in build un secondo `tsc` e un test in più.
- **Network**: non applicabile.

## Migration Plan
1. Aggiungere `tsconfig.headless.json`, `tsconfig.tests.json`, `platform.d.ts`, lo script `typecheck` e il test d'architettura (provando subito `import.meta.glob` `?raw`): il codice di `src/game/` del prototipo è già pulito (nessuna API vietata, nessun import esterno), quindi il test parte verde.
2. Spostare i file a un sistema per volta, con i test verdi a ogni passo: `game/{director,attributes,board,rng,ai}.ts` → `game/<sistema>/` con `index.ts`; `game/pack.ts` → `game/pack/` (ADR-0002); `ui/i18n.ts` (il traduttore) → `game/i18n/`.
3. `render/*` → `world/` (`board-scene`, `figures`, `layout` in `components/`; renderer, loop e resizer, oggi in `main.ts`, in `systems/`).
4. `play/match-controller.ts` resta in `play/`; `ui/` resta com'è e si divide in sottocartelle quando nascono timeline e schermate.
5. I test seguono: `tests/unit/game/<sistema>/`, `tests/unit/world/`.
6. Aggiornare ADR-0001 (percorsi `src/render|ui|play` → `world`, `ui`, `play`, `utils`; correzione sul `tsconfig`: `Date` e `Math.random` non spariscono) e ADR-0002 (percorsi).

## Validation Criteria
- `tsc -p tsconfig.headless.json --noEmit` fallisce su un file di prova in `src/game/` che usa `document`, `setTimeout` o `performance`, e passa sul codice reale.
- Il test d'architettura fallisce su file di prova che: importano `three`; importano `../world/…`; importano un altro sistema per percorso interno; formano un ciclo tra due sistemi; usano `Date`, `Math.random` o `async`. Passa sul codice reale.
- `npm run build` e `npm run build:single` passano (typecheck compreso) senza avvisi di opzioni deprecate di Vite 8.
- Il controllo `@boot` di Playwright passa sulla build in un file dopo la migrazione.
- `npm run test:unit` passa in Node `^22.12 || ^24 || >=26`.

## Related
- ADR-0001 (confine headless: vanno corretti i percorsi e l'affermazione su `Date`), ADR-0002 (`game/pack/`, `platform.d.ts`)
- `docs/architecture/architecture.md` (struttura delle cartelle; da aggiornare: Vitest a progetto singolo, QQ-03 risolta)
- `design/gdd/director.md`, `event-triggers.md`, `attributes.md`, `pack-format.md`
- Futuri: ADR-0004 (`play/` e ritmo), ADR-0005 (caricamento pack), ADR-0006 (`world/`)
