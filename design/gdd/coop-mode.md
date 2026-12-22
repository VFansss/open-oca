# Modalità cooperativa e attori

> **Status**: In progress — 2026-12-22 (versione snella; passo 1, gli attori, fatto: regole 1–9, AC-01–03)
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
11. La modalità 3 (PvP con carte in mano) viene dopo e riusa i bersagli della
    regola 13.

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
7. **Il log.** `directorPresence { presence, fired, launched }` diventa
   `actorPresence { actor, presence, fired, launched }`. L'interfaccia dice
   "{nome} prepara qualcosa…".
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
    chiede non si mostra. Un'opzione chiede **un solo** bersaglio, valido per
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
    `flood_per_level` con il livello della piena (formula C1).
16. **Dove** (`where`):

    | `where` | Caselle ammesse |
    |---|---|
    | `random` (default) | tutte quelle che l'effetto può cambiare |
    | `ahead` | quelle tra le `ahead_span` caselle davanti al giocatore in gara più avanti |
    | `near_subject` | le più vicine al soggetto (un giocatore), prima avanti poi indietro |

    Tra le ammesse si sceglie a caso con il generatore del regista. Se sono
    meno di `count`, l'effetto ne cambia quante ce ne sono, anche zero.
17. **Una casella sparita** perde gli effetti del suo tipo e ha invece quelli di
    `rules.json` `gone_effects` (openoca: `[{ "type": "trap" }]`). Chi ci si
    **ferma** cade in acqua: è in trappola, con le regole di oggi (GDD 7 regola
    6). Passarci sopra non fa niente. Chi è già fermo su una casella quando
    sparisce non cade: la trappola scatta solo all'arrivo.
18. **Ripescare** è l'effetto `release` con `who: chosen, among: trapped`: il
    ripescato è libero e al suo turno riparte da lì. Vale anche la regola di
    oggi: chi si ferma sulla casella di un giocatore in trappola lo libera e ci
    resta lui (GDD 7 regola 6), cioè "si tuffa a salvarlo".
19. **Livello dell'acqua.** La piena ha l'attributo `level` (1–`level_max`),
    visibile nel HUD come barra. Gli eventi della piena lo alzano, il contadino
    lo abbassa (regola 6).
20. **La scelta del turno.** In openoca, un innesco `loop_start` con `loop:
    turn` e `launch: now` lancia, prima del tiro, un evento a scelta del gruppo
    `help` con il giocatore come soggetto (GDD 10, GDD 9 regola 11): stesso
    timer, stessa IA, stessa timeline. La prima opzione, "Tira e basta", non fa
    niente ed è quella che vale quando il timer scade. Chi è in trappola non ha
    la scelta: l'innesco ha `subject: "free"` (campo nuovo e facoltativo degli
    inneschi con soggetto: `"free"`, `"trapped"`, `"any"`, default `"any"`).
21. **Sacrifici asimmetrici.** Le opzioni di `help` in openoca hanno almeno due
    scelte che costano a chi le fa e aiutano altri, scritte solo con effetti di
    oggi più `who`:
    - **"Spingi un compagno"**: `move +3` a `chosen`, `skip 1` a sé;
    - **"Tutti avanti"**: `move +1` a `others`, `move −2` a sé;
    - **"Tuffati a salvarlo"**: `release` a `chosen` (`among: trapped`), `skip 1` a
      sé;
    - **"Tira e basta"**.

    In *Oca per tutti* fanno vincere: si manda avanti chi sta messo meglio.
22. **Vittoria di squadra.** `win` ha un nuovo tipo:
    `{ "type": "team", "need": "all" | "one", "lose": { "actor", "attribute",
    "at_least" } }`.
23. **Oca per tutti** (`need: "one"`): la squadra vince appena **un** giocatore
    arriva al traguardo.
24. **Tutti per oca** (`need: "all"`): la squadra vince quando **tutti** sono
    arrivati. Chi arriva ha finito e guarda; gli altri continuano.
