# Modalità cooperativa e attori

> **Status**: Designed — 2026-12-22
> **Author**: utente + Claude
> **Last Updated**: 2026-12-22
> **Sistema**: 35 "Modalità cooperativa e attori" (systems-index); in openoca "Tutti contro la volpe" (nome provvisorio)
> **Priority**: da decidere (dopo il gate della milestone 2)

## Summary

La quarta modalità del pack openoca, e la prima **Coop**: tutti i giocatori
vincono o perdono insieme. Lo stagno si allaga e le caselle affondano (**la
piena**), una volpe insegue le oche e le morde (**la volpe**), il contadino dà
una mano dalle sue caselle (**il contadino**). Si arriva in fondo prima che lo
stagno si riempia. Due Regolamenti: **Tutti per oca** (devono arrivare tutti) e
**Oca per tutti** (ne basta una). Per farla, il motore smette di avere un solo
"regista che fa sorprese" e impara gli **attori**: entità del pack con
presenza, eventi, attributi e, se serve, una pedina. Classica e Sprint passano
agli attori senza cambiare il gioco.

> **Quick reference** — Layer: `Feature` · Priority: da decidere · Key deps: 1 Regista, 2 Formato dei pack, 4 Attributi ed entità, 6 Rete, 7 Tabellone, 9 Carte, 10 Inneschi, 11 Vittoria, 12 IA, 14 Modalità

## Overview

Oggi una modalità ha un solo personaggio che fa sorprese: il blocco
`director` di `rules.json` (GDD 10 regola 11), che ogni tanto pesca un evento
per tutti. Il nome si confonde con il **regista globale** (GDD 1), cioè il
motore che esegue i loop, e un solo personaggio non basta per una partita in cui
tre forze agiscono ognuna per conto suo.

Questo GDD fa due cose:

1. **Gli attori** (regole 1–12). Il blocco `director` diventa una lista
   `actors`. Un attore è un'entità del pack (GDD 4) con un nome, un aspetto,
   una **presenza** (quando agisce), un **gruppo di eventi** (cosa fa), i suoi
   **attributi** e, facoltativa, una **pedina** che si muove sul tabellone. Il
   regista globale resta **uno solo** ed esegue gli attori come esegue i
   turni: con lo stesso generatore casuale e lo stesso log, quindi online e
   replay restano deterministici. I comportamenti sono un **vocabolario chiuso
   del motore** regolato dai dati: niente script nei pack (Pilastro 3).
2. **La modalità cooperativa** (regole 13–31), costruita con gli attori: stato
   delle caselle (asciutta, bagnata, affondata), panchina e ripescaggio, aiuti
   tra giocatori con un bersaglio, vittoria e sconfitta di squadra, etichetta
   **PvP / Coop** in lobby.

Un pack derivato rinomina e ridisegna gli attori come vuole (un altro
cattivo, un'altra minaccia, un altro alleato) senza toccare il motore.

## Decisioni prese (2026-12-22, utente)

1. La modalità 4 è una **cooperativa** sul modello di *Forbidden Island*: le
   caselle spariscono e la squadra corre e si aiuta.
2. Nel pack core il tema è **da oca**, come le altre modalità. Un pack derivato
   lo ricuce come vuole, in una build privata.
3. **Tre attori**: la **piena** toglie le caselle, la **volpe** colpisce i
   giocatori, il **contadino** è il buono.
4. **Due vittorie, due Regolamenti** della stessa modalità: **Tutti per oca**
   (tutti devono arrivare) e **Oca per tutti** (basta che arrivi uno).
5. Ogni modalità ha un'etichetta **PvP** o **Coop** che la lobby mostra.
6. Il blocco `director` sparisce: al suo posto gli **attori**. Il regista
   globale resta uno; gli attori sono tanti.
7. **L'online non si rompe**: stesse garanzie di oggi (regole 32–38).
8. Le scelte che costano a sé e aiutano gli altri (sacrifici asimmetrici) sono
   il cuore strategico di *Oca per tutti*.
9. La modalità 3 (PvP con carte in mano) viene dopo e riusa i bersagli della
   regola 20.

## Player Fantasy

*"Lo stagno sale, la volpe è a tre caselle da Marta e io ho fatto 6. Corro al
traguardo o torno indietro a tappare la casella che sta per affondare sotto i
piedi di Luca?"*

Dopo una partita in cui ci si frega a vicenda, si gioca dalla stessa parte. La
tensione arriva dal tabellone, non dagli altri: si vede la casella bagnata che
al prossimo colpo sparisce, si vede la volpe che si avvicina, e ogni turno si
sceglie se correre o aiutare. Si vince ridendo insieme o si affonda insieme. In
*Oca per tutti* ci si sacrifica per il compagno messo meglio; in *Tutti per oca*
nessuno resta indietro.

Una partita dura **4–6 minuti** con 2–6 giocatori. È una modalità da giocare
tra una partita seria e l'altra: si capisce in dieci secondi.

## Detailed Design

### Core Rules

#### Attori (vale per tutte le modalità)

1. **Un attore è un'entità** (GDD 4 regola 1: un nuovo tipo di entità, come
   previsto). Si dichiara in `rules.json`, nella lista `actors`:

   | Chiave | Valore | Significato |
   |---|---|---|
   | `id` | id | unico nel Regolamento; è anche il nome dell'entità (`actor:<id>`) |
   | `name` | testo | il nome mostrato ("La piena", "La volpe") |
   | `icon` | id | l'icona nella timeline e nel log |
   | `color` | `#rrggbb` facoltativo | il colore della sua card nella timeline; default il colore del tema per il regista (`director`, GDD 32) |
   | `presence` | oggetto | quando agisce (regola 3) |
   | `group` | id di un gruppo di eventi | cosa fa: quando agisce, pesca un evento da qui |
   | `pawn` | oggetto facoltativo | una pedina sul tabellone (regole 7–10) |
   | `from_round` | intero ≥ 1, default 1 | il primo round in cui può agire |

   Gli attributi di un attore sono quelli di `attributes.json` con
   `entities: ["actor:<id>"]` (GDD 4 regola 1).
