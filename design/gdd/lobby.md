# Lobby e configurazione partita

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-20 (regola 6b: colore e figura di ogni posto)
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

La lobby si apre dal menu principale con "Nuova partita locale" (GDD 22): si sceglie chi gioca (i posti), i nomi, il
livello delle IA, il tema e il turbo, poi si preme "Gioca". Tutto ciò che decide
va in un solo oggetto, `MatchSetup` (`src/play/match-setup.ts`), che la lobby
disegna e i test controllano senza pagina. Dalla `MatchSetup` nascono i
giocatori del regista. Nell'MVP la lobby è locale; in rete (VS) diventa la
stanza.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `3 Caricamento pack, 5 Localizzazione, 13 Giocatori, 25 Impostazioni`

## Overview

Pilastro 1: dal link alla partita in pochi secondi. La lobby parte già pronta
(un umano e `ai_count` IA), quindi chi vuole giocare subito preme Invio sul menu
e Invio sulla lobby. Chi
vuole cambiare tocca un posto per farlo passare da umano a IA a vuoto, scrive
un nome, sceglie un livello. Dietro la lobby si vede già il tabellone del pack
(GDD 17), così la prima schermata mostra il gioco.

## Detailed Design

### Core Rules

**1. La configurazione.** `MatchSetup = { seats, turbo, theme }`. Ogni nuova
opzione della lobby si aggiunge qui (richiesta 7), mai in variabili sparse. Le
funzioni che la cambiano sono pure: ricevono la configurazione e ne restituiscono
una nuova.

**1b. Due passi** *(richiesta dell'utente del 2026-12-13)*. Il menu principale ha
"Partita locale" e "Gioca online" (GDD 22, GDD 6 regola 3b). Una nuova partita
passa da due schermate:
- **Primo passo, Modalità** (`pick`; aspetto scelto dall'utente il 2026-12-27 tra
  quattro prove): un **elenco che si apre**. Una riga per Mode, nell'ordine del pack
  (GDD 14 regola 23b), con la **foto del suo tavolo**, il nome e l'etichetta PvP o
  Coop; ultima la riga **Playlist** (GDD 14 regola 30), se il pack ne ha. La riga
  scelta è aperta, le altre chiuse: mostra la descrizione del Mode e i suoi
  Regolamenti in ordine di lobby (regola 28), ognuno con la sua descrizione; per
  Playlist, le playlist, e di quella scelta l'ordine e le partite. Su telefono si
  apre sul posto e la riga premuta non scappa da sotto il dito; da 700 px il foglio
  sta a destra dell'elenco, con la foto grande sopra. **Un Regolamento (o una
  playlist) è sempre scelto**: aprire una riga sceglie il primo dei suoi, ripremerla
  lascia quello che c'è. Si parte dalla scelta salvata. "Avanti" (Invio senza focus
  su un pulsante) porta alla lobby. Indietro/Esc → menu (o la schermata online).
- **Le foto dei tavoli** le scatta il gioco, così un pack le ha senza preparare
  niente: il tabellone del Regolamento con la sua statua, nel tema che è sul tavolo
  (o nel primo che il Regolamento permette), di giorno o di notte come l'interfaccia.
  Una alla volta, prima quella scelta, quando le mani del giocatore sono ferme da
  mezzo secondo; finché manca c'è un fondo piano. Restano in memoria fino al cambio
  di pack; tavoli uguali hanno la stessa foto. Valori in `config.json` `table_photo`.
  Una playlist mostra insieme fino a quattro dei suoi tavoli.
- **Secondo passo, Lobby**: in alto la scelta (la foto del tavolo, "Sprint · Night
  run" o il nome della playlist, l'etichetta e il pack) con **Cambia**, che torna al primo passo; Indietro/Esc fa lo
  stesso in locale, mentre nella lobby di una stanza online esce dalla stanza
  (gli ospiti sono avvisati) e torna a "Gioca online". A sinistra i posti; a destra **solo ciò che si può ancora cambiare**: la
  velocità, il tema se il Regolamento ne permette più d'uno (non con una
  playlist), l'ora del giorno se né Mode né Regolamento la fissano (GDD 19). Una
  lobby locale non ha posti online: un posto online salvato diventa vuoto.

