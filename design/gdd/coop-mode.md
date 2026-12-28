# Modalità cooperativa e attori

> **Status**: Implemented — 2026-12-22 (versione snella; passo 1, gli attori, e passo 2, la modalità coop, fatti; taratura da playtest, AC-17)
> **Author**: utente + Claude
> **Last Updated**: 2026-12-22
> **Sistema**: 35 "Modalità cooperativa e attori" (systems-index); in openoca "Tutti contro la volpe"
> **Priority**: da decidere (dopo il gate della milestone 2)

## Summary

La quarta modalità del pack openoca, e la prima **Coop**: tutti i giocatori
vincono o perdono insieme. Lo stagno si allaga e le caselle affondano (**la
piena**), la volpe morde chi resta indietro (**la volpe**), il contadino dà una
mano dalle sue caselle (**il contadino**). Si arriva in fondo prima che lo
stagno si riempia. Due Regolamenti: **Tutti per oca** (devono arrivare tutti) e
**Oca per tutti** (ne basta uno). Per farla, il motore impara cinque cose:
gli **attori** al posto del blocco `director`, i **bersagli** degli effetti,
lo **stato delle caselle**, la **vittoria di squadra** e l'etichetta
**PvP / Coop**. Tutto il resto è dato del pack.

> **Quick reference** — Layer: `Feature` · Priority: da decidere · Key deps: 1 Regista, 2 Formato dei pack, 4 Attributi ed entità, 6 Rete, 7 Tabellone, 9 Carte, 10 Inneschi, 11 Vittoria, 12 IA, 14 Modalità, 17 Rendering, 24 Accessibilità

## Overview

Oggi una modalità ha un solo personaggio che fa sorprese: il blocco
`director` di `rules.json` (GDD 10 regola 11). Nel codice il nome si confonde
con il **regista globale** (GDD 1), cioè il motore che esegue i loop, e un solo
personaggio non basta per una partita in cui tre forze agiscono ognuna per
conto suo.

Questo GDD fa due cose:

1. **Gli attori** (regole 1–9). Il blocco `director` diventa una lista
   `actors`. Un attore è un'entità del pack (GDD 4) con un nome, una
   **presenza** (quando agisce), un **gruppo di eventi** (cosa fa) e i suoi
   **attributi**. Il regista globale resta **uno solo** ed esegue gli attori
   come esegue i turni: con lo stesso generatore casuale e lo stesso log,
   quindi online e replay restano deterministici.
2. **La modalità cooperativa** (regole 10–27), costruita quasi tutta con
   quello che il motore sa già fare: la casella affondata è una **trappola**
   (GDD 7 regola 6), ripescare è **`release`**, gli aiuti sono eventi a scelta
   (GDD 9) lanciati da un innesco `loop_start` (GDD 10). Il motore aggiunge
   solo i bersagli, lo stato delle caselle e la vittoria di squadra.

Il **vocabolario degli effetti resta chiuso** (GDD 9 regola 4: niente script
nei pack, Pilastro 3), ma cresce di poco: due effetti (`flood`, `drain`) e un
campo (`who`). Un pack derivato rinomina gli attori, riscrive i testi e
ricolora il tabellone senza toccare il motore.

## Decisioni prese (2026-12-22, utente)

1. La modalità 4 è una **cooperativa** sul modello di *Forbidden Island*.
2. Nel pack core il tema è **da oca**, come le altre modalità; un pack derivato
   lo ricuce come vuole, in una build privata.
3. **Tre attori**: la **piena** toglie le caselle, la **volpe** colpisce i
   giocatori, il **contadino** è il buono.
4. **Due vittorie, due Regolamenti**: **Tutti per oca** (tutti devono arrivare)
   e **Oca per tutti** (basta uno).
5. Ogni modalità ha un'etichetta **PvP** o **Coop**, mostrata in lobby.
6. Il blocco `director` diventa una lista di **attori**; il regista globale
   resta uno. Nel pack openoca l'attore della classica **si chiama ancora "Il
   regista"**: i testi che lo nominano non cambiano.
7. **L'online non si rompe** (regole 28–33).
8. **Versione snella**: il motore impara il meno possibile; tutto ciò che si
   può fare con trappole, eventi a scelta e inneschi si fa nei dati.
9. **Stati delle caselle globali**, uguali in tutti i temi: **a rischio** =
   forma piena, giallo che lampeggia con le strisce giallo-nere; **sparita** =
   contorni tratteggiati. Il tema colora la casella come vuole; lo stato si
   legge dalla forma.
10. **Niente titoli a fine partita**: altro lavoro per il motore, non serve.
11. ~~La modalità 3 (PvP con carte in mano) viene dopo e riusa i bersagli della
    regola 13.~~ Tagliata il 2026-12-25: la sostituisce la tana della volpe
    ([card-mode.md](card-mode.md)).

## Player Fantasy

*"Lo stagno sale, la casella sotto Luca lampeggia gialla e io ho fatto 6. Corro
al traguardo o gli do una spinta e resto indietro, dove la volpe morde?"*

Dopo una partita in cui ci si frega a vicenda, si gioca dalla stessa parte. La
tensione arriva dal tabellone, non dagli altri: si vede la casella che sta per
affondare e si vede chi è rimasto ultimo, e a ogni turno si sceglie se correre
o aiutare. Si vince ridendo insieme o si affonda insieme. In *Oca per tutti* ci
si sacrifica per il compagno messo meglio; in *Tutti per oca* nessuno resta
indietro.

Una partita dura **4–6 minuti** con 2–6 giocatori e si capisce in dieci
secondi: è da giocare tra una partita seria e l'altra.

## Detailed Design

### Core Rules

#### Attori (valgono per tutte le modalità)

1. **Un attore è un'entità** (GDD 4 regola 1: un nuovo tipo di entità, come
   previsto, al posto dell'entità `director`). Si dichiara in `rules.json`,
   nella lista `actors`:

   | Chiave | Valore | Significato |
   |---|---|---|
   | `id` | id | unico nel Regolamento; l'entità è `actor:<id>` |
   | `name` | testo | il nome mostrato ("Il regista", "La piena") |
   | `icon` | id | l'icona nella timeline e nel log |
   | `color` | `#rrggbb` facoltativo | il colore della sua card nella timeline; default quello del regista nel tema (GDD 32) |
   | `presence` | oggetto facoltativo | quando agisce da solo (regola 3); senza, agisce solo se un innesco lancia il suo gruppo |
   | `group` | id di un gruppo di eventi | cosa fa: quando agisce, pesca un evento da qui |
   | `from_round` | intero ≥ 1, default 1 | il primo round in cui la presenza estrae |

   Gli attributi di un attore sono quelli di `attributes.json` con
   `entities: ["actor:<id>"]`.