2. **L'ordine della lista è l'ordine di valutazione.** Quando due attori
   agiscono nello stesso punto, il primo della lista estrae per primo e il suo
   evento entra per primo in coda. È una regola fissa perché due macchine
   devono fare le stesse estrazioni nello stesso ordine (regola 33).
3. **Presenza.** È la presenza del regista di oggi (GDD 10 regola 11), con una
   scelta in più su cosa contare:

   | Chiave | Valore | Significato |
   |---|---|---|
   | `chance` | `{ min, max }`, interi 0–100 | la finestra della probabilità, come oggi |
   | `every` | intero 1–99 | ogni quanti … |
   | `per` | `"player_loop"` (default) o `"round"` | … loop giocatore, oppure round |

   Con `per: "player_loop"` l'attore agisce con la stessa frequenza per turno a
   2 come a 6 giocatori (come oggi). Con `per: "round"` agisce una volta ogni
   tanti round: più giocatori fanno più turni tra un suo intervento e l'altro.
   Il momento dell'estrazione e quello dell'intervento restano quelli di oggi:
   alla fine del loop turno (o all'inizio del round, con `per: "round"`), e
   l'evento entra **dopo il prossimo loop**, così la timeline lo mostra un loop
   prima.
4. **Le estrazioni degli attori sono indipendenti.** Ognuno tira la sua
   presenza; la probabilità di uno non cambia se un altro è appena scattato.
   Se scattano insieme, i loro eventi vanno in coda uno dopo l'altro, in ordine
   di lista. `max_actors_per_loop` (facoltativo, in `rules.json`) dice quanti al
   massimo possono scattare nello stesso punto: i successivi saltano il turno e
   il log lo dice (`actorPresence` con `fired: false, capped: true`).
5. **L'evento di un attore ha l'attore per soggetto.** Gli effetti senza
   bersaglio (regola 20) toccano l'attore stesso: `attribute` cambia un suo
   attributo, `move` muove la sua pedina. Con `target: all` toccano tutti i
   giocatori, come oggi.
6. **Il log.** `directorPresence { presence, fired, launched }` diventa
   `actorPresence { actor, presence, fired, launched }`. L'interfaccia dice
   "{nome} prepara qualcosa…" al posto di "Il regista prepara qualcosa…".
7. **Pedina.** Un attore con `pawn` ha una posizione sul tabellone:

   | Chiave | Valore | Significato |
   |---|---|---|
   | `figure` | id di `figures.json` facoltativo | il modello; senza, una pedina generica nel colore dell'attore |
   | `start` | intero, anche negativo | la casella di partenza; negativo vuol dire fuori dal tabellone, prima del via (−3: tre passi prima dell'1) |
   | `move` | `{ by }` o `{ dice: true }` | di quanto avanza quando agisce: un numero fisso o un tiro con i dadi del Regolamento |
   | `on_reach` | lista di effetti | cosa succede a chi raggiunge (regola 9) |

8. **La pedina si muove solo con il suo evento o con un effetto** (regola 21
   `move_actor`). Agire non vuol dire muoversi: la presenza decide *quando*,
   l'evento decide *cosa*. L'effetto `actor_step` nell'evento della volpe la fa
   avanzare del suo `move`.
9. **Raggiungere.** Quando la pedina di un attore **si ferma** su una casella
   con dei giocatori, ognuno di loro, nell'ordine dei posti, subisce
   `on_reach` (soggetto: il giocatore). Passare sopra un giocatore senza
   fermarsi non conta. Anche un giocatore che **si ferma** sulla casella della
   pedina subisce `on_reach`. Così la volpe non è un muro, ma è meglio non
   finirle addosso.
10. **Una pedina non è un giocatore.** Non ha turni, non vince, non entra nella
    classifica, non subisce caselle né eventi `target: all`. Il log ha
    `actorMoved { actor, from, to }`.
11. **Classica e Sprint con gli attori.** Il blocco `director` di oggi diventa
    un solo attore, `goose` ("L'oca"): stessa presenza, stessa cadenza, stesso
    gruppo, nessuna pedina. Il gioco è identico, estrazione per estrazione.
    Cambia solo il nome nel log e quindi l'hash (regola 37).
12. **Compatibilità.** Un pack che ha ancora `director` si carica: il blocco
    diventa l'attore `director` con nome "Il regista", e il validatore avvisa
    `director_renamed` ("usa `actors`"). Avere sia `director` sia `actors` è un
    errore (`director_and_actors`). L'avviso diventa un errore alla 2.0.

#### Modalità cooperativa

13. **Etichetta.** Ogni modalità ha `kind`: `"pvp"` (default) o `"coop"`. La
    lobby (GDD 31) mostra l'etichetta **PvP** o **Coop** accanto al nome, nel
    selettore delle modalità e nella riga Modalità · Regolamento, e così
    l'elenco delle stanze pubbliche (GDD 6 regola 3c). Classica, Sprint e Quiz
    sono PvP.
14. **Squadra.** In una modalità `coop` tutti i giocatori, persone e IA, sono
    una squadra: vincono o perdono insieme. Si gioca **anche da soli** (1
    giocatore, con o senza IA compagne); il minimo di posti di una modalità
    `coop` è 1.
15. **Stato delle caselle.** Ogni casella è **asciutta**, **bagnata** o
    **affondata**. All'inizio sono tutte asciutte. Il via e l'arrivo non si
    bagnano mai. Le caselle hanno lo stato solo nelle modalità che usano gli
    effetti della regola 21; nelle altre non si vede.
16. **Bagnare e asciugare.** L'effetto `flood` fa scendere di uno lo stato di
    alcune caselle: un'asciutta si bagna, una bagnata **affonda**. L'effetto
    `drain` riporta all'asciutto una casella bagnata. Una casella affondata non
    torna più. È la regola di *Forbidden Island*: la casella bagnata è il
    preavviso, si vede in anticipo e si può salvare.
17. **Muoversi sulle caselle.** Una casella bagnata si usa come le altre. Una
    affondata si **attraversa** contando il passo (si salta sopra), ma chi ci
    si **ferma** cade in acqua: va **in panchina** (regola 18). Le caselle
    speciali (evento, contadino) affondate perdono il loro effetto.
18. **Panchina.** Un giocatore in panchina è fuori dal tabellone: la sua pedina
    sta a bordo tavolo, non subisce caselle, volpe né eventi `target: all`. Il
    suo turno resta nel round, ma al posto del tiro ha la **scelta di
    panchina** (regola 22). Torna in gioco solo con `rescue` (regola 21). La
    panchina è uno stato del giocatore, `benched`, nel log `benched { player,
    cause }` e `rescued { player, by, at }`.
19. **Arrivati.** Chi arriva al traguardo resta in gioco con il suo turno, come
    chi è in panchina: al posto del tiro ha la **scelta dell'arrivo** (regola
    22). Serve in *Tutti per oca*, dove si aspetta l'ultimo; in *Oca per tutti*
    il primo arrivo chiude la partita (regola 26).
20. **Bersagli.** Ogni effetto può avere `who`:

    | `who` | Chi tocca |
    |---|---|
    | `self` (default) | il soggetto del loop, come oggi |
    | `chosen` | un giocatore scelto da chi gioca il loop, tra quelli ammessi da `among` |
    | `others` | tutti i giocatori tranne il soggetto |
    | `all` | tutti i giocatori |

    `among` (facoltativo, con `chosen`): `"on_board"`, `"benched"`,
    `"arrived"`, `"any"` (default `"on_board"`). Il soggetto non può scegliere
    sé stesso. Se nessuno è ammesso, l'opzione che lo chiede non si mostra.
    Un'opzione con effetti `chosen` chiede **un** bersaglio, valido per tutti
    i suoi effetti `chosen`.
21. **Nuovi effetti** (il vocabolario chiuso del GDD 9 regola 4 cresce):

    | Effetto | Campi | Cosa fa |
    |---|---|---|
    | `flood` | `count`, `where` | bagna o affonda `count` caselle (regola 16), scelte secondo `where` (regola 23) |
    | `drain` | `count`, `where` | asciuga `count` caselle bagnate |
    | `actor_step` | — | la pedina del soggetto attore avanza del suo `move` |
    | `move_actor` | `actor`, `by` | sposta la pedina di un attore di `by` caselle (negativo: indietro; mai prima di `start`) |
    | `bench` | — | manda in panchina chi è toccato |
    | `rescue` | — | riporta chi è toccato (dalla panchina) sulla casella del soggetto; se è affondata, sulla prima asciutta o bagnata prima di essa |
    | `give_roll` | `share` (`half` o `all`) | il soggetto cede metà (per difetto) o tutto il tiro di questo turno al bersaglio, che si muove di tanto subito dopo; il soggetto si muove del resto |
    | `shield` | `rounds` | chi è toccato non va in panchina e la volpe non lo raggiunge per `rounds` round |

22. **Le tre scelte del turno.** Un Regolamento `coop` ha `turn_choice` con tre
    gruppi di eventi (GDD 9), ognuno con opzioni:

    | Chiave | Quando | Esempio openoca |
    |---|---|---|
    | `on_board` | prima del tiro, per chi è in gioco | "Tira", "Tira e cedi metà a…", "Scudo a… (non tiri)" |
    | `benched` | al posto del tiro, per chi è in panchina | "Grida aiuto" (asciuga 1 casella vicino al primo), "Distrai la volpe" (−2 alla volpe) |
    | `arrived` | al posto del tiro, per chi è arrivato | "Lancia una corda a…" (ripesca), "Spingi…" (+2 a un compagno) |

    La scelta è un loop evento con il giocatore come soggetto, come gli eventi a
    scelta di oggi (GDD 9 regola 11): stesso timer, stessa IA, stessa
    timeline. "Tira" senza altro è l'opzione predefinita quando il timer
    scade. Un Regolamento senza `turn_choice` gioca il turno come oggi.
23. **Dove agisce la piena** (`where`, per `flood` e `drain`):

    | `where` | Caselle |
    |---|---|
    | `random` | a caso tra quelle ammesse |
    | `ahead` | a caso tra le `ahead_span` caselle davanti al primo giocatore in gioco |
    | `near_subject` | le più vicine al soggetto, prima avanti poi indietro |
    | `wet` | (solo `drain`) a caso tra le bagnate |

    Le estrazioni usano il generatore del regista, in ordine di casella. Se le
    caselle ammesse sono meno di `count`, l'effetto ne tocca quante ce ne sono.
24. **Livello dell'acqua.** La piena ha l'attributo `level` (intero, da 1 a
    `level_max`). Il numero di caselle che la piena bagna ogni volta che agisce
    viene dalla tabella `flood_per_level` (formula C1). Alcuni eventi alzano il
    livello (`attribute`, `delta +1`), il contadino lo abbassa. Quando `level`
    arriva a `level_max`, la squadra perde (regola 27).
25. **Vittoria di squadra.** `win` ha un nuovo tipo, `{ "type": "team", "need":
    "all" | "one" }`.
26. **Oca per tutti** (`need: "one"`): la squadra vince appena **un** giocatore
    arriva al traguardo. La partita finisce lì.
27. **Tutti per oca** (`need: "all"`): la squadra vince quando **tutti** i
    giocatori sono arrivati; chi è in panchina va prima ripescato. La squadra
    perde se:
    - il livello dell'acqua arriva a `level_max` (in tutti e due i
      Regolamenti);
    - non c'è più nessuno in gioco: tutti in panchina, nessun arrivato che
      possa ripescare (in tutti e due);
    - si arriva a `max_rounds`, se c'è.
