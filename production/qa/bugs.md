# Bug aperti

> La lista dei bug da correggere (decisione dell'utente 2026-12-12). La milestone MVP
> chiede **nessun bug S1 o S2 aperto**: se le righe S1 e S2 sono vuote, quel criterio è ok.
> Un bug corretto esce dalla tabella e va in "Chiusi", con il commit che lo corregge
> e il test che l'avrebbe preso (`.claude/rules/test-standards.md`).

## Gravità

| | Che cosa vuol dire |
|---|---|
| **S1** | Il gioco si blocca, perde la partita o non si apre |
| **S2** | Una regola sbagliata, una schermata inutilizzabile, un testo del pack che diventa codice |
| **S3** | Si gioca, ma qualcosa si vede o funziona male |
| **S4** | Cosmetico, o solo nei test e negli strumenti |

## Aperti

| Id | Gravità | Che cosa | Dove | Trovato |
|---|---|---|---|---|
| BUG-001 | S4 | Il test e2e "the fantasy theme … by day and by night" a volte trova testi a basso contrasto di notte quando gira con tutta la suite (passa 3 volte su 3 da solo): la foto arriva prima che la scena finisca di passare alla notte | `tests/integration/boot.spec.ts`, test dei temi | 2026-12-12 |

## Chiusi

| Id | Gravità | Che cosa | Commit | Test |
|---|---|---|---|---|