25. **Sconfitta**, in tutti e due i Regolamenti: quando l'attributo di `lose`
    raggiunge `at_least` (openoca: `level` della piena a 6), oppure a
    `max_rounds`, se c'è. Una trappola senza via d'uscita si apre già da sola
    se nessuno può liberarla (GDD 7 regola 6), quindi la partita non si blocca
    mai. La schermata dei risultati (GDD 22) dice **"Ce l'avete fatta!"** o
    **"Lo stagno ha vinto"** (testi del pack), con chi è arrivato e i numeri
    della partita: round, caselle sparite, ripescaggi. Il log ha `teamResult {
    won }`.
26. **L'IA in squadra** (GDD 12) sceglie l'opzione di `help` con il punteggio
    più alto (formula C4): in *Oca per tutti* spinge chi è più avanti, in *Tutti
    per oca* ripesca e aiuta chi è più indietro. L'IA facile sceglie a caso tra
    le due migliori.
27. **Il pack openoca, modalità `coop`** ("Tutti contro la volpe").
    - **Tabellone** `coop-30`: 30 caselle in linea, senza arrivo esatto; 4
      caselle del contadino (alle 7, 14, 21, 26); il resto normali.
    - **Attori**, in quest'ordine:
      1. `flood`, "La piena": `per: player_loop`, `every: 2`, `chance 100–100`
         (agisce sempre, ogni 2 turni). Gruppo `flood`: `flood count: "level"
         where: ahead`; un evento su 4 alza anche `level` di 1.
      2. `fox`, "La volpe": `per: round`, `every: 1`, `chance 50–70`,
         `from_round 3`. Gruppo `fox`: `trap` a `last` ("La volpe morde chi è
         rimasto indietro"); a volte invece fiuta e non fa niente.
      3. `farmer`, "Il contadino": senza presenza. Un innesco `tile_landed` sul
         tipo `farmer` lancia il gruppo `farmer` con il giocatore come
         soggetto: un evento a scelta tra "Asciuga 2 caselle" (`drain 2
         near_subject`), "Abbassa l'acqua" (`attribute actor: flood level
         −1`), "Ripesca un compagno" (`release chosen trapped`).
    - **Attributo** `level` della piena: da 1 a 6, iniziale 1.
    - **Regolamenti**: `coop-all` "Tutti per oca" e `coop-one` "Oca per tutti".
      *Oca per tutti* è più facile per costruzione (basta uno), quindi parte con
      `level 2` e `flood_per_level` più alta (C1).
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
     19) scurisce il tavolo, non i segnali. Il tratteggio ha un **doppio
     contorno**, chiaro e scuro, così si vede su un tema chiaro di giorno e su
     uno scuro di notte.
27d. **Lampeggio sicuro**: al massimo 2 lampi al secondo (sotto la soglia di 3
     per la fotosensibilità). Con "Movimento ridotto" acceso (GDD 24) il giallo
     non lampeggia: le strisce restano, fisse.
27e. **Non solo sul tabellone**: la card della timeline e la riga del log
     dicono "Casella 12 a rischio" e "Casella 12 affondata", con il numero.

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
| 2 Formato dei pack | schema: `actors`, `kind`, `win.team`, `who`/`among`, `flood`/`drain`, `attribute.actor`, `gone_effects`, `flood_per_level`, `ahead_span`, `subject` negli inneschi; errori e avvisi (Edge Cases) |
| 4 Attributi ed entità | tipo di entità `actor:<id>` al posto di `director` |
| 6 Rete | forma dell'azione con bersaglio; versione del protocollo; nessun messaggio nuovo |
| 7 Tabellone | stato delle caselle sopra il tipo; `gone_effects` |
| 9 Carte | `who` sugli effetti; opzioni che chiedono un giocatore |
| 10 Inneschi | la regola 11 passa agli attori; filtro `subject` |
| 11 Vittoria | `win.team`, sconfitta di squadra, niente classifica in coop |
| 12 IA | punteggio delle scelte (C4) |
| 17 Rendering | stati globali a rischio e sparita (regole 27b–27d) |
| 20 Timeline | card degli attori con nome, icona e colore; righe degli stati delle caselle |
| 21 HUD | barra del livello |
| 22 Schermate | risultati di squadra |
| 24 Accessibilità | lampeggio sicuro; con movimento ridotto, strisce fisse |
| 31 Lobby | etichetta PvP/Coop; 1 posto minimo in coop |

## Formulas

### C1. Caselle colpite per intervento

`n = flood_per_level[level − 1]`

