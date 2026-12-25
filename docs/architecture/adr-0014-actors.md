# ADR-0014: Gli attori — più presenze nel regista, al posto del blocco `director`

## Status
Accepted

## Date
2026-12-25 (decisione presa e costruita il 2026-12-22, commit 8b7072c e 3e83aac; ADR scritta dopo, su richiesta del gate del Vertical Slice)

## Last Verified
2026-12-25: unit 931/931, determinismo su Chromium, Firefox e WebKit (classica e coop, seed 7), e2e online 16/16

## Decision Makers
Utente (2026-12-22: modalità cooperativa con piena, volpe e contadino; "versione snella": il motore impara il meno possibile), Claude (stesura). Chiesta dal direttore tecnico al gate del Vertical Slice (2026-12-25): il regista è Foundation (ADR-0001), quindi un cambio del suo modello è critico anche a `workflow: standard`.

## Summary
Il blocco `director` dei regolamenti (una presenza, un gruppo di eventi) diventa una
lista **`actors`**: ognuno è un'entità `actor:<id>` con nome, icona, colore, presenza
e gruppo. Gli attori non sono processi né peer: sono **loop nella coda dell'unico
regista** di chi ospita, estratti con **l'unico generatore**, in ordine di lista. Il
regista della classica diventa l'attore `director` "Il regista", identico estrazione
per estrazione. Gli invarianti di ADR-0001 restano tutti.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Core |
| **Layer** | Foundation (estende ADR-0001) |
| **Knowledge Risk** | LOW — TypeScript puro, nessuna API del browser o di three.js |
| **References Consulted** | `docs/engine-reference/web/VERSION.md` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | Le partite delle modalità esistenti identiche mossa per mossa prima e dopo (1080 partite, seed 1–20, ogni Regolamento × tema); stesso hash finale nei tre browser e in Node, anche per una partita coop |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (regista deterministico), ADR-0002 (validatore), ADR-0004 (Modalità e Regolamenti), ADR-0009 e ADR-0013 (rete: versione del protocollo) |
| **Enables** | La modalità cooperativa (GDD 35); ogni modalità futura con più "voci" del regista; il ghost (sistema 33) rigioca anche gli attori senza codice nuovo |
| **Blocks** | — (già costruito) |
| **Ordering Note** | Da tenere presente prima del ghost replay (Alpha): il replay deve conoscere `actorPresence` e le azioni con bersaglio |

## Context

