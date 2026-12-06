# Tempo di validazione di un pack completo — 2026-12-06

Storia: `production/epics/pack-format/story-006-validation-time-measure.md`
GDD: `design/gdd/pack-format.md` AC-28 · ADR-0002, Performance Implications
Procedura: `node tools/qa/validate-time.mjs` (50 validazioni di `assets/openoca/packs/openoca/`,
dai file già letti alla lista dei problemi; firme e colori compresi, zip escluso)

## Node (PC di sviluppo)

| Campo | Valore |
|---|---|
| Data | 2026-12-06 |
| Versione del gioco | 0.1.0 |
| Node | v26.13.1 |
| Pack | openoca, 7 file, 18.624 byte; valido, 0 problemi |
| Primo avvio (a freddo) | 33,84 ms |
| Mediana (49 lanci a caldo) | 2,86 ms |
| Massimo a caldo | 8,03 ms |
| Massimo complessivo | 33,84 ms (il primo avvio) |

Il primo avvio paga la compilazione JIT del validatore e di Zod: è il tempo che vede un
giocatore che apre un link, ed è comunque un terzo del budget.

## OnePlus Nord 2

**NOT ASSESSED** — il telefono non era disponibile a questa misura. Il criterio "meno di
100 ms su telefono" (AC-28) resta aperto, non superato.

La pagina non ha un modo già esistente per lanciare la sola validazione dalla console
(`window.game.check` espone solo rng e hash della partita), e la storia vieta di
aggiungere codice di gioco per misurarla. Via possibile per chi ha il telefono: aprire
`dist-single/index.html` con il debug remoto di Chrome e registrare un profilo
Performance del caricamento, leggendo il tempo di `validatePack` nella traccia.