| Variabile | Tipo | Valori | Fonte |
|---|---|---|---|
| `level` | int | 1–`level_max` | attributo della piena |
| `flood_per_level` | lista di int | lunga `level_max`, valori 0–5 | `rules.json` |

openoca *Tutti per oca*: `level_max 6`, `[1, 2, 2, 3, 3, 4]`, partenza 1.
*Oca per tutti*: `[2, 2, 3, 3, 4, 5]`, partenza 2.

Esempio: livello 3 in *Tutti per oca* → 2 caselle per intervento.

### C2. Quanto corre la piena

`interventi ≈ turni / every` · `sparite ≈ (interventi × n̄ − salvate) / 2`

| Variabile | Significato | Valori openoca |
|---|---|---|
| `turni` | turni giocati in tutta la partita | ~35 con 4 giocatori |
| `every` | cadenza della piena, per turno | 2 |
| `n̄` | caselle colpite in media per intervento (C1) | ~2,3 |
| `salvate` | `drain` fatti con il contadino | 0–10 |

Le caselle che possono sparire sono 24 (30 meno via, arrivo e 4 del
contadino); una sparisce dopo due colpi. Esempio, 4 giocatori con un dado da 6
(media 3,5): il primo arriva in ~8–9 dei suoi turni, ~35 turni in tutto. La
piena interviene ~17 volte e colpisce ~39 volte: senza nessuno che salvi ne
sparirebbero ~19 su 24. Con `where: ahead` i colpi cadono davanti al primo,
cioè dove si sta per passare. Lo scopo: senza aiutarsi si perde, aiutandosi si
arriva per poco. Da verificare con AC-12.

### C3. Il livello dell'acqua

Un evento della piena su 4 alza il livello: ~17 interventi → ~4 aumenti, cioè
dal livello 1 al 5 a fine partita. Il contadino lo abbassa di 1 quando un
giocatore lo sceglie. Si perde a 6: senza mai abbassarlo, la sconfitta per
acqua arriva verso la fine di una partita lunga. È il timer della squadra.

### C4. Punteggio dell'IA

Per ogni opzione ammessa, e ogni bersaglio se ne chiede uno:

`s = w_progress·Δp + w_rescue·r − w_cost·c`

| Variabile | Significato | Valori |
|---|---|---|
| `Δp` | passi guadagnati dalla squadra; in *Oca per tutti* solo quelli del più avanti | −3…+6 |
| `r` | 1 se libera qualcuno, altrimenti 0 | 0, 1 |
| `c` | passi o turni (× 3,5) persi dal soggetto | 0…7 |

Pesi in `config.json` `ai.coop_normal` / `ai.coop_hard`: default 1, 4, 1.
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
- **Validatore**: `unknown_actor`, `duplicate_actor`, `actor_presence_range`
  (`min > max`), `actor_never` (avviso: presenza `max 0` e nessun innesco
  lancia il suo gruppo), `director_renamed` (avviso), `director_and_actors`,
  `flood_table_length` (`flood_per_level` non lunga `level_max`),
  `coop_without_team_win`, `team_win_in_pvp`, `flood_without_table` (`count:
  "level"` senza `flood_per_level`).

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
| `actors[].presence.chance` | `rules.json` | piena 100, volpe 50–70 | 0–100 | quanto spesso agisce un attore |
| `actors[].presence.every` | `rules.json` | piena 2, volpe 1 | 1–6 | ogni quanti turni o round estrae |
| `actors[].from_round` | `rules.json` | volpe 3 | 1–6 | quando entra in gioco |
| `level_max` | `rules.json` | 6 | 4–10 | quanto dura la partita prima della sconfitta per acqua (C3) |
| `flood_per_level` | `rules.json` | [1,2,2,3,3,4] | valori 0–5 | quanto colpisce la piena (C1, C2) |
| livello iniziale | `attributes.json` / Regolamento | 1 (tutti), 2 (uno) | 1 – `level_max − 2` | difficoltà di partenza |
| `ahead_span` | `rules.json` | 8 | 4–15 | quanto lontano davanti al primo colpisce |
| caselle del contadino | `boards/coop-30.json` | 4 | 2–6 | quanto aiuto c'è sul percorso |
| opzioni di `help` | eventi | 4 | 2–4 | quali aiuti esistono (più di 4 rallenta la scelta) |
| pesi dell'IA | `config.json` `ai.coop_*` | 1, 4, 1 | 0–10 | quanto l'IA aiuta invece di correre (C4) |
| lampi al secondo | `data/config_timing.json` | 1,5 | 0,5–2 | quanto si nota "a rischio" (mai sopra 2: regola 27d) |

