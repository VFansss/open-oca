# Rete e regia

> **Status**: Approved (2026-12-13, dall'utente; scritta da Claude su "Decidi tu, rivedo io")
> **Author**: Claude (stesura), utente (decisioni: P2P via link, segnalazione senza server)
> **Last Updated**: 2026-12-13
> **Last Verified**: 2026-12-13 (POC costruita e verificata sul branch `feature/vertical-slice`)
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-13 — Lean mode
> **Architettura**: [ADR-0009](../../docs/architecture/adr-0009-network-p2p-lockstep.md) (Accepted)

## Summary

Una partita online tra amici, senza server e senza account: chi apre la stanza
("chi ospita") fa da regista, gli altri entrano da un link. Il dispositivo di chi
ospita è l'unico che decide; gli ospiti rigiocano le sue azioni e controllano
di arrivare allo stesso hash (ADR-0001).

> **Quick reference** — Layer: `Core` · Priority: `Vertical Slice` · Key deps: `1 Regista, 13 Giocatori, 31 Lobby`

## Overview

La lobby ha un tipo di posto in più, **Online**: un amico che gioca da un altro
dispositivo. Con almeno un posto online, "Gioca" apre la **stanza**: per ogni
posto online c'è un link di invito da mandare (chat, messaggio) e un campo dove
incollare il **codice di risposta** che l'amico rimanda. Quando tutti sono
collegati, chi ospita avvia la partita. Il collegamento è WebRTC da browser a
browser; l'invito e la risposta viaggiano a mano, quindi non serve nessun
server di segnalazione (decisione dell'utente, 2026-12-13). Il regista gira solo
da chi ospita, con le IA; ogni ospite tiene una copia della partita che segue
le azioni di chi ospita, una per una, e se ne accorge subito se diverge.

## Player Fantasy

"Ti mando un link, giochiamo." Nessuna installazione, nessun account, nessuna
attesa: si apre il link, si rimanda un codice, si gioca. Chi ospita è il padrone
di casa: ha la partita sul suo dispositivo, vede chi è collegato e può
richiamare chi è caduto. Chi entra vede la stessa partita, con il suo pedone
segnato "(tu)", e tocca a lui solo quando è il suo turno.

## Detailed Design

### Core Rules

1. **Topologia.** Stella: chi ospita è collegato a ogni ospite, gli ospiti non
   sono collegati tra loro. Un canale dati WebRTC per posto online, ordinato e
   affidabile; un messaggio JSON per messaggio del canale.
2. **Autorità.** Solo chi ospita ha il regista che decide (GDD 1) e muove le IA.
   È fidato per la partita (tra amici, rischio accettato nel systems-index);
   non sono fidati i byte degli ospiti: ogni messaggio è controllato (forma,
   posto, regista) prima di avere effetto.
3. **Invito senza server.** Per ogni amico chi ospita preme **Invita un amico**:
   prepara una connessione e ne scrive l'**offerta** come codice nel link
   (`<pagina>#join=<codice>`). L'ospite apre il link, la sua pagina scrive la
   **risposta** come codice da copiare; chi ospita la incolla sotto l'invito. Gli
   indirizzi (ICE) sono raccolti prima di scrivere ciascun codice, senza trickle,
   così basta un codice per verso. Il codice è l'SDP compresso (deflate) in
   base64url, lettere e cifre sicure in un URL (~600 caratteri). Un invito non
   ancora risposto si può annullare.
3b. **Entrare online** *(richiesta dell'utente del 2026-12-13)*. "Gioca online" nel
   menu principale offre **Crea una stanza** (si diventa il regista: primo passo
   Modalità come in locale, GDD 31 regola 1b, poi la lobby della stanza) ed
   **Entra in una stanza** (si incolla il link di invito, o la sola parte
   `#join=`, o il codice; altro testo dice che non è un invito e resta lì).
4. **La stanza è la lobby** *(2026-12-13)*. Chi ospita vede la sua lobby (GDD 31)
   con in alto la **barra della stanza**: gli ospiti presenti che non hanno ancora
   preso posto (ciascuno con le sue vittorie, GDD 31 regola 13), "Invita un amico"
   e gli inviti in attesa (*Preparo l'invito* → link e campo per la risposta →
   *Collegamento*). Il nome di un ospite è quello che ha scritto; chi non ne ha
   scritto uno è "Ospite N" (l'N-esimo entrato). Il posto di chi ospita lasciato
   col nome predefinito "Tu" diventa "Padrone di casa" online, perché "Tu" sullo
   schermo di un altro indicherebbe la persona sbagliata.
4b. **Prendere posto** *(richiesta dell'utente del 2026-12-13)*. Un ospite entra
   nella **stanza**, non in un posto. Prende posto in due modi: lo sceglie lui
   ("Siediti qui" su un posto libero, sulla sua schermata della stanza; "Alzati"
   lo lascia), oppure chi ospita lo fa sedere (su un posto vuoto della lobby,
   "Fai sedere un ospite…"). Un posto preso da un ospite è *Online* con il suo
   nome; chi ospita lo libera con il pulsante del posto (l'ospite torna nella
   barra). Un ospite che prende un altro posto lascia libero il primo. Il ciclo
   del posto per chi ospita resta Umano → IA → Vuoto: *Online* non è una scelta,
   è un ospite seduto. **Chi ospita può sempre avviare**, anche da solo o con
   ospiti ancora senza posto: valgono solo i limiti di giocatori del Ruleset.
5. **Avvio.** Chi ospita crea il regista con seme, posti e Setup (GDD 14) e manda
   a ogni ospite il **benvenuto**: il suo posto (nessuno per chi è nella stanza
   senza posto: **guarda** la partita), il record di partita (ADR-0001,
   formato 2) e l'hash a cui deve arrivare. L'ospite rigioca il record con il pack
   che ha (lo stesso pack, stesso hash: `replay` lo controlla) e mette la partita
   sul tavolo.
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
   il tavolo di chi ospita (la barra con "Invita un amico" e i posti in gioco).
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
   per invitare qualcuno; chi guarda vede i posti che può prendere sopra il
   tavolo. Prima del benvenuto di un nuovo arrivato chi ospita manda agli altri
   il batch in sospeso, così nessun batch ripete un'azione del suo record.
9. **Pausa.** Online il menu di pausa non ferma la partita (gli altri continuano);
   ferma solo l'input di chi l'ha aperto. Per chi ospita ha "Stanza online"
   (regola 8b).
10. **Versioni.** Il primo messaggio dell'ospite (*hello*) porta la versione del
    protocollo e del gioco; una diversa è rifiutata con un messaggio che lo dice.
11. **Fine.** Ogni peer vede la classifica. **La stanza resta aperta:** "Torna
    alla lobby" riporta chi ospita alla lobby della stanza e gli ospiti alla loro
    schermata della stanza, ciascuno sul posto che aveva; i posti di chi era uscito
    tornano liberi. "Nuova partita" riparte subito con gli stessi posti. Solo
    tornare al menu principale chiude la stanza (gli ospiti sono avvisati).
12. **Perché non si collega** *(richiesta dell'utente del 2026-12-13)*. Ogni
    connessione conta gli indirizzi che ciascun lato ha messo nel suo codice:
    **nascosti** (`.local`: il browser nasconde l'indirizzo del dispositivo,
    raggiungibile solo sulla stessa rete locale), **locali** (LAN o VPN in
    chiaro), **pubblici** (trovati dal server STUN), **di inoltro** (TURN). Se la
    connessione fallisce prima di aprirsi, **sempre** (non solo in debug) chi
    ospita vede al posto dell'invito, e l'ospite al posto di "connessione persa",
    il motivo in parole semplici:
    - un lato aveva un inoltro → "nemmeno attraverso il server di inoltro";
    - nessun lato ha un indirizzo pubblico e uno aveva solo indirizzi nascosti →
      "il browser ha nascosto l'indirizzo e lo STUN non ha risposto: sulla stessa
      rete o VPN togli l'occultamento, tra reti diverse serve un TURN";
    - nessun indirizzo pubblico, solo locali → "serve un TURN";
    - indirizzi pubblici c'erano → "le due reti non lasciano passare un
      collegamento diretto: serve un TURN".
    Chi ospita chiude l'invito fallito con ✕. **In modalità debug** (GDD 22 regola
    5d) l'invito e la schermata dell'ospite mostrano anche il **diario** della
    connessione (server ICE, indirizzi dei due lati, ogni cambio di stato di ICE,
    della connessione e del canale, con i secondi dall'inizio) e "Copia il log".

### Messaggi (protocollo 2)

Il protocollo 2 (2026-12-13) sostituisce l'1: gli ospiti entrano nella stanza,
non in un posto. Un ospite è noto con l'id del suo collegamento (`g1`, `g2`, …);
un posto con l'id del giocatore che diventa (`p<indice>`).

| Da → a | Messaggio | Contenuto |
|---|---|---|
| ospite → host | `hello` | versione protocollo, versione del gioco, nome (può essere vuoto) |
| ospite → host | `sit` | il posto che chiede: libero, o in gioco lasciato dal suo ospite |
| ospite → host | `stand` | lascia il posto (solo fuori dalla partita) |
| ospite → host | `act` | un'azione `roll`, `choose` o `ack` firmata col proprio posto |
| ospite → host | `bye` | esce |
| host → ospite | `room` | chi è l'ospite, i posti (nome, tipo, ospite, disconnesso, vittorie, in gioco, prendibile ora), gli ospiti senza posto, se c'è una partita |
| host → ospite | `welcome` | posto (o nessuno: guarda), record di partita, hash da raggiungere |
| host → ospite | `actions` | azioni `{atSeq, action}` dall'ultimo invio e hash dopo di esse |
| host → ospite | `refused` | motivo: `version`, `game_version`, `seat_taken`, `bad_message`, `not_your_turn` |
| host → ospite | `bye` | `room_closed` |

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
- **Schermate (22):** la stanza è la lobby di chi ospita; l'ospite ha la sua
  schermata: codice di risposta, poi la stanza con i posti.

## Formulas

Nessuna formula di gioco. Le sole quantità sono di rete:

- **Lunghezza del codice** ≈ `ceil(4/3 · deflate(SDP))`; con un candidato host
  l'SDP è ~590 byte (spike del 2026-12-13), il codice resta sotto i 700
  caratteri. Ogni candidato in più (STUN) aggiunge ~80 caratteri.
- **Tempo per scrivere un codice** ≤ `gather_seconds` (5 s): poi il codice porta
  gli indirizzi raccolti fino a lì.
- **Banda:** un messaggio `actions` per passo con azioni nuove; una partita ha
  qualche centinaio di azioni, ognuna < 100 byte. Il benvenuto contiene il record
  intero (pochi KB).

## Edge Cases

- **Codice incompleto o sbagliato** (copiato a metà): l'ospite vede "Questo link
  di invito è rotto o incompleto"; chi ospita "Questo non è un codice di
  risposta" sotto il posto.
- **Lo stesso link aperto due volte, o ricaricato:** l'offerta è già usata; la
  seconda risposta non si collega. Chi ospita fa un nuovo invito. Un secondo
  hello sullo stesso collegamento è rifiutato (`bad_message`).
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
- **Ospite con un'altra versione del gioco o del pack:** rifiutato all'hello
  (versione) o al benvenuto (`replay` fallisce: desincronizzazione).
- **Desincronizzazione:** l'ospite vede che la partita non corrisponde più e
  chiede un nuovo invito; chi ospita non è disturbato.
- **Chi ospita chiude la pagina:** la partita finisce per tutti (gli ospiti vedono
  "Il collegamento con chi ospita si è interrotto"). Nessuna migrazione del
  regista nella Vertical Slice.
- **Tocca a un ospite disconnesso:** la partita aspetta. Nessun timeout né kick
  automatico nella POC (vedi Open Questions).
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
| 3 Caricamento pack | da fare | pack dal link (pack-loading AC-11) per giocare un pack non incluso |

## Tuning Knobs

In `data/config.json`, blocco `network`:

| Chiave | Valore | Intervallo | Effetto |
|---|---|---|---|
| `ice_servers` | `["stun:stun.l.google.com:19302"]` | lista di URL | server STUN (o TURN) per trovare l'indirizzo pubblico; vuota = solo rete locale |
| `gather_seconds` | 5 | 1–30 | attesa massima degli indirizzi prima di scrivere un codice |

Per i test, `?ice=none` usa una lista vuota.

## Acceptance Criteria

| # | Criterio | Verifica |
|---|---|---|
| AC-01 | Host e due ospiti con un'IA giocano una partita intera e finiscono sullo stesso hash | `tests/unit/game/net/session.test.ts` ✅ |
| AC-02 | Un'azione firmata per un altro posto, un comando o un messaggio malformato da un ospite sono rifiutati e la partita non cambia | `session.test.ts` ✅ |
| AC-03 | Un ospite con un'altra versione del protocollo o del gioco è rifiutato e la stanza non è pronta | `session.test.ts` ✅ |
| AC-04 | Un'azione a un seq diverso o un hash diverso portano l'ospite in desincronizzazione | `session.test.ts` ✅ |
| AC-05 | Un ospite uscito a metà lascia il posto in attesa; un altro ospite della stanza lo prende, riparte dall'hash di chi ospita e la partita finisce con un solo hash | `session.test.ts` ✅; e2e `online.spec.ts` ✅; `online-guest-watch-seat-2026-12-13.png` |
| AC-06 | Il codice di invito e di risposta riporta l'SDP esatto, è sicuro in un URL, regge spazi e a capo incollati; un codice tagliato o estraneo è rifiutato | `tests/unit/play/signal-code.test.ts` ✅ |
| AC-07 | Dalle schermate vere: host e ospite su due browser giocano dal link alla classifica sullo stesso hash | e2e `online.spec.ts` (Chromium↔Chromium e Chromium↔Firefox) ✅; screenshot `production/qa/evidence/online-*-2026-12-13.png` |
| AC-08 | Chi ospita avvia sempre, anche senza ospiti seduti; un ospite senza posto guarda la partita sullo stesso hash | `session.test.ts` ✅; e2e `online.spec.ts` ✅ |
| AC-09 | Un link di invito rotto lo dice e riporta al menu | e2e `online.spec.ts` ✅ |
| AC-10 | Connessione tra reti diverse (casa ↔ 4G) riuscita in ≥ 9 tentativi su 10 | **prova manuale sui dispositivi** (quality gate della milestone) — da fare |
| AC-11 | 10 partite online tra dispositivi veri senza desincronizzazione | **prova manuale** — da fare |
| AC-15 | Un ospite entra nella stanza senza posto e compare nella barra di chi ospita; prende un posto libero da sé, lo lascia, e chi ospita lo fa sedere; il posto mostra il suo nome | `session.test.ts` ✅; e2e `online.spec.ts` ✅; `online-host-lobby-seated-2026-12-13.png`, `online-guest-room-2026-12-13.png` |
| AC-16 | Dopo la classifica "Torna alla lobby" tiene aperta la stanza: chi ospita torna alla lobby con gli ospiti seduti, gli ospiti alla loro stanza | e2e `online.spec.ts` ✅; `online-lobby-wins-2026-12-13.png` |
| AC-17 | A partita in corso chi ospita apre la stanza dalla pausa e invita un amico; l'amico si siede su un posto libero, entra dal via con l'etichetta "Entrato in corsa" (righe e classifica), tutti finiscono sullo stesso hash; nella partita dopo l'etichetta non c'è | `session.test.ts` ✅; e2e `online.spec.ts` ✅; `late-join-host-rows-2026-12-13.png`, `late-join-results-2026-12-13.png` |
| AC-18 | Il motivo di un fallimento si ricava dagli indirizzi dei due lati (inoltro, solo nascosti, solo locali, pubblici) e l'ospite lo vede al posto di "connessione persa" | `tests/unit/play/net-log.test.ts` ✅, `tests/unit/online.test.ts` ✅; il fallimento vero: **prova manuale** tra due reti |
| AC-19 | In modalità debug l'invito di chi ospita e la schermata dell'ospite mostrano il diario (indirizzi dei due lati, stati, "channel: open") con "Copia il log"; senza debug il diario non c'è | e2e `debug-mode.spec.ts` ✅; `debug-guest-netlog-2026-12-13.png` |
| AC-14 | "Gioca online" offre "Crea una stanza" (→ primo passo con il titolo della stanza, poi la lobby "Stanza online") ed "Entra in una stanza"; un testo che non è un invito è segnalato e la schermata resta | e2e `lobby-flow.spec.ts` ✅; `online-entry-2026-12-13.png` |

## Open Questions

1. **TURN.** Con solo STUN alcune reti (NAT simmetrico, 4G di alcuni operatori,
   reti aziendali) non si collegano. Serve un TURN (a pagamento o
   self-hosted)? Si decide dopo le prove AC-10.
2. **Timeout e kick.** Il systems-index prevede il kick dopo 2 minuti di
   irraggiungibilità e il GDD 1 un `timeout` di chi tiene l'orologio: nella POC la
   partita aspetta per sempre. Quanto aspettare, e poi IA o kick?
3. **Migrazione di chi ospita.** Se chi ospita cade la partita finisce. Va bene
   per la Vertical Slice?
4. **Un link per amico.** Oggi ogni amico ha il suo link e il suo codice di
   risposta. Con 5 amici sono 10 copia-incolla: serve un server di segnalazione
   minimo, o un QR code per il telefono accanto?
5. **Desincronizzazione:** oggi chiede un nuovo invito; chi ospita potrebbe
   rimandare da solo il benvenuto.
6. **Pack non incluso:** l'ospite deve avere lo stesso pack; finché il pack non
   arriva dal link (pack-loading AC-11) online si giocano solo i pack inclusi.
