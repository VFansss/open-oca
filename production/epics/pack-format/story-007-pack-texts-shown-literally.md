# Story 007: I testi dei pack si vedono come testo, mai come HTML

> **Epic**: Formato dei pack e validazione
> **Status**: Complete
> **Layer**: Foundation
> **Type**: UI
> **Estimate**: M
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/pack-format.md` (regola 3, testi; AC-11)
**Requirement**: `TR-pack-format-???` — nessuna voce del registro copre la presentazione dei testi (ADR-0002, Implementation Guidelines)

**ADR Governing Implementation**: ADR-0002: Validatore dei pack
**ADR Decision Summary**: i testi dei pack non finiscono mai in `innerHTML` o simili: la presentazione usa solo `textContent`. Vale per tutto il codice, non solo per il validatore.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: MEDIUM
**Engine Notes**: nessuna API nuova. `src/ui/hud.ts` costruisce molto DOM con `innerHTML` e protegge i testi con `esc()` (17 usi di `innerHTML`): è equivalente nell'effetto ma non è la regola scritta nell'ADR. Questa storia dimostra l'effetto sulle superfici che mostrano testo di un pack e annota lo scarto con la lettera dell'ADR (non lo risolve cambiando decisione: serve eventualmente un ADR nuovo).

**Control Manifest Rules (this layer)**:
- Required: i testi dei pack si mostrano solo con `textContent` (vale per tutto il codice)
- Forbidden: mettere testi dei pack in `innerHTML` o simili
- Required: tutto il testo per il giocatore passa dal sistema di localizzazione, nessuna stringa fissa nel codice UI

---

## Acceptance Criteria

*From GDD `design/gdd/pack-format.md` (AC-11), scoped to this story:*

- [ ] `hook.ts` accetta, come `GAME_CLOCK`, una modifica dei file del pack iniettata da un controllo prima dell'avvio (`window.GAME_PACK_PATCH`: riceve i file del pack incorporato e restituisce quelli da validare); senza modifica il gioco valida il pack incorporato come oggi, e la modifica passa dal validatore vero (un testo non valido dà la schermata d'errore)
- [ ] Con openoca modificato così che il nome del pack, il titolo e un'opzione di un evento e il nome di un attributo valgano `<b>ciao</b>`, il menu e i crediti, la card dell'evento e la lista giocatori mostrano i caratteri `<b>` letterali, e nessun elemento `<b>` compare nel DOM di queste superfici; lo verifica un test Playwright in `tests/integration/`
- [ ] Uno screenshot per ognuna delle tre superfici è conservato in `production/qa/evidence/` e aperto a mano prima di chiudere la storia

---

## Implementation Notes

*Derived from ADR-0002 Implementation Guidelines:*

Decisione dell'utente (2026-12-06): niente pack di prova su disco; il test carica openoca e ne cambia i testi in memoria. I pack sono incorporati nella build (`?pack=<id>` sceglie tra quelli inclusi), quindi serve un aggancio: in `hook.ts`, accanto a `GAME_CLOCK` e `GAME_AUDIO`, una funzione opzionale `window.GAME_PACK_PATCH` che un controllo imposta con `page.addInitScript`; `main.ts` la applica a `bundledPackFiles(packId)` prima di `validatePack`. Il pack modificato passa così dal validatore come un pack vero. Nel test, la funzione decodifica i JSON da modificare (nel codice del test `JSON.parse` è ammesso: la regola vale per `src/game/`), cambia i testi e li ricodifica. I giocatori non vedono niente di tutto questo, come per il resto di `hook.ts`. Se una superficie mostra `<b>` come elemento, correggila e annota quale. Lo scarto tra `esc()` in `innerHTML` e la regola `textContent` dell'ADR va scritto nelle note di chiusura per `/architecture-review`.

---

## Out of Scope

- Riscrivere tutta la UI per `textContent` (solo se un test trova un buco)
- Altre lingue e traduzioni (GDD 5)

---

## Files

- `src/hook.ts` (`GAME_PACK_PATCH`, con il suo commento in testa al file)
- `src/main.ts` (applica la modifica prima della validazione)
- `tests/integration/boot.spec.ts` (o un nuovo file `pack-text.spec.ts` accanto)
- `src/ui/hud.ts` (solo se una superficie lascia passare l'HTML)
- `production/qa/evidence/pack-format-ac11-*.png`

---

## QA Test Cases

**Verifica manuale:**

- **AC-3**: i tre screenshot mostrano `<b>ciao</b>` come testo
  - Setup: build in un file aperta dal test, con openoca modificato da `GAME_PACK_PATCH`
  - Verify: card, lista giocatori e schermata del pack con i caratteri `<b>` visibili
  - Pass condition: nessun grassetto, nessun testo mancante, i caratteri `<` e `>` si leggono

---

## Test Evidence

**Story Type**: UI
**Required evidence**: un screenshot per ogni schermata toccata in `production/qa/evidence/`, più il test Playwright

**Status**: [x] `tests/integration/boot.spec.ts` (AC-11), screenshot `production/qa/evidence/pack-text-literal-{lobby,credits,match}-2026-12-06.png`, aperti a mano

## Completion Notes

- Nessuna superficie mostrava `<b>` come elemento: lobby, crediti, card e lista giocatori fanno già l'escape. Il test fallisce se si toglie `esc()` dalla card (visto fallire, poi ripristinato).
- Il menu principale non mostra il nome del pack: la superficie "menu" è la riga Pack della lobby.
- Per `/architecture-review`: l'HUD scrive con `innerHTML` più `esc()`, non con `textContent` come chiede ADR-0002. Il risultato per il giocatore è lo stesso; lo scarto va deciso (aggiornare l'ADR o il codice).

---

## Dependencies

- Depends on: None
- Unlocks: None
