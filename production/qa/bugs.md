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

## Chiusi

| Id | Gravità | Che cosa | Commit | Test |
|---|---|---|---|---|
| BUG-001 | S4 | I test e2e dei temi di notte a volte trovavano testi a basso contrasto con tutta la suite (fantasy, giappone): misuravano a metà della transizione CSS di 0,4 s dei colori, che va in tempo reale mentre il test fa avanzare solo il tempo del gioco | il commit "fix: the interface writes markup only through the html tag" (2026-12-12) | `lowContrast` aspetta la fine delle transizioni; 15/15 con 6 processi in parallelo |
| BUG-002 | S2 | Un nome di giocatore con markup (`<b>ciao</b>`) diventava HTML vero nel dettaglio della timeline ("Turno di …") e nella card letta per un altro giocatore: l'HUD usava `innerHTML` con un `esc()` a mano, dimenticato lì | il commit "fix: the interface writes markup only through the html tag" (2026-12-12) | e2e "a player named <b>ciao</b> reads as text…", visto fallire sulla build vecchia; `html-sinks.test.ts` |
