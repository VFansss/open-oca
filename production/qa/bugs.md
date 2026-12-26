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
| BUG-005 | S3 | I comandi del gamepad non funzionano (tasti e croce). **Da riprovare sul dispositivo**: il 2026-12-26 il gamepad è stato rifatto (GDD 24 regola 7), legge la croce anche dagli assi, come la danno alcuni controlli integrati, e le Opzioni dicono che cosa vede il browser. Due cause possibili, non provate: la croce data come assi, o la pagina in http, a cui Firefox non dà i gamepad | Retroid Pocket 6, controlli integrati, nel browser (gioco servito da `build.py serve --lan --cloud`, in http) | utente, 2026-12-13 |

## Chiusi

| Id | Gravità | Che cosa | Commit | Test |
|---|---|---|---|---|
| BUG-006 | S3 | In alcune carte Spazio e Invio non facevano niente: quelle con delle risposte, dove nessuna era in focus. Ora il primo tasto evidenzia la prima risposta e il secondo la dà | il commit "feat: the whole game is played with a gamepad…" (2026-12-26) | e2e `gamepad.spec.ts` "with the keyboard: the arrows move the focus, Enter and Space mark an answer…" |
| BUG-016 | S3 | Sul Retroid (853×480) il registro degli eventi copriva i secondi di una domanda del quiz. Ora si fa da parte, come con le carte a più scelte. Trovato guardando gli screenshot del gamepad | lo stesso commit | e2e `quiz.spec.ts` "on a handheld the log leaves the question its countdown…", visto fallire |
| BUG-017 | S4 | Nella stanza aperta sopra la partita i segni "TU" e "ORA" si vedevano sopra il pannello: non aveva un livello, come il menu. Trovato guardando gli screenshot del bando | lo stesso commit | e2e `online.spec.ts` "the host bans a guest…" (il segno è coperto) |
| BUG-018 | S3 | Su un telefono largo 307 px (OnePlus, Firefox) i riquadri di "Gioca online" uscivano dal pannello e dallo schermo: la colonna non scendeva sotto la larghezza del campo del codice. Lo stesso, più in piccolo, nella scelta della modalità, nella riga "Indietro / Gioca", nella tendina dei posti, nei Crediti e nella stanza sopra la partita. Il controllo esistente guardava solo i bordi dei pannelli, a 360 px, e girava in inglese (`lang=it` nell'indirizzo non esiste) | il commit "fix: on a narrow phone nothing leaves its panel" (2026-12-26) | e2e `accessibility.spec.ts` "…every panel stays inside the screen and holds what is in it…" e `online.spec.ts` "on a narrow phone in Italian…", visti fallire |
| BUG-007 | S3 | Su Edge desktop musica e suoni non partono (su Firefox sì, stesso amico). Mitigazione: ogni gesto riprova il contesto audio e la musica. Riprovato dall'utente il 2026-12-25: non riproducibile, chiuso | — (mitigazione del 2026-12-14) | prova a mano |
| BUG-012 | S3 | Il "TU" accanto alla riga del giocatore si vedeva sopra le card (e i loro modali): la card non aveva un livello sopra i segni. Trovato sul Retroid (M-13) | il commit "fix: on a handheld the card leaves the choices free…" (2026-12-25) | e2e `coop.spec.ts` "a card covers the YOU tag…", visto fallire prima della correzione |
| BUG-013 | S2 | Su uno schermo basso e largo (Retroid, 853×480) la card stava al centro e copriva le scelte nella zona delle azioni, a destra: le risposte della card lì stanno solo in quella zona. Ora la card va nello spazio a sinistra | lo stesso commit | e2e `coop.spec.ts` "on a short wide screen (a handheld)…", visto fallire |
| BUG-014 | S3 | Sullo stesso schermo il registro degli eventi era nascosto, come su un telefono, anche se c'è posto. Ora c'è, più basso, e si fa da parte quando ci sono due scelte o più | lo stesso commit | lo stesso e2e, visto fallire ("hidden") |
| BUG-015 | S3 | Sul telefono, con molte figure, "Fatto" nella scelta della pedina finiva sotto le barre del browser, senza spazio sotto: la finestra usava `100vh`. Ora `100dvh` e "Fatto" resta in vista in fondo alla finestra | lo stesso commit | screenshot (le barre del browser non esistono in un browser senza testa) |
| BUG-001 | S4 | I test e2e dei temi di notte a volte trovavano testi a basso contrasto con tutta la suite (fantasy, giappone): misuravano a metà della transizione CSS di 0,4 s dei colori, che va in tempo reale mentre il test fa avanzare solo il tempo del gioco | il commit "fix: the interface writes markup only through the html tag" (2026-12-12) | `lowContrast` aspetta la fine delle transizioni; 15/15 con 6 processi in parallelo |
| BUG-002 | S2 | Un nome di giocatore con markup (`<b>ciao</b>`) diventava HTML vero nel dettaglio della timeline ("Turno di …") e nella card letta per un altro giocatore: l'HUD usava `innerHTML` con un `esc()` a mano, dimenticato lì | il commit "fix: the interface writes markup only through the html tag" (2026-12-12) | e2e "a player named <b>ciao</b> reads as text…", visto fallire sulla build vecchia; `html-sinks.test.ts` |
| BUG-003 | S3 | Invio premuto subito dopo "Torna al menu principale" a volte non apriva la lobby: il pulsante nascosto restava a fuoco fino al rendering successivo, e Invio veniva scartato (era la causa di performance AC-09 instabile) | 82c0359 "fix: Enter right after leaving a match opens the lobby" | e2e "Enter right after \"Back to the main menu\" opens the lobby, even before the next render", visto fallire prima della correzione |
| BUG-004 | S3 | La riga del giocatore passava alla casella d'arrivo appena la pedina partiva, non quando arrivava (HUD AC-05, Ritmo AC-06): il `moved` si applicava all'inizio del suo cammino. Trovato dall'audit degli AC (`production/qa/gdd-ac-audit-2026-12-12.md`) | il commit "fix: a player row shows the new tile when the pawn arrives" (2026-12-12) | e2e "a player row keeps the tile it left while the pawn walks…", visto fallire prima della correzione ("Tile 5" a metà cammino); `shown-rows.test.ts` "ShownRows" |
| BUG-011 | S2 | Su desktop i pulsanti di una carta non stavano più nella carta, solo in basso a destra: la correzione per il telefono del 2026-12-14 (HUD regola 5) valeva per tutti gli schermi. Trovato nel playtest del 2026-12-14 | il commit "fix: on a wide screen a card's answers are back in the card" (2026-12-14) | e2e "on a wide screen the answers to a card are in the card and in the action zone…" e "a card to read has \"Next\" in both places on a wide screen…", visti fallire prima della correzione |
| BUG-008 | S2 | Online, se un amico rispondeva subito alla sua carta, sugli altri schermi la carta non si vedeva: spariva solo il denaro. La carta aspettava la risposta con durata 0 e la scelta (o l'OK) di un altro dispositivo teneva lo schermo 0,4 s. Ora la scelta di un altro dispositivo tiene carta e scelta per il loro tempo di lettura, e online una carta da confermare resta 7 s su tutti gli schermi (GDD 6 regola 8e) | il commit "fix: online a card someone answered at once is still seen" (2026-12-14) | `match-controller.test.ts` "a card a human answers, online", visto fallire prima della correzione |
| BUG-009 | S3 | Un ospite tornato alla stanza prima di chi ospita poteva premere "Alzati" o cambiare posto, ma non succedeva niente finché chi ospita non tornava: per lui la partita era ancora in corso | il commit "feat: protocol 4, the room tells the host's choice and the start countdown" (2026-12-14) | `session.test.ts` "a guest knows the host is still on the last match…", visto fallire; e2e `online.spec.ts` "a guest sees the host choice live…" |
| BUG-010 | S3 | Chi era nella stanza non vedeva la Modalità e il Ruleset scelti da chi ospita finché la partita non partiva: la stanza non li diceva | il commit "feat: protocol 4, the room tells the host's choice and the start countdown" (2026-12-14) | `session.test.ts` "the room tells the guests the lobby's choice…", visto fallire; e2e `online.spec.ts` |