2. **L'ordine della lista è l'ordine di valutazione.** Quando due attori
   estraggono nello stesso punto, il primo della lista estrae per primo e il
   suo evento entra per primo in coda. È fisso perché due macchine devono fare
   le stesse estrazioni nello stesso ordine (regola 29).
3. **Presenza.** È la presenza del regista di oggi (GDD 10 regola 11), con una
   scelta in più su cosa contare:

   | Chiave | Valore | Significato |
   |---|---|---|
   | `chance` | `{ min, max }`, interi 0–100, `min ≤ max` | la finestra della probabilità, come oggi |
   | `every` | intero 1–99 | ogni quanti … |
   | `per` | `"player_loop"` (default) o `"round"` | … loop giocatore, oppure round |

   Con `per: "player_loop"` l'attore estrae alla fine del loop turno, come
   oggi, con la stessa frequenza per turno a 2 come a 6 giocatori. Con `per:
   "round"` estrae a `round_end`. In tutti e due i casi l'evento entra **dopo
   il prossimo loop**, così la timeline lo mostra un loop prima.
4. **Le estrazioni sono indipendenti.** Ogni attore tira la sua presenza; la
   probabilità di uno non cambia se un altro è appena scattato. Se scattano
   insieme, i loro eventi vanno in coda uno dopo l'altro, in ordine di lista.
5. **L'evento di un attore ha l'attore per soggetto.** Un `attribute` senza
   bersaglio cambia un attributo dell'attore. Gli effetti sui giocatori hanno
   bisogno di `who` (regola 13) o di `target: all`, come oggi.
6. **Cambiare l'attributo di un altro attore**: `attribute` ha il campo
   facoltativo `actor` (`{ "type": "attribute", "actor": "flood", "attribute":
   "level", "delta": -1 }`). Così il contadino abbassa il livello della piena.
6b. **Fermare un attore** (richiesta dell'utente del 2026-12-28): l'effetto `hold`
   (`{ "type": "hold", "actor": "fox", "times": 1 }`) fa saltare all'attore le
   prossime `times` mosse (1–9), compresa quella già in coda. La mossa arriva e
   **pesca come sempre**, poi non fa nulla: così la fortuna dopo resta la stessa
   qualunque cosa scelgano i giocatori, e la sfida del fantasma resta possibile
   (ADR-0015). Due `hold` insieme **non si sommano**: vale il più lungo. Nel log
   `actorHeld { actor, left }` quando è fermato e `actorMissed { actor, left }`
   per ogni mossa saltata; se è il nemico delle carte, sotto la sua vita c'è
   scritto "Salta il prossimo attacco" finché non lo ha saltato; negli altri
   Regolamenti lo dice una riga ("La volpe salterà il prossimo attacco."). Una
   presenza che non scatta non consuma il fermo: si salta un attacco vero.
7. **Il log.** `directorPresence { presence, fired, launched }` diventa
   `actorPresence { actor, presence, fired, launched }`. L'interfaccia dice
   "{nome} prepara qualcosa…".
7b. **La carta dice cosa ha fatto, coi numeri** (richiesta del 2026-12-25). Sotto
   il testo di una carta senza soggetto (un attore, o una carta per tutti) una
   riga per ciò che è cambiato, letta dalle voci del log che il suo giro ha
   scritto dopo `eventShown`: l'attributo dell'attore e dove è arrivato
   ("L'acqua: sale a 5 su 8"; il "su" è la soglia della sconfitta del
   Regolamento, 5 in *Oca per tutti*); se la carta è della piena e l'acqua resta
   ferma, dove sta; le caselle a rischio, sparite o di nuovo asciutte, in ordine
   di tabellone; ogni giocatore spostato (da dove a dove, una volta sola), chi
   finisce in trappola e chi ne esce. Vicino alla sconfitta la riga avvisa: a
   `lose_warning_steps` passi o meno "pericolo sconfitta" su fondo giallo, a un
   passo "ancora uno e la squadra perde" su fondo rosso. Al massimo 6 righe; il
   tempo di lettura della carta conta anche le loro parole. Gli attributi dei
   giocatori (le monete del regista) non hanno riga: li dice già il testo.
8. **La classica e la Sprint con gli attori.** Il blocco `director` di oggi
   diventa un solo attore `director`, con nome **"Il regista"**, la stessa
   presenza, la stessa cadenza e lo stesso gruppo. Il gioco è identico,
   estrazione per estrazione; cambia solo il nome di una voce del log, e quindi
   l'hash (regola 32). I testi del pack non cambiano.
9. **Compatibilità.** Un pack che ha ancora il blocco `director` si carica: il
   blocco diventa l'attore `director` "Il regista", e il validatore avvisa
   `director_renamed` ("usa `actors`"). Avere sia `director` sia `actors` è un
   errore (`director_and_actors`).

#### Modalità cooperativa

10. **Etichetta.** Ogni modalità ha `kind`: `"pvp"` (default) o `"coop"`. La
    lobby (GDD 31) mostra **PvP** o **Coop** accanto al nome, nel selettore
    delle modalità e nella riga Modalità · Regolamento, e così l'elenco delle
    stanze pubbliche (GDD 6 regola 3c). Classica, Sprint e Quiz sono PvP.
11. **Squadra.** In una modalità `coop` tutti i giocatori, persone e IA, sono
    una squadra. Si gioca **anche da soli**: il minimo di posti è 1.
12. **Niente classifica.** Nelle modalità `coop` la classifica del GDD 11 non
    c'è (regola 25).
13. **Bersagli.** Ogni effetto sui giocatori può avere `who`:

    | `who` | Chi tocca |
    |---|---|
    | `self` (default) | il soggetto del loop, come oggi |
    | `chosen` | un giocatore scelto da chi gioca il loop, tra quelli ammessi da `among` |
    | `others` | tutti i giocatori in gara tranne il soggetto |
    | `leader` | il giocatore in gara più avanti (pareggio: il primo dei posti) |
    | `last` | il giocatore in gara più indietro, non in trappola (pareggio: l'ultimo dei posti) |

    `among`, solo con `chosen`: `"free"` (default), `"trapped"`, `"any"`. Il
    soggetto non sceglie sé stesso. Se nessuno è ammesso, l'opzione che lo
    chiede si vede spenta e non si può premere (il numero dei tasti non cambia).
    Premuta un'opzione con bersaglio, la carta mostra i giocatori ammessi, uno
    per tasto (1–9), con "Indietro" (Esc) per tornare alle opzioni. Un'opzione chiede **un solo** bersaglio, valido per
    tutti i suoi effetti `chosen`. In un evento di un attore `self` vuol dire
    l'attore; `chosen` non è ammesso (l'attore non sceglie).
14. **Stato delle caselle.** Ogni casella è **sana**, **a rischio** o
    **sparita**. All'inizio sono tutte sane. Il via e l'arrivo non cambiano mai.
    Lo stato è uno **strato sopra il tipo** della casella: il tipo (contadino,
    oca, normale) resta quello del tabellone.
15. **`flood` e `drain`.** Due effetti nuovi:

    | Effetto | Campi | Cosa fa |
    |---|---|---|
    | `flood` | `count`, `where` | fa scendere di uno lo stato di `count` caselle: una sana va a rischio, una a rischio sparisce |
    | `drain` | `count`, `where` | riporta sana `count` caselle a rischio |

    Una casella sparita non torna più. È la regola di *Forbidden Island*: lo
    stato "a rischio" è il preavviso, si vede in anticipo e si può salvare.
    `count` è un intero 1–10 oppure `"level"`, che legge la tabella
    `rules.flood.per_level` con il livello della piena (formula C1). Il blocco
    `rules.flood` dice anche quale attributo è il livello (`level: { actor,
    attribute }`), `ahead_span` e `gone_effects`; un Regolamento lo può
    cambiare tutto.
16. **Dove** (`where`):

    | `where` | Caselle ammesse |
    |---|---|
    | `random` (default) | tutte quelle che l'effetto può cambiare |
    | `ahead` | quelle tra le `rules.flood.ahead_span` caselle davanti al giocatore in gara più avanti |
    | `near_subject` | le più vicine al soggetto (un giocatore), prima avanti poi indietro |

    Con `random` e `ahead` si sceglie a caso tra le ammesse con il generatore
    del regista; `near_subject` non estrae (prende le più vicine). Se sono
    meno di `count`, l'effetto ne cambia quante ce ne sono, anche zero.
17. **Una casella sparita** perde gli effetti del suo tipo e ha invece quelli di
    `rules.flood.gone_effects` (openoca: `[{ "type": "trap" }]`). Chi ci si
    **ferma** cade in acqua: è in trappola, con le regole di oggi (GDD 7 regola
    6). Chi è già fermo su una casella quando sparisce non cade: la trappola
    scatta solo all'arrivo.
17b. **L'acqua rallenta** (`rules.flood.cross_cost`, openoca 2; playtest del
    2026-12-25: "ci siamo passati sopra senza troppi cazzi"). Entrare in una
    casella sparita costa `cross_cost` passi invece di uno, avanti e indietro,
    con il dado o con un effetto. Se i passi finiscono dentro l'acqua, ci si
    ferma lì e si cade in trappola: un 3 da due caselle prima dell'acqua ci
    finisce dentro (1 + 2), un 4 la attraversa. Con 1, il valore di prima,
    l'acqua si attraversa come una casella qualunque.
