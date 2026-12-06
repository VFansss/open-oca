# Story 007: I testi dei pack si vedono come testo, mai come HTML

> **Epic**: Formato dei pack e validazione
> **Status**: Blocked — BLOCKED: decisione aperta su come la build riceve un pack con testo ostile (un pack di prova incluso nella build e scelto con `?pack=`, escluso dalla build di rilascio; oppure un controllo solo sul codice). I pack sono incorporati al momento della build, non si caricano da fuori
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

- [ ] Con un pack che ha `<b>ciao</b>` come nome della partita, nel titolo di un evento, nel testo di una opzione e nel nome di un attributo, la schermata di scelta del pack/lobby, la card dell'evento e la lista giocatori mostrano i caratteri `<b>` letterali; nessun elemento `<b>` compare nel DOM di queste superfici
- [ ] Un test d'integrazione (Playwright) apre la build in un file con quel pack e verifica il testo e l'assenza dell'elemento; vive in `tests/integration/`
- [ ] Uno screenshot per ognuna delle tre superfici è conservato in `production/qa/evidence/` e aperto a mano prima di chiudere la storia

---

## Implementation Notes

*Derived from ADR-0002 Implementation Guidelines:*

**Prima di partire serve una decisione dell'utente** (per questo la storia è Blocked): i pack sono incorporati nella build (`?pack=<id>` sceglie tra quelli inclusi), quindi un test di integrazione non può passare un pack con `<b>ciao</b>` dall'esterno. Le strade: (a) un pack di prova incluso nella build e scelto con `?pack=`, escluso dalla build di rilascio; (b) niente prova nel browser, solo un test sul codice che ogni `innerHTML` di `src/ui` passa i testi da `esc()` e un test di `esc()` su tutti i caratteri pericolosi; (c) caricare pack da fuori, che è il GDD 3 e arriva dopo. Con la decisione, riscrivi il secondo e il terzo criterio per la strada scelta. Se una superficie mostra `<b>` come elemento, correggila e annota quale. Lo scarto tra `esc()` in `innerHTML` e la regola `textContent` dell'ADR va scritto nelle note di chiusura per `/architecture-review`.

---

## Out of Scope

- Riscrivere tutta la UI per `textContent` (solo se un test trova un buco)
- Altre lingue e traduzioni (GDD 5)

---

## Files

- `tests/integration/boot.spec.ts` (o un nuovo file `pack-text.spec.ts` accanto) 
- `src/ui/hud.ts` (solo se una superficie lascia passare l'HTML)
- `production/qa/evidence/pack-format-ac11-*.png`

---

## QA Test Cases

**Verifica manuale:**

- **AC-3**: i tre screenshot mostrano `<b>ciao</b>` come testo
  - Setup: build in un file aperta con il pack di prova
  - Verify: card, lista giocatori e schermata del pack con i caratteri `<b>` visibili
  - Pass condition: nessun grassetto, nessun testo mancante, i caratteri `<` e `>` si leggono

---

## Test Evidence

**Story Type**: UI
**Required evidence**: un screenshot per ogni schermata toccata in `production/qa/evidence/`, più il test Playwright

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None
