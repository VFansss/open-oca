# ADR-0011: Le playlist sono un file del pack fuori dal regista; la seconda mappa è un Mode

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (scritto con il codice, su richiesta dell'utente del 2026-12-13)

## Decision Makers
Utente ("la seconda mappa è un altro gamemode e ruleset con le sue info; come le playlist di un gioco come COD"), Claude (stesura)

## Summary
Una seconda mappa è un altro **Mode** con i suoi **Ruleset** (ADR-0004, nessun
formato nuovo). Più partite in fila sono una **playlist**: `playlists/<id>.json`
con un ordine (`sequence` o `shuffle`) e voci `{ ruleset, theme? }`. Il
validatore la risolve in `Pack.playlists`; la lobby la sceglie; tra una partita e
l'altra la pagina passa alla voce dopo. Ogni partita resta una partita normale
con il suo record e il suo codice setup: la playlist non entra nel regista né
nell'hash.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — TypeScript 7.0.2 |
| **Domain** | Core (formato) / UI |
| **Layer** | `src/game/pack` (schema e validazione), `src/play/match-playlist.ts` (puro), `src/main.ts` e `src/ui/hud.ts` (lobby e risultati) |
| **Knowledge Risk** | LOW |
| **References Consulted** | `design/gdd/modes-rulesets.md` (regole 20–30), ADR-0004, ADR-0009 |
| **Post-Cutoff APIs Used** | Nessuna |
| **Verification Required** | `tests/unit/game/pack/playlists.test.ts`, `tests/unit/play/match-playlist.test.ts`, `tests/integration/playlist.spec.ts`; log delle partite di controllo invariati (GDD 14 AC-18) |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0002 (validatore), ADR-0004 (libreria del pack, Mode e Ruleset) |
| **Enables** | Rotazioni di mappe e temi; il "tour dei temi" |
| **Blocks** | Nessuno |
| **Ordering Note** | Chiude la domanda aperta "Rotazioni" del GDD 14 |

## Context

### Problem Statement
Il GDD 14 lasciava aperto dove mettere le rotazioni (nel Mode o nel Ruleset).
L'utente vuole una seconda mappa e una sequenza di partite come le playlist dei
giochi online.

## Decision

1. **Seconda mappa = Mode.** openoca aggiunge il Mode `sprint` (40 caselle) con
   i Ruleset `sprint` e `night-run`. I temi nominano le caselle per tabellone con
   `texts.boards.<id>` (GDD 32 regola 12b), perché un numero di casella vale per
   un tabellone solo.
2. **Playlist = file a parte**, non chiave di Mode o Ruleset: una playlist
   attraversa più Mode. Validazione: Ruleset esistente, tema permesso, giocatori
   con un'intersezione.
3. **Fuori dal regista.** La playlist vive nella pagina (`PlaylistRun`): il
   regista gioca una partita alla volta. Nessun record di playlist.
4. **Ordine sparso deterministico nei controlli:** il generatore è passato da
   fuori (`?manual` usa un seed fisso).
5. **Online:** chi ospita riavvia con `HostSession.start` sulla stessa stanza;
   gli ospiti ricevono il nuovo record (ADR-0009).
6. **Temi a caso (2026-12-27).** Una voce senza tema ne riceve uno sorteggiato
   nella pagina di chi ospita (`PlaylistRun.worn`: quelli già visti), prima di
   creare la partita: il tema è nel record come se fosse stato scelto, quindi
   né il regista né gli ospiti sanno del sorteggio. Formato invariato.

## Alternatives Considered
- **`rotation` nel Ruleset:** un Ruleset sta su un Mode solo; non può ruotare mappe.
- **Una "meta-partita" nel regista:** un record più complesso per nessun
  vantaggio; ogni partita è già riproducibile da sola.

## Consequences

### Positive
- Nuove mappe e rotazioni senza codice: solo file del pack.
- Le partite di una playlist si rigiocano una per una.

### Negative
- L'hash del pack cambia con ogni file nuovo (si rifissa l'hash del controllo;
  le voci del log restano uguali, AC-18).
- I nomi a tema delle caselle dello sprint sono ancora da scrivere.

### Risks
- Una playlist con Ruleset di limiti diversi restringe la lobby al loro incrocio.

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| modes-rulesets.md (GDD 14) | Regola 30, AC-14–AC-18; domanda "Rotazioni" | Decisioni 1–5 |
| themes.md (GDD 32) | Regola 12b | Decisione 1 |

## Performance Implications
Nessuna sul frame; la validazione aggiunge pochi file.

## Migration Plan
Nessuna: un pack senza `playlists/` ha una mappa vuota.

## Validation Criteria
I test elencati sopra.

## Related Decisions
ADR-0002, ADR-0004, ADR-0009.