17c. **Una casella a rischio cede** (`rules.flood.collapse_on_landing`, openoca
    sì): chi ci si **ferma** la fa sparire (voce `tileState gone`) e cade in
    acqua, con gli effetti di `gone_effects`. Passarci sopra no. "A rischio"
    vuol dire "non fermarti qui".
18. **Ripescare** è l'effetto `release` con `who: chosen, among: trapped`: il
    ripescato è libero e al suo turno riparte da lì. Vale anche la regola di
    oggi: chi si ferma sulla casella di un giocatore in trappola lo libera e ci
    resta lui (GDD 7 regola 6), cioè "si tuffa a salvarlo".
19. **Livello dell'acqua.** La piena ha l'attributo `level` (da `min` a `max`
    dell'attributo, entità `actor:flood`), visibile nel HUD come una fila di
    tacche accanto all'orologio, fino al segno della sconfitta; l'ultima tacca
    prima del segno ha il bordo del pericolo. Un effetto `attribute` su un
    attore ha il campo `actor`. Gli eventi della piena lo alzano, il contadino
    lo abbassa (regola 6).
20. **La scelta del turno.** In openoca, un innesco `loop_start` con `loop:
    turn` e `launch: now` lancia, prima del tiro, un evento a scelta del gruppo
    `help` con il giocatore come soggetto (GDD 10, GDD 9 regola 11): stesso
    timer, stessa IA, stessa timeline. La prima opzione, "Tira e basta", non fa
    niente ed è quella che vale quando il timer scade. Chi è in trappola non ha
    la scelta: l'innesco ha `subject: "free"` (campo nuovo e facoltativo degli
    inneschi con soggetto: `"free"`, `"trapped"`, `"any"`, default `"any"`). Nei turni degli altri la card
    passa in fretta (GDD 30 regola 2b).
21. **Sacrifici asimmetrici.** Le opzioni di `help` in openoca hanno almeno due
    scelte che costano a chi le fa e aiutano altri, scritte solo con effetti di
    oggi più `who`:
    - **"Spingi un compagno"**: `move +3` a `chosen`, `skip 1` a sé;
    - **"Tutti avanti"**: `move +1` a `others`, `move −2` a sé;
    - **"Tuffati a salvarlo"**: `release` a `chosen` (`among: trapped`), `skip 1` a
      sé;
    - **"Tira e basta"**.

    Il turno perso è **quello che si sta per giocare**: la scelta viene prima del
    tiro, e chi aiuta non tira. La carta dice "salti questo turno" (2026-12-25;
    prima diceva "il prossimo turno").

    In *Oca per tutti* fanno vincere: si manda avanti chi sta messo meglio.
22. **Vittoria di squadra.** `win` ha un nuovo tipo:
    `{ "type": "team", "need": "all" | "one", "lose": { "actor", "attribute",
    "at_least" } }`.
23. **Oca per tutti** (`need: "one"`): la squadra vince appena **un** giocatore
    arriva al traguardo.
24. **Tutti per oca** (`need: "all"`): la squadra vince quando **tutti** sono
    arrivati. Chi arriva ha finito e guarda; gli altri continuano.
