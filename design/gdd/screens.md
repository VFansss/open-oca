# Schermate e menu

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-19
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Le schermate del gioco e come si passa dall'una all'altra: avvio, menu
principale, lobby, crediti, partita, menu di pausa, classifica, e le due
schermate d'errore (pack non valido, grafica 3D che non parte). Ogni schermata ha i suoi tasti. La scena 3D
resta sempre dietro, tranne negli errori. Nell'MVP non c'è una schermata delle
impostazioni separata: le poche impostazioni stanno nella lobby e in partita.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `5 Localizzazione, 11 Vittoria, 31 Lobby`

## Overview

Pilastro 1: dal link al primo tiro con pochi tasti (Invio sul menu, Invio sulla
lobby). Il gioco si apre su un **menu principale** (richiesta dell'utente
2026-12-06): oggi porta alla partita locale e ai crediti, domani è la tappa di
passaggio verso i sistemi esterni (partite in rete, un backend di punteggi e
pack, il caricamento di pack al volo). Il tabellone è già sullo sfondo. Le
schermate sono pannelli HTML sopra la scena, tutti con lo stesso stile (art
bible §7).

## Detailed Design

### Core Rules

**1. Il flusso.**

```
avvio ─┬─ pack non valido ──▶ Errore del pack (fine)
       ├─ WebGL assente ────▶ Errore grafica (fine)
       └─▶ Menu principale ─┬─ Partita locale ─▶ Modalità ─▶ Lobby ──Gioca──▶ Partita
                            ├─ Gioca online ─▶ Crea una stanza ─▶ Modalità ─▶ Stanza / Entra in una stanza
              ▲   ▲            └─ Crediti & Readme ───▶ Crediti     │  ▲  │
              │   └──── Indietro / Esc ─────────────────────┘ (e Lobby)  │  │  fine
              │                                          Esc/P│  │Riprendi ▼
              └──── Torna al menu principale ───── Pausa ◀────┘  │   Classifica
                                       Nuova partita ▶ Partita · Torna alla lobby ▶ Lobby
```

**2. Avvio.** Carica la configurazione, la tabella delle stringhe e il pack
(GDD 3), lo valida, costruisce la scena 3D. Intanto c'è la **schermata di
caricamento** (richiesta dell'utente 2026-12-28; prima si vedeva una pagina
azzurra vuota):
- il nome del gioco con le stesse lettere del menu, una **barra** e una riga con
  la percentuale, su fondo crema o, con l'interfaccia scura, viola scuro. Anche
  la barra del browser ha quel colore; poi prende quello del cielo sul tavolo;
- i primi quattro quinti sono il download del gioco, contato davvero; l'ultimo è
  "Preparo il tavolo…", che non si può contare e avanza da solo. Con il
  movimento ridotto la barra va a scatti;
- sta in `index.html`, con le parole di `data/ui_strings_*.json` messe dalla
  build (`vite.config.ts`), nella lingua salvata o in quella del browser;
- se il gioco non arriva o si rompe all'avvio: "Il gioco non si è caricato.
  Controlla la connessione." e **Riprova**. Mai una barra ferma per sempre.

**3. Errore del pack.** Se la validazione trova errori: "Il pack «openoca» non è
valido", l'elenco degli errori con file e percorso, e la versione del gioco. La
partita non parte (GDD 2, AC-20). Nessun pulsante: si corregge il pack.

**4. Errore grafica.** Se il browser non crea un contesto WebGL: "La grafica 3D
non parte" con cosa provare (Chrome o Edge, accelerazione hardware, VM). Mai una
pagina vuota.