### Problem Statement
La modalità cooperativa (GDD 35) ha tre "nemici o aiutanti" che agiscono da soli: la
piena, la volpe e il contadino, ognuno con il suo ritmo, i suoi eventi e i suoi
attributi (il livello dell'acqua). Il regista di ADR-0001 aveva una sola presenza e
un solo gruppo di eventi, nel blocco `director` del regolamento.

### Current State
Prima: `rules.director = { presence: { chance, every_loops, group } }`, un'entità
`director` con i suoi attributi, la voce di log `directorPresence`.

### Constraints
- Il determinismo di ADR-0001: un solo generatore, solo interi e id nel log, nessun orologio.
- Chi ospita è l'unica autorità; gli ospiti rigiocano il log (ADR-0009, ADR-0013).
- La classica e la Sprint non devono cambiare gioco.
- I pack esistenti, privati compresi, devono ancora caricarsi.

### Requirements
- Più attori, ognuno con presenza propria (`per: player_loop` o `round`, `from_round`).
- Attributi per attore; un evento che cambia l'attributo di un altro attore.
- Un ordine di estrazione fisso tra attori, uguale su ogni macchina.

## Decision

1. **`actors` nel regolamento**, una lista; ogni attore `{ id, name, icon, color?,
   presence?, group, from_round? }` è l'entità `actor:<id>` (GDD 35 regola 1).
2. **Ordine di lista = ordine di valutazione**: allo stesso punto estrae prima il
   primo, e il suo evento entra prima in coda (regola 2). Poi caselle in ordine di
   numero, giocatori in ordine di posto (regola 29).
3. **Estrazioni indipendenti**: ogni attore tira la sua presenza (regola 4).
4. **Il soggetto dell'evento è l'attore**: un `attribute` senza bersaglio cambia
   l'attore; con `actor` cambia un altro attore (regole 5–6).
5. **Log**: `directorPresence` diventa `actorPresence { actor, presence, fired,
   launched }`; le voci nuove `tileState { tile, state }` e `teamResult { won }` hanno
   solo interi e id (regola 30).
6. **Azioni con bersaglio**: `{ option, target }`, accettate solo se il bersaglio è
   ammesso; altrimenti rifiutate come un'azione fuori fase (regola 31).
7. **Versione**: il protocollo sale a **6** e la versione del gioco con lui; un ospite
   con la versione vecchia è rifiutato con `version` (regola 32).
8. **Compatibilità**: un blocco `director` si carica come l'attore `director` "Il
   regista" con l'avviso `director_renamed`; `director` e `actors` insieme sono un
   errore `director_and_actors` (regola 9).

### Architecture Diagram

```
round / loop end ──► per ogni attore, in ordine di lista
                        presenza? ──rng──► actorPresence {actor, fired}
                                              │ fired
                                              ▼
                     coda del regista ◄── loop evento (soggetto: actor:<id>)
                     (turni e attori nella stessa coda, un solo rng)
```

### Key Interfaces
- `Rules.actors: Actor[]` e `RulesetDef.actors` in `src/game/pack/schema.ts`.
- `GameEvent` `actorPresence`, `tileState`, `teamResult` in `src/game/director/index.ts`.
- `PROTOCOL_VERSION = 6` in `src/game/net/protocol.ts`.

### Implementation Guidelines
- Nessun attore ha un generatore suo: tutte le estrazioni passano da quello del regista.
- Un attore nuovo si aggiunge solo con dati (pack), mai con codice per-attore.
- Il disegno di un attore (la statua della volpe, GDD 35 regole 27g–27j) non entra nel log né nell'hash.

## Alternatives Considered

### Alternative 1: Più blocchi `director` con nomi diversi
- **Description**: `director`, `director2`… nel regolamento.
- **Pros**: nessun cambio di nome nel log.
- **Cons**: un numero fisso di voci, nessun ordine dichiarato, attributi mescolati.
- **Rejection Reason**: non scala e l'ordine di estrazione resterebbe implicito.

### Alternative 2: Attori come processi o peer indipendenti
- **Description**: ogni attore con un suo ciclo e un suo generatore.
- **Pros**: modelli separati.
- **Cons**: più generatori da tenere allineati tra macchine, ordine non garantito.
- **Rejection Reason**: rompe ADR-0001 (un solo generatore, una sola coda).

## Consequences

### Positive
- La coop (GDD 35) si costruisce quasi tutta con dati.
- La classica e la Sprint restano identiche mossa per mossa (1080 partite confrontate).
- Un pack nuovo può avere tutti gli attori che vuole.

### Negative
- Il nome della voce di presenza cambia: cambiano gli hash e la versione del protocollo; i log salvati prima non sono confrontabili con i nuovi.
- Un pack con ancora `director` mostra un avviso finché non passa ad `actors`.

### Neutral
- Il regista della classica ora si chiama "Il regista" anche nei dati.

## Risks

| Rischio | Probabilità | Impatto | Mitigazione |
|---|---|---|---|
| Due macchine estraggono in ordine diverso | Bassa | Alta (desincronizzazione) | Ordine di lista fisso; test di determinismo su tre browser anche in coop; e2e online coop |
| Il ghost replay ignora le voci nuove | Media | Media | Ordering Note sopra: il ghost (Alpha) si progetta su questa ADR |

## GDD Requirements Addressed

| GDD System | Requirement | How This ADR Addresses It |
|---|---|---|
| `design/gdd/coop-mode.md` | Regole 1–9 (attori) | Decisione 1–4 e 8 |
| `design/gdd/coop-mode.md` | Regole 28–33 (online e determinismo) | Decisione 2, 5, 6, 7 |
| `design/gdd/coop-mode.md` | AC-02 (le modalità esistenti identiche mossa per mossa) | Verification Required |

## Performance Implications
- **CPU**: un'estrazione in più per attore a ogni punto di presenza: trascurabile.
- **Memory**: una mappa di attributi per attore.
- **Load Time**: nessuno.
- **Network**: nessuno in più (si inviano azioni, non stati).

## Migration Plan
Fatta il 2026-12-22: il pack openoca è passato ad `actors`; i pack con `director` si caricano con l'avviso. Gli hash fissati nei test sono stati ri-fissati, controllando che i log senza hash fossero identici.

## Validation Criteria
- 1080 partite delle modalità esistenti identiche mossa per mossa (AC-02).
- `determinism.spec.ts`: classica e coop, seed 7, stesso hash in Node e nei tre browser.
- `online.spec.ts`: una partita coop tra due browser finisce sullo stesso hash.

## Related
- ADR-0001 (regista deterministico): questa ADR lo estende, non lo sostituisce.
- `design/gdd/coop-mode.md` (GDD 35).
