# ADR-0007: Formato della localizzazione — tabelle JSON piatte per lingua, inglese come base, traduzioni dei pack in file affiancati

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (scritto in autonomia su richiesta dell'utente del 2026-12-13: descrive il formato costruito nell'MVP e la regola "il gioco è scritto in inglese" del 2026-12-12)

## Decision Makers
Utente (inglese come lingua del gioco, italiano come traduzione, 2026-12-12), Claude (stesura)

## Summary
Ogni testo per il giocatore viene da una **tabella piatta** `chiave → testo` in
`data/ui_strings_<lingua>.json` (interfaccia) e `data/pack_problems_<lingua>.json`
(problemi dei pack). Le variabili si scrivono `{nome}` e si sostituiscono una volta
sola. **L'inglese è la base**: la sua tabella ha ogni chiave e copre quelle che
manca un'altra lingua. I testi dei **pack** sono del pack: un testo è una stringa
nella lingua predefinita del pack o un oggetto `{ "en": …, "it": … }`, e un file
`<file>.<lingua>.json` accanto a `<file>.json` porta le traduzioni con la stessa
forma. La lingua è quella salvata, altrimenti quella del browser se c'è la tabella,
altrimenti l'inglese.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — TypeScript 7.0.2, Vite 8.3.4 (import JSON) |
| **Domain** | Core (testi) |
| **Layer** | `src/game/i18n/` (puro), `src/game/pack/translate.ts`, `text.ts` |
| **Knowledge Risk** | LOW — solo JSON importati da Vite e `String.replace` |
| **References Consulted** | `design/gdd/localization.md` (GDD 5), `pack-format.md` (regole 3, 3b), `src/game/i18n/index.ts`, `src/game/pack/translate.ts`, `CLAUDE.md` (sezione Language) |
| **Post-Cutoff APIs Used** | Nessuna |
| **Verification Required** | Ogni chiave inglese esiste in ogni tabella e ogni `{variabile}` coincide (`tests/unit/game/i18n/keys.test.ts`); i file `.it.json` dei pack si fondono senza chiavi sconosciute |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0002 (validatore: i file di traduzione si fondono prima del controllo di forma); ADR-0003 (il traduttore è puro, iniettato) |
| **Enables** | Nuove lingue con un file per tabella; pack tradotti dalla community |
| **Blocks** | Nessuno |
| **Ordering Note** | Prenotato in `architecture.md` come "Formato delle tabelle di localizzazione (GDD 5)" |

## Context

### Problem Statement
Il gioco nasce in italiano ma va scritto in inglese (codice, dati, pack, test) con
l'italiano come traduzione; i pack della community portano testi propri.

### Constraints
- Nessuna stringa per il giocatore nel codice (`.claude/rules/ui-code.md`).
- `src/game` è puro: niente fetch delle tabelle, si importano nella build.
- Un buco di traduzione non deve rompere la partita in produzione, ma deve farsi sentire nei test.

## Decision

1. **Tabelle piatte** per area (`ui_strings`, `pack_problems`), una per lingua; le
   chiavi sono in inglese snake_case (`room_copy`, `join_bad_invite`).
2. **Variabili `{nome}`**, sostituite una volta: un valore inserito non si rilegge
   come segnaposto (AC-10 del GDD 5).
3. **Base inglese:** `Translator(table, base, strict)` cerca nella tabella, poi
   nella base. `strict` (sviluppo e test) lancia su chiave o variabile mancante;
   in produzione mostra la chiave e va avanti.
4. **Ordine di lavoro:** una stringa nuova va prima nell'inglese, poi
   nell'italiano (CLAUDE.md, "Language").
5. **Testi dei pack:** `Text = string | Record<lingua, string>`; i file
   `<file>.<lingua>.json` hanno la stessa forma con soli testi e si fondono nel
   file base prima della validazione (`translate.ts`); una chiave che non esiste
   nella base è un problema (`translation_unknown_key`). Si legge con
   `textIn(text, lingua, lingua_predefinita_del_pack)`.
6. **Scelta della lingua:** `pickLanguage(salvata, browser, tabelle)`. Un
   controllo nel browser la sceglie con la lingua del browser o con l'impostazione salvata.

### Key Interfaces
```ts
new Translator(table, base?, strict?).t(key, vars?)     // src/game/i18n
pickLanguage(saved, browser, tables): string
textIn(text: Text, lang, packDefault): string           // src/game/pack/text.ts
translationOf(path) → { base, lang } | null             // src/game/pack/translate.ts
```

## Alternatives Considered
- **ICU MessageFormat / i18next:** plurali e generi ricchi, ma una dipendenza in `game/` e un formato più difficile per chi traduce; i plurali che servono sono chiavi separate (`lobby_events_one`).
- **Gettext (.po):** strumenti maturi ma un parser in più e nessun vantaggio per due lingue.
- **Testi dei pack solo inline `{en, it}`:** scomodo da tradurre; i file affiancati lasciano il file base leggibile.

## Consequences

### Positive
- Aggiungere una lingua è aggiungere file; i test trovano chiavi e variabili mancanti.
- I traduttori lavorano su JSON piatti.

### Negative
- Plurali e generi complessi richiedono chiavi in più.
- Le tabelle entrano nella build intera (oggi poche decine di KB).

### Risks
- Lingue da destra a sinistra non previste (layout).

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| localization.md (GDD 5) | Regole 1–3, AC-10 | Decisioni 1–3, 6 |
| pack-format.md | Regole 3, 3b | Decisione 5 |

## Performance Implications
Trascurabili: lookup in un oggetto, tabelle già in memoria.

## Migration Plan
Nessuna: descrive il codice esistente.

## Validation Criteria
`tests/unit/game/i18n/` (chiavi, variabili, fallback), `tests/unit/game/pack/translate.test.ts`.

## Related Decisions
ADR-0002, ADR-0003.
