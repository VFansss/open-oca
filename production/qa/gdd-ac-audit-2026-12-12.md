# Audit dei criteri di accettazione dei GDD MVP — 2026-12-12

Milestone: `production/milestones/milestone-1-mvp.md`, criterio "ogni criterio di
accettazione dei GDD MVP verificato".

**Metodo.** Uno script elenca ogni `AC-NN` dei GDD in `design/gdd/` e cerca nei test
(`tests/**/*.ts`) il loro nome, nel titolo o nel codice di un test del GDD giusto
(`GDD n AC-NN`, o `AC-NN` in un file che nomina il GDD). Su 295 AC, 229 erano nominati
così. I 66 restanti sono stati letti uno a uno qui sotto: o un test esistente li verifica
già senza nominarli (mappato), o è stato scritto un test (nuovo), o servono una misura
sul dispositivo o una decisione (aperto). Poi un secondo passaggio ha cercato gli AC
nominati **solo in un commento**: sono intestazioni di file con i loro test, tranne
prestazioni AC-06 (sotto).

Esito: **64 dei 66 verificati** (43 da test esistenti, 21 con test nuovi o rinforzati);
1 rinviato per decisione già presa, 1 sospeso; **2 misure sul dispositivo aperte**
(sezione finale). Suite completa dopo l'audit: vedi "Esecuzione".

Legenda: **E** = test esistente · **N** = test nuovo o rinforzato oggi · **S** = screenshot
conservato in `production/qa/evidence/`.

## Bug trovato dall'audit

**HUD AC-05 / Ritmo AC-06 non erano rispettati.** La riga del giocatore passava alla
casella d'arrivo appena la pedina partiva, non quando arrivava. Corretto oggi:
`ShownRows` (`src/ui/shown-rows.ts`) tiene da parte un `moved` finché lo schermo lo
mostra; `main.ts` lo applica quando la mossa finisce. L'e2e di regressione è fallito sul
codice di prima ("Tile 5" a metà cammino invece di "Tile 0") e passa dopo. Registrato
come BUG-004 in `production/qa/bugs.md`.

## Mappatura