25. **Sconfitta**, in tutti e due i Regolamenti: quando l'attributo di `lose`
    raggiunge `at_least` (openoca: `level` della piena a 8 in *Tutti per oca*,
    a 5 in *Oca per tutti*), oppure a `max_rounds` (openoca 40). Una trappola
    senza via d'uscita si apre già da sola se nessuno può liberarla (GDD 7
    regola 6), quindi la partita non si blocca mai. La schermata dei risultati
    (GDD 22) dice **"Ce l'avete fatta, insieme!"** o **"La squadra ha perso"**
    (testi del gioco) e, se ha perso, **perché**, sotto il titolo: "La piena:
    Acqua 8 su 8", "Tempo scaduto: 40 round giocati" o "Sono tutti in
    trappola" (playtest del 2026-12-25: "ho perso e non so perché"). Senza posti: per ogni giocatore "In salvo", "In trappola
    sulla casella N" o la casella dove si è fermato. Niente titoli né numeri
    della partita (versione snella). Il log ha `teamResult { won }`, e in coop
    la riga "vince X" non c'è; una vittoria di squadra dà una 🏆 a
    ciascuno che è ancora in partita, IA comprese (richiesta dell'utente del
    2026-12-28; GDD 31 regola 13); una sconfitta non ne dà.
26. **L'IA in squadra** (GDD 12) sceglie l'opzione di `help` con il punteggio
    più alto (formula C4): in *Oca per tutti* spinge chi è più avanti, in *Tutti
    per oca* ripesca e aiuta chi è più indietro. L'IA facile sceglie a caso tra
    le due migliori.
27. **Il pack openoca, modalità `coop`** ("Tutti contro la volpe").
    - **Tabellone** `coop-30`: 30 caselle in linea, senza arrivo esatto; 4
      caselle del contadino (alle 7, 14, 21, 26); il resto normali.
    - **Attori**, in quest'ordine:
      1. `flood`, "La piena": `per: round`, `every: 1`, `chance 60–70`
         (a fine round, per round e non per turno, così non corre più forte con
         più giocatori; era 100–100, abbassata il 2026-12-25 quando acqua e
         caselle a rischio sono diventate pericolose, regole 17b–17c). Gruppo `flood`, quattro eventi:
         "Pioggia" (`flood level ahead`), "Infiltrazioni" (`flood level
         random`), "Temporale" e "Acquazzone" (`level +1`, poi `flood level`
         `random` e `ahead`).
      2. `fox`, "La volpe": `per: round`, `every: 1`, `chance 50–70`,
         `from_round 3`. Gruppo `fox`: `move −3` a `last` ("La volpe morde
         chi è rimasto indietro e lo trascina indietro di 3", due eventi) e
         `move −1` a `last` ("La volpe pizzica"). Prima era una trappola a
         `last`, ma chi è ultimo non ha nessuno dietro che lo liberi e la
         trappola senza via d'uscita si apre da sola al suo turno (GDD 7
         regola 6): il morso non costava niente (playtest del 2026-12-25: "la
         volpe attacca ma non vedo succedere niente"). Trascinato indietro, si
         vede: la pedina torna indietro con la pillola "−3", e può finire in
         acqua o su una casella a rischio.
      3. `farmer`, "Il contadino": senza presenza. Un innesco `tile_landed` sul
         tipo `farmer` lancia il gruppo `farmer` con il giocatore come
         soggetto: un evento a scelta tra "Asciuga 2 caselle" (`drain 2
         near_subject`), "Abbassa l'acqua" (`attribute actor: flood level
         −1`), "Ripesca un compagno" (`release chosen trapped`), "Distrai la
         volpe" (`hold fox 1`, regola 6b; richiesta dell'utente del 2026-12-28).
    - **Attributo** `level` della piena: da 1 a 8, iniziale 1, icona goccia.
    - **Regolamenti**: `coop-all` "Tutti per oca" e `coop-one` "Oca per tutti".
      *Oca per tutti* è più facile per costruzione (basta uno), quindi perde a
      `level 5`, con `per_level` più alta e `ahead_span 6` (C1).
    - **Eventi** EN + IT per i tre attori e per `help`; i temi li ritoccano come
      oggi (GDD 14 regole 19–21).

#### Leggibilità degli stati (tutti i temi, giorno e notte)

27b. **Gli stati sono globali**: non vengono dal tema, sono gli stessi in ogni
     tema, e il tema non li può togliere.
     - **A rischio**: la casella ha la **forma piena**, con le **strisce
       giallo-nere** del pericolo, e il giallo **lampeggia**.
     - **Sparita**: la casella resta al suo posto con la sua forma, ma è
       disegnata con i **contorni tratteggiati**. Il tema la colora come vuole:
       lo stato si legge dal tratteggio.
27c. **Si leggono anche di notte.** Strisce, giallo e tratteggio usano
     materiali che **non prendono la luce** della scena (unlit): la notte (GDD
     19) scurisce il tavolo, non i segnali, e non prendono nemmeno la nebbia.
     Il tratteggio ha un **doppio contorno**, un anello scuro e uno chiaro
     dentro, affiancati e non sovrapposti: da lontano non si mescolano in un
     grigio, e uno dei due si vede su un tema chiaro di giorno e su uno scuro
     di notte. Le strisce sono larghe (un ottavo della casella) con un bordo nero, e le
     trame sono filtrate in anisotropia: una casella lontana, vista di sbieco,
     resta netta. **Soglia: 3:1** (WCAG 2.2, 1.4.11) fra il chiaro e lo scuro
     del segno, e fra il segno e il terreno attorno.
27d. **Lampeggio sicuro**: al massimo 2 lampi al secondo (sotto la soglia di 3
     per la fotosensibilità). Con "Movimento ridotto" acceso (GDD 24) il giallo
     non lampeggia: le strisce restano, fisse.
27e. **Non solo sul tabellone**: la riga del log dice "Casella 12 a rischio",
     "Casella 12 sparita" e "Casella 12 di nuovo sicura", con il numero (in
     forma breve `⚠ 12`, `✕ 12`, `✓ 12`). Il numero della casella resta
     leggibile: il segno sta sotto i numeri, e le strisce sono una fascia sul
     bordo che lascia libero il centro. La card dell'evento di un attore porta
     il suo nome e il colore del suo gruppo; i gruppi coop hanno aspetto
     proprio (`config.json` `event_groups`: piena, volpe, contadino, aiuto).
27f. **Un pack senza `modes/`** (un solo file di regole) non ha un file di
     Modalità che dica il `kind`: una vittoria `team` lo fa `coop`.

#### La statua del nemico (decisione dell'utente, 2026-12-23)

27g. **Un attore può avere una statua** al centro del tavolo, nel vuoto che la
     spirale lascia dentro l'arrivo: `actors[].statue: { "figure", "height" }`.
     `figure` nomina una figura costruita dal gioco (oggi solo `"fox"`); più
     avanti potrà nominare una figura GLB del pack, che la sostituisce senza
     toccare le regole. `height` è l'altezza in unità del tavolo (2–20; una
     casella è larga circa 1). In openoca la volpe chiede **9**. Il tavolo
     però non la disegna mai più alta di quanto la telecamera mostra al
     centro quando segue una pedina sulla casella più lontana, per una quota
     `statue.frame_share` (0,85): così **la testa resta sempre
     nell'inquadratura**, da ogni lato. Con la telecamera di oggi la volpe di
     openoca è alta circa 2,3, tre volte una pedina. Una statua bassa è più
     tozza (fino a 1,4 volte più larga), e il piedistallo resta sempre dentro
     il giro di caselle più interno. Una statua sola per partita: se più
     attori ne hanno una, vale la prima della lista.