**5. Menu principale** (richiesta dell'utente 2026-12-06; vestito da **scatola di
un gioco da tavolo** dal 2026-12-27, richiesta dell'utente: "un main menu classico
con gli stessi pulsanti"). Tre parti:
- il **coperchio**: una fotografia del tavolo, con titolo e sottotitolo sopra. La
  scatta il gioco (`BoardScene.photograph`): le pedine alla partenza, da vicino,
  con i colori, il paesaggio e la luce del tema. **Chi fa un pack o un tema non deve
  fornire nulla.** Si rifà quando cambiano tema, pack, figure, giorno/notte o misura
  dello schermo; prima della foto c'è il colore principale del tema. L'inquadratura
  è in `data/config.json` `menu_photo`; i piedi delle pedine stanno dove comincia il
  titolo, quindi un nome lungo non le copre;
- i **pulsanti**, sotto il coperchio sul telefono in verticale, alla sua sinistra
  quando lo schermo è più largo che alto;
- il **fianco della scatola**, in basso: giocatori, modalità e temi del pack in uso
  (contati, non scritti; "1 modalità" e "1 tema" non si dicono) e la versione.

Su un dispositivo touch la riga "Invio: …" non c'è. Contenuto: titolo,
sottotitolo, l'interruttore sole/luna in alto a destra (GDD 32, regola 8) con
accanto la nota della musica (GDD 23 regola 7), e le
voci una sotto l'altra. **Il pack si sceglie qui**, prima della lobby (richiesta
dell'utente 2026-12-07: il pack viene "prima" di tutto il resto): sotto le
voci, staccati da loro di almeno l'altezza di un pulsante, il menu dei pack
(solo se ce n'è più di uno: il nome del pack è già nel titolo); sotto, i
problemi di un pack non valido. Con un pack diverso da quello del gioco
(`config.json` `pack`) sul coperchio compare "Open Oca presents" in piccolo, nell'angolo in alto a
sinistra come il marchio di un editore, e nel titolo, al posto di "Open Oca" (il titolo del gioco, anche nella scheda del browser), il nome del pack. Le voci:
- **Partita locale** (pulsante principale) → primo passo, Modalità (GDD 31 regola 1b);
- **Gioca online** (pulsante principale) → crea o entra in una stanza (GDD 6 regola 3b);
- **Le tue sfide** → le sfide a distanza lanciate e giocate (regola 5f); solo se ce n'è almeno una;
- **Opzioni** → opzioni (GDD 23, regola 6: volumi e muto);
- **Carica un pack** → la schermata dei modi di caricare un pack (regola 5b);
- **Crediti & Readme** → crediti.

**5b. Carica un pack** (decisione dell'utente 2026-12-12, opzione A; "Da un
file" attivo dal 2026-12-19, con le figure nei pack). Un pannello con titolo,
una riga che spiega che cos'è un pack e **due colonne** (una sotto l'altra sul
telefono):
- **Da un file**: il pulsante "Scegli uno zip" apre il selettore dei file, e
  trascinare uno zip sulla schermata fa lo stesso (mentre lo zip è sopra, la
  colonna si evidenzia). Durante l'apertura la colonna dice "Apertura…". Poi si
  torna al menu principale: con il pack nuovo scelto se è valido, oppure con i
  suoi problemi e il pack di prima se non lo è (GDD 3, regola 12).
- **Da un link** (`?pack=https://…` nell'indirizzo della pagina, con un
  esempio): dice "(in arrivo)", senza pulsanti né campi.

Esc torna al menu, come nei crediti.
Sotto: "Invio: nuova partita locale" e la versione del gioco. Tasto: Invio =
Partita locale, il primo passo (se nessun pulsante ha il fuoco: un pulsante con il fuoco
risponde da sé a Invio). Le voci future (partita in rete, punteggi, carica un
pack) si aggiungono qui.

**5d. Modalità debug nascosta** *(richiesta dell'utente del 2026-12-13)*. Toccare
la riga della versione nel menu principale **7 volte entro 3 secondi**
(`config.json` `debug.taps`, `debug.tap_window_seconds`) accende la modalità
debug, la salva nelle impostazioni (`debug`, GDD 23) e **ricarica la pagina**;
altri 7 tocchi la spengono allo stesso modo. Accesa, la riga della versione
finisce con "· **Debug**" e le schermate online mostrano il diario della
connessione con "Copia il log" (GDD 6 regola 12). Nessun pulsante e nessuna
voce di menu la annunciano: è per chi prova la rete.

**5e. Cosa non è come al solito** *(richiesta dell'utente del 2026-12-25)*. Sotto
"Opzioni" nel menu principale una riga piccola, in grigio, dice cosa sta
cambiando il gioco rispetto al solito (`src/ui/menu-notes.ts`), in quest'ordine:
- **Movimento ridotto: attivo (dal dispositivo)**: l'opzione è su "Come il
  dispositivo" e il sistema chiede meno movimento (`prefers-reduced-motion`, GDD 24
  regola 3). Con "Sì" scelto dal giocatore si legge solo "Movimento ridotto:
  attivo"; con "No" non c'è;
- **Audio disattivato** (`muted`, anche dal tasto `M`);
- **Modalità performance**.

Le voci stanno su una riga, separate da " · ". Con tutto come al solito la riga non c'è.
Toccarla apre le Opzioni. Si aggiorna da sola se il sistema cambia idea, o al tasto `M`.
Non elenca ciò che si vede già da sé: testo grande, colori per daltonici,
contrasto alto, interfaccia chiara o scura. Perché c'è: il sistema chiede meno
movimento anche senza che il giocatore lo sappia, per esempio in Desktop remoto o
su una macchina virtuale, dove Windows spegne gli "Effetti animazione". Il dado
che non rotola sembrava allora un guasto (playtest del 2026-12-25).

**5f. La sfida a distanza** (GDD 33, 2026-12-26). Tre schermate, più due aggiunte alla
partita:
- **Sfida ricevuta**, dal link `#ghost=` o dal codice scritto: chi sfida, tema, domande,
  giorni rimasti, nome, "Gioca" e la classifica. Se non si può giocare (già giocata, pack
  mancante o diverso, sfida piena o scaduta) una riga dice perché al posto di "Gioca".
- **Risultati**: giuste e tempo; poi codice con Condividi e Copia link; a destra (sotto, sul
  telefono) la classifica, dove un tocco su un nome apre le sue risposte. **Invio non li chiude.**
- **Le tue sfide**: l'elenco con posto e giorni rimasti, e il campo "Hai un codice?".
- **In partita** accanto alla pausa: "Domanda 5 di 12", le giuste, il tempo di risposta.
- **In pausa** si legge che l'orologio di una domanda aperta non si ferma; il primo tocco su
  "Torna al menu principale" dice che cosa si perde, il secondo esce.

**5h. La cornice dei menu** (richieste dell'utente del 2026-12-27 e 2026-12-28). Ogni
menu tranne il principale ha la stessa cornice, nel carattere del menu principale:
- **in alto a sinistra "Indietro"**, poi il titolo; su uno schermo stretto (≤ 640 px)
  "Indietro" è una freccia tonda;
- **in basso a destra il passo avanti**, dove c'è: Avanti, Gioca, Crea una stanza,
  Gioca di una sfida ricevuta;
- le due barre **restano in vista** mentre il resto scorre.

Vale per primo passo, lobby, stanza, Gioca online, Stanze pubbliche, Opzioni, Carica un
pack, Crediti, sfida ricevuta e Le tue sfide. Le Opzioni sono su due colonne da 701 px;
con un gamepad in uso restano una colonna sola, perché destra e sinistra cambiano i
valori. Aperte dalla pausa coprono tutto il tavolo, registro degli eventi compreso. A chi
tocca lo schermo le righe che nominano i tasti non si mostrano.

**5g. Il conto alla rovescia** (utente, 2026-12-27: "un po' di stacco prima di
cominciare", e le regole sotto gli occhi di tutti). Prima di **ogni** partita, in
locale e online: "Gioca", "Nuova partita", la partita dopo di una playlist, una
sfida lanciata o ricevuta. Per `start_countdown_seconds` (5) un riquadro copre lo
schermo:
- **a sinistra** i secondi che mancano, grandi, con una barra che si riempie;
- **a destra** "Come si gioca" della Modalità (`how_to_play`, GDD 14 regola 20b) e
  sotto il Ruleset con la sua descrizione; per una playlist anche il suo nome, e
  le regole sono della partita che sta per iniziare. Una Modalità senza
  `how_to_play` mostra la sua descrizione;
- **sul telefono in verticale** il conto è una riga sola in alto (testo, barra,
  numero) e le regole stanno sotto; se non ci stanno, scorrono;
- in fondo, **sempre visibile senza scorrere**, un riquadro in evidenza (bordo
  colorato, "i" grande, testo in grassetto): non serve impararle adesso, in
  partita tornano con `I` o ⓘ (regola 8c; utente, 2026-12-27: "è un avviso santo").

Non si salta: nessun tasto e nessun pulsante risponde finché non finisce. In una
sfida ricevuta il server sa del tentativo solo a conto finito: chi chiude la
pagina mentre legge non lo ha usato (GDD 33 regola 8). 0 lo spegne. Online lo
stesso conto è su tutti gli schermi (GDD 6 regola 5b).

**5b. Lobby.** GDD 31: due colonne su schermo grande (giocatori a sinistra,
opzioni partita a destra), una sotto l'altra su telefono, "Gioca" in una riga
sua in fondo, a destra, e "Indietro" in alto a sinistra: restano in vista mentre il
resto scorre, anche nel primo passo (GDD 31 regola 1b: un elenco che si apre, con le
foto dei tavoli). Tasti: Invio = Gioca (se avviabile), `Esc` =
menu principale.

**5c. Crediti & Readme.** Due colonne (playtest del 2026-12-14; una sotto
l'altra sul telefono). A sinistra **il gioco**: che cos'è open-oca in tre righe,
il link al codice sorgente (`config.json` `source_url`, oggi
https://github.com/VFansss/open-oca, aperto in una nuova scheda), "Fatto con
three.js e Vite", la versione del gioco. A destra **il pack in uso**: nome e
versione, autori, descrizione, licenza e "Colonna sonora" (ogni traccia del
pack con artista, licenza e link, GDD 23 regola 8). Tasti:
`Esc` o Invio = menu principale.

**5d. Opzioni** (2026-12-07). Pannello "Opzioni". Per prima la sezione "Lingua" (2026-12-26):
l'elenco con "Come il browser" e le lingue del gioco (GDD 5 regola 1b); poi "Audio": tre
cursori (Volume generale, Musica, Effetti sonori, 0–100 % con il valore
accanto) e "Audio disattivato" (`M`); la sezione "Grafica" con "Modalità
performance" e "Mostra FPS" (GDD 27 regole 10, 12), ognuna con una riga che
spiega. Si salva subito; "Indietro" o `Esc`
tornano da dove si è venuti (menu principale o pausa). GDD 23, regola 6.

**6. Partita.** GDD 21 (HUD). Tasti: Spazio/Invio (tira, OK, Avanti), `1`/`2`
(scelte), `T` (turbo), `M` (muto), `Esc`/`P` (pausa), trascinamento (vista).

**7. Menu di pausa** (richiesta 19). Pulsante ⏸ in alto a sinistra, o
`Esc`/`P`. Pannello "Pausa", col titolo in alto a sinistra e i pulsanti rotondi a
destra sulla stessa riga, così sul telefono non si toccano (2026-12-25), con una riga
di stato, la durata della partita
("Durata: m:ss", regola 8b), l'interruttore sole/luna in alto a destra, accanto
la nota della musica (un cursore veloce della sola musica, GDD 23 regola 7) e
tre pulsanti:
- **Riprendi** (con il fuoco all'apertura; anche `Esc`/`P`);
- **Opzioni**: le Opzioni (5d) sopra la pausa; Indietro/`Esc` tornano alla pausa;
- **Torna al menu principale**: chiude la partita e torna al menu principale,
  senza conferma; la lobby tiene la configurazione di prima.
Partita locale: "La partita è ferma." e tutto si ferma (GDD 30, regola 7). In
rete (VS): "La partita continua per gli altri." e il gioco va avanti dietro.

**In rete, la pausa per tutti** (GDD 28, 2026-12-26). Chi ospita ha in più "Pausa per
tutti". Quando c'è, ogni schermo mostra lo stesso pannello col titolo **"Partita in
pausa"**: chi ospita ha "Riprendi per tutti", gli altri non hanno "Riprendi". Carte,
risposte e registro non si vedono. Alla ripresa un pannello conta 3, 2, 1. Un titolo
troppo lungo per stare accanto ai pulsanti rotondi va sulla riga sotto.

**8. Classifica.** GDD 11, regola 10, con la durata della partita sopra
l'elenco e due pulsanti (richiesta dell'utente 2026-12-07):
- **Nuova partita** (pulsante principale): una nuova partita subito, con la
  stessa configurazione della lobby e un seed nuovo;
- **Torna alla lobby**: la lobby con la stessa configurazione.
Tasto: Invio = Torna alla lobby (se nessun pulsante ha il fuoco).

**8b. Durata della partita** (richiesta dell'utente 2026-12-07). Il tempo
giocato, contato a passi fissi della simulazione (non dall'orologio): parte da 0
a "Gioca", non avanza in pausa, si ferma alla classifica. Si scrive `m:ss`, o
`h:mm:ss` da un'ora in su (`src/ui/duration.ts`). Non è a schermo durante il
gioco: si legge nel menu di pausa e nella classifica.

**9. Le lingue.** Ogni testo delle schermate viene dalla tabella delle stringhe
(GDD 5); i nomi e i testi del pack sono testo semplice.

**10. Le schermate dopo l'MVP.** Impostazioni (GDD 25: volume, lingua,
interfaccia chiara/scura, modalità performance), scelta del pack, stanza di
rete (VS), le licenze degli asset nei crediti (GDD 26): tutte voci del menu
principale.

### States and Transitions

| Scena (`scene` in `main.ts`) | Entra | Esce |
|---|---|---|
| `error` | pack non valido o WebGL assente | — |
| `menu` | avvio, "Torna al menu principale", Indietro/`Esc` da primo passo, online, crediti e opzioni | Partita locale → `pick`; Gioca online → `online`; Opzioni → `options`; Crediti → `credits` |
| `pick` | Partita locale, Crea una stanza, Cambia/Indietro dalla lobby | Avanti → `lobby`; Indietro/`Esc` → `menu`, `online` (prima della stanza) o la lobby della stanza aperta |
| `online` | Gioca online, Indietro dal primo passo online | Crea una stanza → `pick`; Entra in una stanza → `join`; Indietro/`Esc` → `menu` |
| `options` | Opzioni | Indietro/`Esc` → `menu` |
| `lobby` | Avanti dal primo passo, "Torna alla lobby" dalla classifica | Gioca → `play`; Cambia → `pick`; Indietro/`Esc` → `pick` (in una stanza online: esce dalla stanza → `online`) |
| `credits` | Crediti & Readme | Indietro/`Esc`/Invio → `menu` |
| `play` | Gioca | fine → `results`; Torna al menu principale → `menu` |
| `play` + pausa per tutti | `Esc`/`P` di chi ospita; il comando di chi ospita sugli altri schermi | "Riprendi per tutti" → 3, 2, 1 → `play` (GDD 28) |
| `play` + pausa | `Esc`/`P`/⏸ | Riprendi → `play`; Opzioni → opzioni sopra la pausa, Indietro/`Esc` → pausa |
| `results` | `matchOver` mostrato | Nuova partita → `play`; Invio / Torna alla lobby → `lobby` |
| `join` | link di invito, Entra in una stanza; per un ospite "Torna alla lobby" o chi ospita che torna alla lobby | la stanza dell'ospite (GDD 6 regola 4b); un benvenuto → `play`; Indietro/`Esc` → `menu` |

`?scene=lobby` nell'indirizzo apre direttamente la lobby (solo per i controlli
automatici).

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 3 Caricamento, 2 Formato | — | il pack o gli errori |
| 31 Lobby | — | la configurazione, "Gioca" |
| 21 HUD | — | la partita |
| 30 Ritmo | la pausa | lo stato `done` |
| 11 Vittoria | — | la classifica |
| 5 Localizzazione | — | i testi |
| 25 Impostazioni (dopo l'MVP) | — | la schermata impostazioni |

## Formulas

Nessuna: le schermate non hanno regole numeriche. I tempi di passaggio sono nel
GDD 30 (`end_seconds` prima della classifica).

## Edge Cases

- **Se si preme `Esc` nella lobby**: si torna al menu principale; la
  configurazione resta.
- **Se si preme "Torna al menu principale" durante la card di un evento**: la
  partita si chiude, la card sparisce; nessuna conferma (partita locale, si
  perde poco). In rete servirà una conferma (domanda aperta).
- **Se arriva la fine mentre il menu di pausa è aperto**: non succede in locale
  (la pausa ferma tutto); in rete la classifica arriva sotto il menu.
- **Se il pack ha solo avvisi** (nessun errore): si gioca; gli avvisi non si
  mostrano al giocatore (sono per chi scrive il pack).
- **Se il pack non è valido e WebGL manca**: si mostra l'errore del pack (è il
  primo controllo).
- **Se la finestra è molto piccola** (320 px): i pannelli scorrono dentro lo
  schermo, mai fuori.

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** i risultati di una partita di squadra dicono "Ce l'avete fatta, insieme!" o "La squadra ha perso", senza posti.

**A monte:** 2 Formato, 3 Caricamento, 5 Localizzazione, 11 Vittoria, 21 HUD,
25 Impostazioni, 30 Ritmo, 31 Lobby.

**A valle:** 24 Accessibilità (VS), 6 Rete (VS), 28 Ruoli e pausa ([room-roles.md](room-roles.md)).

## Visual/Audio Requirements

Pannelli chiari arrotondati sopra la scena attenuata (art bible §7); le
schermate d'errore su fondo azzurro pieno, senza scena. Tre note ascendenti
alla classifica.

## Game Feel

Mai più di due tasti tra il link e il primo tiro (Invio sul menu, Invio sulla
lobby), e uno tra una partita e la successiva (Invio sulla classifica porta alla
lobby già pronta). La pausa si apre e si chiude con lo stesso tasto.

## UI Requirements

Il menu di pausa è un dialogo modale (`role="dialog"`, `aria-modal`) con il
fuoco su "Riprendi". Le schermate d'errore sono `role="alert"`. Ogni pulsante
ha il suo tasto scritto o un aiuto sotto ("Invio per giocare", "Esc per
riprendere").

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 3 | [pack-format.md](pack-format.md), AC-20 | errore del pack |
| Regola 5 | [lobby.md](lobby.md) | lobby |
| Regola 7 | [presentation-pacing.md](presentation-pacing.md), regola 7 | pausa |
| Regola 8 | [victory.md](victory.md), regola 10 | classifica |
| Regola 10 | [settings.md](settings.md) | impostazioni |

## Acceptance Criteria

- **AC-01** — **GIVEN** un pack con un errore, **WHEN** si apre il gioco,
  **THEN** compare "Il pack «…» non è valido" con l'errore e la versione, e la
  lobby non compare.
- **AC-02** — **GIVEN** un browser senza WebGL, **WHEN** si apre il gioco,
  **THEN** compare "La grafica 3D non parte".
- **AC-03** — **GIVEN** il menu principale, **WHEN** si preme Invio, **THEN**
  compare la lobby; **WHEN** si preme Invio di nuovo, **THEN** parte la partita.
- **AC-04** — **GIVEN** una partita, **WHEN** si preme `Esc`, **THEN** si apre la
  pausa con il fuoco su "Riprendi" e nulla si muove; `Esc` di nuovo la chiude.
- **AC-05** — **GIVEN** la pausa, **WHEN** si preme "Torna al menu principale",
  **THEN** compare il menu principale; "Nuova partita locale" riapre la lobby con
  la configurazione di prima.
- **AC-06** — **GIVEN** la classifica, **WHEN** si preme Invio, **THEN** compare
  la lobby.
- **AC-07** — **GIVEN** il menu principale, **WHEN** si preme "Crediti &
  Readme", **THEN** compare il link https://github.com/VFansss/open-oca; `Esc`
  torna al menu (e2e "the main menu leads to the lobby and to the credits",
  `production/qa/evidence/main-menu-2026-12-06.png`, `credits-2026-12-06.png`).
- **AC-08** — **GIVEN** la classifica, **WHEN** si preme "Nuova partita",
  **THEN** dopo il conto alla rovescia (5g) parte una partita con gli stessi giocatori; **WHEN** si preme
  "Torna alla lobby", **THEN** compare la lobby con la stessa configurazione.
- **AC-10** *(sospeso il 2026-12-12, ripreso il 2026-12-19 con la colonna "Da un file")* — **GIVEN** il menu principale, **WHEN** si carica un pack derivato
  "Oca corta", **THEN** il titolo è "Open Oca presents" sopra "Oca corta"; la
  lobby mostra il pack senza poterlo cambiare (e2e "a pack zip loaded in the
  main menu…", `production/qa/evidence/menu-presents-2026-12-07.png`).
- **AC-12** *(aggiornato il 2026-12-19)* — **GIVEN** il menu principale,
  **WHEN** si sceglie "Carica un pack", **THEN** compaiono la colonna "Da un
  file", con il pulsante "Scegli uno zip", e la colonna "Da un link (in
  arrivo)", affiancate su desktop e impilate sul telefono; "Indietro" ed Esc
  tornano al menu, che non ha un selettore di file suo (e2e "the main menu
  opens \"Carica un pack\"…"; nuove prove `load-pack-screen-{desktop,phone}`
  con la colonna attiva).
- **AC-13** — **GIVEN** il menu principale, **WHEN** si tocca la versione 6
  volte, **THEN** non succede nulla; **WHEN** la si tocca 7 volte entro 3 s,
  **THEN** la pagina si ricarica con "· Debug" nella riga della versione e
  l'invito della stanza mostra il diario di rete; 7 tocchi di nuovo la spengono
  (`tests/unit/play/taps.test.ts`; e2e `debug-mode.spec.ts`;
  `production/qa/evidence/debug-menu-2026-12-13.png`).
- **AC-17** — **GIVEN** la pagina web a metà download su telefono, handheld e
  desktop, chiaro e scuro, **THEN** si leggono il nome del gioco e la percentuale
  della barra; **WHEN** il gioco è pronto, **THEN** la schermata se ne va;
  **GIVEN** il file del gioco che manca, **THEN** lo dice e "Riprova" lo ricarica
  (e2e `loading.spec.ts`, `loading-*-2026-12-28.png`).
- **AC-18** — **GIVEN** Opzioni, Crediti, Carica un pack, Gioca online e Stanze pubbliche in
  italiano a 307, 390, 854×480 e 1440 px, **WHEN** si scorre dall'inizio alla fine, **THEN**
  "Indietro" resta in alto a sinistra e "Crea una stanza" in basso a destra, niente esce dai
  lati, e chi tocca lo schermo non legge nomi di tasti; aperte dalla pausa, niente copre un
  comando delle Opzioni *(e2e `framed-menus.spec.ts`; screenshot `framed-*-2026-12-28.png`)*;
- **AC-16** — **GIVEN** il menu principale su 412×915, 307×664, 854×480 e
  1440×900, in italiano, **THEN** il coperchio mostra la foto del tavolo, tutti i
  pulsanti sono sullo schermo (56 px i due principali, 44 gli altri), gli
  interruttori dell'angolo non toccano il titolo e niente esce dai lati; **WHEN** si
  passa alla notte, o si torna da una partita, **THEN** la foto si rifà, con le
  pedine alla partenza (e2e `main-menu.spec.ts`; prove `menu-box-*-2026-12-27`).
- **AC-09** — **GIVEN** una partita giocata per 90 s di simulazione e 30 s di
  pausa, **WHEN** si apre la pausa, **THEN** si legge "Durata: 1:30"; la
  classifica mostra la durata finale (`tests/unit/ui/duration.test.ts` per il
  formato).

- **AC-15** — **GIVEN** la lobby in locale, **WHEN** si preme "Gioca", **THEN** per 5
  secondi si vedono il conto a sinistra e le regole a destra (sul telefono il conto in una
  riga in alto e le regole sotto, senza uscire dallo schermo a 307 px né col testo al
  150 %), nessun tasto lo salta, poi parte la partita (e2e `start-countdown.spec.ts`,
  `ghost.spec.ts`; `start-countdown-*-2026-12-27.png`).
- **AC-14** — **GIVEN** il sistema che chiede meno movimento e l'opzione su "Come
  il dispositivo", **WHEN** si apre il menu principale, **THEN** sotto "Opzioni" si
  legge "Movimento ridotto: attivo (dal dispositivo)". Con `M` si aggiunge
  "· Audio disattivato"; con "No" nelle Opzioni il movimento sparisce dalla riga;
  con tutto come al solito la riga non c'è. *(unit `menu-notes.test.ts`, e2e
  `accessibility.spec.ts`, screenshot desktop e telefono)*

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Conferma prima di lasciare una partita in rete | ux-designer | Vertical Slice |
| Crediti con le licenze degli altri asset (CC-BY richiede l'attribuzione; la musica c'è già) | producer | prima della pubblicazione |
