# HUD di partita

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-15
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

L'interfaccia HTML sopra la scena 3D durante una partita: la lista dei
giocatori (con turbo), la timeline, il dado, la card dell'evento, la zona
azioni, i messaggi, "Torna al focus" e il pulsante di pausa. L'HUD **mostra e
basta**: non cambia mai la partita, chiama indietro `main.ts` con ciò che il
giocatore ha chiesto (`onRoll`, `onChoose`, …). Si aggiorna con gli eventi
mostrati (GDD 30), non con lo stato del regista.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `1 Regista, 4 Attributi, 5 Localizzazione, 13 Giocatori, 20 Timeline, 30 Ritmo, 32 Temi`

## Overview

Il tavolo è la scena; l'HUD è il bordo del tavolo, dove si guardano i punteggi.
Regola dell'art bible: l'HUD non copre mai il percorso davanti alla pedina e
lascia il primo piano agli eventi. Ogni azione possibile sta in **un posto
solo**, la zona azioni in basso a destra, con lo stesso tasto ovunque.

## Detailed Design

### Core Rules

**1. Le zone.**

| Zona | Desktop | Telefono (≤ 700 px) |
|---|---|---|
| Pausa | in alto a sinistra | in alto a sinistra |
| Giocatori + turbo | colonna a sinistra, sotto la pausa | in alto a destra, compatta |
| Timeline | in basso, orizzontale | a sinistra, verticale (GDD 20) |
| Dado | in alto al centro (14 %) | in alto al centro |
| Card | al centro | al centro |
| Zona azioni | in basso a destra | in basso a destra |
| Messaggio | in alto al centro | in basso al centro, sopra la zona azioni |
| Torna al focus | in alto a destra | in basso a sinistra, accanto alla timeline |

**2. La lista giocatori.** Una riga per giocatore, in ordine di posto: pedina,
nome, "(tu)" se c'è un solo umano (GDD 13), casella, stato ("1° arrivato", "in
trappola", "salta il turno") e gli attributi. Chi ha il loop a schermo è
evidenziato: la riga si sposta un poco e ha un bordo di 3 px nel colore **scuro**
del giocatore (playtest del 2026-12-14: col tema chiaro il bordo chiaro non si
vedeva). Si aggiorna quando lo schermo mostra l'evento (GDD 30, regola 8).