27h. **La statua è una volpe ladra e beffarda** (decisione dell'utente,
     2026-12-25: basta braccia aperte): tiene in alto un uovo d'oro su una
     zampa, l'altra è sul fianco, un piede sta su un uovo rubato, la testa è
     inclinata e la coda si arriccia dietro. Sta su un piedistallo di
     pietra a gradoni, low-poly a facce piatte come il resto del tavolo, con i
     colori della volpe (arancio, petto e punta della coda chiari, zampe
     scure). Guarda sempre il giocatore del turno, girandosi piano; con
     "Movimento ridotto" si gira di colpo. Quando il suo attore trascina
     indietro qualcuno, chiusa la carta **la volpe balza verso la vittima**
     (decisione dell'utente, 2026-12-25): si accuccia girandosi verso di lei,
     salta in avanti oltre il giro di caselle più interno e ricade sul
     piedistallo, che resta fermo con l'uovo rubato. Se la carta non muove
     nessuno balza subito, diritto davanti a sé. Con "Movimento ridotto"
     niente balzo. Di notte ha un
     leggero bagliore suo, così resta visibile.
27i. **Il buco.** Dove la statua copre una pedina, nella statua si apre un buco
     rotondo attorno alla pedina, con il bordo sfumato, e si vede attraverso:
     le pedine non sono mai nascoste. Il buco si apre solo dove la statua sta
     davanti alla pedina, non dietro. Il raggio (`statue.hole_radius`, 0,85) è
     a misura di pedina, non di statua: il resto della volpe resta intero.
27j. **Solo disegno.** La statua non entra nel log né nell'hash: è come le
     case e gli alberi. Non cambia niente della partita.

#### Online e determinismo

28. **Un solo regista.** Gli attori non sono peer né processi: sono loop nella
    coda del regista globale di chi ospita (GDD 6 regola 2), come i turni. Chi è
    ospite rigioca il log come oggi.
29. **Un solo generatore, ordine fisso.** Ogni estrazione (presenze, caselle di
    `flood`/`drain`, scelte dell'IA) usa il generatore del regista, nell'ordine:
    attori in ordine di lista (regola 2), caselle in ordine di numero, giocatori
    in ordine di posto.
30. **Solo interi e id nel log.** Le voci nuove (`actorPresence`, `tileState {
    tile, state }`, `teamResult`) hanno solo interi e id, perché l'hash le
    somma (ADR-0001).
31. **Le scelte sono azioni.** La scelta di un'opzione con bersaglio è
    un'azione `{ option, target }` che il regista accetta solo se il bersaglio
    è ammesso (regola 13). Un bersaglio non valido viene rifiutato come oggi
    un'azione fuori fase. Lo stato delle caselle si ricostruisce dal log: chi
    entra in corsa (GDD 6 regola 8b), chi si riconnette e chi prende un posto
    lasciato lo ottengono rigiocando il record. In coop chi entra in corsa parte
    dal via.
32. **Versione.** Il nome nuovo della voce di presenza e la forma dell'azione
    con bersaglio cambiano l'hash: si alza la versione del gioco e quella del
    protocollo (GDD 6). Un ospite con la versione vecchia viene rifiutato con
    `version`, come oggi. Le partite delle modalità di oggi restano identiche
    **mossa per mossa** (AC-02).
33. **Regressione.** Il test di determinismo (Chromium, Firefox, WebKit) gira
    anche su una partita coop con 4 IA; l'e2e online fa una partita coop tra
    due browser (AC-13).

### States and Transitions

**Casella** (solo nelle modalità che usano `flood`)

| Da | Evento | A |
|---|---|---|
| sana | `flood` | a rischio |
| a rischio | `flood` | sparita |
| a rischio | `drain` | sana |
| sparita | — | (resta) |

**Giocatore**: come oggi (in gara, in trappola, arrivato). Cadere in acqua e
essere morsi dalla volpe sono trappole.

**Squadra**: in partita → vinto (regole 23–24) o perso (regola 25).

### Interactions with Other Systems

| Sistema | Cosa cambia |
|---|---|
| 1 Regista | esegue gli attori; stato delle caselle; `who`; vittoria di squadra |
| 2 Formato dei pack | schema: `actors`, `kind`, `win.team`, `who`/`among`, `flood`/`drain`, `attribute.actor`, il blocco `rules.flood` (`level`, `per_level`, `ahead_span`, `gone_effects`), `subject` negli inneschi; errori e avvisi (Edge Cases) |
| 4 Attributi ed entità | tipo di entità `actor:<id>` al posto di `director` |
| 6 Rete | forma dell'azione con bersaglio; versione del protocollo; nessun messaggio nuovo |
| 7 Tabellone | stato delle caselle sopra il tipo; `rules.flood.gone_effects` |
| 9 Carte | `who` sugli effetti; opzioni che chiedono un giocatore |
| 10 Inneschi | la regola 11 passa agli attori; filtro `subject` |
| 11 Vittoria | `win.team`, sconfitta di squadra, niente classifica in coop |
| 12 IA | punteggio delle scelte (C4) |
| 17 Rendering | stati globali a rischio e sparita (regole 27b–27d) |
| 20 Timeline | card degli attori con nome, icona e colore; righe degli stati delle caselle |
| 21 HUD | tacche del livello accanto all'orologio |
| 22 Schermate | risultati di squadra |
| 24 Accessibilità | lampeggio sicuro; con movimento ridotto, strisce fisse |
| 31 Lobby | etichetta PvP/Coop; 1 posto minimo in coop |

## Formulas

### C1. Caselle colpite per intervento

`n = per_level[min(level, len) − 1]`

| Variabile | Tipo | Valori | Fonte |
|---|---|---|---|
| `level` | int | 1–8 in openoca | attributo della piena (`rules.flood.level`) |
| `per_level` | lista di int | 1–8 voci, valori 1–10 | `rules.flood.per_level` |

openoca *Tutti per oca*: `level` 1–8, perde a 8, `[1, 2, 2, 2, 3, 3, 3, 4]`,
partenza 1. *Oca per tutti*: perde a 5, `[2, 3, 3, 4, 4, 5, 5, 6]`, partenza 1.

Esempio: livello 3 in *Tutti per oca* → 2 caselle per intervento.

### C2. Quanto corre la piena

`interventi ≈ turni / every` · `sparite ≈ (interventi × n̄ − salvate) / 2`

| Variabile | Significato | Valori openoca |
|---|---|---|
| `turni` | turni giocati in tutta la partita | ~35 con 4 giocatori |
| `every` | cadenza della piena, per round | 1 |
| `n̄` | caselle colpite in media per intervento (C1) | ~2,3 |
| `salvate` | `drain` fatti con il contadino | 0–10 |

Le caselle che possono sparire sono 24 (30 meno via, arrivo e 4 del
contadino); una sparisce dopo due colpi. Esempio, 4 giocatori con un dado da 6
(media 3,5): il primo arriva in ~8–9 dei suoi turni, ~35 turni in tutto. La
piena interviene ~17 volte e colpisce ~39 volte: senza nessuno che salvi ne
sparirebbero ~19 su 24. Con `where: ahead` i colpi cadono davanti al primo,
cioè dove si sta per passare. Lo scopo: senza aiutarsi si perde, aiutandosi si
arriva per poco. Misurato con AC-12 (sotto): la piena per turno scalava male
con il numero di giocatori, per questo agisce per round.

### C3. Il livello dell'acqua

Un evento della piena su 4 alza il livello: ~17 interventi → ~4 aumenti, cioè
dal livello 1 al 5 a fine partita. Il contadino lo abbassa di 1 quando un
giocatore lo sceglie. Si perde a 8 (*Oca per tutti* a 5): senza mai abbassarlo, la sconfitta per
acqua arriva verso la fine di una partita lunga. È il timer della squadra.

### C4. Punteggio dell'IA

Per ogni opzione ammessa, e ogni bersaglio se ne chiede uno:

`s = w_progress·Δp + w_rescue·r − w_cost·c`

| Variabile | Significato | Valori |
|---|---|---|
| `Δp` | passi guadagnati dalla squadra; in *Oca per tutti* solo quelli del più avanti | −3…+6 |
| `r` | 1 se libera qualcuno, altrimenti 0 | 0, 1 |
| `c` | passi o turni (× 3,5) persi dal soggetto | 0…7 |

Pesi in `config.json` `ai.coop_progress`, `ai.coop_rescue`, `ai.coop_cost`:
default 1, 4, 1.
Pareggio: la prima opzione della lista ("Tira e basta").

Esempio, *Oca per tutti*: il primo è a 4 caselle dall'arrivo. "Spingi un
compagno" su di lui: `Δp = 3`, `c = 3,5` → `s = 3 − 3,5 = −0,5`; "Tira e basta"
→ 0. L'IA tira. Se il primo è a 3 caselle, la spinta lo fa arrivare: `Δp`
conta come 6 (la partita finisce), `s = 2,5`, e l'IA spinge.

### C5. Durata

`T ≈ loop × durata media di un loop` (GDD 30). Con 4 giocatori: ~35 turni +
~17 interventi della piena + ~8 della volpe + ~4 del contadino ≈ 64 loop × 4 s
≈ **4–5 minuti**. Da misurare in playtest (AC-17).

## Edge Cases

- **Tutti in trappola**: la trappola senza uscita si apre da sola per chi non
  ha nessuno dietro (GDD 7 regola 6); la partita continua, e si può perdere
  solo per acqua o round.
- **La volpe morde ma sono tutti in trappola**: `last` non trova nessuno;
  l'effetto non fa niente e il log lo dice.
- **`flood` quando non ci sono caselle da cambiare**: zero caselle, il log lo
  dice.
- **Una casella sparisce sotto un giocatore**: non cade; cade chi ci si ferma
  dopo (regola 17).
- **Una casella del contadino sparisce**: perde il contadino (regola 17).
- **Il primo giocatore è a meno di `ahead_span` dall'arrivo**: `ahead` usa le
  caselle che ci sono fino all'arrivo escluso.
- **Un ospite esce con una scelta aperta**: il timer scade e vale "Tira e
  basta", come oggi per gli eventi a scelta.
- **`who: chosen` in un evento di un attore** o con un `among` diverso nella
  stessa opzione: errore del validatore (`chosen_in_actor_event`,
  `chosen_among_mismatch`).
- **Un attore fermato mentre il suo evento è in corso** (la volpe spinge qualcuno
  sui Rovi): quell'evento finisce, salta il prossimo.
- **Validatore**: `unknown_actor` (anche per `hold`), `duplicate_actor`, `actor_presence_range`
  (`min > max`), `actor_never` (avviso: presenza `max 0` e nessun innesco
  lancia il suo gruppo), `director_renamed` (avviso), `director_and_actors`,
  `coop_without_team_win`, `team_win_in_pvp`, `flood_without_rules` (`flood`
  o `drain` senza `rules.flood`), `flood_without_table` (`count: "level"`
  senza tabella), `actor_event_options` (un evento di un attore con presenza
  ha opzioni: nessuno le sceglierebbe), `among_without_chosen`,
  `chosen_outside_option`, `chosen_among_mismatch`.
- **Un'opzione con bersaglio scade** (timer, ospite uscito): vale la
  predefinita; se quella non ha nessuno da scegliere, la prima offerta, con il
  primo bersaglio ammesso.
- **Giocare da soli**: in coop il minimo è 1 posto (il Regolamento può
  chiederne di più). Da soli *Tutti per oca* si vince quasi sempre (97%):
  serve per imparare.

## Dependencies

**A monte:** 1 Regista, 2 Formato dei pack, 4 Attributi ed entità, 7
Tabellone, 9 Carte, 10 Inneschi, 11 Vittoria, 12 IA, 14 Modalità.

**A valle:** 6 Rete (forma dell'azione), 17 Rendering, 20 Timeline, 21 HUD, 22
Schermate, 24 Accessibilità, 31 Lobby; la modalità 3 (PvP con carte, da
progettare), che riusa `who`.

**Documenti da aggiornare all'implementazione**, per tenere le dipendenze nei
due sensi: GDD 10 regola 11 (rimanda qui), GDD 4 regola 1 (entità
`actor:<id>`), GDD 2 (schema), GDD 9 regola 4 (vocabolario degli effetti), GDD 7
(stato delle caselle), GDD 11 (vittoria di squadra), GDD 17 (stati globali),
GDD 31 (etichetta).

## Tuning Knobs

| Manopola | Dove | openoca | Range sicuro | Effetto |
|---|---|---|---|---|
| `actors[].presence.chance` | `rules.json` | piena 60–70, volpe 50–70 | 0–100 | quanto spesso agisce un attore |
| `rules.flood.cross_cost` | `rules.json` / Regolamento | 2 | 1–6 | quanto rallenta l'acqua; 1 la spegne (17b) |
| `rules.flood.collapse_on_landing` | `rules.json` / Regolamento | sì | sì/no | se una casella a rischio cede sotto chi si ferma (17c) |
| morso della volpe | `events/coop.json` | −3, −3, −1 | −1 – −6 | quanto fa male la volpe |
| `actors[].presence.every` | `rules.json` | piena 2, volpe 1 | 1–6 | ogni quanti turni o round estrae |
| `actors[].from_round` | `rules.json` | volpe 3 | 1–6 | quando entra in gioco |
| `win.lose.at_least` | `rules.json` / Regolamento | 8 (tutti), 5 (uno) | 4–10 | quanto dura la partita prima della sconfitta per acqua (C3) |
| `rules.flood.per_level` | `rules.json` / Regolamento | [1,2,2,2,3,3,3,4] / [2,3,3,4,4,5,5,6] | valori 1–10 | quanto colpisce la piena (C1, C2) |
| livello iniziale | `attributes/coop.json` | 1 | 1 – `at_least − 2` | difficoltà di partenza |
| `hud.lose_warning_steps` | `data/config.json` | 2 | 0–5 | da quanti passi dalla sconfitta la carta avvisa (7b); 0 avvisa solo all'ultimo passo |
| `rules.flood.ahead_span` | `rules.json` / Regolamento | 8 / 6 | 4–15 | quanto lontano davanti al primo colpisce |
| `max_rounds` | `rules.json` | 40 | 20–60 | sconfitta per tempo, rete di sicurezza |
| caselle del contadino | `boards/coop-30.json` | 4 | 2–6 | quanto aiuto c'è sul percorso |
| opzioni di `help` | eventi | 4 | 2–4 | quali aiuti esistono (più di 4 rallenta la scelta) |
| pesi dell'IA | `config.json` `ai.coop_*` | 1, 4, 1 | 0–10 | quanto l'IA aiuta invece di correre (C4) |
| altezza della statua | `rules.json` `actors[].statue.height` | 9 | 2–20 | quanto domina il tavolo, entro l'inquadratura (27g) |
| inquadratura della statua | `data/config.json` `statue.frame_share` | 0,85 | 0,4–1 | quota dell'altezza visibile al centro che la statua può occupare (27g) |
| balzo della statua | `data/config.json` `statue.leap_seconds`, `leap_distance`, `leap_height` | 1,1 s; 1,1; 0,5 | 0,4–2; 0–2; 0–1 | quanto dura, quanto lontano e quanto in alto salta la volpe (27h) |
| buco nella statua | `data/config.json` `statue.hole_radius` | 0,85 | 0,3–2 | quanto si vede attorno a una pedina coperta (27i) |
| lampi al secondo | `data/config_timing.json` `tile_risk_blink_hz` | 1,5 | 0,5–2 | quanto si nota "a rischio" (mai sopra 2: regola 27d) |

Obiettivo di taratura: con 4 IA normali, **vittoria tra il 40 e il 70%** in
tutti e due i Regolamenti, a 2, 4 e 6 giocatori (AC-12). Il dramma conta più
dell'equilibrio: perdere per una casella è una bella sconfitta.

**Misura del 2026-12-22** (1000 partite per riga, IA normali, tema openoca):

| Regolamento | Giocatori | Vittorie | Round | Loop | Caselle sparite a fine partita |
|---|---|---|---|---|---|
| Tutti per oca | 1 | 97% | 9,3 | 28 | 2,3 |
| Tutti per oca | 2 | 74% | 12,3 | 59 | 4,9 |
| Tutti per oca | 4 | 44% | 14,2 | 102 | 5,3 |
| Tutti per oca | 6 | 45% | 14,7 | 140 | 3,5 |
| Oca per tutti | 1 | 49% | 8,0 | 24 | 4,0 |
| Oca per tutti | 2 | 53% | 7,6 | 38 | 3,6 |
| Oca per tutti | 4 | 71% | 6,7 | 60 | 2,2 |
| Oca per tutti | 6 | 83% | 6,3 | 81 | 1,4 |

Nel bersaglio a 4 e 6 giocatori *Tutti per oca*, a 2 *Oca per tutti*; fuori
*Tutti per oca* a 2 (74%) e *Oca per tutti* a 4–6 (71–83%): con più giocatori
"basta uno" è più facile. Decisione dell'utente: la taratura fine si fa dopo
il playtest ("lo vedremo"). La prova automatica (`coop-balance.test.ts`)
controlla solo che nessuna riga sia sempre vinta o sempre persa.

**Misura del 2026-12-25**, dopo il primo playtest (regole 17b–17c, il morso
che trascina indietro, la piena al 60–70%; 1000 partite per riga):

| Regolamento | Giocatori | Vittorie | Round | Cadute in acqua | Morsi della volpe |
|---|---|---|---|---|---|
| Tutti per oca | 1 | 95% | 11,9 | 3,0 | 3,4 |
| Tutti per oca | 2 | 73% | 17,2 | 7,9 | 6,7 |
| Tutti per oca | 4 | 53% | 19,8 | 10,3 | 7,0 |
| Tutti per oca | 6 | 53% | 20,3 | 10,7 | 8,2 |
| Oca per tutti | 1 | 62% | 10,3 | 3,4 | 2,5 |
| Oca per tutti | 2 | 68% | 9,4 | 4,7 | 3,3 |
| Oca per tutti | 4 | 79% | 7,9 | 5,8 | 2,7 |
| Oca per tutti | 6 | 87% | 7,1 | 6,5 | 2,3 |

Prima le cadute in acqua erano circa 1 a partita a 4 giocatori, e il morso
teneva fermi in media 1,9 loop prima di aprirsi da solo. *Tutti per oca* ora è
nel bersaglio da 2 a 6 giocatori, salvo 2 (73%); *Oca per tutti* resta facile
con molti giocatori, come prima. Con la piena al 100% *Tutti per oca* a 4
giocatori scendeva all'8%: la causa della sconfitta è il livello dell'acqua,
non le caselle sparite (abbassare `per_level` cambiava poco).

**Misura del 2026-12-28**, con "Distrai la volpe" tra gli aiuti del contadino
(400 partite per riga; i giocatori chiedono sempre la stessa cosa al contadino,
tutto il resto lo sceglie l'IA normale):

| Regolamento | Giocatori | IA normale | Sempre asciuga | Sempre abbassa l'acqua | Sempre distrae la volpe |
|---|---|---|---|---|---|
| Tutti per oca | 1 | 95% | 95% | 98% | 98% |
| Tutti per oca | 2 | 68% | 66% | 83% | 71% |
| Tutti per oca | 4 | 52% | 47% | 77% | 50% |
| Tutti per oca | 6 | 52% | 47% | 78% | 42% |
| Oca per tutti | 1 | 62% | 59% | 71% | 64% |
| Oca per tutti | 2 | 68% | 67% | 76% | 65% |
| Oca per tutti | 4 | 79% | 76% | 88% | 73% |
| Oca per tutti | 6 | 87% | 84% | 93% | 76% |

Distrarre la volpe non è mai la scelta che vince di più: serve a chi è rimasto
indietro, non sostituisce la chiusa. L'IA normale non le dà un valore (C4), come
non lo dà alla chiusa: la prende solo quando sbaglia.

## Acceptance Criteria

| # | Criterio | Prova |
|---|---|---|
| AC-01 | Due attori con `chance 100–100`, `every 1` mettono in coda i loro eventi dopo il prossimo loop, nell'ordine della lista, con due voci `actorPresence` | unit |
| AC-02 | Classica e Sprint con l'attore `director` "Il regista" fanno, a seed 7, la stessa sequenza di mosse, eventi e vincitore di prima; cambia solo il nome della voce di presenza | unit (log confrontato senza la voce rinominata) |
| AC-03 | Un pack con il blocco `director` si carica con l'avviso `director_renamed` e gioca come con l'attore equivalente; con `director` e `actors` dà `director_and_actors` | unit |
| AC-04 | `flood` porta una casella sana a rischio e una a rischio a sparita; `drain` la riporta sana; via e arrivo non cambiano mai | unit |
| AC-05 | Chi si ferma su una casella sparita è in trappola; chi ci passa sopra no; chi era già sopra quando è sparita no | unit |
| AC-05b | Con `cross_cost 2` attraversare l'acqua costa due passi e un tiro che finisce dentro ci cade; con `collapse_on_landing` chi si ferma su una casella a rischio la fa sparire e cade; senza, niente cambia | unit `coop.test.ts` |
| AC-06 | `who: last` tocca il giocatore libero più indietro; `who: chosen` offre solo i bersagli ammessi da `among` e il regista rifiuta un bersaglio non ammesso | unit |
| AC-07 | *Oca per tutti* finisce con `teamResult won` al primo arrivo | unit |
| AC-08 | *Tutti per oca* finisce con `teamResult won` solo quando sono arrivati tutti | unit |
| AC-09 | `level` della piena a 6 dà `teamResult lost` | unit |
| AC-10 | La lobby mostra PvP accanto a Classica, Sprint e Quiz e Coop accanto alla cooperativa; la cooperativa parte con 1 solo giocatore | e2e `coop.spec.ts` + screenshot |
| AC-11 | Le caselle a rischio (strisce, lampeggio) e sparite (tratteggio) si riconoscono in tutti i 9 temi, di giorno e di notte, su telefono e desktop | e2e `coop.spec.ts`: il contrasto misurato sui pixel di ogni casella libera (36 schermate, risoluzione piena), almeno 3:1, tabella in `production/qa/evidence/coop-tiles-contrast-2026-12-25.md` (minimo 3,98); più i 36 screenshot `coop-tiles-*` |
| AC-12 | 1000 partite simulate con IA normali per Regolamento e per 1, 2, 4, 6 giocatori: vittoria tra il 40 e il 70% | simulazione, numeri in Tuning Knobs (in parte fuori: taratura dopo il playtest); `coop-balance.test.ts` controlla che nessuna riga sia degenere |
| AC-13 | Online: host e ospite giocano una partita coop dal link ai risultati sullo stesso hash, con una scelta con bersaglio fatta dall'ospite | e2e `online.spec.ts` |
| AC-14 | Un ospite entra in corsa in una partita coop e vede le stesse caselle a rischio e sparite di chi ospita | unit `record.test.ts` (il record rigiocato dà lo stesso hash e le stesse caselle) + e2e online (stessa storia delle caselle sui due schermi) |
| AC-15 | Lo stesso seed coop dà lo stesso hash in Chromium, Firefox e WebKit | `determinism.spec.ts`, hash fissato in `tests/shared/pinned.ts` |
| AC-16 | Con "Movimento ridotto" acceso le caselle a rischio non lampeggiano e le strisce restano | e2e + screenshot |
| AC-17 | Una partita a 4 giocatori dura tra 3 e 7 minuti a velocità normale | playtest |
| AC-18 | La statua della volpe sta al centro, la sua testa è nell'inquadratura su desktop e telefono, guarda il giocatore del turno, e una pedina dietro di lei si vede attraverso il buco | e2e + screenshot in 9 temi, giorno e notte |
| AC-19 | Una carta della piena dice dove è arrivata l'acqua "su" la soglia del Regolamento, e avvisa a 2 passi (giallo) e a 1 (rosso); dice le caselle cambiate, chi è stato spostato, chi è in trappola | unit `card-outcome.test.ts` + e2e + screenshot giorno e notte, desktop e telefono |
| AC-20 | Ogni Mode del pack openoca ha il suo "Come si gioca" in inglese e in italiano, che si apre dalla lobby e dalla "i"; quello cooperativo nomina la squadra, la piena, le caselle, la volpe, il contadino e gli aiuti | unit `bundled-pack.test.ts` + e2e `how-to-play.spec.ts` + screenshot |
| AC-21 | Un attore fermato da `hold` salta la mossa già in coda o la prossima, una sola volta anche con due `hold`, e le estrazioni della partita non cambiano | unit `cards.test.ts` + e2e `den.spec.ts` + screenshot |
| AC-21b | Il contadino offre "Distrai la volpe": una riga dice che salterà il prossimo attacco, poi che lo ha saltato; un aiuto che non si può prendere si vede spento anche nella zona azioni | e2e `coop.spec.ts` + unit `describe.test.ts` + screenshot |
| AC-22 | Dopo una vittoria di squadra ogni posto ha una 🏆 in più nei risultati e nella lobby; dopo una sconfitta nessuna | e2e `den.spec.ts` + screenshot |

## Open Questions

- **La volpe è troppo?** Due minacce insieme potrebbero pesare su una modalità
  veloce. Se sì, si alza `from_round` o si abbassa `chance`, senza codice.
- **La volpe come pedina che insegue** sul tabellone: rimandata. Nella prima
  versione morde l'ultimo; se il playtest la vuole vedere correre, si aggiunge.
- **Chi è in trappola senza scelta del turno**: nella prima versione aspetta di
  essere ripescato. Se annoia, gli si dà una scelta piccola con `subject:
  "trapped"`, senza codice nuovo.