**1b-bis. La lobby di una sfida a distanza** (GDD 33, 2026-12-26). Titolo "Nuova
sfida" ed etichetta "PvP asincrono" accanto alla scelta. Un posto solo, pedina e
nome, senza tipo, livello o "Aggiungi"; niente velocità. Il nome è obbligatorio.
Sotto c'è "Hai un codice?", per aprire la sfida di un amico; in fondo la riga sulla
privacy.

**1c. Come si gioca** (richieste del 2026-12-25). I paragrafi del Mode scelto, o del
Regolamento se ne ha di suoi (GDD 2 regola 20b), ciascuno sotto il suo titolo, si vedono sempre dove c'è
spazio:
- **da 1000 px di larghezza** (desktop, tablet orizzontale): terza colonna a destra
  delle opzioni, alla loro altezza;
- **da 701 a 999 px** (tablet verticale): a tutta larghezza sotto le due colonne,
  su due colonne;
- **fino a 700 px** (telefono): solo il pulsante **Come si gioca**, dopo
  **Cambia** (in quest'ordine dal 2026-12-25); apre i paragrafi sopra la lobby. "Chiudi", `Esc` o un clic fuori lo
  chiudono e si resta in lobby. Il pannello scorre.

Nella colonna i paragrafi stanno in un riquadro proprio, col bordo, che scorre
dentro di sé. Un'ombra sul bordo alto o basso dice che c'è altro da leggere da
quella parte e sparisce quando si arriva in fondo. L'ombra prende il colore del
testo, così si vede sia di giorno sia di notte. Per una playlist si mostrano i
paragrafi del Mode della sua prima partita. Senza paragrafi non c'è né la
colonna né il pulsante. Nella stanza di un ospite online gli stessi paragrafi
stanno chiusi sotto la spiegazione della partita, e si aprono con un tocco.

**2. Posti.** Tanti quanti i nomi in `config.json` `seats` (oggi 6). Ogni posto
ha `kind` (`human`, `ai`, `empty`), `name` e `aiLevel`.

**3. Configurazione iniziale.** Posto 0 umano, i posti 1…`ai_count` IA
(`config.json`, oggi 3, intervallo 1–5; il parametro `?ai=` dell'indirizzo lo
sostituisce), gli altri vuoti; livello `normal`; tema **Casuale** (regola 7);
velocità Normale. Con le impostazioni (GDD 25) la lobby salvata e la velocità salvata
prendono il posto di questi default. Una lobby salvata prima del 2026-12-25 (senza
`v: 2`) si aggiorna una volta sola: i nomi non scritti a mano, il tema e i 24
minuti del ciclo, che erano i default di allora, prendono quelli nuovi.

**4. Righe dei posti** *(decisione dell'utente del 2026-12-20; prima il pulsante
girava umano → IA → vuoto)*. La lista mostra solo i posti occupati. Sotto
"Giocatori" una riga piccola dice "Dall'icona di un giocatore si cambiano
personaggio e colore" (dove il pannello c'è, regola 6b). Ogni riga ha, da destra,
sempre negli stessi punti:
- una **✕** che svuota il posto (il posto 0, quello del dispositivo, non ce l'ha:
  resta lo spazio);
- la **pillola** del tipo, che passa da *Locale* (un giocatore su questo
  dispositivo) a *IA* e ritorno;
- per un posto IA, alla sinistra della pillola, il **livello**; per gli altri lo
  spazio resta vuoto, così pillole e ✕ stanno in colonna.

**Dove la lista è stretta** (fino a 460 px di lista, cioè un telefono; prova
dell'utente del 2026-12-25) la riga va su **due righe, senza scorrere di lato**:
sopra, alta 38 px, il nome e la ✕; sotto, più bassa (32 px), la pillola, il livello
e le vittorie. La pedina sta a sinistra a tutta altezza. È una griglia: ogni
elemento ha la sua cella e sta nello stesso punto in ogni riga, anche quando un
altro manca (`lobby-two-rows-phone-2026-12-25.png`).

Sotto la lista **"＋ Aggiungi giocatore"** occupa il primo posto vuoto con
un'**IA** (richiesta dell'utente del 2026-12-20: un secondo giocatore locale è il
caso raro, e la pillola lo rende locale), col suo nome di default, il livello e
l'aspetto; non c'è quando i
posti sono tutti occupati o il Ruleset non ne vuole altri (`total`, GDD 14 regola
28).

**5. Nome.** Trim, al massimo 16 caratteri; vuoto torna al nome di default del
posto (GDD 13, regola 4). Il **default è il nome del personaggio** del posto, nella
lingua di chi gioca (richiesta dell'utente del 2026-12-25): "Maga", "Contadina", o il
nome della figura del pack. Cambia con il personaggio.
- Il **posto 0**, di chi gioca su questo dispositivo, tiene il suo nome ("Tu").
- Gli altri posti, IA o giocatori locali, prendono quello del personaggio finché
  qualcuno non lo scrive a mano.
- Online, un posto preso da un ospite prende il nome dell'ospite; liberato e
  ridato a un'IA, torna a quello del personaggio.

**6. Livello IA.** Un menu "Facile / Normale / Difficile" alla sinistra della
pillola di ogni posto IA (GDD 12).

**6b. Colore e figura** *(decisioni dell'utente del 2026-12-20)*. Ogni posto ha un
`look`: un colore (uno dei 12 del tema, GDD 13 regola 6) e una figura (una figura
del pack, per id, oppure uno dei 6 archetipi, GDD 13 regola 7).
- **Default:** il posto `i` ha il colore `i`, la figura `i` del pack se c'è,
  altrimenti l'archetipo `i mod 6`.
- **Come si sceglie:** nella riga del posto c'è la sua pedina; cliccarla (o
  Invio/Spazio col focus) apre un pannello con un'**anteprima 3D** della pedina che
  gira, la griglia dei **colori** e quella delle **figure** (le figure del pack,
  poi gli archetipi, ognuna col suo nome). La scelta si vede subito
  nell'anteprima e nella riga. "Fatto", Esc o un clic fuori chiudono il pannello.
- **Niente doppioni:** un colore o una figura che un altro posto occupato sta
  usando è **ingrigito** e non si può scegliere. Un posto vuoto non tiene niente:
  quando torna occupato, se il suo colore o la sua figura sono stati presi,
  prende il primo colore e la prima figura liberi, nell'ordine della griglia.
- Il `look` fa parte di `MatchSetup` (regola 1), si salva con la lobby (GDD 25)
  e torna con "Torna alla lobby". Cambiando pack, una figura che il pack nuovo
  non ha torna al default del posto.
- **In rete** ognuno sceglie il proprio: chi ospita per sé e per le IA, ogni ospite
  per il suo posto (GDD 6). La stanza porta il `look` di ogni posto (protocollo 5,
  2026-12-20), così tutti gli schermi mostrano le stesse pedine; l'ospite seduto
  apre il pannello dalla sua pedina, solo nella stanza, e chi ospita lo applica
  come qui sopra. Il `look` non entra nel regista né nel record della partita: è solo
  presentazione.

**7. Tema.** Se il pack ha più temi, un menu; se ne ha uno, il suo nome. Cambiare
tema cambia subito i colori dei posti nella lobby (GDD 32). La prima voce è sempre
**Casuale**, scelta finché chi gioca non ne prende un'altra (richiesta dell'utente
del 2026-12-25):
- pesca uno dei temi che il Regolamento permette, mai quello appena giocato se ce
  n'è un altro;
- il tavolo dietro la lobby veste già il tema della partita che parte;
- pesca di nuovo dopo ogni partita: con "Nuova partita", tornando alla lobby o al
  menu principale;
- il regista, il codice setup e gli ospiti online ricevono il tema pescato, mai
  "Casuale": la partita si rigioca uguale;
- la scelta si salva con la lobby: "Casuale" resta "Casuale", un tema scelto resta
  scelto. Un tema che il nuovo Regolamento non permette torna a "Casuale".

**8. Velocità.** "Velocità (solo sul tuo schermo)": lo stesso pulsante a tre stati
della partita (GDD 21 regola 8: spento, ⚡, ⚡⚡). Nella lobby lo stato spento
si legge "Normale", a piena opacità: è una velocità da scegliere, non un tasto
spento (decisione 2026-12-07); gli altri due restano "Turbo ⚡" e "Turbo ⚡⚡".
Sotto, una riga dice che cosa fa la velocità scelta (2026-12-25).
È di chi guarda, non della partita (GDD 30). In partita si cambia anche con `T`.

**9. Avvio.** "Gioca" (o Invio) è attivo solo se ci sono almeno `min_players`
posti occupati (oggi 2) e almeno un umano (GDD 13, regola 2). Altrimenti il
pulsante è disattivato e sotto compare "Servono almeno 2 giocatori, di cui
almeno un umano".

**10. Dalla lobby alla partita.** All'avvio `playersOf(setup)` dà i giocatori
del regista: id `p` + posto, in ordine di posto, i vuoti esclusi. **L'ordine
dei posti è l'ordine di gioco**: il primo posto parte per primo, sempre (decisione
dell'utente 2026-12-06; niente posti mescolati). Il pack è quello scelto nel
menu principale (GDD 22, regola 5; GDD 3): la lobby lo mostra senza poterlo
cambiare. I temi del pack si scelgono qui (regola 7), e cambiare tema cambia
subito anche il tavolo dietro la lobby e l'interfaccia (GDD 32).

**10b. Il seed.** Ogni partita ha un seed **nuovo e casuale** (32 bit dal
generatore crittografico del browser), così due partite non hanno mai gli stessi
dadi e gli stessi imprevisti. Solo i test lo fissano: `?seed=n` lo impone; un
controllo manuale (`?manual=1`) senza `?seed=` usa quello di `config.json`
(`matchSeed` in `src/play/match-setup.ts`; decisione dell'utente 2026-12-06,
cross-review D-2). Il seed è nello stato letto dai test e nel record della
partita (ADR-0001), quindi una partita si può rigiocare.

**11. Ritorno.** "Torna alla lobby" dai risultati riporta alla lobby con la
stessa configurazione, "Nuova partita" ne gioca subito un'altra con quella
configurazione (GDD 22, regola 8); "Torna al menu principale" dalla pausa e "Indietro" (o `Esc`)
dalla lobby portano al menu principale, e la lobby riaperta ha la stessa
configurazione (GDD 22).

**12. In rete (Vertical Slice).** La lobby di chi ospita è la stanza (GDD 6
regole 4 e 4b): in alto la barra con gli ospiti presenti senza posto e gli
inviti; un posto è *Online* solo quando un ospite ci si siede (lo sceglie lui, o
chi ospita lo fa sedere con "Fai sedere un ospite…" su un posto vuoto); il
pulsante di un posto online lo libera. Il ciclo di un posto non passa mai da
"Online". Solo chi ospita cambia posti, tema e regole (GDD 6, 28); il turbo resta
personale. Chi ospita può sempre avviare: contano i soli limiti di giocatori.
Dopo la classifica "Torna alla lobby" tiene aperta la stanza con gli ospiti sui
loro posti; il primo passo ("Cambia") e la lobby restano della stessa stanza.

**13. Vittorie** *(richiesta dell'utente del 2026-12-13)*. Chi resta nella lobby
tiene il conto delle partite vinte (il primo della classifica; nelle modalità cooperative, tutta la squadra che vince): un 🏆 con il
numero accanto al posto, nella barra della stanza e nella classifica. Serve solo
a vantarsi: non dà nessun vantaggio. Il conto è del giocatore, non del posto: un
ospite lo porta con sé se cambia posto; un posto di questo dispositivo lo tiene
finché resta. Si azzera tornando al menu principale o aprendo una nuova stanza.

### States and Transitions

| Stato | Entra | Esce |
|---|---|---|
| Lobby (non avviabile) | troppo pochi giocatori o nessun umano | un cambio la rende avviabile |
| Lobby (avviabile) | configurazione valida | "Gioca" → conto alla rovescia con le regole (GDD 22 regola 5g) → partita |
| Partita | "Gioca" | fine o "Torna al menu principale" → lobby |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | i giocatori, il seed | — |
| 3 Caricamento pack | — | il pack e i suoi temi |
| 13 Giocatori | la configurazione dei posti | le regole dei posti |
| 25 Impostazioni | la lobby a ogni modifica | la lobby salvata, il turbo |
| 32 Temi | il tema scelto | i colori dei posti |
| 22 Schermate | — | il ritorno alla lobby |
| 5 Localizzazione | — | i testi |

## Formulas

**Avviabile:** `occupati ≥ min_players ∧ umani ≥ 1`, con `min_players` in
`config.json` (2, intervallo 2–6).

**IA iniziali:** `ai = clamp(ai_count, 0, N − 1)`, con `N` posti. `?ai=9` con 6
posti → 5 IA.

## Edge Cases

- **Se il giocatore mette tutti i posti tranne il primo a vuoto**: non si può
  avviare; il messaggio lo dice.
- **Se il posto 0 è IA e tutti gli altri IA o vuoti**: nessun umano, non si
  avvia. Per guardare una partita di sole IA serve la modalità spettatore
  (Alpha).
- **Se due umani giocano sullo stesso dispositivo** ("hot seat"): ammesso; "(tu)"
  sparisce (GDD 13, regola 5).
- **Se si scrive un nome e si preme subito Invio**: il nome si conferma (evento
  `change` del campo) prima dell'avvio; Invio dentro il campo non avvia la
  partita da solo (una lettera nel campo non è un tasto di gioco).
- **Se il pack ha un solo tema**: niente menu, solo il nome.
- **Se la lobby salvata ha più posti di quelli di `config.json`**: si tengono i
  primi `N` (GDD 25).
- **Se il pack non è valido**: la lobby non compare; compare l'errore del pack
  (GDD 3).

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** nel primo passo ogni Modalità porta l'etichetta PvP o Coop; in coop il minimo è 1 posto.

**A monte:** 3 Caricamento pack, 5 Localizzazione, 13 Giocatori, 14 Mode e
Ruleset (Modalità, Regolamento, limiti dei giocatori, "· N eventi" accanto al
tema: [modes-rulesets.md](modes-rulesets.md) regola 28), 25 Impostazioni, 32 Temi.

**A valle:** 1 Regista (i giocatori), 22 Schermate, 6 Rete (VS) e 28 Ruoli
([room-roles.md](room-roles.md), Alpha).

**Rete (6), 2026-12-13:** un posto può essere **Online** (un amico su un
altro dispositivo), quando un ospite lo prende. Dal 2026-12-20 la sua pillola dice
*Online* e non cambia; la sua ✕ lo libera e l'ospite torna nella barra. Chi ospita
fa sedere un ospite della barra con "Fai sedere un ospite…" accanto ad "Aggiungi
giocatore": va sul primo posto vuoto ([network.md](network.md) regola 4b).

## Visual/Audio Requirements

- Pannello centrale sopra il tabellone, titolo "Nuova partita locale", **due
  colonne** su schermo grande: a sinistra "Giocatori" (la lista dei posti), a
  destra "Opzioni partita" (turbo, tema). Su telefono (≤ 700 px) le colonne
  stanno una sotto l'altra. "Gioca" sta in una **riga sua in fondo**, sotto le
  colonne (richiesta dell'utente 2026-12-06), a destra; "Indietro" è in alto a
  sinistra, accanto al titolo (richiesta dell'utente 2026-12-27). Le due barre
  restano ferme mentre il resto scorre, qui e nel primo passo. La stanza online
  dell'ospite, e quella di chi ospita sopra la partita ("Torna alla partita"),
  hanno la stessa barra in alto e nessuna in basso (2026-12-28). Su uno schermo
  stretto (≤ 640 px) "Indietro" è una freccia tonda. A sinistra di "Gioca" c'è la
  riga dei tasti, che col dito non si mostra; quando mancano giocatori c'è sempre
  il motivo.
- Primo passo e lobby sono in **Nunito**, come il menu principale; un tema con un
  carattere suo tiene il suo (2026-12-27).
- La pedina di un posto sta su una **tessera del suo colore**; una **matita**
  nell'angolo dice che si può cambiare, e la riga sotto "Giocatori" lo spiega senza
  parlare di clic (2026-12-27).
- Ogni posto: pedina nel colore del posto, campo nome, pulsante del tipo, menu
  del livello. Un posto vuoto è attenuato.

## Game Feel

Partire deve costare un tasto. Ogni cambio si vede subito (colore, pedina,
messaggio) e nessuna combinazione lascia il giocatore senza sapere perché non
parte.

## UI Requirements

Tutti i controlli raggiungibili con Tab; "Gioca" è il pulsante principale; testo
di aiuto con i comandi di gioco sotto "Gioca". Su telefono la lista dei posti
scorre dentro il pannello (GDD 22).

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regole 2, 5, 9, 10 | [players.md](players.md) | posti, nomi, id, avvio |
| Regola 3 | [settings.md](settings.md), `lobby`, `turbo` | lobby salvata |
| Regola 6 | [ai.md](ai.md) | livelli |
| Regola 8 | [presentation-pacing.md](presentation-pacing.md), regola 5 | turbo |
| Regole 1–10 | `src/play/match-setup.ts` | `MatchSetup` e funzioni |

## Acceptance Criteria

- **AC-01** — **GIVEN** `ai_count 3` e 6 posti, **WHEN** si apre la lobby,
  **THEN** posto 0 umano, posti 1–3 IA normali, posti 4–5 vuoti, "Gioca" attivo.
- **AC-02** — **GIVEN** il posto 0, **WHEN** si preme il suo pulsante due volte,
  **THEN** passa a IA e poi di nuovo a umano, mai a vuoto.
- **AC-03** — **GIVEN** tutti i posti tranne lo 0 vuoti, **WHEN** si guarda la
  lobby, **THEN** "Gioca" è disattivato e compare il messaggio con 2.
- **AC-04** — **GIVEN** il posto 2 vuoto, **WHEN** si avvia, **THEN** il regista
  riceve `p0`, `p1`, `p3`, … e nessun `p2`.
- **AC-05** — **GIVEN** un pack con due temi, **WHEN** si sceglie il secondo,
  **THEN** le pedine della lobby cambiano colore subito.
- **AC-06** — **GIVEN** il turbo acceso in lobby, **WHEN** parte la partita,
  **THEN** il controller è in turbo.
- **AC-07** — **GIVEN** una partita finita, **WHEN** si preme "Torna alla
  lobby", **THEN** la lobby ha la stessa configurazione di prima.
- **AC-08** — **GIVEN** due partite avviate senza `?seed=`, **WHEN** si confrontano,
  **THEN** i seed sono diversi; **GIVEN** `?manual=1` senza `?seed=`, **THEN** il seed
  è quello di `config.json`; **GIVEN** `?seed=9`, **THEN** è 9.
- **AC-09** — **GIVEN** il posto 0 occupato, **WHEN** parte la partita, **THEN** il
  primo turno è del posto 0.
- **AC-10** — **GIVEN** uno schermo 1280×720, **WHEN** si apre la lobby, **THEN**
  "Opzioni partita" sta a destra di "Giocatori", alla stessa altezza, e "Gioca" sta
  sotto entrambe; **GIVEN** 390×844, **THEN** le opzioni stanno sotto i giocatori
  (e2e, `production/qa/evidence/lobby-desktop-2026-12-06.png`,
  `lobby-phone-2026-12-06.png`).

- **AC-20** — **GIVEN** il menu principale, **WHEN** si preme "Partita locale",
  **THEN** si apre il primo passo con una riga per Mode, la sua etichetta, e
  Playlist in fondo; la scelta salvata è aperta, col suo Regolamento segnato (e2e
  `lobby-flow.spec.ts`, `picker-*-2026-12-27.png`).
- **AC-21** — **GIVEN** il primo passo, **WHEN** si preme un altro Mode, **THEN** si
  apre al posto di quello di prima col suo primo Regolamento già scelto, e su un
  telefono la riga premuta non scende; **WHEN** si sceglie
  un Regolamento e "Avanti", **THEN** la lobby mostra "Mode · Regolamento" con
  "Cambia", senza scelte di Mode, Regolamento o di un'ora fissata.
- **AC-22** — **GIVEN** la riga Playlist, **WHEN** la si apre, **THEN** la prima è
  scelta, e quella scelta mostra le sue partite, con l'ordine e "temi a caso"; la
  lobby la nomina e non offre il tema.
- **AC-23** — **GIVEN** una lobby locale, **WHEN** si cicla un posto, **THEN** non
  diventa mai "Online"; Invio dal menu apre il primo passo, Invio la lobby, Invio la
  partita.
- **AC-24** — **GIVEN** una stanza online, **WHEN** un ospite entra, **THEN** compare
  nella barra in alto; **WHEN** si siede (da sé o fatto sedere da chi ospita),
  **THEN** esce dalla barra e il posto mostra il suo nome come *Online*; il pulsante
  del posto lo libera (e2e `online.spec.ts`, `online-host-lobby-seated-2026-12-13.png`).
- **AC-25** — **GIVEN** una partita finita, **THEN** il vincitore ha una vittoria in
  più nella classifica e, tornati alla lobby, accanto al suo posto; tornare al menu
  principale o uscire dalla stanza le azzera (e2e `online.spec.ts`, `online-lobby-wins-2026-12-13.png`).
- **AC-26** — **GIVEN** un giocatore entrato a partita in corso (GDD 6 regola
  8b), **THEN** la sua riga e la classifica dicono "Entrato in corsa"; **WHEN** si
  gioca la partita dopo, **THEN** l'etichetta non c'è (e2e `online.spec.ts`).
- **AC-27** *(2026-12-20)* — **GIVEN** la lobby con un pack di 1 figura e 2 posti
  occupati, **THEN** il posto 0 ha il colore 0 e la figura del pack, il posto 1 il
  colore 1 e l'archetipo 1; **WHEN** si apre il pannello del posto 1, **THEN** il
  colore 0 e la figura del pack sono ingrigiti e non si scelgono; **WHEN** il posto 1
  sceglie il colore 5 e l'archetipo 3 e parte la partita, **THEN** la sua pedina è
  l'archetipo 3 su una pedana del colore 5 (test unitario di `MatchSetup`, e2e con
  screenshot `lobby-look-panel`).
- **AC-28** *(2026-12-20)* — **GIVEN** il posto 2 vuoto col colore 2, **WHEN** il
  posto 1 sceglie il colore 2 e poi il posto 2 torna occupato, **THEN** il posto 2
  prende il primo colore libero (test unitario).
- **AC-30** *(2026-12-25)* — **GIVEN** una prima visita, **THEN** il tema scelto è
  "Casuale", primo della lista; **WHEN** si giocano tre partite di fila, **THEN**
  ognuna veste il tema visto dietro la lobby e mai quello di prima, e la scelta resta
  "Casuale"; **WHEN** si sceglie un tema e si ricarica la pagina, **THEN** resta
  quello (e2e `boot.spec.ts`).
- **AC-31** *(2026-12-25)* — **GIVEN** un telefono da 360 px, **WHEN** si apre la
  lobby con 4 posti, **THEN** niente esce dal bordo e nome, pillola, livello,
  vittorie e ✕ stanno negli stessi punti in ogni riga
  (`lobby-two-rows-phone-2026-12-25.png`).
- **AC-32** *(2026-12-25)* — **GIVEN** un posto IA mai rinominato, **WHEN** cambia
  personaggio, **THEN** prende il nome del nuovo; **GIVEN** un nome scritto a mano,
  **THEN** resta (`tests/unit/play/match-setup.test.ts`).
- **AC-33** *(2026-12-27)* — **GIVEN** il primo passo o la lobby, su un telefono
  da 307 px, un Retroid (854×480) o un computer, **WHEN** si scorre dall'inizio
  alla fine, **THEN** "Indietro" resta in alto a sinistra e "Avanti" o "Gioca" in
  basso a destra, interi; le frecce (e la croce del gamepad) passano dai controlli
  che scorrono prima di arrivare a quei due (`lobby-flow.spec.ts`). Anche nella
  stanza online dell'ospite e in quella sopra la partita "Indietro" resta in alto
  a sinistra (2026-12-28, `online.spec.ts`).
- **AC-34** *(2026-12-27)* — **GIVEN** il primo passo, **THEN** ogni Mode riceve la
  foto del suo tavolo, tutte diverse, e la riga Playlist quattro insieme; la lobby
  mostra quella scelta, e un altro tema porta un'altra foto (`lobby-flow.spec.ts`).
- **AC-29** *(2026-12-20)* — **GIVEN** la lobby locale con 2 posti occupati,
  **THEN** ci sono 2 righe e "Aggiungi giocatore"; **WHEN** lo si preme, **THEN**
  c'è una terza riga *IA* sul primo posto vuoto, col livello a sinistra della
  pillola, e pillole e ✕ di tutte le
  righe hanno la stessa x; il posto 0 non ha ✕; **WHEN** si preme la ✕ della terza
  riga, **THEN** le righe tornano 2. Con un Ruleset da al massimo 2 giocatori
  "Aggiungi giocatore" non c'è (test unitari di `MatchSetup`, e2e con screenshot
  `lobby-seat-rows` desktop e telefono).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Regole della partita modificabili in lobby (`max_rounds`, `win`) | utente, game-designer | Vertical Slice (oca master, GDD 14) |
| Mostrare il seed a schermo per rigiocare una partita | utente | dopo l'MVP |