Obiettivo di taratura: con 4 IA normali, **vittoria tra il 40 e il 70%** in
tutti e due i Regolamenti, a 2, 4 e 6 giocatori (AC-12). Il dramma conta più
dell'equilibrio: perdere per una casella è una bella sconfitta.

## Acceptance Criteria

| # | Criterio | Prova |
|---|---|---|
| AC-01 | Due attori con `chance 100–100`, `every 1` mettono in coda i loro eventi dopo il prossimo loop, nell'ordine della lista, con due voci `actorPresence` | unit |
| AC-02 | Classica e Sprint con l'attore `director` "Il regista" fanno, a seed 7, la stessa sequenza di mosse, eventi e vincitore di prima; cambia solo il nome della voce di presenza | unit (log confrontato senza la voce rinominata) |
| AC-03 | Un pack con il blocco `director` si carica con l'avviso `director_renamed` e gioca come con l'attore equivalente; con `director` e `actors` dà `director_and_actors` | unit |
| AC-04 | `flood` porta una casella sana a rischio e una a rischio a sparita; `drain` la riporta sana; via e arrivo non cambiano mai | unit |
| AC-05 | Chi si ferma su una casella sparita è in trappola; chi ci passa sopra no; chi era già sopra quando è sparita no | unit |
| AC-06 | `who: last` tocca il giocatore libero più indietro; `who: chosen` offre solo i bersagli ammessi da `among` e il regista rifiuta un bersaglio non ammesso | unit |
| AC-07 | *Oca per tutti* finisce con `teamResult won` al primo arrivo | unit |
| AC-08 | *Tutti per oca* finisce con `teamResult won` solo quando sono arrivati tutti | unit |
| AC-09 | `level` della piena a 6 dà `teamResult lost` | unit |
| AC-10 | La lobby mostra PvP accanto a Classica, Sprint e Quiz e Coop accanto alla cooperativa; la cooperativa parte con 1 solo giocatore | e2e + screenshot |
| AC-11 | Le caselle a rischio (strisce, lampeggio) e sparite (tratteggio) si riconoscono in tutti i 9 temi, di giorno e di notte, su telefono e desktop | 36 screenshot in `production/qa/evidence/` + uno script che misura il contrasto tra segno e intorno (soglia di riferimento 3:1, WCAG 1.4.11); lo script riporta i numeri, il verdetto è nostro |
| AC-12 | 1000 partite simulate con IA normali per Regolamento e per 2, 4, 6 giocatori: vittoria tra il 40 e il 70% | script di simulazione; i numeri vanno nel GDD |
| AC-13 | Online: host e ospite giocano una partita coop dal link ai risultati sullo stesso hash, con una scelta con bersaglio fatta dall'ospite | e2e `online.spec.ts` |
| AC-14 | Un ospite entra in corsa in una partita coop e vede le stesse caselle a rischio e sparite di chi ospita | unit `session.test.ts` |
| AC-15 | Lo stesso seed coop dà lo stesso hash in Chromium, Firefox e WebKit | test di determinismo |
| AC-16 | Con "Movimento ridotto" acceso le caselle a rischio non lampeggiano e le strisce restano | e2e + screenshot |
| AC-17 | Una partita a 4 giocatori dura tra 3 e 7 minuti a velocità normale | playtest |

## Open Questions

- **La volpe è troppo?** Due minacce insieme potrebbero pesare su una modalità
  veloce. Se sì, si alza `from_round` o si abbassa `chance`, senza codice.
- **La volpe come pedina che insegue** sul tabellone: rimandata. Nella prima
  versione morde l'ultimo; se il playtest la vuole vedere correre, si aggiunge.
- **Chi è in trappola senza scelta del turno**: nella prima versione aspetta di
  essere ripescato. Se annoia, gli si dà una scelta piccola con `subject:
  "trapped"`, senza codice nuovo.