28. **Fine partita.** La schermata dei risultati (GDD 22) dice **"Ce l'avete
    fatta!"** o **"Lo stagno ha vinto"** (il testo viene dal pack), con chi è
    arrivato, chi è in panchina e i numeri della partita: round, caselle
    affondate, ripescaggi. Niente classifica: nelle modalità `coop` la
    classifica del GDD 11 non c'è.
29. **Il pack openoca, modalità `coop`.**
    - **Tabellone** `coop-30`: 30 caselle in linea, arrivo esatto spento; 4
      caselle del contadino (alle 7, 14, 21, 26), il resto normali.
    - **Attori**, in quest'ordine:
      1. `flood`, "La piena": `per: player_loop`, `every: 2`, `chance 100–100`
         (agisce sempre, ogni 2 turni), gruppo `flood` (bagna secondo C1;
         1 evento su 4 alza anche il livello).
      2. `fox`, "La volpe": pedina, `start −3`, `move { dice: true }`,
         `on_reach [bench]`, `from_round 3`, `per: round`, `every 1`,
         `chance 60–80`, gruppo `fox` (avanza; a volte "fiuta" e avanza di 2 in
         più, a volte si ferma a mangiare).
      3. `farmer`, "Il contadino": nessuna presenza a caso (`chance 0–0`):
         agisce dalle sue caselle, con un innesco `tile_landed` sul tipo
         `farmer` (GDD 10). Gruppo `farmer`: asciuga 2 caselle, rimanda la volpe
         indietro di 4, ripesca chi vuoi, abbassa il livello di 1.
    - **Attributi**: `level` della piena (`entities: ["actor:flood"]`, da 1 a
      6, visibile nel HUD come barra).
    - **Regolamenti**: `coop-all` "Tutti per oca" e `coop-one` "Oca per tutti".
      *Oca per tutti* è più facile per costruzione (basta uno), quindi parte
      con `level 2` e bagna di più (`flood_per_level` spostata di uno).
    - **Eventi** EN + IT per i tre attori e per le tre scelte del turno; i temi
      li ritoccano come oggi (GDD 14 regole 19–21).
