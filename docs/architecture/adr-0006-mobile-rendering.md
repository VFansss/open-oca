# ADR-0006: Rendering mobile con three.js r186 — un WebGLRenderer, batch statico, tetti di densità e modalità performance

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (scritto in autonomia su richiesta dell'utente del 2026-12-13: descrive il rendering costruito nell'MVP; 60 fps sul OnePlus Nord 2 confermati dall'utente il 2026-12-07)

## Decision Makers
Utente (budget del GDD 27, conferma dei 60 fps), Claude (stesura)

## Summary
Il tavolo 3D si disegna con **un solo `THREE.WebGLRenderer`** (three.js 0.186.1,
WebGL 2), con antialias, ombre PCF del solo sole e densità dei pixel limitata da
`graphics.max_pixel_ratio`. Tutto ciò che non si muove (tavolo, caselle, numeri,
scenario) è **fuso in poche mesh** (`static-batch.ts`); il sollevamento di una
casella è un uniform nel vertex shader. Quando niente si muove si disegna al
massimo a `idle_fps`. La **modalità performance** (impostazione del GDD 25)
abbassa densità e mappa d'ombra; `?cheap=1` (solo per i controlli) disegna a metà
risoluzione senza ombre né antialias. Nessun modello GLB nell'MVP: le figure sono
geometrie generate.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — three.js 0.186.1, Vite 8.3.4 |
| **Domain** | Rendering |
| **Layer** | `src/world/` (solo presentazione; legge il log, non lo scrive) |
| **Knowledge Risk** | MEDIUM — three.js r177–r186 sono dopo il cutoff: `PCFSoftShadowMap` è stato tolto (r182: PCF è già morbido), `onBeforeCompile` per il sollevamento è verificato su r186 |
| **References Consulted** | `docs/engine-reference/web/threejs.md`, `design/gdd/performance.md` (regole 1–8, 10, 12), `src/world/systems/renderer.ts`, `static-batch.ts`, `src/play/frame-watch.ts` |
| **Post-Cutoff APIs Used** | `THREE.PCFShadowMap` come unico filtro morbido (r182+); `mergeGeometries` da `three/addons/utils/BufferGeometryUtils.js` |
| **Verification Required** | Draw call ≤ 200 e triangoli ≤ 150.000 in `performance.spec.ts`; 60 fps (p95 < 16,7 ms) sul Nord 2 a mano; con il ciclo giorno/notte (GDD 19) di nuovo sul Nord 2 |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0003 (`world/` è il solo posto di three.js); ADR-0008 (la scena mostra il log al ritmo del controller) |
| **Enables** | GDD 19 (luci e ora del giorno: cambiano colori e intensità, non il numero di luci), GDD 32 (temi), asset definitivi (GDD 26) |
| **Blocks** | Nessuno |
| **Ordering Note** | Prenotato in `architecture.md` come "Rendering mobile con three.js r186" |

## Context

### Problem Statement
Il gioco deve girare a 60 fps su un telefono di fascia media aperto da un link
(Pilastro 4), con temi ricchi (scenari, neon, notte) e una build in un file.

### Constraints
- WebGL nel browser del telefono; nessun motore nativo.
- Il budget del GDD 27: draw call ≤ 200, triangoli ≤ 150.000, ≤ 2 luci locali con ombra.
- I controlli automatici girano con WebGL software (SwiftShader).

## Decision

1. **Un renderer** creato in `createRenderer`: antialias (non con `cheap`),
   `setPixelRatio(min(devicePixelRatio, graphics.max_pixel_ratio, modalità performance))`,
   ombre `PCFShadowMap` solo dal sole con mappa `graphics.shadow_map_size`.
2. **Batch statico:** al cambio di tema e di tabellone tutto il fermo si fonde in
   poche mesh per materiale; ogni vertice porta l'indice della sua casella e il
   vertex shader solleva la casella dell'impulso. Numeri delle caselle in un
   atlante di texture. Da 465 a ~49 draw call con le ombre.
3. **Disegno a richiesta:** ogni frame mentre qualcosa si muove (pedine, dado,
   telecamera), altrimenti al massimo `performance.idle_fps` (30).
4. **Modalità performance:** `mode_pixel_ratio` (1) e `mode_shadow_map_size`
   (512); proposta da sola quando il p95 dei primi secondi supera `hint_p95_ms`.
5. **Notte e luci come parametri:** giorno e notte cambiano colori e intensità di
   luci già presenti (cielo, suolo, sole, aloni neon), mai il numero di luci né i
   materiali: il ciclo del GDD 19 non aggiunge draw call.
6. **Niente GLB per ora:** pedine, caselle e scenari sono geometrie generate. Gli
   asset Meshy (GDD 26) arriveranno come GLB con i limiti di triangoli del GDD 27
   e, se serve, con Draco/meshopt; quella scelta va in un ADR futuro.
   *Aggiornamento 2026-12-25 (architecture-review):* dal 2026-12-19 un pack può
   portare figure delle pedine in `figures.json` (GDD 2 regola 13). Il validatore
   (`src/game/pack/figures.ts`) legge l'intestazione dei `.glb` e rifiuta oltre
   3.000 triangoli, più di un'immagine o un lato oltre 1.024 px; il caricamento è
   `GLTFLoader` di `three/addons` in `src/world/components/pack-figures.ts`, senza
   Draco né meshopt. Il costo delle figure sul budget della decisione 2 non è
   ancora misurato a parte. Caselle e scenari restano geometrie generate.

### Key Interfaces
```ts
createRenderer(canvas, graphics, cheap, perf?): { renderer, shadows }   // src/world/systems/renderer.ts
drawDue(idle, sinceLastDraw, idleFps): boolean                          // src/play/frame-watch.ts
BoardScene.setNight(amount, instant)                                    // la luce della scena, 0 giorno … 1 notte
```

## Alternatives Considered
- **WebGPU:** non ancora affidabile sui telefoni Android di fascia media; three.js lo offre, ma WebGL 2 copre tutti.
- **Instancing per ogni ripetizione:** usato dove serve, ma il batch statico riduce di più per una scena che non cambia.
- **Ombre di più luci:** costo alto su mobile; il GDD 27 ne ammette 2, oggi ne usiamo 0 oltre al sole.

## Consequences

### Positive
- 49 draw call e ~12.800 triangoli: ampio margine sul budget.
- Il ciclo giorno/notte non costa geometria.

### Negative
- Un cambio di tema ricostruisce il batch (centinaia di ms, solo in lobby).
- Il controllo dei 60 fps resta manuale sul dispositivo.

### Risks
- Asset Meshy densi: superano il budget di triangoli (mitigazione: LOD e limiti nel GDD 27).

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| performance.md | Regole 1–5, 8, 10 | Decisioni 1–4 |
| rendering.md (GDD 17) | Diorama, luci, ombre | Decisioni 1, 5 |
| themes.md (GDD 32) | Giorno/notte del tema | Decisione 5 |

## Performance Implications
È la decisione sulle prestazioni: budget e misure nel GDD 27 e in `tests/integration/performance.spec.ts`.

## Migration Plan
Nessuna: descrive il codice esistente.

## Validation Criteria
`performance.spec.ts` (draw call, triangoli, peso della build, heap); misura p95 sul Nord 2.

## Related Decisions
ADR-0003, ADR-0008; GDD 19 (ora del giorno) ne usa la decisione 5.