**2a. "Tu" e "Ora"** (playtest del 2026-12-14: "non si capisce di chi è il
turno"). Accanto alle righe, fuori da esse: a destra su uno schermo largo, a
sinistra sul telefono (dove la lista sta a destra).
- **"Tu"** sta accanto alla riga del giocatore di questo dispositivo, solo se
  qui gioca un solo umano (online: il proprio posto; nessuno per chi guarda);
- **"Ora"** è un gettone che **scorre** fino alla riga di chi ha il turno a
  schermo (0,35 s; fermo con il movimento ridotto). Sulla riga di "Tu" si
  appoggia sopra "Tu", un po' più in alto e di lato: si leggono tutti e due, ed
  è il tuo turno.
Le due etichette stanno sopra le righe e **sotto** tutto ciò che compare sul
tavolo: dado, messaggi e carte (playtest del 2026-12-28; per la carta già dal
2026-12-25).

Contrasto forte in ogni tema: "Tu" chiaro con bordo scuro, "Ora" scuro con testo
chiaro.

**2b. Lista stretta** (decisione 2026-12-07, dal playtest sul Nord 2). Se i
giocatori sono più di quanti ne entrano (`players_visible_phone` 3 su telefono,
`players_visible_desktop` 8 su desktop), la lista mostra in quest'ordine: **tu**,
l'umano, che non sparisce mai (decisione 2026-12-12; con più umani sullo stesso
dispositivo, quello di turno o il prossimo umano a giocare; senza umani, chi ha
il loop a schermo); il primo in classifica (gli arrivati per piazzamento, poi la
casella più avanti, a parità l'ordine di turno; se sei tu, il secondo); un
segnaposto "⋮ +K" che dice quanti giocatori non si vedono; poi, a partire da chi
ha il loop a schermo (prima del primo loop, il primo di turno), i giocatori in
ordine di turno non ancora mostrati, quanti ne stanno nei `limite − 2` posti
liberi (chi gioca ancora prima degli arrivati). Le prime due righe si vedono
sempre. Se tutti entrano, la
lista resta in ordine di posto, senza segnaposto.

**3. Attributi nella lista.** Gli attributi visibili per i giocatori, in ordine
di pack, al massimo `hud.attributes_shown` (3); un "+N" apre gli altri. Per il
proprio giocatore su schermo largo anche l'etichetta ("Monete 120"); per gli
altri e su telefono solo icona e valore (GDD 4).

**4. Il dado.** Compare al tiro, rotola per `roll_seconds` e si ferma sulla
faccia del regista; sparisce all'inizio del loop successivo. Nell'MVP è un dado
2D (GDD 17, regola 11). Il suo **bordo ha il colore di chi tira** (playtest del
2026-12-15: si capisce subito di chi è il tiro).

**5. La zona azioni.** Contiene solo ciò che si può fare adesso:
- "Tira il dado" (Spazio o Invio) quando un umano deve tirare e lo schermo è in
  pari;
- le due scelte (`1`, `2`) o "OK" (Spazio/Invio) per una card a cui rispondere;
- "Avanti" (Spazio/Invio) per una card da leggere.
Su uno schermo largo gli stessi pulsanti stanno anche nella card: due posti,
un'azione (richiesta di coerenza del 2026-12-06). Sul telefono, e su uno schermo
basso e largo, stanno solo qui: nella card rubavano troppo schermo (richieste
dell'utente del 2026-12-14, la seconda dal playtest: "da desktop è sparito"). Le dimensioni restano quelle attuali (la richiesta di ingrandirli è
stata annullata dall'utente il 2026-12-06).

**6. La card.** GDD 9: titolo, testo, scelte; bordo nel colore del soggetto o
grigio del regista; per una card da leggere, chi la vive e una barra che si
riempie (`hold`); le scelte di un'IA sono elencate non premibili e quella scelta
si evidenzia. Online una card da confermare (senza opzioni) è una card da
leggere **senza "Avanti" né "OK"**, uguale per tutti: la barra si riempie in
`card_seconds_online` e la card si chiude da sola (GDD 6 regola 8e).

**7. Il messaggio.** Una riga per gli eventi che la meritano ("Bruna tira 4",
"Oca: Bruna avanza di 4, fino alla casella 13"), da `describe.ts` con i testi
della tabella (GDD 5). Dove la riga è corta (telefono, o righe brevi) una casella
speciale ha **sotto il nome la sua descrizione**, cioè cosa fa: "Alex · Gabbiano" /
"Il gabbiano ti porta avanti di nuovo dello stesso numero." (prova dell'utente del
2026-12-28). Dura `toast_seconds`; quello del tiro `roll_seconds +
roll_toast_extra_seconds`.

**7b. Il registro eventi** (playtest del 2026-12-14). Su desktop e tablet le
righe della regola 7 non sono più messaggi in alto: vanno in un **registro**
in alto a destra, la più recente in cima; le vecchie scendono e, finito lo
spazio, si scorrono (ne restano `log_max_lines`). Come una chat di un MMO:
- i nomi dei giocatori sono **in grassetto, nel loro colore** (quello chiaro sul
  pannello scuro, quello scuro sui pannelli chiari);
- il cambio di un attributo ("Bruna: **−30** soldi", verde se sale, rosso se
  scende) sta **sotto la riga che lo ha causato**, rientrato, non in cima;
- anche il cambio di fascia dell'orologio (GDD 19 regola 9) va nel registro;
- una **carta pescata** ha la sua riga, solo nel registro (i messaggi in alto
  non la ripetono: la carta è già a schermo): "Bruna — Bancarotta: Carbone",
  con il nome del gruppo (quello del tema, se ne ha uno), così una bancarotta o
  un evento del regista si leggono; "Babbo Natale: Giro in slitta" per una
  carta per tutti (playtest del 2026-12-15);
- "Bruna tira 4" entra **quando il dado si ferma**, non mentre rotola; con il
  movimento ridotto subito.

Un pulsantino in alto a destra del registro (o il tasto `L`) cicla quattro
stati: **spento** (tornano i messaggi in alto, resta solo il pulsantino) →
**pannello scuro** (alto contrasto, il default) → **pannello chiaro** (vetro) →
**appena visibile** (sfondo quasi trasparente, testo a metà opacità; torna pieno
con il puntatore sopra). L'**angolo in basso a sinistra** (squadrato, perché si
veda la presa) si trascina, con il mouse o con il dito, per allargarlo o
allungarlo. La **maniglia ↕ in alto a sinistra** lo sposta **solo in
verticale** (anche con le frecce ↑ ↓ quando ha il focus); il registro resta
tutto sullo schermo. Stato, misura e posizione restano nelle impostazioni
(`event_log`, `event_log_size`, `event_log_top`). Sul telefono (≤ 700 px) il
registro non c'è e restano i messaggi in alto. Su uno schermo basso e largo
(≤ 480 px di altezza, oltre 700 di larghezza: una console portatile come il
Retroid) il registro c'è, alto al più il 30% dello schermo, e si fa da parte
mentre sullo schermo ci sono due scelte o più; la card di una scelta va nello
spazio a sinistra della zona delle azioni, senza coprirla (playtest del
2026-12-25, BUG-013 e BUG-014). Una card sta sopra le righe dei giocatori e i
loro segni "TU" e "ORA" (BUG-012).
Si svuota a ogni nuova partita.

Il registro **tiene ogni riga della partita** (fino a `log_kept_lines`), anche
mentre è spento o sul telefono; il pannello ne disegna le ultime
`log_max_lines`.

**Righe corte** (playtest del 2026-12-15). Ogni riga ha anche una **forma
corta**, fatta dal gioco per ogni pack, senza nulla da scrivere nel pack: chi,
la causa, l'effetto, senza la prosa del pack. Le righe **non si uniscono**:
ciascuna diventa la sua versione corta.

| Riga intera | Riga corta |
|---|---|
| Bruna tira 4 | Bruna · 🎲 4 |
| Bruna — Renna: La renna ti porta avanti… | Bruna · Renna |
| Renna: Bruna avanza di 4, fino alla casella 49 | Bruna · Renna · → 49 (+4) |
| Bruna: −35 torroni | Bruna · −35 torroni |
| Bruna — Bancarotta: Carbone | Bruna · Carbone |
| Bruna arriva al traguardo! (#1) | Bruna · 🏁 #1 |
| Partita finita: vince Bruna! | 🏆 Bruna |

Una riga che è già corta ("Round 3", le fasce dell'orologio) resta com'è. Le
righe corte si usano:
- **sul telefono** e sugli schermi bassi, sempre, nei messaggi in alto: lì non
  c'è spazio per godersi il testo del pack;
- **su desktop** quando si preme il **pulsantino senza bordo a sinistra di
  quello del registro**: tutte le righe, anche quelle già scritte, passano alla
  forma corta, e ripremendolo tornano intere. La scelta resta nelle impostazioni
  (`event_log_short`) e vale anche per i messaggi in alto a registro spento e per
  il registro del riepilogo (regola 7c). A registro spento il pulsantino non si
  vede.

**7c. Il registro nel riepilogo** (playtest del 2026-12-15). **Solo in modalità
debug** (GDD 22 regola 5d) la schermata di fine partita ha un pulsante **"Log
eventi"** a sinistra di "Torna alla lobby"; fuori dal debug non c'è né il
pulsante né il registro. Il registro parte chiuso: il pulsante lo apre **a destra
della classifica** (sotto, sul telefono) e premuto di nuovo lo chiude. Ha gli
stessi colori e un pulsante **Copia** che lo copia come testo (la più recente in
cima, i cambi rientrati di quattro spazi sotto la loro causa) e lo dice con una
nota in alto. Serve a rileggere la partita e a mandarla a chi cerca un bug.

**8. Velocità.** Pulsante sotto la lista giocatori, con `T`. Che cosa fa ogni
velocità è nel GDD 30, regola 5. Ha tre stati (decisione 2026-12-07), un passo per
pressione:
- Normale: "Turbo" attenuato, che resta un pulsante premibile;
- Turbo: "Turbo ⚡";
- Turbo 2: "Turbo ⚡⚡", a colori pieni.

Dopo il Turbo 2 si torna a Normale. È uguale su desktop e telefono, e in lobby
(GDD 31) (`turbo-off-2026-12-07.png`, `turbo-on-2026-12-07.png`,
`hyperturbo-button-2026-12-07.png`).

**9. Torna al focus.** Visibile solo quando la telecamera è girata (GDD 18). Su
uno schermo largo sta subito **sopra la timeline, al suo lato sinistro**
(playtest del 2026-12-14: in alto a destra era fuori mano); sul telefono in basso
a sinistra, sopra le risposte quando ce ne sono (regola 5).

**10. Pausa.** Pulsante con il simbolo ⏸ e `Esc`/`P`; apre il menu di pausa (GDD
22).

**10b. Questa partita** (richiesta del 2026-12-13). Accanto al pulsante di pausa,
con l'orologio, un pulsante "i" (o il tasto `I`) apre un pannello in sola
lettura. In alto la **Modalità** e il **Ruleset**, ciascuno con il nome e la sua
descrizione del pack (playtest del 2026-12-14: "spiegare il gamemode e il
ruleset"); sotto, **da quanto si gioca** (`m:ss`, scorre mentre è aperto, ferma
in pausa come la durata dei risultati), pack, playlist (se c'è), tema, ora del
giorno, giocatori (quante IA), velocità (solo in locale: online la decide chi
ospita) e il codice della stanza online. Nessun campo da cambiare; `Esc`, `I` o
"Chiudi" lo chiudono. Su uno
schermo verticale ogni valore sta sotto la sua voce, una riga dopo l'altra; su
uno orizzontale accanto (richiesta del 2026-12-14).
Sotto la Modalità e il Ruleset, chiuso, il **Come si gioca** del Mode (GDD 14
regola 20b, richiesta del 2026-12-25): un tocco lo apre lì, senza lasciare il
pannello. Una freccia a destra del titolo dice che si apre, e si gira quando è
aperto (prova dell'utente del 2026-12-25, `match-info-chevron-phone-2026-12-25.png`).

**10c. Schermi bassi e larghi** (richiesta del 2026-12-13, dal Retroid Pocket 6
in orizzontale). Un pannello più alto dello schermo (menu, "Gioca online",
opzioni, lobby) parte dall'alto e scorre con lo schermo, così ogni pulsante si
raggiunge. Sotto i 480 px di altezza in orizzontale i pannelli sono più stretti
(margini, titolo, pulsanti) e "Gioca online" tiene le due colonne.

**10d. La lobby resta dove si lavora** (richiesta del 2026-12-13). La lobby si
ridisegna a ogni modifica (un posto, un nome, il turbo, l'orologio): resta
scorsa dov'era e, se il fuoco era visibile (tastiera, gamepad), torna sul
controllo appena toccato. Dopo un clic del mouse il fuoco non torna, così Invio
continua ad avviare la partita.

**10e. Schermo intero** (richiesta del 2026-12-13). Nel menu principale (e nel
menu di pausa) a destra del sole/luna, e in partita a destra della "i", un
pulsante a quattro angoli mette il gioco a schermo intero e lo toglie. C'è solo
in una scheda del browser che può andare a schermo intero: non in un'app
installata (PWA o app nativa, `display-mode: standalone`), che non ha le barre
del browser, né dove il browser non lo permette (Safari su iPhone).

**11. Solo visualizzazione.** L'HUD non importa il mondo 3D e non scrive nello
stato del regista; ogni pulsante chiama un callback (`HudCallbacks`). Ogni testo
viene dalla tabella delle stringhe o dal pack; nomi e testi del pack sono
sempre testo semplice (`esc`).

### States and Transitions

L'HUD è nascosto in lobby e nei risultati (`showTable(false)`), visibile in
partita. La card: **nascosta → a cui rispondere / da leggere → nascosta**.

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 30 Ritmo | eventi mostrati, `hold`, `humanTurn` | — |
| 1 Regista (tramite `main.ts`) | — | le azioni dell'umano |
| 13 Giocatori, 32 Temi | colori, pedine, "(tu)" | — |
| 4 Attributi | valori, icone, visibilità | — |
| 9 Imprevisti | la card | la scelta |
| 18 Telecamera | `offFocus` | "Torna al focus" |
| 20 Timeline | le righe | — |
| 22 Schermate | — | menu di pausa |
| 5 Localizzazione | i testi | — |

## Formulas

**Barra della card:** `riempimento = hold.elapsed / hold.total` (0–1).

**Durata del messaggio:** `toast_seconds` (2,5); per il tiro `roll_seconds +
roll_toast_extra_seconds` (0,7 + 1 = 1,7).

**Misura del registro:** larghezza `clamp(200, w, 60 % dello schermo)`,
altezza `clamp(96, h, altezza schermo − 150)` (lo spazio sotto resta alla zona
azioni) se il registro è in cima, `clamp(96, h, altezza schermo − top − 10)` se è
stato spostato; default 320 × 38 % dell'altezza. Posizione:
`top = clamp(10, top, altezza schermo − altezza registro − 10)`. Righe disegnate:
`log_max_lines` in `config.json` `hud` (80, intervallo 10–300); righe tenute per
il riepilogo: `log_kept_lines` (3000, intervallo 100–20000).

**Attributi mostrati per riga:** `min(visibili, attributes_shown)`, con
`attributes_shown` in `config.json` `hud` (3, intervallo 1–8).

**Righe della lista stretta:** con `N` giocatori e limite `L`
(`players_visible_phone` 3 o `players_visible_desktop` 8, intervallo 2–8): se
`N ≤ L`, `N` righe; altrimenti `2 + min(N − 2, max(0, L − 2))` righe e
`K = N − righe` nascosti. Esempio: 6 giocatori su telefono → 3 righe, "+3".

## Edge Cases

- **Se 6 giocatori su telefono**: 3 righe (tu, in testa, chi gioca ora o, nel
  tuo turno, il prossimo) e "⋮ +3" tra la seconda e la terza (regola 2b).
- **Se sei tu in testa**: la seconda riga è il secondo in classifica.
- **Se chi gioca ora è in testa**: la terza riga è il prossimo di turno.
- **Se il prossimo di turno è già arrivato**: passa dietro a chi gioca ancora.
- **Se un pack ha 6 attributi visibili**: 3 più "+3"; il clic apre gli altri per
  quella riga.
- **Se l'umano preme `1` senza card**: nulla.
- **Se due umani sono sullo stesso dispositivo**: la zona azioni vale per chi è
  di turno; il colore dei pulsanti è il suo.
- **Se un messaggio arriva mentre un altro è a schermo**: sostituisce il
  precedente.
- **Se la card copre la timeline sul telefono**: problema noto (GDD 20).
- **Se un nome contiene `<b>`**: si vede come testo.
- **Se il registro è acceso ma lo schermo è stretto**: messaggi in alto, come
  con il registro spento; allargando la finestra le righe nuove vanno nel
  registro.
- **Se il contatore FPS è acceso con il registro**: il contatore si sposta a
  sinistra del registro.

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** accanto all'orologio, le tacche del livello della piena fino al segno della sconfitta; la carta di un'opzione con bersaglio mostra i giocatori da scegliere.

**A monte:** 1 Regista, 4 Attributi, 5 Localizzazione, 9 Imprevisti, 13
Giocatori, 18 Telecamera, 20 Timeline, 30 Ritmo, 32 Temi.

**A valle:** 22 Schermate, 24 Accessibilità (VS).

## Visual/Audio Requirements

Art bible §4e (palette dell'interfaccia), §7 (forme dell'interfaccia:
pannelli arrotondati, ombre morbide). Testo con contrasto ≥ 4,5:1. Suoni brevi
per tiro, card e arrivo.

## Game Feel

Si deve capire **sempre** che cosa si può fare: se c'è un pulsante nella zona
azioni tocca a te, se non c'è guardi. Mai due pulsanti diversi con lo stesso
tasto.

## UI Requirements

Tutti i pulsanti sono `button` raggiungibili con Tab, con il tasto scritto
accanto (`kbd`), o il pulsante del gamepad mentre lo si usa (GDD 24 regola 7e). Ogni controllo ha un'etichetta accessibile.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 2 | [players.md](players.md), regola 5 | "(tu)" |
| Regola 3 | [attributes.md](attributes.md) | visibilità, icone |
| Regola 5, 6 | [events-cards.md](events-cards.md) | card e scelte |
| Regola 7 | [localization.md](localization.md) | testi |
| Regola 8 | [presentation-pacing.md](presentation-pacing.md) | turbo, `hold` |
| Regola 9 | [camera.md](camera.md) | `offFocus` |

## Acceptance Criteria

- **AC-01** — **GIVEN** il turno dell'umano e lo schermo in pari, **WHEN** si
  guarda la zona azioni, **THEN** c'è solo "Tira il dado" con il tasto Spazio.
- **AC-02** — **GIVEN** un evento con scelte per l'umano, **WHEN** compare, **THEN**
  le due scelte sono nella card e nella zona azioni, con `1` e `2`.
- **AC-03** — **GIVEN** il turno di un'IA, **WHEN** si guarda la zona azioni,
  **THEN** è vuota (salvo "Avanti" su una card da leggere).
- **AC-04** — **GIVEN** un pack con 5 attributi visibili, **WHEN** si guarda una
  riga, **THEN** ne mostra 3 e "+2".
- **AC-05** — **GIVEN** un tiro di 4, **WHEN** lo schermo mostra la pedina a metà
  cammino, **THEN** la riga del giocatore mostra ancora la casella di partenza.
- **AC-06** — **GIVEN** desktop e telefono, **WHEN** si gioca un turno, **THEN**
  le zone sono dove dice la regola 1 (screenshot in `production/qa/evidence/`).
- **AC-07** — **GIVEN** un nome `<b>Bruna</b>`, **WHEN** si guarda la lista,
  **THEN** si legge il testo con le parentesi angolate.
- **AC-08** — **GIVEN** un evento che toglie 25 monete, **WHEN** il dado è tirato
  e la card non è ancora comparsa, **THEN** la riga mostra ancora le monete di
  prima; cambiano quando lo schermo mostra l'effetto (bug del 2026-12-06).
- **AC-09** — **GIVEN** 6 giocatori su telefono (390 × 844), **WHEN** la partita
  è avviata, **THEN** la lista ha 3 righe, la prima è la tua, e "⋮ +3" tra la seconda e la terza; su
  desktop le 6 righe senza segnaposto (`crampedRows` in
  `tests/unit/ui/cramped-rows.test.ts`; e2e e screenshot
  `players-cramped-*-2026-12-07.png`).

- **AC-10** — **GIVEN** una partita locale su desktop e su telefono, **WHEN** si
  preme "i" accanto all'orologio (o `I`), **THEN** il pannello spiega Modalità e
  Ruleset con le loro descrizioni e mostra da quanto si gioca, pack, tema, ora
  del giorno e giocatori, senza campi; `Esc` o `I` lo chiudono e la partita non
  è in pausa. Online mostra anche la stanza e non la velocità
  (e2e `lobby-flow.spec.ts`, `online.spec.ts`; `match-info-*-2026-12-13.png`,
  `online-match-info-2026-12-14.png`).
- **AC-10c** — **GIVEN** uno schermo 640×360 in orizzontale, **WHEN** si apre il
  menu principale e poi "Gioca online", **THEN** i pannelli partono dall'alto
  (nessuna parte tagliata sopra) e scorrendo lo schermo "Crea una stanza" entra
  in vista (e2e `lobby-flow.spec.ts`; `handheld-online-entry-2026-12-13.png`).
- **AC-10d** — **GIVEN** la lobby su uno schermo 640×360 scorsa fino al quarto
  posto, **WHEN** se ne cambia il tipo, **THEN** la lobby resta scorsa allo
  stesso punto (e2e `lobby-flow.spec.ts`).
- **AC-10e** — **GIVEN** il gioco in una scheda del browser, **WHEN** si guarda il
  menu principale e una partita, **THEN** il pulsante dello schermo intero sta a
  destra del sole/luna e della "i"; premuto mette il gioco a schermo intero,
  premuto di nuovo lo toglie; in un'app installata non c'è
  (`fullscreen.test.ts`, e2e `lobby-flow.spec.ts`;
  `fullscreen-main-menu-2026-12-13.png`, `fullscreen-in-match-2026-12-13.png`).
- **AC-2a** — **GIVEN** una partita contro un'IA su desktop e su telefono,
  **WHEN** è il turno dell'umano e poi dell'IA, **THEN** "Tu" sta accanto alla
  riga dell'umano (a destra delle righe su desktop, a sinistra sul telefono),
  "Ora" sta su "Tu" nel turno dell'umano e scorre alla riga dell'IA nel suo
  (e2e `boot.spec.ts`; `marks-your-turn-*-2026-12-14.png`,
  `marks-ai-turn-*-2026-12-14.png`).
- **AC-7b** — **GIVEN** una partita contro un'IA su uno schermo 1280×720,
  **WHEN** si gioca qualche turno, **THEN** le righe vanno nel registro in alto
  a destra e non nei messaggi in alto, la più recente in cima, i nomi in
  grassetto nel colore del giocatore e il cambio di un attributo sotto la sua
  causa; il pulsantino (o `L`) cicla scuro → chiaro → appena visibile → spento,
  e da spento il messaggio successivo torna in alto; trascinando l'angolo in
  basso a sinistra il registro si allarga verso sinistra e si allunga, e la
  misura resta nelle impostazioni; su un telefono 390×664 il registro non si
  vede e restano i messaggi (`event-log.test.ts`, `settings.test.ts`, e2e
  `boot.spec.ts`; `event-log-strong-2026-12-14.png`,
  `event-log-light-2026-12-14.png`, `event-log-faint-2026-12-14.png`,
  `event-log-off-2026-12-14.png`).
- **AC-7b2** — **GIVEN** il registro acceso su 1280×720, **WHEN** l'umano tira,
  **THEN** "Tu tiri N" non c'è mentre il dado rotola ed è in cima quando si
  ferma, e il bordo del dado ha il colore dell'umano; l'angolo in basso a
  sinistra è squadrato; trascinando la maniglia ↕ il registro scende di quanto
  trascinato e non si sposta di lato, e la posizione resta nelle impostazioni
  (e2e `boot.spec.ts`; `event-log-moved-2026-12-15.png`). Una carta pescata ha
  la riga "nome — gruppo: titolo" (`event-log.test.ts`).
- **AC-7b3** — **GIVEN** il registro acceso su 1280×720 con qualche turno giocato,
  **WHEN** si preme il pulsantino senza bordo a sinistra di quello del registro,
  **THEN** le righe sono le stesse ma corte: nessun "tira N", "avanza di" o "—",
  il tiro è "nome · 🎲 N", uno spostamento finisce con "→ casella (±N)", il cambio
  di un attributo resta rientrato e colorato; la scelta resta nelle impostazioni;
  ripremuto, tornano le righe intere uguali a prima (e2e `boot.spec.ts`;
  `event-log-short-2026-12-15.png`). Su 390×664 i messaggi in alto sono corti:
  "nome · 🎲 N", mai "tira N" (e2e `boot.spec.ts`). Ogni riga di evento ha la sua
  forma corta in inglese e in italiano (`describe.test.ts`).
- **AC-7c** — **GIVEN** una partita finita su 1280×720, **WHEN** si guarda il
  riepilogo **fuori dal debug**, **THEN** c'è solo la classifica, senza pulsante
  né registro. **In debug**, "Log eventi" sta a sinistra di "Torna alla lobby",
  sulla stessa riga, e il registro è chiuso; premuto, il registro si apre a
  destra della classifica con "Partita finita" in cima; **Copia** lo copia come
  testo, una riga per riga del registro, e una nota lo dice; premuto di nuovo,
  si chiude (e2e `boot.spec.ts`; `results-log-closed-2026-12-15.png`,
  `results-match-log-2026-12-15.png`).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| ~~La lista giocatori segue lo schermo anche per gli attributi?~~ Chiusa 2026-12-06: sì, tutta la riga (AC-08) | ui-programmer | — |
| Misura dei pulsanti su schermi grandi, senza ingrandire tutto | ux-designer, utente | quando l'utente lo chiede di nuovo |
| ~~Supporto al gamepad (regola UI del progetto)~~ Chiusa 2026-12-26: GDD 24 regola 7 | ui-programmer | — |
