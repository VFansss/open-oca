# Regista globale e loop a eventi

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-07
> **Last Verified**: 2026-12-05
> **Implements Pillar**: 1 "Un link, una partita", 2 "L'imprevisto fa la storia", 5 "Il motore serve ogni versione"

## Summary

Il regista globale fa avanzare la partita un loop alla volta (turni, eventi,
comandi) in una coda dove un evento può entrare subito, come prossimo,
all'inizio di un round o tra N loop. È passivo e deterministico: applica le
regole del pack, prende il caso da un generatore con seed e scrive ogni
cambiamento in un log numerato, da cui nascono timeline, replay e partita in
rete.

> **Quick reference** — Layer: `Core` · Priority: `MVP` · Key deps: `Formato dei pack e validazione, Attributi ed entità`
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-05 — Lean mode

## Overview

Il **regista globale** è il motore che fa avanzare una partita. Esegue una
sequenza di **loop locali**, uno alla volta: il turno di un giocatore, un
evento lanciato da una regola del pack, un comando dell'oca master o
dell'admin. I loop stanno in una **pila ordinata**. Ogni loop inizia, produce
eventi, può aspettare un'azione (tirare il dado, scegliere un'opzione,
confermare la lettura) e finisce. Un loop inserito "subito" va prima di quello
in corso, che viene sospeso e poi ripreso. Il regista è **passivo**: non decide
nulla di sua iniziativa. Applica le regole e gli effetti del pack (GDD 2 e 4),
valuta le regole di innesco nei punti che questo documento definisce, e prende
ogni valore casuale da un **generatore con seed**. Ogni cambiamento diventa un
**evento numerato** in un log (`matchId` + `seq`): stesso pack, stesso seed e
stesse azioni producono sempre lo stesso log. Su questo poggiano il replay, la
riconnessione e la rete P2P (GDD 6). Il regista non ha DOM, three.js né rete:
gira identico nel browser, nei test e su un server headless. Tutto ciò che il
giocatore vede (timeline, card, pedine che si muovono) è una presentazione di
quel log, con un ritmo che decide il GDD 30.

## Detailed Design

### Core Rules

**Ingressi e uscite**

1. **Riceve:** il pack valido (sola lettura); i giocatori dalla lobby (GDD 31:
   posti e controllori); dal livello di gioco che avvia la partita
   (`src/main.ts`) il **seed** (GDD 31 regola 10b: casuale, fisso solo nei
   controlli), il `matchId` e l'ora del giorno (nell'MVP assente: le condizioni
   `time_of_day` non sono mai vere); un generatore casuale con quel seed. Non ha orologio, DOM né rete.
2. **Restituisce:** il **log**, lo **stato** leggibile (fase, loop corrente,
   timeline, giocatori e attributi) e **chi deve agire** con **quale azione**.

**Loop**

3. Tre tipi: **turno** (di un giocatore), **evento** (di un gruppo, lanciato da
   una regola di innesco o dall'oca master), **comando** (azione di admin o
   master: caccia, pausa, ripresa…).
4. **Round:** all'inizio di ogni round il regista, in quest'ordine:
   pianifica un turno per ogni giocatore **in gara**, nell'ordine dei posti;
   mette in testa al round gli eventi pianificati "all'inizio del round R",
   nell'ordine in cui sono stati lanciati; inserisce gli eventi proiettati
   (D3); emette `roundStarted`; **poi** valuta le regole `round_start`
   (decisione 2026-12-05).
5. **La coda:** i loop futuri sono una coda ordinata, che è la timeline
   (GDD 20). In cima c'è il loop corrente; sotto, eventuali loop sospesi.
6. **Quattro momenti di inserimento:**

   | Quando | Dove entra |
   |---|---|
   | **Subito** | **prima** del loop corrente, che si sospende con tutto il suo stato (anche una scelta aperta) e riprende dopo da dov'era. Se al ritorno il suo attore non esiste più, il loop **cade** (`loopDropped`) |
   | **Prossimo** | subito dopo il loop corrente |
   | **All'inizio del round R** | in testa al round R |
   | **Tra N loop** | entra nella coda al **posto N** dopo il loop corrente (D3; N ≥ 1; N = 1 equivale a "prossimo"). Da lì è un loop della coda come gli altri: avanza se un loop davanti cade, arretra se ne viene inserito uno davanti; i "subito" non entrano mai nella coda e non lo spostano |

   **Da dove si conta** (decisione 2026-12-05): "prossimo" e "tra N loop"
   contano dal loop corrente. A `loop_end` il corrente è il loop che sta
   finendo. A `round_start` (round già pianificato, regola 4) fa da
   corrente il **primo loop della coda**. A `match_start` e `round_end` la
   coda è vuota e non c'è un corrente: si conta **come dal loop appena
   finito**, quindi il posto N è l'N-esimo loop del round successivo, e un
   "prossimo" senza anticipo è il primo loop di quel round (D3, proiezione;
   decisione 2026-12-05, cross-review 5). Lanciare a `round_end` dà quindi lo
   stesso posto che lanciare al `loop_end` dell'ultimo loop, se N effettivo ≥ 2;
   con N effettivo = 1 al `loop_end` dell'ultimo loop D3 inserisce l'evento
   ancora nel round R, mentre a `round_end` va nel round R+1 (cross-review 6,
   W6-1). Un "subito"
   in questi punti non sospende niente: va in testa alla coda, prima anche
   degli eventi in testa al round (GDD 10, Edge Cases). Così una
   sorpresa lanciata a `round_start` come "prossimo" con 4 giocatori e
   anticipo di 4 (GDD 10, T4) entra in fondo al round: [T1, T2, T3, T4,
   evento].

   **Parità** (decisione 2026-12-05): i lanci di uno **stesso punto di
   innesco** entrano nell'ordine in cui sono stati lanciati (regola 13: ordine
   del pack), anche quando puntano allo stesso posto. Un lancio arrivato in un
   **momento successivo** a un posto già occupato va invece **prima** di chi
   c'era (per esempio il "prossimo" del master).