| GDD | AC | Evidenza |
|---|---|---|
| board (7) | AC-11 | E `director.test.ts` "S2-1: freed by a later seat…" e "S2-1: freed by an earlier seat…" |
| camera (18) | AC-02 | E `boot.spec.ts` "dragging the view shows back to focus…"; 100 px × `drag_speed` 0,008 = 0,8 rad (`data/config.json`) |
| camera | AC-03 | N stesso e2e, ora con il ritorno entro 60 passi (1 s) invece di 120 |
| camera | AC-04 | E `boot.spec.ts` "the camera brings the pawn… (GDD 18, AC-01, AC-04)"; S `camera-phone-focus-2026-12-06.png` |
| camera | AC-05 | N `boot.spec.ts` "a director event for everyone does not move the camera focus (GDD 18 AC-05)" |
| director (1) | AC-20 | E `tests/unit/architecture/forbidden-apis.test.ts` (nessuna API del browser in `src/game`) e `import-rules.test.ts` ("flags three outside world/"); i test del regista girano in Node |
| event-triggers (10) | AC-20 | N `triggers.test.ts` "with min_lead_loops 0, a launch in_loops 3 is the third loop after the current one"; colore e icona del gruppo: E `group-look.test.ts`, `boot.spec.ts` "an event loop shows its group…" |
| events-cards (9) | AC-05 | E `director.test.ts` "AC-12: timeout applies the default option (1), else option 0" |
| events-cards | AC-07 | N `victory-events.test.ts` "GDD 9 AC-07: event tiles reached during an all event start their events after the last pawn of the all has moved (rule 7)" |
| events-cards | AC-09 | E `director.test.ts` "threshold warning on a choice" (con 0 soldi nessuna etichetta); e2e "an option that would bankrupt its player says so on the card"; S `card-bankruptcy-warning-2026-12-06.png` |
| hud (21) | AC-01 | N `boot.spec.ts` "on an AI turn the action zone is empty; on the human turn it holds only the roll, with Space (GDD 21 AC-01, AC-03)" |
| hud | AC-02 | E `boot.spec.ts` "the answers to a card are in the card and in the action zone…"; S `answers-card-and-zone*.png` |
| hud | AC-03 | N come AC-01 |
| hud | AC-04 | E `attribute-chips.test.ts` "shows the first attributes in pack order and a +N for the rest" |
| hud | AC-05 | N (bug corretto) `boot.spec.ts` "a player row keeps the tile it left while the pawn walks…"; `shown-rows.test.ts` "ShownRows" |
| hud | AC-06 | S `actions-choice-desktop.png`, `actions-choice-phone.png`, `players-cramped-{desktop,phone}-2026-12-07.png` |
| hud | AC-07 | E `boot.spec.ts` "a player named <b>Ugo</b> reads as text…"; S `player-name-literal-2026-12-12.png` |
| hud | AC-08 | E `boot.spec.ts` "the coins in a player row change only when the screen shows the change"; `shown-rows.test.ts`; S `hud-coins-follow-screen.png` |
| hud | AC-09 | E `cramped-rows.test.ts`; `boot.spec.ts` "six players fit the players panel…"; S `players-cramped-*-2026-12-07.png` |
| localization (5) | AC-03 | E `i18n.test.ts` "AC-03: a key missing from the current table comes from the base table" (testo dell'AC aggiornato alla base `en`) |
| localization | AC-04 | E `i18n.test.ts` "AC-04: throws on a missing key or a missing placeholder value, naming them" |
| localization | AC-05 | E `i18n.test.ts` "AC-05: one and many" |
| localization | AC-06 | E `validate.test.ts` "AC-10: … a missing language falls back to it"; `translate.test.ts` "is English by default and Italian in Italian" |
| localization | AC-08 | E `validate.test.ts` "text_braces (GDD 5, rule 6 and AC-08)" |
| localization | AC-10 | E `i18n.test.ts` "AC-10: a value is inserted once…" |
| localization | AC-11 | E `boot.spec.ts` "the lobby and the pack speak Italian" (titolo corretto: diceva AC-01); browser tedesco → inglese: `i18n.test.ts` "AC-01"; S `lobby-italian-2026-12-12.png` |
| modes-rulesets (14) | AC-13 | N `bundled-pack.test.ts` "the openoca library validates in under 100 ms, cold, and on average over ten runs" (sul PC; il telefono è GDD 2 AC-28) |
| pack-format (2) | AC-20 | E `boot.spec.ts` "an invalid pack shows its problems and the game version, and no match starts"; S `pack-format-ac20-invalid-pack.png` |
| pack-format | AC-28 | **Rinviato** dopo l'MVP con la creazione dei pack (decisione 2026-12-12, milestone); misura sul PC in `evidence/pack-validation-time-2026-12-06.md` |
| pack-format | AC-31 | E `translate.test.ts` (11 test: lingue, chiave in più, `id` diverso, lingua di default) |
| pack-loading (3) | AC-11 | **Rinviato** con l'online (decisione utente 2026-12-12: "partita apribile da un link") |
| performance (27) | AC-08 | N `performance.spec.ts` "AC-08: three matches in one visit, the heap after the third is at most 10% over the one after the second" (heap via CDP, dopo una garbage collection) |
| presentation-pacing (30) | AC-01 | E `match-controller.test.ts` "a move holds the screen one hop per tile"; il dado prima: "in turbo the roll still holds for the full roll time" |
| presentation-pacing | AC-02 | E `match-controller.test.ts` "in turbo the roll still holds for the full roll time", "in turbo other holds still run faster" |
| presentation-pacing | AC-03 | E `match-controller.test.ts` "waits for the human once caught up and ignores input while playing"; `boot.spec.ts` "the human can roll only when the screen has caught up" |
| presentation-pacing | AC-04 | E `match-controller.test.ts` "skip ends the hold at once and the next event comes"; `boot.spec.ts` "a card to read has…" |
| presentation-pacing | AC-05 | E `boot.spec.ts` "the pause button stops the whole match until Resume…" (600 passi, log e attesa fermi) |
| presentation-pacing | AC-06 | N come HUD AC-05 (stesso bug, stesso test) |
| presentation-pacing | AC-07 | E `config.test.ts` "keeps every tuning value inside its own range", "gives every time a note that says what it is" |
| presentation-pacing | AC-08 | E `match-controller.test.ts` "hyperturbo"; `boot.spec.ts` "hyperturbo hides the cards…" |
| presentation-pacing | AC-09 | E `boot.spec.ts` "hyperturbo hides the cards of the turns no human plays, and the match ends sooner than in turbo" |
| rendering (17) | AC-01 | E `layout.test.ts` "places one spot per tile…"; S `theme-*-day-*.png` (64 caselle numerate a spirale) |
| rendering | AC-02 | E `match-controller.test.ts` "a move holds the screen one hop per tile" |
| rendering | AC-03 | E `match-controller.test.ts` "a jump straight to a far tile holds three hops; a walk one per tile" |
| rendering | AC-04 | S `board-pawns-share-tile-2026-12-06.png` |
| rendering | AC-05 | N `boot.spec.ts` "?cheap=1 draws with no shadows at half resolution (GDD 17 AC-05)" (`render.shadows` aggiunto allo stato dell'hook) |
| rendering | AC-06 | N `tests/unit/world/decor.test.ts` (i sei paesaggi: stesso seed, stessi posti; seed diverso, posti diversi) |
| rendering | AC-07 | E `pill.test.ts` "shows no pill for a change of zero" |
| screens (22) | AC-01 | E `boot.spec.ts` "an invalid pack shows its problems and the game version, and no match starts"; S `pack-format-ac20-invalid-pack.png` |
| screens | AC-02 | E `boot.spec.ts` "without WebGL it shows a readable error screen instead of crashing" |
| screens | AC-06 | E `boot.spec.ts` "a full match against one AI ends on the results screen…" (Invio → lobby) |
| screens | AC-07 | E `boot.spec.ts` "the main menu leads to the lobby and to the credits, and back"; S `main-menu-2026-12-06.png`, `credits-2026-12-06.png` |
| screens | AC-10 | **Sospeso** il 2026-12-12 con il caricamento da disco (e2e in `test.skip`, torna con "Da un file") |
| screens | AC-12 | E `boot.spec.ts` "the main menu opens Load a pack…"; S `load-pack-screen-{desktop,phone}-2026-12-12.png` |
| settings (25) | AC-07 | N `match-controller.test.ts` "the same match played with turbo off, on and hyper ends on the same log hash" |
| themes (31) | AC-01 | E `bundled-pack.test.ts` "GDD 32 AC-07: … all passing D2–D6" |
| themes | AC-02 | E `validate.test.ts` "AC-24: … blue at ΔE < 20 from violet names the pair" |
| themes | AC-04 | E `boot.spec.ts` "a second theme chosen in the lobby recolours the seats at once, and the match uses its colours everywhere"; S `lobby-second-theme-2026-12-06.png` |
| themes | AC-12 | E `theme-rich.test.ts` "each openoca theme has the Diorama pastello colours…", "a board too light for the darkest pawns names each pawn against tile_plain" |
| timeline (20) | AC-01 | E `boot.spec.ts` "the current loop stays in the middle of the screen as the match goes on" |
| timeline | AC-02 | E `timeline-skip.test.ts`; `boot.spec.ts` "a turn that will be skipped carries a no-entry sign on the timeline"; S `timeline-roller-skip-*.png` |
| timeline | AC-07 | E `match-controller.test.ts` "reports the loop the screen shows, behind the director" |
| timeline | AC-08 | E `boot.spec.ts` "an event loop shows its group, not the event…"; S `timeline-event-group-2026-12-06.png` |
| timeline | AC-09 | E `group-look.test.ts` "lets the pack override one field and keep the rest" |
| victory (11) | AC-05 | N `victory-events.test.ts` "GDD 11 AC-05: … rank by seat, not by money, and a player who left is last" |
| victory | AC-09 | E `director.test.ts` "S2-3: arriving wins over bankruptcy in the same list; a threshold never fires on a pawn at the finish" |

## Aperti: misure sul dispositivo

| GDD | AC | Cosa serve | Stato |
|---|---|---|---|
| performance (27) | AC-05 | p95 ≤ 16,7 ms sul OnePlus Nord 2, 5 minuti | **fatto** 2026-12-07 (`playtests/playtest-2026-12-07-dev.md`) |
| performance (27) | AC-06 | p95 ≤ 16,7 ms sul **Retroid Pocket 6** con la modalità performance, 5 minuti | **nessuna misura**: serve l'utente con il dispositivo, oppure una decisione di rinvio |

## Esecuzione

`npm test` del 2026-12-12, dopo l'audit: 532 test unitari passati (61 file); e2e 83 passati, 1 saltato (screens AC-10, sospeso); uscita 0.
