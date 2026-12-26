# Rete e regia

> **Status**: Approved (2026-12-13, dall'utente; scritta da Claude su "Decidi tu, rivedo io")
> **Author**: Claude (stesura), utente (decisioni: P2P via link, segnalazione senza server)
> **Last Updated**: 2026-12-20 (protocollo 5 implementato: il pack della stanza, l'aspetto dei posti, il filtro delle stanze pubbliche)
> **Last Verified**: 2026-12-13 (POC costruita e verificata sul branch `feature/vertical-slice`)
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-13 — Lean mode
> **Architettura**: [ADR-0009](../../docs/architecture/adr-0009-network-p2p-lockstep.md) (lockstep, Accepted), [ADR-0013](../../docs/architecture/adr-0013-relay-server.md) (server della stanza, Accepted)
> **Rivisto**: 2026-12-13 — il trasporto passa da P2P con segnalazione a mano al server della stanza (relay, poi diretto); regole 1, 3, 3b, 4, 12, 13

## Summary

Una partita online tra amici, senza account: chi apre la stanza
("chi ospita") fa da regista, gli altri entrano da un link. Il dispositivo di chi
ospita è l'unico che decide; gli ospiti rigiocano le sue azioni e controllano
di arrivare allo stesso hash (ADR-0001). I messaggi passano dal server della
stanza (ADR-0013), e in diretto tra i due browser quando la rete lo permette.

> **Quick reference** — Layer: `Core` · Priority: `Vertical Slice` · Key deps: `1 Regista, 13 Giocatori, 31 Lobby`

## Overview

Chi crea una stanza riceve un **codice stanza** (`K7Q-2MF`) e un link da
mandare agli amici (chat, messaggio): chi lo apre, o scrive il codice, entra
nella stanza e prende posto. Quando vuole, chi ospita avvia la partita. Tutto
passa da un piccolo server nostro (ADR-0013), che funziona su ogni rete; quando
la rete lo permette, ogni ospite passa in silenzio a un collegamento diretto
WebRTC con chi ospita. Il regista gira solo
da chi ospita, con le IA; ogni ospite tiene una copia della partita che segue
le azioni di chi ospita, una per una, e se ne accorge subito se diverge.

## Player Fantasy

"Ti mando un link, giochiamo." Nessuna installazione, nessun account, nessuna
attesa: si apre il link e si gioca. Chi ospita è il padrone
di casa: ha la partita sul suo dispositivo, vede chi è collegato e può
richiamare chi è caduto. Chi entra vede la stessa partita, con il suo pedone
segnato "(tu)", e tocca a lui solo quando è il suo turno.

## Detailed Design

### Core Rules

1. **Topologia.** Stella: chi ospita è collegato a ogni ospite, gli ospiti non
   sono collegati tra loro. Ogni collegamento parte **sul relay** del server
   (WebSocket) e passa al **diretto** (canale dati WebRTC) se si apre (ADR-0013
   decisione 3); in tutti e due i casi è ordinato e affidabile, un messaggio
   JSON alla volta, e il gioco non sa quale dei due sta usando.
2. **Autorità.** Solo chi ospita ha il regista che decide (GDD 1) e muove le IA.
   È fidato per la partita (tra amici, rischio accettato nel systems-index);
   non sono fidati i byte degli ospiti: ogni messaggio è controllato (forma,
   posto, regista) prima di avere effetto.
3. **Codice stanza** *(2026-12-13, ADR-0013; sostituisce l'invito a mano)*.
   Creare la stanza chiede al server un **codice** di 6 caratteri senza simboli
   ambigui, mostrato `K7Q-2MF`, e un link `<pagina>#room=K7Q2MF`. **Un link per
   tutti**: chi ospita lo copia e lo manda a chi vuole, quando vuole, anche a
   partita in corso. Niente codici da rimandare. La stanza vive finché chi
   ospita è collegato (al massimo `room_max_hours`, ADR-0013). Un vecchio link
   `#join=` dice che l'invito non è più valido.
3b. **Entrare online** *(richiesta dell'utente del 2026-12-13)*. "Gioca online" nel
   menu principale chiede in alto **il tuo nome** (salvato: la volta dopo è già
   scritto; mai lo "Tu" locale). Sotto, due colonne: **Consulta le lobby
   disponibili** (regola 3c) ed **Entra tramite codice o link** (si scrive il codice, con o senza
   trattino e in maiuscole o minuscole, o si incolla il link; altro testo dice che
   non è un codice e resta lì). Poi "— oppure —" e **Crea una stanza**: serve il
   nome (senza, la schermata lo chiede e resta lì); si diventa il regista, il proprio
   posto prende quel nome, primo passo Modalità come in locale (GDD 31 regola 1b),
   poi la lobby della stanza. **Online niente turbo**: tutti giocano a velocità
   normale, quindi né la lobby né la partita mostrano il pulsante (né il tasto T).
3c. **Stanze pubbliche** *(richieste dell'utente del 2026-12-13)*. Una stanza è
   **privata** finché chi ospita non spunta **"Pubblica"** nella barra della
   stanza (nella lobby e sopra il tavolo). Una stanza pubblica compare nell'elenco
   con il nome di chi ospita, Modalità · Ruleset (nella lingua di chi guarda se ha
   quel pack), quanti ci sono, quanti posti si possono prendere e se è "In attesa"
   o "In partita". Compare finché c'è un posto da prendere: libero, lasciato da un
   ospite, o un ingresso in corsa (8b); piena, sparisce. "Entra" apre la stanza
   come il suo link. Il codice resta per le stanze private.
   - **"Gioca online" legge subito l'elenco** (`GET /lobbies`): una sola chiamata
     dice se i servizi online rispondono (pallino verde "Servizi online attivi ·
     N giocatori in M stanze", contando tutte le stanze, anche private; rosso "I
     servizi online non rispondono") e quante stanze pubbliche ci sono ("Vedi le
     stanze pubbliche (N)").
   - **"Stanze pubbliche" mostra quella lettura** se ha meno di
     `lobby_cache_seconds` (30); altrimenti la rifà. **Poi non si aggiorna da
     sola**: lo dice in un riquadro ("Questo elenco non si aggiorna da solo.
     Premi «Aggiorna»…") con "Letto alle HH:MM:SS" e il pulsante **Aggiorna**, che
     legge sempre di nuovo. Ogni lettura costa due richieste al server.
   - Chi ospita manda il riepilogo alla sua stanza solo quando cambia; la stanza
     lo passa all'hub al più ogni `list_min_seconds` (2, `server/config.json`).
   - **Filtro "Solo il mio pack"** *(richiesta dell'utente del 2026-12-19)*:
     una spunta sopra l'elenco, accesa di default, mostra solo le stanze che
     giocano lo stesso pack di chi guarda (stesso hash, regola 3d). Spenta,
     l'elenco mostra tutte le stanze, e ogni riga dice anche il nome e la
     versione del suo pack: chi non lo ha può cercarlo e caricarlo. Il
     contatore "Vedi le stanze pubbliche (N)" conta le stanze del filtro
     acceso.
3d. **Il pack della stanza** *(2026-12-19, con le figure nei pack; chiude la
   domanda 6)*. Una stanza gioca il pack scelto da chi ospita nel menu
   principale, e non lo cambia finché resta aperta (la lobby non cambia pack:
   GDD 3, regola 12). Online si gioca **qualunque pack**, incluso o caricato da
   file, purché **ogni giocatore abbia lo stesso**: il pack non viaggia mai in
   rete, e con lui le sue figure.
   - **Lo stesso pack** vuol dire lo stesso hash del contenuto (GDD 3, regola 9;
     ADR-0001), non soltanto lo stesso `id`: due zip con lo stesso nome e la
     stessa versione ma un file diverso sono due pack diversi.
   - Il messaggio `room` porta id, versione, hash e nome del pack (protocollo 5),
     e così il riepilogo per l'elenco delle stanze pubbliche. L'ospite cerca
     quell'hash tra i suoi pack, inclusi o caricati in questa visita: se c'è, la
     stanza usa quello, qualunque sia il pack scelto nel suo menu.
   - **Se non c'è**, l'ospite esce dalla stanza (`bye`) e vede "Questa stanza
     gioca con «Nome» 1.0.0: caricalo da «Carica un pack» e rientra.", con i
     pulsanti **Carica un pack** e **Indietro**. Dopo aver caricato quel pack
     rientra da solo nella stessa stanza. Se ha un pack con lo stesso id e la
     stessa versione ma un altro hash, la frase è "Il tuo «Nome» 1.0.0 è
     diverso da quello di questa stanza: chiedi a chi ospita il suo file."
   - Una stanza con un pack caricato da file può essere pubblica. Con il filtro
     della regola 3c acceso la vede solo chi ha quel pack; con il filtro spento
     la vedono tutti, e chi non ha il pack, con "Entra", riceve il messaggio
     qui sopra.
4. **La stanza è la lobby** *(2026-12-13)*. Chi ospita vede la sua lobby (GDD 31)
   con in alto la card **"Fai partecipare i tuoi amici con…"** (playtest del
   2026-12-15): tre riquadri affiancati. Sul telefono diventano **tre pill su
   una riga sola**, ciascuna col contenuto in linea e senza le frasi di
   spiegazione: "☐ Pubblica", il codice col suo pulsante copia, l'icona del
   link con copia e condividi (su un telefono molto stretto la riga scorre di
   lato):
   - **Pubblica**: la spunta, solo per chi ospita (regola 3c);
   - **Codice della stanza**: il codice con un pulsante a icona (copia);
   - **Link diretto**: il pulsante a icona per copiarlo e, dove il browser ha
     il menu di condivisione del telefono (`navigator.share`), quello a icona
     per condividerlo ("Vieni a giocare a Open Oca con me! Stanza K7Q-2MF" più
     il link).

   Il link **non si vede**, si copia o si condivide soltanto. Dopo una copia
   il pulsante mostra per un attimo una spunta e in alto compare per qualche
   secondo che cosa si è copiato. **"Nella stanza"**, cioè gli ospiti presenti
   che non hanno ancora preso posto (ciascuno con le sue vittorie, GDD 31
   regola 13), sta **sopra la lista dei giocatori**. La stanza dell'ospite ha la
   stessa card, senza "Pubblica". La stanza online, di chi ospita e dell'ospite,
   ha in alto a destra lo **stesso angolo del menu principale**: musica,
   sole/luna e schermo intero (richiesta dell'utente del 2026-12-15); la sala
   d'attesa di una partita in locale resta senza (GDD 32 AC-08). Sul telefono
   il titolo scende sotto i tre pulsanti. Il nome di un ospite è quello che ha scritto; chi non ne ha
   scritto uno è "Ospite N" (l'N-esimo entrato). Il posto di chi ospita, se
   resta col nome predefinito "Tu" (una stanza aperta senza passare da "Gioca
   online"), diventa "Padrone di casa" online, perché "Tu" sullo
   schermo di un altro indicherebbe la persona sbagliata.
4b. **Prendere posto** *(richiesta dell'utente del 2026-12-13)*. Un ospite entra
   nella **stanza**, non in un posto. Prende posto in due modi: lo sceglie lui
   ("Siediti qui" su un posto libero, sulla sua schermata della stanza; "Alzati"
   lo lascia), oppure chi ospita lo fa sedere ("Fai sedere un ospite…" accanto
   ad "Aggiungi giocatore", sul primo posto vuoto: GDD 31 regola 4, dal
   2026-12-20). Un posto preso da un ospite è *Online* con il suo nome; chi
   ospita lo libera con la ✕ del posto (l'ospite torna nella barra). Un ospite
   che prende un altro posto lascia libero il primo. La pillola del posto per
   chi ospita passa da Locale a IA; *Online* non è una scelta, è un ospite
   seduto. **Chi ospita può sempre avviare**, anche da solo o con
   ospiti ancora senza posto: valgono solo i limiti di giocatori del Ruleset.
4c. **La scelta di chi ospita, dal vivo** *(playtest del 2026-12-14, BUG-010)*.
   Ogni messaggio `room` porta la scelta della lobby (pack, Ruleset, tema,
   playlist): sulla schermata della stanza l'ospite vede subito, e a ogni
   cambio, la **Modalità** e il **Ruleset** con le loro descrizioni (e la
   playlist, se c'è), non solo quando la partita parte.
4d. **Chi torna prima di chi ospita** *(playtest del 2026-12-14, BUG-009)*. Un
   ospite che dai risultati torna alla stanza mentre chi ospita è ancora sui
   risultati (la partita per lui non è finita: `inMatch`) vede "Chi ospita è
   ancora sui risultati della partita: aspetta che torni nella lobby." e nessun
   "Siediti qui" o "Alzati": prima non servivano a niente. Quando chi ospita
   torna nella lobby i pulsanti tornano.
5. **Avvio.** Chi ospita crea il regista con seme, posti e Setup (GDD 14) e manda
   a ogni ospite il **benvenuto**: il suo posto (nessuno per chi è nella stanza
   senza posto: **guarda** la partita), il record di partita (ADR-0001,
   formato 2) e l'hash a cui deve arrivare. L'ospite rigioca il record con il pack
   che ha (lo stesso pack, stesso hash: `replay` lo controlla) e mette la partita
   sul tavolo.
5b. **Il conto alla rovescia** *(playtest del 2026-12-14: "tutto troppo
   veloce")*. Online "Gioca" (o "Nuova partita" dai risultati) non avvia subito:
   su **tutti** gli schermi compare per `start_countdown_seconds` (7) un
   riquadro con, a sinistra, i secondi che mancano e una barra che si riempie e,
   a destra, la Modalità e il Ruleset spiegati; sotto, "Durante la partita premi
   il tasto I, o tocca la ⓘ in alto, per rivedere queste informazioni." Sotto
   il riquadro non si può fare niente. Chi ospita lo annuncia con `room`
   (`starting`: i secondi); a 0 avvia la partita e i benvenuti chiudono il
   riquadro degli ospiti. Se nel frattempo un posto si è vuotato e la partita
   non può partire, `starting` torna a nessuno e il riquadro sparisce. Solo
   online: in locale la partita parte subito. 0 lo spegne.
6. **Lockstep.** Dopo ogni passo della partita (e subito dopo ogni messaggio di un
   ospite) chi ospita manda agli ospiti collegati le azioni accettate dall'ultimo
   invio, ciascuna con il seq a cui è stata registrata, e l'hash di catena dopo
   di esse. L'ospite applica ogni azione solo se il suo log è lungo esattamente
   quel seq e il regista la accetta; poi confronta l'hash. Qualunque differenza è
   una **desincronizzazione**.
7. **Input dell'ospite.** L'ospite agisce solo per il suo posto, solo quando tocca
   a lui e lo schermo ha raggiunto la partita (come in locale, GDD 25). Manda
   un'azione alla volta (tiro, scelta, OK) e aspetta la risposta di chi ospita
   prima di mandarne un'altra. Chi ospita rifiuta un'azione firmata per un altro
   posto, un comando (pausa, kick, lancio: sono di chi ospita) o un'azione che il
   regista non accetta; il rifiuto non cambia nulla.
8. **Uscire e rientrare.** Se il canale di un ospite si chiude a partita in
   corso, il suo posto resta *Disconnesso*, in attesa, e la stanza compare sopra
   il tavolo di chi ospita (la barra con il codice stanza e i posti in gioco).
   La partita continua finché non tocca a quel posto, poi aspetta. Il posto lo
   riprende **chiunque nella stanza**: chi guarda lo vede offerto sopra il tavolo
   ("Siediti qui"), chi ospita può darlo a un ospite della barra ("Dai il posto
   a…"). Chi lo prende riceve il benvenuto con il record fino a quel momento e
   riparte da dove è la partita; chi era uscito non è più nella stanza. Fuori
   dalla partita un ospite che esce lascia libero il suo posto. "Torna alla
   partita" chiude la stanza sopra il tavolo (per chi guarda: torna a guardare).
8b. **Ingresso in corsa** *(richiesta dell'utente del 2026-12-13, ADR-0012)*. A
   partita in corso un ospite della stanza può sedersi anche su un **posto
   libero**, finché il Ruleset ha posto per un giocatore (e un umano) in più (GDD
   14 regola 28): chi ospita registra il comando `join` (GDD 1 regola 18) e
   l'ospite riceve il benvenuto sul suo posto. Gioca con una pedina nuova dal
   via, dal round successivo, con l'etichetta **"Entrato in corsa"** nelle righe
   dei giocatori e in classifica; la partita dopo non ce l'ha più. Chi ospita
   apre la stanza a partita in corso anche dal menu di pausa (**Stanza online**)
   per vedere il codice e chi è entrato; chi guarda vede i posti che può prendere sopra il
   tavolo. Prima del benvenuto di un nuovo arrivato chi ospita manda agli altri
   il batch in sospeso, così nessun batch ripete un'azione del suo record.
   *(2026-12-13)* Chi entra a partita in corso **non rivede la partita**: lo
   schermo disegna subito com'è (pedine, righe, ora) e mostra a ritmo normale solo
   il turno in corso. Chi è nella stanza senza posto **guarda**: sotto la lista dei
   giocatori, in partita e nella lobby, una riga piccola "Spettatori: N", solo
   quando N è almeno 1.
8c. **Chi non va avanti** *(richiesta dell'utente del 2026-12-13)*. Online una
   carta che deve rispondere un giocatore di un altro dispositivo, sugli altri
   schermi, non ha nulla da premere: dice "In attesa di X…". Se un posto di un
   altro dispositivo tiene ferma la partita per `stall_seconds` (10), chi ospita
   vede un riquadro "X non va avanti da un po'" con **"Vai avanti al posto suo"**:
   la partita fa la mossa che quel posto aspetta (tira, OK, o l'opzione migliore,
   come un'IA difficile, senza errori). Solo chi ospita: gli altri non possono
   muovere posti non loro.
8d. **Il posto di chi è uscito** *(richiesta dell'utente del 2026-12-13)*. Nella
   stanza sopra il tavolo chi ospita ha, sulla riga di un posto in gioco di un
   ospite:
   - **"Fai giocare l'IA"** (solo se l'ospite è uscito): l'IA di chi ospita gioca
     quel posto con il ritmo e le scelte di un'IA (`standInAction`) finché
     qualcuno non ci si siede; "Torna ad aspettare" la ferma. Tutti vedono il
     posto come "Uscito: gioca l'IA" e la sua carta come quella di un'IA;
   - **"Espelli"** (ospite uscito o ancora presente), con conferma ("Espellere
     davvero?"): il comando `kick` (GDD 2 regola 9) toglie il giocatore dalla
     partita, i suoi turni saltano su tutte le repliche, il posto si libera e non
     si riprende né si usa per un ingresso in corsa. Chi era uscito non è più
     nella stanza; chi è ancora lì guarda la partita. Per non farlo rientrare c'è
     il **bando** (GDD 28, regole 11–14);
   - **Rientro:** ogni browser tiene un gettone segreto per stanza (`localStorage`)
     e lo manda nell'hello. Chi rientra con il gettone di un ospite su un posto in
     gioco si risiede lì subito, senza "Siediti qui", e l'IA smette di giocarlo;
     se il vecchio collegamento sembra ancora aperto, lo sostituisce. Nessun altro
     vede mai il gettone.
8e. **La carta da confermare** *(playtest del 2026-12-14, da riprovare: se non va
   si torna indietro con `card_seconds_online` = 0)*. Online una carta senza
   opzioni che un giocatore umano deve confermare (OK) resta su **tutti** gli
   schermi `card_seconds_online` (7) secondi, con la barra che si riempie e
   **senza pulsanti**, nemmeno per chi la riceve; poi il dispositivo di chi la
   riceve manda l'OK da solo, una volta, e la partita va avanti per tutti insieme.
   Il turbo online non c'è (regola 3b), quindi il tempo è uguale ovunque. Una
   carta **con opzioni** aspetta ancora la scelta; la scelta fatta su un altro
   dispositivo tiene la carta e la scelta sugli altri schermi per il loro tempo
   di lettura, come quella di un'IA, così una risposta veloce non nasconde mai
   la carta (BUG-008). Con `card_seconds_online` a 0 anche l'OK dato su un altro
   dispositivo tiene la carta per il suo tempo di lettura.
9. **Pausa.** Online il menu di pausa non ferma la partita (gli altri continuano);
   ferma solo l'input di chi l'ha aperto. Ha "Stanza online" per chi ospita
   (regola 8b) e, dal 2026-12-13, anche per gli ospiti: codice e link da
   passare, chi c'è e i posti. La stanza sopra il tavolo mostra anche Modalità e Ruleset, e
   finché è aperta non ci sono il pulsante di pausa né l'orologio dietro.
   Dal 2026-12-26 chi ospita ci trova anche **"Pausa per tutti"**, che ferma la partita
   su ogni schermo: [room-roles.md](room-roles.md) (GDD 28).
10. **Versioni.** Il primo messaggio dell'ospite (*hello*) porta la versione del
    protocollo e del gioco; una diversa è rifiutata con un messaggio che lo dice.
11. **Fine.** Ogni peer vede la classifica. **La stanza resta aperta:** "Torna
    alla lobby" riporta chi ospita alla lobby della stanza e gli ospiti alla loro
    schermata della stanza, ciascuno sul posto che aveva; i posti di chi era uscito
    tornano liberi. "Nuova partita" riparte subito con gli stessi posti. Solo
    tornare al menu principale chiude la stanza (gli ospiti sono avvisati).
12. **Perché non si collega** *(2026-12-13)*. Ogni errore di collegamento dice
    il motivo in parole semplici, sempre: server non raggiungibile (niente
    internet, o il server è giù), stanza inesistente o chiusa, stanza piena,
    troppe richieste da questa rete (un limite del server), server pieno per
    oggi (riprova domani), versione del gioco diversa. Un collegamento diretto
    che non si apre non è un errore: si resta sul relay e il giocatore non se ne
    accorge. **In modalità debug** (GDD 22 regola 5d) la stanza di chi ospita e
    la schermata dell'ospite mostrano il **diario** del collegamento (server,
    stato del relay, percorso di ogni ospite, relay o diretto, i tentativi del
    diretto con gli indirizzi trovati per tipo: nascosti `.local`, locali,
    pubblici, con i secondi dall'inizio) e "Copia il log".
13. **Il server** *(ADR-0013)*. Tiene le stanze e inoltra i messaggi; non legge
    la partita. Applica limiti per rete (IP), per collegamento e per giorno
    (decisione 4 dell'ADR) e tiene il **monitoraggio** (live, oggi, 7 e 30
    giorni, ultimi eventi), senza salvare IP, nomi o messaggi. Chi ospita gli
    segnala inizio e fine delle partite e il percorso di ogni ospite (relay o
    diretto), solo per il monitoraggio. Dal 2026-12-26 tiene anche le sfide a
    distanza (GDD 33), con i nomi di chi le gioca, per 21 giorni; il monitor ha
    le schede Stanze e Sfide (ADR-0015, decisioni 15 e 16) e può chiudere una
    stanza (decisione 17): chi è dentro legge "Chi gestisce il server ha chiuso
    questa stanza".

### Messaggi (protocollo 5)

Il protocollo 2 (2026-12-13) sostituisce l'1: gli ospiti entrano nella stanza,
non in un posto. Il 3 (stesso giorno) aggiunge il gettone di rientro all'hello e
`standIn` ai posti (regola 8d). Il 4 (2026-12-14) aggiunge a `room` la scelta
della lobby (regola 4c) e il conto alla rovescia (regola 5b): un ospite con il 3
è rifiutato (`version`). Il 5 (2026-12-19) aggiunge a `room` il pack della
stanza (regola 3d), a ogni posto il suo aspetto e il messaggio `look` dell'ospite
(GDD 31 regola 6b, implementato il 2026-12-20); un ospite con il 4 è rifiutato (`version`). Un ospite è noto con l'id del suo collegamento (`g1`, `g2`, …);
un posto con l'id del giocatore che diventa (`p<indice>`).

| Da → a | Messaggio | Contenuto |
|---|---|---|
| ospite → host | `hello` | versione protocollo, versione del gioco, nome (può essere vuoto), gettone di rientro (16–64 caratteri, facoltativo) |
| ospite → host | `sit` | il posto che chiede: libero, o in gioco lasciato dal suo ospite |
| ospite → host | `stand` | lascia il posto (solo fuori dalla partita) |
| ospite → host | `look` | il nuovo colore (indice nella lista del tema, 0–63) e/o la nuova figura (`pack:<id>` o `arch:<n>`) del suo posto; solo nella stanza, fuori dalla partita. Chi ospita lo applica come nella lobby (GDD 31 regola 6b): un colore o una figura di un altro posto, o un ospite senza posto, non cambiano niente |
| ospite → host | `act` | un'azione `roll`, `choose` o `ack` firmata col proprio posto |
| ospite → host | `bye` | esce |
| host → ospite | `room` | chi è l'ospite, i posti (nome, tipo, ospite, disconnesso, vittorie, in gioco, giocato dall'IA, prendibile ora, aspetto `look`: colore e figura, o nessuno per un posto vuoto), gli ospiti senza posto, se c'è una partita, il pack della stanza (`pack`: id, versione, hash e nome; regola 3d), la scelta della lobby (`setup`: pack, Ruleset, tema, playlist, o nessuna), i secondi del conto alla rovescia (`starting`, 0–60, o nessuno) |
| host → ospite | `welcome` | posto (o nessuno: guarda), record di partita, hash da raggiungere |
| host → ospite | `actions` | azioni `{atSeq, action}` dall'ultimo invio e hash dopo di esse |
| host → ospite | `refused` | motivo: `version`, `game_version`, `seat_taken`, `bad_message`, `not_your_turn`, `banned` (GDD 28, regola 11) |
| host → ospite | `bye` | `room_closed`, o `banned` a chi è bandito (GDD 28, regola 11) |

### States and Transitions

Ospite, lato host: (link aperto, nessun hello) → (hello valido) `connected`, nella
barra o su un posto → (canale chiuso o `bye`) fuori dalla stanza; oppure, se era
su un posto in gioco, `away`: il posto aspetta → (qualcuno prende il posto, o la
partita finisce) fuori dalla stanza.

Ospite: `joining` → `room` (prima della partita) → `playing` (su un posto, o
guarda) → di nuovo `room` quando chi ospita torna alla lobby; oppure `desync` |
`refused` | `closed`. Da `desync` si esce solo con un nuovo benvenuto (nuovo
invito).

### Interactions with Other Systems

- **Regista (1):** nessuna modifica. Il log numerato, il record e l'hash di
  catena (ADR-0001) sono il protocollo: le azioni viaggiano, non lo stato.
- **Giocatori (13):** un posto online è un giocatore `human` per il regista.
- **Lobby (31):** la lobby di una stanza ha la barra della stanza in alto; un
  posto è *Online* solo con un ospite seduto (regola 4b); il ciclo del posto resta
  Umano → IA → Vuoto, il primo posto (chi ospita) solo Umano ↔ IA. Le vittorie di
  chi resta nella stanza (GDD 31 regola 13) sono mostrate nella barra e nei posti.
- **Ritmo di presentazione (25):** il controller sa quali posti umani sono su
  questo dispositivo; sugli ospiti le IA non agiscono (lo fa chi ospita).
- **Mode e Ruleset (14):** il codice setup nel record dice all'ospite Ruleset e
  tema; i limiti di umani contano anche i posti online.
- **Schermate (22):** la stanza è la lobby di chi ospita, con il codice; l'ospite
  ha la sua schermata della stanza con i posti.

## Formulas

Nessuna formula di gioco. Le sole quantità sono di rete:

- **Codici stanza possibili:** 31⁶ ≈ 887 milioni (alfabeto di 31 simboli senza
  0/O, 1/I/L); indovinarne uno è impraticabile con i limiti del server.
- **Richieste al server** (piano Free di Cloudflare: 100.000 al giorno, ADR-0013):
  ogni messaggio che entra nel server ne conta una; una partita a 4 con 2
  ospiti tutta sul relay ne usa 130–240 (misura del 2026-12-13), quindi qualche
  centinaio di partite al giorno, di più quando gli ospiti passano al diretto.
- **Banda:** un messaggio `actions` per passo con azioni nuove; una partita ha
  qualche centinaio di azioni, ognuna < 100 byte. Il benvenuto contiene il record
  intero (pochi KB).

## Edge Cases

- **Codice sbagliato o stanza chiusa:** l'ospite vede "Questa stanza non esiste
  o è chiusa" e può riprovare.
- **Lo stesso link aperto due volte, o ricaricato:** è un secondo ospite (o lo
  stesso che rientra): entra nella stanza come ogni altro. Un secondo hello
  sullo stesso collegamento è rifiutato (`bad_message`).
- **Server non raggiungibile:** "Crea una stanza" ed "Entra" dicono che il server
  non risponde; il gioco in locale non cambia.
- **Il diretto si apre e poi cade:** l'ospite rientra dal relay come chi è
  caduto (regola 8) e ritrova la partita.
- **Due ospiti chiedono lo stesso posto:** vince il primo messaggio che arriva a
  chi ospita; il secondo riceve `seat_taken` e resta nella stanza senza posto.
- **Un ospite chiede un posto non libero, o in partita un posto non in gioco o
  ancora collegato:** `seat_taken`, nulla cambia. Un ospite su un posto in gioco
  non può cambiarlo né alzarsi finché la partita non finisce.
- **Ruleset pieno a partita in corso:** i posti liberi non sono offerti (né a chi
  guarda né nel menu "Dai il posto a…"); un `sit` su uno di essi riceve
  `seat_taken`. Un posto lasciato da un ospite si può sempre riprendere.
- **Chi entra in corsa e poi esce:** il suo posto resta in attesa come quello di
  ogni altro giocatore in partita (regola 8).
- **Chi ospita avvia con ospiti senza posto:** guardano la partita; se un posto
  in gioco si libera (il suo ospite esce) lo vedono offerto sopra il tavolo.
- **Ospite con un'altra versione del gioco:** rifiutato all'hello (versione).
- **Ospite senza il pack della stanza:** esce al primo `room`, con il messaggio
  della regola 3d. Se arrivasse comunque a un benvenuto, `replay` fallisce:
  desincronizzazione.
- **Desincronizzazione:** l'ospite vede che la partita non corrisponde più e
  chiede un nuovo invito; chi ospita non è disturbato.
- **Chi ospita chiude la pagina:** il server chiude la stanza e la partita finisce
  per tutti (gli ospiti vedono "Il collegamento con chi ospita si è interrotto"). Nessuna migrazione del
  regista nella Vertical Slice.
- **Tocca a un ospite disconnesso:** la partita aspetta, finché chi ospita non fa
  giocare l'IA, non lo espelle (regola 8d) o non va avanti al posto suo (8c).
  Nessun timeout né kick automatico (vedi Open Questions).
- **Scheda di chi ospita in background** (telefono, cambio app per mandare il
  link): il browser ferma i frame; i messaggi degli ospiti sono comunque
  applicati e inoltrati subito, ma le IA e il ritmo dello schermo ripartono solo
  al ritorno.
- **Nome dell'ospite:** pulito (niente caratteri di controllo, al massimo 24
  caratteri); vuoto → "Ospite N".

## Dependencies

| Sistema | Direzione | Cosa serve |
|---|---|---|
| 1 Regista | usa | `act`, log con seq, `hash`, `record`, `replay` |
| 13 Giocatori | usa | posti `human`/`ai` |
| 31 Lobby | modifica | tipo di posto Online |
| 25 Ritmo | modifica | posti locali, IA spenta sugli ospiti, input inoltrato |
| 14 Mode e Ruleset | usa | codice setup nel record |
| 28 Ruoli e pausa ([room-roles.md](room-roles.md)) | è usata da | i comandi `pause` e `resume` arrivano agli ospiti come le altre azioni; chi ospita si fa vivo col server durante la pausa |
| 3 Caricamento pack | Full Vision | pack dal link (pack-loading AC-11) per giocare un pack non incluso; spostato alla Full Vision il 2026-12-14 |

## Tuning Knobs

In `data/config.json`, blocco `network`:

| Chiave | Valore | Intervallo | Effetto |
|---|---|---|---|
| `relay_url` | indirizzo `https://` del server (il Worker su Cloudflare) | URL | il server della stanza (ADR-0013); `?relay=` lo cambia per le prove |
| `ice_servers` | `["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"]` | lista di URL | STUN per il passaggio al diretto; vuota = solo indirizzi locali |
| `direct_seconds` | 10 | 3–60 | quanto si prova il diretto prima di restare sul relay (quando si farà: ADR-0013 decisione 3) |
| `lobby_cache_seconds` | 30 | 5–300 | per quanto "Stanze pubbliche" mostra l'elenco letto da "Gioca online" invece di rileggerlo (regola 3c) |
| `lobby.max_rooms` (server) | 50 | 10–200 | quante stanze pubbliche dà al massimo `GET /lobbies`, le più recenti |
| `lobby.list_min_seconds` (server) | 2 | 1–30 | ogni quanto al massimo una stanza passa il suo riepilogo all'hub |
| `stall_seconds` | 10 | 5–60 | quanto un posto di un altro dispositivo può tenere ferma la partita prima che chi ospita possa andare avanti al posto suo (regola 8c) |
| `start_countdown_seconds` | 7 | 0–30 | il conto alla rovescia online prima di una partita (regola 5b); 0 = parte subito |
| `card_seconds_online` | 7 | 0–30 | quanto una carta da confermare resta su tutti gli schermi prima di chiudersi da sola (regola 8e); 0 = spento, la carta aspetta l'OK; deve restare sotto `stall_seconds` |

Per i test, `?ice=none` usa una lista vuota.

In `server/config.json` (ADR-0013 decisione 4), i limiti del server:

| Chiave | Valore | Intervallo | Effetto |
|---|---|---|---|
| `rooms_per_ip_per_hour` | 10 | 1–100 | stanze create da una rete in un'ora |
| `open_rooms_per_ip` | 3 | 1–20 | stanze aperte insieme da una rete |
| `connections_per_ip_per_minute` | 30 | 5–300 | collegamenti aperti da una rete in un minuto |
| `guests_per_room` | 12 | 1–32 | ospiti in una stanza, seduti o no |
| `messages_per_second` / `burst` | 20 / 60 | 1–100 / 1–500 | messaggi di un collegamento; oltre: rifiutati, poi chiuso |
| `message_max_kb` | 256 | 16–1024 | un messaggio (il benvenuto porta il record) |
| `room_idle_minutes` | 30 | 5–240 | stanza senza messaggi chiusa |
| `room_max_hours` | 8 | 1–48 | vita massima di una stanza |
| `daily_soft_limit` | 80.000 | — | richieste stimate oltre cui non si creano stanze (limite del fornitore: 100.000) |
| `report_seconds` | 60 | 10–600 | ogni quanto una stanza manda i conteggi al monitor |
| `monitor_days` / `recent_events` | 30 / 1000 | — | storia dei contatori; eventi tenuti per l'auditing |

## Acceptance Criteria

| # | Criterio | Verifica |
|---|---|---|
| AC-01 | Host e due ospiti con un'IA giocano una partita intera e finiscono sullo stesso hash | `tests/unit/game/net/session.test.ts` ✅ |
| AC-02 | Un'azione firmata per un altro posto, un comando o un messaggio malformato da un ospite sono rifiutati e la partita non cambia | `session.test.ts` ✅ |
| AC-03 | Un ospite con un'altra versione del protocollo o del gioco è rifiutato e la stanza non è pronta | `session.test.ts` ✅ |
| AC-04 | Un'azione a un seq diverso o un hash diverso portano l'ospite in desincronizzazione | `session.test.ts` ✅ |
| AC-05 | Un ospite uscito a metà lascia il posto in attesa; un altro ospite della stanza lo prende, riparte dall'hash di chi ospita e la partita finisce con un solo hash | `session.test.ts` ✅; e2e `online.spec.ts` ✅; `online-guest-watch-seat-2026-12-13.png` |
| AC-06 | *(sostituito il 2026-12-13 da AC-20)* Il codice di invito e di risposta riporta l'SDP esatto | `tests/unit/play/signal-code.test.ts` ✅ (tolto con la segnalazione a mano) |
| AC-07 | Dalle schermate vere: host e ospite su due browser giocano dal link alla classifica sullo stesso hash | e2e `online.spec.ts` (Chromium↔Chromium e Chromium↔Firefox) ✅; screenshot `production/qa/evidence/online-*-2026-12-13.png` |
| AC-08 | Chi ospita avvia sempre, anche senza ospiti seduti; un ospite senza posto guarda la partita sullo stesso hash | `session.test.ts` ✅; e2e `online.spec.ts` ✅ |
| AC-09 | Un codice o un link di stanza che non esiste lo dice e lascia riprovare | e2e `online.spec.ts` — da rifare sul server |
| AC-10 | Connessione tra reti diverse (casa ↔ 4G) riuscita in ≥ 9 tentativi su 10 | **prova manuale sui dispositivi** (quality gate della milestone) — in parte: dalla rete mobile entra (utente, 2026-12-14); resta la prova di un amico da un'altra rete |
| AC-11 | 5 partite online tra dispositivi veri senza desincronizzazione *(erano 10: abbassate dall'utente il 2026-12-14)* | **prova manuale** — da fare |
| AC-15 | Un ospite entra nella stanza senza posto e compare nella barra di chi ospita; prende un posto libero da sé, lo lascia, e chi ospita lo fa sedere; il posto mostra il suo nome | `session.test.ts` ✅; e2e `online.spec.ts` ✅; `online-host-lobby-seated-2026-12-13.png`, `online-guest-room-2026-12-13.png` |
| AC-16 | Dopo la classifica "Torna alla lobby" tiene aperta la stanza: chi ospita torna alla lobby con gli ospiti seduti, gli ospiti alla loro stanza | e2e `online.spec.ts` ✅; `online-lobby-wins-2026-12-13.png` |
| AC-17 | A partita in corso chi ospita apre la stanza dalla pausa e invita un amico; l'amico si siede su un posto libero, entra dal via con l'etichetta "Entrato in corsa" (righe e classifica), tutti finiscono sullo stesso hash; nella partita dopo l'etichetta non c'è | `session.test.ts` ✅; e2e `online.spec.ts` ✅; `late-join-host-rows-2026-12-13.png`, `late-join-results-2026-12-13.png` |
| AC-18 | Ogni errore di collegamento (server irraggiungibile, stanza inesistente, piena, limite, server pieno, versione) mostra il suo motivo | `tests/unit/play/relay.test.ts` (ogni motivo del server → la sua frase) ✅; e2e `online.spec.ts` (irraggiungibile, stanza inesistente, link vecchio) ✅ 2026-12-13 |
| AC-19 | In modalità debug la stanza di chi ospita e la schermata dell'ospite mostrano il diario (relay, percorso di ogni ospite, tentativi del diretto) con "Copia il log"; senza debug il diario non c'è | e2e `debug-mode.spec.ts` ✅ 2026-12-13 sul relay (server raggiunto, stanza aperta, ingresso degli ospiti); percorso e tentativi del diretto col passo 6 |
| AC-20 | Chi ospita crea una stanza e riceve codice e link; due ospiti entrano uno dal link e uno dal codice scritto in minuscolo senza trattino, senza codici da rimandare, e la partita finisce sullo stesso hash | `server/tests/` e e2e `online.spec.ts` contro l'adattatore Bun — verificato 2026-12-13 (un ospite dal link, uno dal codice in minuscolo senza trattino, in due prove) |
| AC-21 | Il passaggio al diretto non perde, non ripete e non scambia nessun messaggio; se il diretto non si apre si resta sul relay; il monitor conta diretti e relay | **rinviato dopo il Vertical Slice** (decisione dell'utente 2026-12-13: il diretto, passo 6 di ADR-0013, è un di più; il relay basta) |
| AC-22 | Il server rifiuta, con il motivo, chi supera un limite (stanze per rete, collegamenti, messaggi al secondo, dimensione, ospiti per stanza, tetto giornaliero), e le partite in corso continuano quando scatta il tetto giornaliero | `server/tests/core/hub.test.ts` (stanze per rete, per ora, collegamenti al minuto, tetto giornaliero senza IP), `room.test.ts` (dimensione, messaggi al secondo, ospiti per stanza), `bun/server.test.ts` (tetto → 503) ✅ 2026-12-13; il tetto ferma solo le stanze nuove, le partite in corso non passano di lì |
| AC-23 | `/monitor` con il token mostra live, oggi, 7 e 30 giorni e gli ultimi eventi, uguali su Bun e su Cloudflare; senza token risponde 401; nessun IP o messaggio nei dati, e come nomi solo quelli delle sfide (GDD 33) e di chi ospita una stanza pubblica | `server/tests/core/monitor.test.ts`, `monitor-api.test.ts`, scenario condiviso `monitorGuarded` su Bun e Cloudflare ✅ 2026-12-13; **prova sul deploy** ✅ 2026-12-14, utente: i numeri differiscono da quelli della dashboard di Cloudflare, ma in modo sano (contano cose diverse) |
| AC-24 | Chi entra a partita in corso vede subito la partita com'è (non il replay); chi guarda è contato in "Spettatori: N" sotto i giocatori, solo se N ≥ 1 | e2e `online.spec.ts` (ingresso in corsa) ✅; `match-controller.test.ts` ✅ |
| AC-25 | Online la carta di un altro dispositivo dice "In attesa di X…" senza pulsanti; dopo `stall_seconds` chi ospita ha "Vai avanti al posto suo" e la partita va avanti | e2e `online.spec.ts` ✅, `ai.test.ts` (`standInAction`), `stall.test.ts` ✅; `online-host-nudge-2026-12-13.png` |
| AC-26 | Un ospite esce: chi ospita fa giocare l'IA e la partita supera i suoi turni senza nessuno; lo stesso browser riapre il link e si risiede subito; chi ospita lo espelle (due pressioni), lui guarda e la partita finisce su un solo hash | `session.test.ts`, `match-controller.test.ts`, `comeback.test.ts` ✅; e2e `online.spec.ts` ✅; `online-host-standin-2026-12-13.png` |
| AC-27 | Una stanza è privata finché chi ospita non spunta "Pubblica"; allora "Gioca online" di un altro dice che i servizi sono attivi e quante stanze pubbliche ci sono, "Stanze pubbliche" la mostra senza un'altra lettura, "Aggiorna" rilegge, "Entra" porta nella stanza; tolta la spunta, dopo un aggiornamento non c'è più | `lobby.test.ts`, `room.test.ts`, `hub.test.ts` (server), `lobbies.test.ts` ✅; e2e `online.spec.ts`, server Bun e Cloudflare ✅; `online-entry-status-2026-12-13.png`, `online-public-rooms-2026-12-13.png`, `online-host-public-2026-12-13.png` |
| AC-28 | Senza server "Gioca online" dice "I servizi online non rispondono, per ora." e "Stanze pubbliche" dice perché, con "Aggiorna" | e2e `online.spec.ts`, `lobby-flow.spec.ts` ✅; `online-entry-down-2026-12-13.png` |
| AC-29 | Online una carta da confermare resta `card_seconds_online` secondi su tutti gli schermi con la barra e senza pulsanti, poi si chiude da sola; il dispositivo di chi la riceve manda un solo OK; a mano non si conferma. Una scelta fatta su un altro dispositivo tiene la carta e la scelta per il loro tempo di lettura (BUG-008) | `match-controller.test.ts` ("a card a human answers, online") ✅; e2e `online.spec.ts` ✅ (le partite finiscono sullo stesso hash) |
| AC-30 | Ogni cambio di Modalità o Ruleset di chi ospita compare sulla stanza dell'ospite con le descrizioni; "Gioca" mostra a tutti 7 secondi di conto alla rovescia con la partita spiegata, poi la partita; un ospite tornato prima di chi ospita aspetta senza pulsanti dei posti (BUG-009, BUG-010) | `session.test.ts` (protocollo 4) ✅; e2e `online.spec.ts` "a guest sees the host choice live…" ✅; `online-guest-room-setup-2026-12-14.png`, `online-start-countdown-host-2026-12-14.png`, `online-start-countdown-guest-2026-12-14.png`, `online-guest-waits-host-2026-12-14.png` |
| AC-31 | La card "Fai partecipare i tuoi amici con…" mostra Pubblica, Codice della stanza e Link diretto affiancati su 1280×800 e come tre pill su una riga, tutte in vista e alte una riga, su 390×664; "Nella stanza" sta sopra la lista dei giocatori; il codice e il link si copiano con un'icona, che mostra una spunta, e una nota in alto lo dice; "Condividi" passa al menu del telefono titolo, testo con il codice e link | e2e `online.spec.ts` ("a guest sees the host choice live…", "on a phone the room over the match fits…") ✅; `online-host-share-slots-2026-12-15.png`, `online-share-slots-phone-2026-12-15.png` |
| AC-32 | Nella stanza online, di chi ospita e dell'ospite, ci sono musica, sole/luna e schermo intero come nel menu principale; sole/luna cambia l'aspetto e lo rimette, la musica apre il suo riquadro; sul telefono il titolo sta sotto i tre pulsanti | e2e `online.spec.ts` ("a guest sees the host choice live…", "on a phone the room over the match fits…") ✅; `online-host-share-slots-2026-12-15.png`, `online-share-slots-phone-2026-12-15.png` |
| AC-33 | Chi ospita gioca un pack caricato da file; un ospite che non ce l'ha vede "Questa stanza gioca con «Nome» 1.0.0…" e non entra; carica lo zip da "Carica un pack" e rientra da solo; la partita finisce sullo stesso hash, con le stesse figure sui due schermi. Un ospite con lo stesso id e la stessa versione ma un altro contenuto vede la frase "è diverso". In "Stanze pubbliche" il filtro "Solo il mio pack", acceso di default, nasconde la stanza a chi non ha il pack; spento la mostra con nome e versione del pack (regole 3c e 3d, 2026-12-19) | `session.test.ts` (protocollo 5) ✅; `lobbies.test.ts` (`roomsFor`) ✅; `server/tests/core/protocol.test.ts` (il pack del riepilogo) ✅; e2e `online.spec.ts` "a guest without the room pack loads it…" con la figura di prova del repo (GDD 26, regola 12) ✅; `online-pack-missing-2026-12-20.png`, `online-public-all-packs-2026-12-20.png` |
| AC-34 | Nella stanza l'ospite seduto apre il pannello dell'aspetto dalla sua pedina (solo la sua) e sceglie colore e figura; colori e figure degli altri posti sono ingrigiti; la scelta arriva a chi ospita e torna uguale a tutti gli schermi della stanza; durante la partita il messaggio `look` non cambia niente. Chi ospita sceglie per sé e per le IA dalla sua lobby (2026-12-20) | `session.test.ts` (protocollo 5) ✅; e2e `online.spec.ts` "a guest without the room pack loads it…" ✅; `online-guest-look-2026-12-20.png` |
| AC-14 | "Gioca online" offre "Crea una stanza" (→ primo passo con il titolo della stanza, poi la lobby "Stanza online") ed "Entra in una stanza"; un testo che non è un invito è segnalato e la schermata resta | e2e `lobby-flow.spec.ts` ✅; `online-entry-2026-12-13.png` |

## Open Questions

1. ~~**TURN.**~~ Chiusa il 2026-12-13 (ADR-0013): niente TURN, il relay del
   server prende il suo posto.
2. ~~**Timeout e kick.**~~ Chiusa il 2026-12-13 (regola 8d): decide chi ospita,
   con "Fai giocare l'IA" ed "Espelli"; niente kick automatico.
3. ~~**Migrazione di chi ospita.**~~ Chiusa il 2026-12-14 (utente: "va
   benissimo"): se chi ospita cade la partita finisce; nessuna migrazione.
4. ~~**Un link per amico.**~~ Chiusa il 2026-12-13 (ADR-0013): un codice stanza
   e un link per tutti. Resta l'idea di un QR code per il telefono accanto.
5. **Desincronizzazione:** oggi chiede un nuovo invito; chi ospita potrebbe
   rimandare da solo il benvenuto.
6. ~~**Pack non incluso.**~~ Chiusa il 2026-12-19 (regola 3d): online si gioca
   qualunque pack, purché ogni giocatore abbia lo stesso (stesso hash); il pack
   non viaggia in rete. Il pack che arriva dal link resta per più avanti
   (pack-loading AC-11).
7. ~~**Chat vocale.**~~ Chiusa il 2026-12-13: niente voce. Jitsi incorporato in
   una lobby non va più su meet.jit.si, e JaaS (8x8) dà 25 utenti attivi al mese,
   contati per dispositivo, poi 0,99 $ l'uno: troppo stretto per un gioco
   pubblico (decisione dell'utente). Chi vuole parlare usa un'app a parte.