**Turno di un giocatore**

7. Se è **in una trappola con `escape`** (GDD 2; decisione 2026-12-06) → tira:
   se il numero ha la parità di `escape` esce (`trapEscaped`) e si muove del
   tiro, altrimenti `stuck` (con il tiro) e fine; la regola `unreachable` qui
   sotto non serve, perché il dado prima o poi lo libera. Una pedina in
   trappola non viene mossa dagli effetti (`move`, `move_to`, `move_again`
   di caselle ed eventi): resta ferma e il log ha `stuck`.
   Se è **in trappola** senza `escape` → `stuck`, fine; **tranne** quando nessun altro può
   più liberarlo: se all'inizio del suo turno nessun altro giocatore in gara e
   libero sta dietro di lui (posizione minore), la trappola si apre
   (`trapReleased`, motivo `unreachable`) e il turno prosegue normalmente
   (decisione 2026-12-05, vincolo per il GDD 7). Copre il single-player, chi
   è rimasto ultimo e il caso in cui sono tutti in trappola: la partita non si
   blocca mai. In single-player la trappola non fa perdere turni, ma lascia
   la sua traccia nel log (`trapReleased`): è voluto, perché il conteggio
   degli eventi servirà a classifiche future e al confronto con i ghost
   (GDD 33). Se ha **turni da saltare** → ne scala
   uno, `skipped`, fine. Altrimenti il regista **aspetta il tiro**; poi dado e
   cammino (GDD 8), effetti della casella d'arrivo, eventi uno dopo l'altro.
   Un evento con opzioni fa **aspettare la scelta**, un evento di solo testo la
   **conferma di lettura**. `reroll` concede un altro tiro nello stesso turno.
   Un effetto `event` (GDD 2) lancia un loop evento "subito" a fine lista, con
   chi ha il turno come soggetto: l'evento si gioca dentro il turno, che
   riprende dopo (GDD 9). Dentro un loop evento il soggetto è il `current` di
   quel loop. In un evento `all` il soggetto è il **bersaglio** che ha
   ricevuto l'effetto (o che è arrivato sulla casella): l'imprevisto messo da
   parte (regola 8) si gioca dopo l'evento `all` con quel giocatore come
   `current` (decisione 2026-12-06, GDD 9 regola 7; chiude W6-2 / H9).