30. **Sacrifici asimmetrici.** Le opzioni di `on_board` in openoca hanno almeno
    due scelte che costano a chi le fa e aiutano altri: "Cedi tutto il tiro a…"
    e "Fai da esca" (la volpe si sposta sulla tua casella, tu vai in panchina,
    chi scegli è scudato per 2 round). Sono le scelte che in *Oca per tutti*
    fanno vincere: mandare avanti chi sta messo meglio.
31. **L'IA in squadra** (GDD 12). Con `turn_choice`, l'IA sceglie l'opzione con
    il punteggio più alto (formula C4): in *Oca per tutti* spinge chi è più
    avanti, in *Tutti per oca* ripesca e aiuta chi è più indietro; scuda chi ha
    la volpe a meno di 6 caselle. L'IA facile sceglie a caso tra le due
    migliori.

#### Online e determinismo

32. **Un solo regista.** Gli attori non sono peer e non sono processi: sono
    righe nella coda del regista globale di chi ospita (GDD 6 regola 2), come i
    turni. Chi è ospite rigioca il log come oggi.
33. **Un solo generatore, ordine fisso.** Ogni estrazione (presenza, caselle da
    bagnare, passi della volpe, opzioni dell'IA) usa il generatore del regista,
    nell'ordine: attori in ordine di lista (regola 2), caselle in ordine di
    numero (regola 23), giocatori in ordine di posto (regola 9).
34. **Solo interi nel log.** Le nuove voci (`actorPresence`, `actorMoved`,
    `tileState { tile, state }`, `benched`, `rescued`, `shielded`,
    `teamResult`) hanno solo interi e id, perché l'hash le somma (ADR-0001).
35. **Le scelte sono azioni.** La scelta del turno, con il suo bersaglio, è
    un'azione `{ option, target }` che il regista accetta solo se il bersaglio
    è ammesso (regola 20). Un ospite che manda un bersaglio non valido viene
    rifiutato come oggi un'azione fuori fase.
36. **Lo stato si ricostruisce dal log.** Stato delle caselle, posizione delle
    pedine e panchina non viaggiano a parte: chi entra in corsa (GDD 6 regola
    8b), chi si riconnette e chi prende un posto lasciato li ottengono
    rigiocando il record. In una modalità `coop` chi entra in corsa parte dal
    via, in gioco.
37. **Versione.** Il cambio del log (regola 6) e la nuova forma dell'azione
    cambiano l'hash di ogni partita: si alza la versione del gioco e la versione
    del protocollo (GDD 6). Un ospite con la versione vecchia viene rifiutato
    con `version` (succede già oggi). Le partite delle modalità di oggi restano
    identiche **mossa per mossa** (AC-02): cambia solo il nome di una voce.
38. **Regressione.** Il test di determinismo esistente (Chromium, Firefox,
    WebKit) gira anche su una partita `coop` con 4 IA, e l'e2e online fa una
    partita `coop` tra due browser (AC-14).

### States and Transitions

**Casella**

| Da | Evento | A |
|---|---|---|
| asciutta | `flood` | bagnata |
| bagnata | `flood` | affondata |
| bagnata | `drain` | asciutta |
| affondata | — | (resta) |

**Giocatore in una modalità `coop`**

| Da | Evento | A |
|---|---|---|
| in gioco | si ferma su una casella affondata, `on_reach` con `bench`, `bench` | in panchina (se non scudato) |
| in panchina | `rescue` | in gioco, sulla casella di chi ripesca |
| in gioco | arriva al traguardo | arrivato |
| qualsiasi | `teamResult` | partita finita |

**Squadra**: in partita → vinto (regole 26–27) o perso (regola 27).

### Interactions with Other Systems

| Sistema | Cosa cambia |
|---|---|
| 1 Regista | esegue gli attori: presenza, pedine, raggiungere; stato delle caselle; panchina; scelta del turno; vittoria di squadra |
| 2 Formato dei pack | schema: `actors`, `kind`, `turn_choice`, `win.team`, `who`/`among`, nuovi effetti, `flood_per_level`, `ahead_span`; errori e avvisi (Edge Cases) |
| 4 Attributi ed entità | nuovo tipo di entità `actor:<id>` (regola 1); sostituisce l'entità `director` |
| 6 Rete | nuova forma dell'azione di scelta; versione del protocollo; nessun messaggio nuovo |
| 7 Tabellone | stato delle caselle |
| 9 Carte | effetti con bersaglio, opzioni che chiedono un giocatore |
| 10 Inneschi | la regola 11 (presenza del regista) passa agli attori |
| 11 Vittoria | `win.team`, sconfitta di squadra, niente classifica in coop |
| 12 IA | punteggio delle scelte coop (C4) |
| 17 Rendering | caselle bagnate (acqua bassa, riflesso) e affondate (sparite sotto l'acqua); pedina dell'attore; panchina a bordo tavolo |
| 20 Timeline | card degli attori con nome, icona e colore |
| 21 HUD | barra del livello; stato in panchina/arrivato sulle righe dei giocatori |
| 22 Schermate | risultati di squadra |
| 31 Lobby | etichetta PvP/Coop; 1 posto minimo in coop |
| 32 Temi | colore della card per attore (default quello del regista) |

## Formulas

### C1. Caselle bagnate per intervento

`n = flood_per_level[level − 1]`

| Variabile | Tipo | Valori | Fonte |
|---|---|---|---|
| `level` | int | 1–`level_max` | attributo della piena |
| `flood_per_level` | lista di int | lunga `level_max`, ogni valore 0–10 | `rules.json` |

openoca *Tutti per oca*: `level_max 6`, `flood_per_level [1, 2, 2, 3, 3, 4]`.
*Oca per tutti*: `[2, 2, 3, 3, 4, 5]`, partenza `level 2`.

Esempio: livello 3 in *Tutti per oca* → 2 caselle per intervento.

### C2. Quanto corre la piena

`interventi ≈ turni / every` · `affondate ≈ (interventi × n̄ − asciugate) / 2`

| Variabile | Significato | Valori openoca |
|---|---|---|
| `turni` | turni giocati in tutta la partita | ~35 con 4 giocatori |
| `every` | cadenza della piena, per turno | 2 |
| `n̄` | caselle bagnate in media per intervento (C1) | ~2,3 |
| `asciugate` | `drain` fatti da contadino, panchina e aiuti | 0–15 |

Con `every: 2` per turno, la piena agisce in media ogni 2 turni a ogni numero di
giocatori. Le caselle che possono affondare sono 24 (30 meno via, arrivo e 4
del contadino). Una casella affonda dopo due colpi.

Esempio, 4 giocatori, dado da 6 (media 3,5): il primo arriva in ~8–9 dei suoi
turni, ~35 turni in tutto. La piena interviene ~17 volte e bagna ~39 volte:
senza nessuno che asciughi affonderebbero ~19 caselle su 24, cioè lo stagno
vince. Con ~10 asciugate ne affondano ~14, e la squadra ci arriva solo
saltandole o con l'aiuto di qualcuno. È lo scopo: senza aiutarsi si perde,
aiutandosi si arriva per poco. Le cifre vanno verificate con AC-13.

### C3. La volpe

Parte a `start −3` dal round 3 e avanza in media 3,5 × 0,7 ≈ 2,5 caselle per
round, meno di un giocatore (3,5 per turno). Raggiunge chi resta indietro:
chi è in panchina e tarda il ripescaggio, chi si ferma per aiutare.

### C4. Punteggio dell'IA

Per ogni opzione ammessa (e ogni bersaglio, se ne chiede uno):

`s = w_progress·Δp + w_rescue·r + w_safety·k − w_cost·c`

| Variabile | Significato |
|---|---|
| `Δp` | passi medi guadagnati dalla squadra; in *Oca per tutti* solo quelli del giocatore più avanti |
| `r` | 1 se riporta in gioco qualcuno, altrimenti 0 |
| `k` | 1 se toglie dalla portata della volpe (6 caselle) o da una casella bagnata qualcuno che c'è |
| `c` | passi o turni che l'opzione costa al soggetto |

Pesi in `config.json` `ai.coop_normal` / `ai.coop_hard` (default 1, 4, 3, 1).
Pareggio: la prima opzione della lista.

### C5. Durata

`T ≈ turni × durata media di un loop` (GDD 30). Con 4 giocatori: ~35 turni +
~17 interventi della piena + ~10 della volpe + ~4 del contadino ≈ 66 loop × 4 s
≈ **4–5 minuti**. Da misurare in playtest.

## Edge Cases

- **Tutti in panchina ma qualcuno arrivato** (*Tutti per oca*): non si perde;
  gli arrivati ripescano con la scelta dell'arrivo.
- **Tutti in panchina e nessuno arrivato**: si perde subito (regola 27), anche
  se la panchina potrebbe asciugare caselle: senza nessuno in gioco non
  arriverebbe mai nessuno.
- **`rescue` su una casella affondata**: il ripescato va sulla prima casella non
  affondata prima di essa; se non ce n'è, sul via.
- **La volpe raggiunge chi è scudato**: niente `on_reach`; lo scudo resta.
- **La volpe arriva al traguardo**: si ferma lì, ma non raggiunge chi è
  arrivato (gli arrivati sono fuori dalla sua portata).
- **`give_roll` verso chi è in panchina**: non ammesso (`among: on_board`).
- **`flood` con tutte le caselle già affondate o protette**: tocca quelle che
  ci sono, anche zero; il log lo dice.
- **Due effetti `chosen` nella stessa opzione con `among` diversi**: errore del
  validatore `chosen_among_mismatch`.
- **Un ospite esce mentre ha una scelta aperta**: il timer scade e vale
  l'opzione predefinita, come oggi per gli eventi a scelta.
- **Un attore con pedina in una modalità senza stato delle caselle**: va bene;
  la pedina c'è, le caselle no.
- **`move_actor` su un attore senza pedina**: errore del validatore
  `actor_without_pawn`.
- **Validatore**: `unknown_actor`, `duplicate_actor`, `actor_presence_range`
  (`min > max`), `actor_never` (avviso, `max 0` senza inneschi che lo usino),
  `director_renamed` (avviso), `director_and_actors`, `flood_table_length`
  (`flood_per_level` non lunga `level_max`), `coop_without_team_win` (una
  modalità `coop` con `win` diverso da `team`), `team_win_in_pvp`.

## Dependencies

**A monte:** 1 Regista, 2 Formato dei pack, 4 Attributi ed entità, 7
Tabellone, 9 Carte, 10 Inneschi, 11 Vittoria, 12 IA, 14 Modalità.

**A valle:** 6 Rete (forma dell'azione), 17 Rendering, 20 Timeline, 21 HUD, 22
Schermate, 31 Lobby, 32 Temi; modalità 3 (PvP con carte, da progettare), che
riusa `who`/`among` e la scelta del turno.

**Documenti da aggiornare all'implementazione:** GDD 10 regola 11 (rimanda qui),
GDD 4 regola 1 (entità `actor:<id>` al posto di `director`), GDD 2 (schema),
GDD 9 regola 4 (vocabolario degli effetti), GDD 11 (vittoria di squadra), GDD
31 (etichetta).

## Tuning Knobs

| Manopola | Dove | openoca | Range sicuro | Effetto |
|---|---|---|---|---|
| `actors[].presence.chance` | `rules.json` | vedi regola 29 | 0–100 | quanto spesso agisce un attore |
| `actors[].presence.every` | `rules.json` | piena 2, volpe 1 | 1–6 | ogni quanti turni o round estrae |
| `actors[].from_round` | `rules.json` | volpe 3 | 1–6 | quando entra in gioco: più tardi, meno pressione all'inizio |
| `actors[].pawn.start` | `rules.json` | volpe −3 | −8 – 0 | quanto è vicina al via |
| `actors[].pawn.move` | `rules.json` | dado | `by` 1–4 o dado | quanto è veloce; sopra la media del dado raggiunge tutti |
| `max_actors_per_loop` | `rules.json` | nessuno | 1–3 | quanto caos in un solo momento |
| `level_max` | `rules.json` | 6 | 4–10 | quanto dura la partita prima della sconfitta per acqua |
| `flood_per_level` | `rules.json` | [1,2,2,3,3,4] | valori 0–5 | quanto bagna la piena (C1, C2) |
| livello iniziale | `attributes.json` / Regolamento | 1 (tutti), 2 (uno) | 1–`level_max − 2` | difficoltà di partenza |
| `ahead_span` | `rules.json` | 8 | 4–15 | quanto lontano davanti al primo colpisce |
| caselle del contadino | `boards/coop-30.json` | 4 | 2–6 | quanto aiuto c'è sul percorso |
| `turn_choice` | `rules.json` + eventi | 3 gruppi | 2–4 opzioni per gruppo | quali aiuti esistono (più di 4 rallenta la scelta) |
| pesi dell'IA | `config.json` `ai.coop_*` | 1, 4, 3, 1 | 0–10 | quanto l'IA aiuta invece di correre (C4) |

Obiettivo di taratura: con 4 IA normali, **vittoria tra il 40 e il 70%** in tutti
e due i Regolamenti, a 2, 4 e 6 giocatori (AC-13). Il dramma conta più
dell'equilibrio: una sconfitta per una casella è una bella sconfitta.

## Acceptance Criteria

| # | Criterio | Prova |
|---|---|---|
| AC-01 | Un Regolamento con due attori che agiscono sempre (`chance 100–100`, `every 1`) mette in coda i due eventi dopo il prossimo loop, nell'ordine della lista, con due voci `actorPresence` | unit |
| AC-02 | Classica e Sprint con l'attore `goose` fanno, a seed 7, la stessa sequenza di mosse, eventi e vincitore di prima; cambia solo il nome della voce di presenza | unit (log confrontato senza la voce rinominata) |
| AC-03 | Un pack con `director` si carica con l'avviso `director_renamed` e gioca come con l'attore equivalente; con `director` e `actors` dà `director_and_actors` | unit |
| AC-04 | `flood` bagna un'asciutta e affonda una bagnata; `drain` asciuga; via e arrivo non cambiano mai | unit |
| AC-05 | Chi si ferma su una casella affondata va in panchina; chi ci passa sopra no | unit |
| AC-06 | La pedina della volpe che si ferma sulla casella di due giocatori applica `on_reach` a tutti e due in ordine di posto; uno scudato non subisce niente | unit |
| AC-07 | Una scelta `chosen` offre solo i bersagli ammessi da `among`, e il regista rifiuta un bersaglio non ammesso | unit |
| AC-08 | `give_roll half` con tiro 5: il bersaglio avanza di 2, il soggetto di 3 | unit |
| AC-09 | *Oca per tutti*: la partita finisce con `teamResult won` al primo arrivo | unit |
| AC-10 | *Tutti per oca*: con un giocatore in panchina la partita non finisce; ripescato e arrivato, `teamResult won` | unit |
| AC-11 | Il livello a `level_max` dà `teamResult lost`; tutti in panchina senza arrivati dà `teamResult lost` | unit |
| AC-12 | La lobby mostra PvP accanto a Classica, Sprint e Quiz e Coop accanto alla cooperativa; la cooperativa parte con 1 solo giocatore | e2e + screenshot |
| AC-13 | 1000 partite simulate con IA normali per Regolamento e per 2, 4, 6 giocatori: vittoria tra il 40 e il 70% | script di simulazione (osservazione, non verdetto: i numeri vanno nel GDD) |
| AC-14 | Online: host e ospite giocano una partita coop dal link ai risultati sullo stesso hash, con una scelta con bersaglio fatta dall'ospite | e2e `online.spec.ts` |
| AC-15 | Un ospite entra in corsa in una partita coop e vede le stesse caselle affondate, la volpe allo stesso posto e la stessa panchina di chi ospita | unit `session.test.ts` |
| AC-16 | Lo stesso seed coop dà lo stesso hash in Chromium, Firefox e WebKit | test di determinismo |
| AC-17 | Caselle bagnate e affondate, volpe, panchina, barra del livello e risultati di squadra si vedono su telefono e desktop | screenshot in `production/qa/evidence/` |
| AC-18 | Una partita a 4 giocatori dura tra 3 e 7 minuti a velocità normale | playtest |

## Open Questions

- **Titoli buffi a fine partita** ("Martire dello stagno", "Ha salvato tutti"):
  proposti, non decisi. Si vedono dopo il primo playtest.
- **Il nome della modalità** in openoca: "Tutti contro la volpe" è provvisorio.
- **La volpe è troppo?** Due minacce insieme potrebbero pesare su una modalità
  veloce. Se sì, si alza `from_round` o si abbassa `chance`, senza codice.
- **Il Regolamento "director" di oggi** ("With the director") cambia nome in
  "Con l'oca" o resta?