8. **Catene:** gli effetti di una lista si applicano **in ordine**, ognuno fino
   in fondo. Un effetto che sposta la pedina fa scattare la casella d'arrivo.
   Ogni turno o evento conta la profondità della catena: oltre `max_chain` la
   catena si ferma con `chainStopped`.

   **Soglie** (decisione 2026-12-05): gli attraversamenti di soglia (GDD 4,
   regola 9) si valutano a **fine di ogni lista di effetti**, mai in mezzo.
   Gli effetti di una casella o di un evento si applicano tutti (per un evento
   `all`, a tutti i bersagli); poi si valutano le soglie e un loop "subito"
   entra a quel confine, sospendendo il loop corrente, che riprende dal passo
   dopo la lista. Se una lista ne fa scattare un'altra, si valuta alla fine di
   ciascuna, la più interna per prima, tranne dentro un evento `all` (sotto).
   Con più entità oltre soglia nello stesso confine l'ordine è **regola per
   regola** (ordine del pack), e per ogni regola i giocatori in ordine di posto,
   poi il regista (decisione 2026-12-06, come il codice; chiude W5-2).

   **Evento `all`** (decisione 2026-12-05, cross-review 5): i bersagli
   ricevono la lista uno alla volta, nell'ordine dei posti. Ognuno riceve
   **tutti** gli effetti e completa i suoi movimenti, con gli effetti delle
   caselle d'arrivo e le loro catene (D4), prima che tocchi al bersaglio
   dopo. Le regole `tile_landed` si valutano all'arrivo (nell'ordine degli
   arrivi, anche per il generatore casuale), e i loro lanci non "subito"
   entrano lì. Ciò che si giocherebbe "subito" (gli imprevisti degli effetti
   `event` delle caselle raggiunte e i lanci `now` delle regole `tile_landed`)
   si **mette da parte**, nell'ordine in cui nasce, e le soglie non si
   valutano alle fine liste interne. **Dopo l'ultimo bersaglio** c'è un solo
   confine di fine lista, con l'ordine qui sotto: prima gli imprevisti messi
   da parte (passo 1), poi i lanci `now` messi da parte e le soglie (passo 2).
   Così nessuna conseguenza arriva prima che tutti abbiano ricevuto l'evento.
   Un bersaglio in trappola non si muove, ma il movimento fermato resta in
   attesa: se un altro bersaglio lo libera nello stesso evento, lo gioca subito
   (decisione dell'utente 2026-12-07, cross-review S2-1; GDD 7 regola 6).

   **Ordine al confine di fine lista** (decisione 2026-12-05):
   1. prima si giocano gli imprevisti lanciati dagli effetti `event` della
      lista, nell'ordine della lista; ognuno ha la sua fine lista, anche se è
      di solo testo o non ha effetti, e lì si valutano già **tutte** le soglie, anche quelle passate per gli effetti
      della casella: una bancarotta può quindi scattare lì, prima delle regole
      del passo 2 (decisione 2026-12-05);
   2. poi le regole di innesco della lista: `tile_landed` (se la lista è di una
      casella) e poi `attribute_threshold` per le soglie non ancora scattate,
      ciascuna nell'ordine scritto nel pack (regola 13). Una regola
      `tile_landed` `now` viene lanciata qui e si gioca prima della valutazione
      delle soglie di questo passo.

   Così la casella finisce il suo lavoro prima delle regole: un imprevisto che
   ridà soldi evita la bancarotta; uno che non li tocca la lascia scattare
   subito dopo di sé.

**Loop evento**

9. Il regista **estrae** un evento dal gruppo con il generatore casuale e ne
   risolve i **bersagli**: `all` = tutti i giocatori in gara, nell'ordine dei
   posti; `current` = il soggetto indicato da chi ha lanciato (la regola di
   innesco, GDD 10; per la bancarotta è chi è andato in
   bancarotta). Una scelta la fa il bersaglio, umano o IA.

**Azioni**

10. **Azioni:** `roll`, `choose(i)`, `ack`, `timeout` e i comandi; ognuna ha
    un autore. Il regista accetta un'azione solo se corrisponde alla fase e
    all'attore atteso, o se è un comando autorizzato (GDD 28). Un'azione non
    valida è **rifiutata**: lo stato non cambia e nel log non entra nulla.
    Un'azione accettata va **nel log**.
11. **Il tempo arriva da fuori:** allo scadere di un timer, chi tiene
    l'orologio invia `timeout`, che chiude l'attesa con l'azione predefinita
    (tiro; l'opzione `default` dell'evento se c'è, altrimenti la prima;
    conferma). Mentre un loop è sospeso, chi tiene l'orologio mette in pausa il
    suo timer: il regista lo segnala con lo stato `suspended`.
12. **Pausa** (comando): il regista accetta solo comandi finché non arriva
    `resume`.

**Agganci per gli altri sistemi**

13. **Punti di innesco:** il regista valuta le regole del GDD 10 in
    `match_start`, `round_start`, `loop_start`, `tile_landed`,
    `attribute_threshold` (dal GDD 4), `loop_end`, `round_end`, nell'ordine in
    cui le regole sono scritte. Ogni regola che scatta lancia un evento in uno
    dei quattro momenti della regola 6.
14. **Controllo della fine** (ordine deciso il 2026-12-05):
    - a ogni `loop_end`: prima le regole `loop_end`, poi si giocano i loop
      "subito" che hanno lanciato, poi il regista chiede al GDD 11 se la
      partita è finita;
    - a fine round: prima le regole `round_end`, poi i loro loop "subito",
      poi il controllo che precede la pianificazione del round successivo.

    Il controllo a `loop_end` chiude la partita solo per motivi che non
    contano i round (arrivi, `empty`): `max_rounds` si controlla **solo** prima
    di pianificare un round, così le regole `round_end` dell'ultimo round
    girano sempre (vincolo per il GDD 11). Se la partita è finita, il regista
    emette `matchOver` con motivo, classifica e i loop caduti (`dropped`);
    dopo `matchOver` il log non cresce più.
15. **Ora del giorno:** all'inizio vale quella della lobby; se il ciclo è
    dinamico, una regola (GDD 14 / 19) la fa avanzare, e ogni cambio è un
    evento del log (`timeOfDay`).

**Log e determinismo**

16. **Ogni voce del log:** `{ matchId, seq, round, loopId, type, … }`. `seq`
    parte da 0 e cresce di 1; una voce non si cambia mai.
17. **Stesso pack, stessa configurazione, stesso seed e stesse azioni →
    stesso log**, voce per voce. Niente dipende dall'ora reale né dall'ordine
    di oggetti senza ordine. Lo stato a una certa `seq` si ricostruisce
    rigiocando le azioni dall'inizio: è la base di replay e riconnessione
    (GDD 6).

**Ingresso in corsa** *(richiesta dell'utente del 2026-12-13, ADR-0012)*

18. **Comando `join`:** chi ospita aggiunge un giocatore a partita avviata e non
    finita, con un id nuovo (non `director`), un nome e un controller. Il nuovo
    giocatore ha una **pedina nuova sulla casella 0** e gli attributi iniziali
    (le soglie del GDD 4 lo osservano da lì), è ultimo nell'ordine dei turni e
    gioca **dal round successivo**: il round in corso non cambia. Il log ha
    `joined` (id, nome, controller, attributi). Il record resta quello
    dell'avvio: il comando nel log basta a rigiocarlo. Un `join` per un id già
    in partita o malformato è rifiutato e non entra nel log.

### States and Transitions

**Fasi del regista**

| Fase | Aspetta | Passa a |
|---|---|---|
| `idle` | l'avvio | `running` |
| `running` | niente: esegue loop finché qualcuno deve agire | `await_roll`, `await_choice`, `await_ack`, `over` |
| `await_roll` | `roll` o `timeout` dall'attore | `running` |
| `await_choice` | `choose(i)` o `timeout` | `running` |
| `await_ack` | `ack` o `timeout` | `running` |
| `paused` | `resume` (accetta solo comandi) | la fase in cui era |
| `over` | niente | — |

Un loop "subito" può arrivare in qualunque fase di attesa: la fase corrente si
salva con il loop sospeso.

**Stati di un loop**

| Stato | Passa a | Quando |
|---|---|---|
| pianificato | corrente | arriva in testa alla coda |
| corrente | sospeso | entra un loop "subito" |
| sospeso | corrente | il loop inserito finisce |
| sospeso | caduto | al ritorno, il suo attore non esiste più (è uscito, cacciato o ha finito la gara) |
| corrente | finito | il turno o l'evento è risolto |
| pianificato | caduto | arriva in testa e il suo attore è uscito o ha finito la gara. L'attore di un turno è il suo giocatore; quello di un evento è il suo soggetto (`current`, regola 9): l'evento prima si **estrae** (D2, un numero casuale) e poi cade solo se è `current`; un evento `all` vale per chi è in gara (GDD 10) |

### Interactions with Other Systems

| Sistema | Riceve dal regista | Gli fornisce |
|---|---|---|
| 2 Formato pack | — | pack valido, effetti, `max_chain` |
| 4 Attributi | richieste di cambio, numero casuale | F1–F4, segnali di soglia |
| 8 Dado e movimento | il tiro da risolvere | risultato, cammino, rimbalzo |
| 7 Tabellone | la casella d'arrivo | i suoi effetti |
| 9 Imprevisti | l'evento estratto, i bersagli | scelte e conseguenze |
| 10 Regole di innesco | i 7 punti di innesco | eventi da lanciare con il loro momento |
| 11 Vittoria | il punto "controlla la fine" | fine sì/no, classifica |
| 12 IA | stato e attesa corrente | l'azione dell'IA (come quella di un umano) |
| 13 Giocatori | — | posti, controllori, ordine |
| 6 Rete | log, azioni | azioni remote, `timeout` |
| 28 Ruoli ([room-roles.md](room-roles.md)) | — | comandi autorizzati: `pause`, `resume`, `kick`, `join` |
| 20 Timeline, 21 HUD, 30 Ritmo, 23 Audio | log e stato | (solo lettura: presentano) |
| 31 Lobby | — | configurazione della partita |
| 14 Map rotation, 19 Luci | ora del giorno, `matchOver` | regola di avanzamento dell'ora |

I GDD dell'MVP in questa tabella esistono tutti (indice dei sistemi, 23/23); 6 Rete, 14 Map rotation, 19 Luci e 28 Ruoli sono del Vertical Slice e non sono ancora scritti.

## Formulas

Il regista non bilancia nulla; queste quattro regole numeriche devono però dare
lo stesso risultato su ogni peer, altrimenti la rete si disallinea.

### D1. Generatore casuale

The director_rng formula is defined as:

`r = mulberry32(stato)` — ogni chiamata aggiorna lo stato a 32 bit e
restituisce un numero in [0, 1)

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| seed | int | 0 – 2³²−1 | avvio della partita (GDD 31 regola 10b: casuale; `?seed=` o `config.json` solo nei controlli) | stato iniziale |
| r | float | [0, 1) | calculated | numero estratto |

**Output Range:** [0, 1), uniforme.
**Example:** stesso seed → stessa sequenza di `r` su ogni dispositivo.

L'algoritmo è una **costante del motore**: cambiarlo cambia tutti i replay, e
richiede una nuova versione minor del gioco.

**Definizione esatta** (mulberry32 a 32 bit): `a = (a + 0x6D2B79F5) | 0;
t = imul(a ^ (a >>> 15), 1 | a); t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t;
r = ((t ^ (t >>> 14)) >>> 0) / 4294967296`.
**Vettori di prova** (primi 3 valori, arrotondati a 10 decimali): seed 0 →
0,2664292087 · 0,0003297457 · 0,2232720274; seed 7 → 0,0117047532 ·
0,0619582576 · 0,9769076328; seed 4294967295 → 0,8964226141 · 0,1894782567 ·
0,7156526782.

### D2. Estrazione di un evento

The event_draw formula is defined as:

`indice = floor(r × n)`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| r | float | [0, 1) | calculated (D1) | numero estratto |
| n | int | ≥ 1 | data file (dimensione del gruppo) | eventi nel gruppo |

**Output Range:** da 0 a n−1, tutti con la stessa probabilità.
**Example:** n = 12, r = 0,5 → 6. Eventuali pesi per evento li decide il GDD 9.

### D3. "Tra N loop"

The scheduled_in_loops formula is defined as:

`posto = N` nella coda, contando dal loop dopo il corrente, al momento del
lancio (decisione 2026-12-05: posizione, non contatore)

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| N | int | 1 – 99 | data file (chi lancia l'evento) | distanza |
| pianificati | int | ≥ 0 | calculated | loop già in coda dopo il corrente al momento del lancio |

**Output Range:** un posto nella coda. Senza loop corrente e con la coda
vuota (`match_start`, `round_end`, regola 6) il loop è **sempre proiettato**,
con `pianificati = 0` e `resto = N`: N = 1 è il primo loop del round dopo.
Altrimenti, se `N ≤ pianificati + 1` il loop entra
subito al posto N (con `N = pianificati + 1` va in fondo alla coda). A un
posto già occupato vale la regola di parità (regola 6): i lanci dello stesso
punto restano nell'ordine di lancio, un lancio successivo va prima.

Se `N > pianificati + 1` il loop resta **proiettato** con un **resto**
`resto = N − pianificati`, cioè il posto che deve avere contando dopo l'ultimo
loop della coda. Quando il regista pianifica il round successivo (regola 4) e
quel round ha `k` loop (turni ed eventi in testa compresi):
- se `resto ≤ k + 1`, il loop entra al posto `resto` del nuovo round (con
  `resto = k + 1` va in fondo al round);
- altrimenti `resto` diventa `resto − k` e il loop aspetta il round dopo, e
  così via (decisione 2026-12-05).

Mentre è proiettato non si sposta: i loop che cadono o entrano prima del suo
round non cambiano il resto. Ha già il suo `loopId`; se la partita finisce
prima, compare tra i `dropped` di `matchOver`. Dopo l'inserimento è un loop
come gli altri: la timeline (GDD 20) mostra sempre la sua posizione vera.

**Example:** coda [A (corrente), B, C, D], N = 3 → [A, B, C, evento, D].
Se poi B cade → [A, C, evento, D]; se il master lancia un "prossimo" →
[A, M, B, C, evento, D]; i "subito" giocati durante A non lo spostano. Con
N = 1 → [A, evento, B, C, D] ("prossimo").
**Proiezione:** a fine round, coda [A (corrente)], `pianificati` = 0, N = 3 →
resto 3; il round dopo ha [T1, T2, T3, T4] → [T1, T2, evento, T3, T4]: è il
3° loop dopo A. Con N = 7 e round da 2 turni: resto 7 → 5 → 3 = k + 1 → in
fondo al terzo round.

### D4. Profondità della catena

The chain_depth formula is defined as:

`la catena si ferma ⇔ profondità > max_chain`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| profondità | int | ≥ 0 | calculated | caselle scattate di seguito in questo loop |
| max_chain | int | 1 – 20 (default 6) | data file (`rules.max_chain`) | tetto |

**Output Range:** vero o falso.
**Example:** con `max_chain` = 6, la settima casella di seguito non scatta e si
emette `chainStopped`.

### Valori estremi e cicli

- D2 con n = 0 non può accadere: il validatore vieta i gruppi vuoti (GDD 2).
- D4 con `max_chain` = 1: scatta solo la prima casella (oca e ponte non fanno
  più giri). Lecito ma noioso: avviso del validatore sotto 3.
- D3 con N = 0 non è ammesso: per l'immediato si usa "subito" o "prossimo".
- Nessun ciclo di retroazione: il regista non accumula vantaggi; i giri
  casella → casella li limita D4.

## Edge Cases

**Inserimenti**

- **Se arriva un "subito" mentre un altro "subito" è in corso**: si sospende
  anche quello; i loop sospesi riprendono in ordine inverso (l'ultimo sospeso
  per primo). Gli annidamenti sono limitati a `max_chain`: oltre, il nuovo loop
  diventa "prossimo" e il log lo registra. Questo "prossimo" entra **subito
  dopo il loop corrente**, senza anticipo minimo (GDD 10, regola 9): una
  bancarotta retrocessa arriva comunque il prima possibile (decisione
  2026-12-05). Con `max_chain` = 1 ogni "subito"
  annidato diventa "prossimo": lecito (avviso del validatore sotto 3; vedi Open
  Question 5).
- **Se nello stesso punto di innesco scattano più regole "subito"**: si
  eseguono nell'ordine in cui sono scritte nel pack.
- **Se si chiede "all'inizio del round R" con R ≤ round corrente**: il lancio
  dell'oca master è rifiutato (l'interfaccia non lo propone); per una regola del
  pack l'evento entra all'inizio del round successivo (GDD 10), e il
  validatore non può saperlo in anticipo: dipende dalla partita.
- **Se un evento è pianificato oltre la fine della partita**: a `matchOver`
  tutti i loop pianificati e sospesi cadono: la voce `matchOver` li elenca
  (`dropped: [loopId…]`) ed è sempre l'**ultima** voce del log.
- **Se arriva un "subito" durante la pausa**: entra in coda nel punto giusto, ma
  non parte prima di `resume`.

**Giocatori che escono**

- **Se viene cacciato il giocatore di turno** (comando "subito"): il suo turno
  si sospende per il comando e al ritorno cade, perché l'attore non c'è più.
- **Se un giocatore esce con loop pianificati**: i suoi turni cadono quando
  arrivano in testa alla coda; gli eventi su di lui si estraggono e cadono se
  l'evento estratto è `current` (Stati di un loop).
- **Se non resta nessun giocatore in gara** (tutti arrivati o tutti usciti): il
  controllo della fine (GDD 11) chiude la partita; se sono tutti usciti, il
  motivo è `empty`.

**Azioni**

- **Se arriva un'azione dal giocatore sbagliato o nella fase sbagliata**: è
  rifiutata; nulla cambia, nulla entra nel log.
- **Se arriva un `timeout` per un loop sospeso**: è rifiutato; il timer di un
  loop sospeso è in pausa, e un `timeout` arrivato lo stesso è un errore di chi
  tiene l'orologio.
- **Se un evento "subito" cambia gli attributi di chi ha una scelta aperta**:
  alla ripresa la scelta si ripresenta uguale; le sue conseguenze si calcolano
  al momento della scelta, sui valori di quel momento.
- **Se un `reroll` arriva dentro una catena**: il nuovo tiro fa ripartire la
  profondità da 0 (D4), perché è un nuovo movimento.

**Determinismo**

- **Il seed** arriva sempre dall'avvio della partita (GDD 31 regola 10b); il
  regista lo scrive in `matchStarted`, e un replay usa sempre il seed registrato.
- **Se due dispositivi producono una `seq` diversa per la stessa azione**: è
  un disallineamento, che rileva e gestisce il GDD 6; il regista garantisce
  solo D1 e la regola 17.

## Dependencies

**A monte (forti, con GDD):**

| Sistema | Cosa fornisce |
|---|---|
| 2 Formato dei pack (`design/gdd/pack-format.md`) | pack valido in sola lettura, vocabolario degli effetti, `max_chain` |
| 4 Attributi (`design/gdd/attributes.md`) | formule F1–F4, segnali di soglia |

Entrambi elencano già il 1 tra i sistemi a valle: il legame è bidirezionale.

**Contratti, non dipendenze:** 7, 8, 9 (significato degli effetti), 10 (regole
di innesco), 11 (fine partita), 13 e 31 (configurazione della partita) danno
significato a ciò che il regista esegue. Il regista definisce i **punti di
aggancio** (i 7 punti di innesco, il controllo della fine, la forma della
configurazione) e quei sistemi si attaccano lì. L'8, il 9, il 10 e l'11
dipendono dal 1, come dice l'indice; il 7, il 13 e il 31 sono contratti di
dati (casella d'arrivo, posti, configurazione) senza dipendenza dichiarata.
Nessun ciclo.

**A valle:**

| Sistema | Tipo | Cosa usa |
|---|---|---|
| 8 Dado, 9 Imprevisti, 10 Innesco, 11 Vittoria | forte | punti di aggancio, esecuzione degli effetti, generatore casuale |
| 12 IA | forte | stato e attesa corrente; agisce come un umano |
| 6 Rete | forte | log, azioni, determinismo (regola 17) |
| 14 Map rotation | forte | `matchOver`, ora del giorno |
| ~~29 Lancio eventi del master~~ | — | sistema annullato (2026-12-26); il comando `launch` resta nel motore e nessuna schermata lo usa |
| 20 Timeline, 21 HUD, 23 Audio, 30 Ritmo | forte | log e stato, in sola lettura |
| 33 Ghost | forte | il record della partita e il replay (regola 17) |

## Visual/Audio Requirements

Il regista non ha grafica né suoni propri. Ogni voce del log porta però
abbastanza informazioni perché la presentazione la mostri senza indovinare
(causa, cammino, valori applicati, bersagli): GDD 17, 20, 21, 23.

## Game Feel

Il regista **non aspetta mai la presentazione**: può essere più avanti di ciò
che si vede. Un giocatore però può agire **solo quando lo schermo ha raggiunto
lo stato del regista** (già verificato da un test del prototipo). Il ritmo lo
decide il GDD 30.

## UI Requirements

Nessuna interfaccia propria. Espone fase, coda (timeline), loop corrente e
sospesi, chi deve agire e quale azione aspetta; le schermate sono dei GDD 20 e
21.

## Cross-References

| Documento | Cosa si usa |
|---|---|
| `design/gdd/systems-index.md` | regista passivo, pila con "subito" prima del corrente, comandi nel log, ora del giorno come stato di partita, contratti con i GDD 10, 11, 29 |
| `design/gdd/pack-format.md` | pack in sola lettura, vocabolario degli effetti, `max_chain` |
| `design/gdd/attributes.md` | F1–F4, segnali di soglia, bancarotta come evento |
| `design/gdd/event-triggers.md` | regole 3, 8–10 (soggetto, `launch`, anticipo minimo, ordine dei lanci), T4; Edge Cases su soggetti spariti e `now` senza loop corrente |
| `design/gdd/game-concept.md` | Pilastri 1, 2, 5; regista P2P non fidato |

## Acceptance Criteria

Test automatici (Vitest, `tests/unit/game/director/` esteso), con un
pack di prova e un seed fisso.

**Loop e round**

- **AC-01** — **GIVEN** 3 giocatori, **WHEN** parte la partita, **THEN** il log
  inizia con `matchStarted` (con il seed), `roundStarted` e 3 turni
  nell'ordine dei posti.
- **AC-02** — **GIVEN** il giocatore 2 in trappola (con il giocatore 1 libero
  dietro di lui, così la trappola resta chiusa, regola 7) e il 3 con 1 turno da
  saltare, **WHEN** si gioca il round, **THEN** il turno 2 produce `stuck`, il 3
  `skipped`, nessuno aspetta un tiro, e il 3 ha poi 0 turni da saltare.
- **AC-03** — **GIVEN** una casella con `reroll`, **WHEN** il giocatore ci
  arriva, **THEN** il regista aspetta un secondo tiro nello stesso turno (stesso
  `loopId`).

**Quattro momenti di inserimento**

- **AC-04** — **GIVEN** Anna in `await_choice`, **WHEN** arriva un evento
  "subito", **THEN** l'evento si gioca, poi Anna torna in `await_choice` sulla
  stessa scelta, e il log contiene sospensione e ripresa.
- **AC-05** — **GIVEN** la coda [Anna (corrente), Bruno, Carla], **WHEN** si
  lancia un evento "prossimo", **THEN** l'ordine è [Anna, evento, Bruno, Carla].
- **AC-06** — **GIVEN** il round 2 in corso, **WHEN** si pianifica un evento
  "all'inizio del round 4", **THEN** è il primo loop del round 4; **WHEN** si
  chiede il round 2 o 1, **THEN** il lancio è rifiutato.
- **AC-07** — **GIVEN** `min_lead_loops 0` e un evento "tra 3 loop" lanciato al `loop_end` di A,
  ultimo loop del round, e un round dopo di 4 turni, **WHEN** si pianifica il
  round, **THEN** la coda è [T1, T2, evento, T3, T4]; **GIVEN** la coda [A, B, C, evento, D], **WHEN**
  B cade, **THEN** l'evento parte dopo C; **WHEN** il master inserisce un
  "prossimo", **THEN** l'evento arretra di un posto; due "subito" giocati
  durante A non lo spostano.
- **AC-08** — **GIVEN** due "subito" annidati, **WHEN** finiscono, **THEN** i
  sospesi riprendono in ordine inverso; **GIVEN** `max_chain` + 1 annidamenti,
  **THEN** l'ultimo diventa "prossimo".

**Uscite e cadute**

- **AC-09** — **GIVEN** il giocatore di turno, **WHEN** arriva il comando
  "caccia" subito, **THEN** il suo turno cade al ritorno (`loopDropped`) e
  cadono anche i suoi turni pianificati.
- **AC-10** — **GIVEN** tutti i giocatori usciti, **WHEN** finisce il loop,
  **THEN** `matchOver` ha motivo `empty`.

**Azioni e tempo**

- **AC-11** — **GIVEN** `await_roll` per Anna, **WHEN** Bruno invia `roll` o
  Anna invia `choose(0)`, **THEN** l'azione è rifiutata, lo stato è identico e
  il log non cresce.
- **AC-12** — **GIVEN** `await_choice` su un evento con `default: 1`, **WHEN**
  arriva `timeout`, **THEN** si applica l'opzione 1 (senza `default`, la 0); in
  `await_roll` il `timeout` fa il tiro.
- **AC-13** — **GIVEN** la partita in pausa, **WHEN** Anna invia `roll`,
  **THEN** è rifiutata; **WHEN** arriva `resume`, **THEN** la fase torna
  `await_roll`.

**Agganci**

- **AC-14** — **GIVEN** una regola di prova su ognuno dei 7 punti di innesco,
  **WHEN** si gioca un round, **THEN** ogni regola è valutata nel suo punto e
  nell'ordine scritto (verificato dalla sequenza del log).
- **AC-15** — **GIVEN** `max_rounds: 3`, **WHEN** finisce il round 3, **THEN**
  la partita si chiude prima di pianificare il round 4 e i loop pianificati
  cadono.

- **AC-30 Trappola senza via d'uscita** — **GIVEN** 2 giocatori, P1 in
  trappola sulla 20 e P2 libero sulla 25, **WHEN** tocca a P1, **THEN** il log
  ha `trapReleased` (`unreachable`) e P1 tira; **GIVEN** P2 libero sulla 15,
  **THEN** P1 produce `stuck`; **GIVEN** 1 solo giocatore in trappola,
  **THEN** al turno dopo la trappola si apre.

**Formule e determinismo**

- **AC-16** — **GIVEN** `max_chain: 6` e una catena di 8 caselle collegate,
  **WHEN** il giocatore ci arriva, **THEN** scattano 6 caselle e poi
  `chainStopped`.
- **AC-17** — **GIVEN** un gruppo di 12 eventi e r = 0,5, **WHEN** si estrae,
  **THEN** esce l'evento di indice 6.
- **AC-18** — **GIVEN** stesso pack, configurazione, seed 7 e azioni, **WHEN**
  si gioca due volte, **THEN** i log sono identici voce per voce, con `seq`
  continue da 0.
- **AC-19** — **GIVEN** il log di una partita a metà, **WHEN** si rigiocano le
  sue azioni da zero, **THEN** lo stato alla stessa `seq` è identico (base della
  riconnessione).
- **AC-20** — **GIVEN** i test del regista, **WHEN** girano in Node senza DOM,
  **THEN** passano tutti; il regista non importa three.js né API del browser.
- **AC-21** — **GIVEN** una casella con effetti `[money −50, move_to 12]` e
  una soglia `at_most 0` su `money` (da 20), **WHEN** il giocatore ci arriva,
  **THEN** la casella 12 scatta per intero e la bancarotta ("subito") entra
  solo a fine lista, sospendendo il turno, che riprende dal passo successivo.
- **AC-22** — **GIVEN** i seed 0, 7 e 4294967295, **WHEN** si estraggono 3
  valori, **THEN** coincidono con i vettori di prova di D1 (a 10 decimali), su
  Node e nel browser.
- **AC-23** — **GIVEN** 20 soldi, `at_most 0` e una casella
  `[money −50, event: x]`, **WHEN** il giocatore ci arriva, **THEN** l'evento
  di `x` si gioca prima della bancarotta; se dà +60 la bancarotta non scatta,
  se non tocca i soldi scatta subito dopo di lui, **prima** di una regola
  `tile_landed` `now` sulla stessa casella, che parte dopo la bancarotta.

**Decisioni del 2026-12-05 (coda e fine partita)**

- **AC-24 Parità** — **GIVEN** due regole `round_start` A e B, entrambe
  "prossimo" con lo stesso anticipo, **WHEN** scattano, **THEN** l'evento di A
  gioca prima di quello di B; **GIVEN** la coda [A (corrente), B, C] con un
  evento E già al posto 1, **WHEN** il master lancia un "prossimo", **THEN** la
  coda è [A, M, E, B, C].
- **AC-25 Inizio round** — **GIVEN** 4 giocatori in gara e una regola
  `round_start` "prossimo" con anticipo 4, **WHEN** inizia il round, **THEN**
  i 4 turni sono già pianificati e la coda è [T1, T2, T3, T4, evento]; un
  `now` alla stessa `round_start` gioca prima di T1 e prima degli eventi in
  testa al round.
- **AC-26 Riporto** — **GIVEN** un evento con N = 7 lanciato a `round_end` e
  round da 2 turni, **WHEN** si giocano 3 round, **THEN** l'evento è l'ultimo
  loop del terzo round (lo stesso risultato del lancio al `loop_end`
  dell'ultimo loop); **GIVEN** la partita che finisce prima, **THEN** il suo
  `loopId` è tra i `dropped` di `matchOver`.
- **AC-27 Ordine della fine** — **GIVEN** `max_rounds: 3` e una regola
  `round_end` `now`, **WHEN** finisce l'ultimo turno del round 3, **THEN** il
  log ha, in ordine: fine del turno, regola `round_end`, il loop `now`, poi
  `matchOver`; nessun `matchOver` prima delle regole `round_end`.
- **AC-28 Retrocessione** — **GIVEN** `max_chain` + 1 annidamenti e una regola
  del pack con anticipo minimo 1 e 4 giocatori, **WHEN** l'ultimo "subito"
  diventa "prossimo", **THEN** entra subito dopo il loop corrente, non al 4°
  posto.
- **AC-29 Soggetto sparito** — **GIVEN** un evento su P2 pianificato e P2
  arrivato, **WHEN** l'evento arriva in testa, **THEN** il generatore avanza
  di una estrazione (D2) e, se l'evento estratto è `current`, il log ha
  `loopDropped`.

- **AC-31 Coda vuota** (cross-review 5) — **GIVEN** `min_lead_loops 0`, 4 giocatori in gara e
  un lancio a `round_end` con N = 4, **WHEN** si pianifica il round dopo,
  **THEN** la coda è [T1, T2, T3, evento, T4]; con N = 1 è [evento, T1, T2,
  T3, T4]; **GIVEN** lo stesso lancio a `match_start`, **THEN** il round 1 ha
  la stessa coda; in nessun caso l'evento si gioca prima di `roundStarted`.
- **AC-32 Evento `all` con movimento** (cross-review 5) — **GIVEN** 3
  giocatori, P2 a 20 soldi, `at_most 0` con `now`, una regola `tile_landed`
  `now` sulla casella X e un evento `all` `[money −50, move 3]` che porta P1
  su X, **WHEN** si gioca l'evento, **THEN** P1, P2 e P3 ricevono −50 e si
  muovono, in quest'ordine, prima di qualunque altro loop; poi gioca il loop
  della regola su X e poi la bancarotta di P2.
- **AC-33 Più soglie insieme** (cross-review 6, W5-2) — **GIVEN** due regole
  `attribute_threshold` R1 e R2, in quest'ordine nel pack, ed entrambe le
  soglie attraversate da P1 e P2 nello stesso evento `all`, **WHEN** l'evento
  finisce, **THEN** i lanci sono R1·P1, R1·P2, R2·P1, R2·P2.

- **AC-34 Ingresso in corsa** — **GIVEN** una partita a 2 al round 2, **WHEN**
  chi ospita registra `join` per Z, **THEN** Z è sulla casella 0 con gli
  attributi iniziali, il log ha `joined`, nessun turno di Z è nella coda del
  round in corso e il round dopo ha i turni [P1, P2, Z]; **WHEN** la partita
  finisce, **THEN** Z è in classifica e il record rigiocato dà lo stesso hash;
  un `join` per un id già in partita, `director`, vuoto o con un controller
  inesistente è rifiutato senza voci di log
  (`tests/unit/game/director/late-join.test.ts`).

**Non coperti qui:** il significato degli effetti (GDD 7, 8, 9) e la
riconnessione in rete (GDD 6).

## Open Questions

| # | Domanda | Chi | Entro |
|---|---|---|---|
| 1 | ~~Eventi con pesi diversi nell'estrazione?~~ Chiusa: pesca uniforme nell'MVP, pesi rimandati (GDD 9, Open Questions) | GDD 9 | ✅ 2026-12-06 |
| 2 | Chi tiene l'orologio in P2P (`timeout`, AFK)? | GDD 6 | GDD 6 |
| 3 | ~~Ordine dei posti casuale a inizio partita?~~ Chiusa: no, il primo posto parte per primo; il seed invece è casuale per ogni partita (GDD 31, regole 10–10b) | utente | ✅ 2026-12-06 |
| 4 | Regola di avanzamento dell'ora con il ciclo dinamico | GDD 14 / 19 | Vertical Slice |
| 5 | Un limite agli annidamenti diverso da `max_chain`? | playtest | dopo la 0.1.0 |
| 6 | ~~Soggetto di un effetto `event` dentro un evento `all` e `reroll` / `move_again` fuori dal turno~~ Chiusa: il soggetto è il bersaglio (regola 7); fuori dal turno `reroll` dà un turno in più dopo il loop corrente e `move_again` ripete l'ultimo cammino (GDD 8, regole 7–8, revisione S2-2) | GDD 8, 9 | ✅ 2026-12-06 |
