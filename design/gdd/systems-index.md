# Systems Index: open-oca

> **Status**: Approved
> **Created**: 2026-12-05
> **Last Updated**: 2026-12-25 (Vertical Slice chiuso; milestone attiva: Alpha)
> **Source Concept**: design/gdd/game-concept.md

---

## Overview

open-oca è insieme un **motore** per giochi dell'oca moddabili via pack di soli
dati e la **nostra versione** del gioco, costruita con quel motore. Il cuore
meccanico è un **regista globale passivo**: esegue un loop alla volta (turni dei
giocatori, eventi innescati dalle regole del pack, eventi lanciati dall'oca
master) e li mostra in una timeline. Tutto ciò che il giocatore vede è una
presentazione di un log di eventi numerato e riproducibile, che è anche la base
del multiplayer P2P. I sistemi servono i cinque pilastri: *Un link, una partita*
(1, 3, 6, 31), *L'imprevisto fa la storia* (9, 10), *Le regole vivono nei
pack* (2, 3, 32), *Leggero e bello ovunque* (17, 27, 30, 32) e *Il motore serve
ogni versione* (2, 4, 10). Il prototipo (commit `3488a93`) copre in forma grezza
quasi tutti i sistemi MVP: il lavoro MVP è soprattutto formalizzare e
rinforzare, non ripartire da zero.

**Conteggio**: 36 sistemi — Core 8, Gameplay 16, Economy 1, Persistence 1, UI 6,
Audio 1, Meta 3. Priorità: MVP 24, Vertical Slice 6 (con quiz e coop), Alpha 4,
Nice to have 1 (il 15; il 29 è annullato).

**Stato al 2026-12-27:** MVP chiuso il 2026-12-12, Vertical Slice chiuso il
2026-12-25 (`production/gate-checks/gate-vertical-slice-alpha-2026-12-25.md`).
L'Alpha è chiusa il 2026-12-26 con 33 Ghost e 28 Ruoli progettati e costruiti
(`production/gate-checks/gate-alpha-full-vision-2026-12-26.md`). Il 15,
Endless, è un "nice to have" a lungo termine (decisione dell'utente 2026-12-27). Il 29, Lancio dell'oca master, è annullato (decisione dell'utente 2026-12-26).

### I sistemi in breve

1. **Regista globale e loop a eventi** — Il motore passivo: un global loop che
   esegue un local loop alla volta, con log numerato (`matchId` + `seq`) e RNG
   seedato. I loop stanno in una **pila**: un loop inserito "subito" va **prima**
   del corrente, che viene sospeso e ripreso dopo; se al ritorno il suo attore
   non esiste più (per esempio è stato cacciato), il loop sospeso cade da solo.
   Niente rete, three.js o DOM: deve girare headless.
2. **Formato dei pack e validazione** — Lo schema dei pack (mappe, regole,
   carte, attributi, temi): solo dati, mai script. Chiavi snake_case,
   versionato, validato al caricamento.
3. **Caricamento pack e override** — Da dove arriva un pack (incluso nella
   build, file locale; poi URL) e come un pack derivato sovrascrive o estende un
   pack base. I pack da URL sono contenuto non fidato.
4. **Attributi ed entità** — Valori con nome su ogni entità (nel pack openoca
   soldi e posizione). Anche la **posizione sul tabellone è un attributo**. Ogni attributo
   ha una rappresentazione definita nel pack (icona, modellino, colore) usata
   dai feedback (es. "−3 [icona casella]"). Fornisce la soglia della bancarotta (la regola sta nelle regole di innesco, 10).
5. **Localizzazione dei testi** *(inferito)* — Tutte le stringhe da tabelle
   per lingua; i pack portano i propri testi.
6. **Rete e regia** — P2P WebRTC (STUN/TURN), regista a interim su un peer o
   server headless opzionale, recupero degli eventi dopo una disconnessione,
   kick automatico dopo 2 minuti di irraggiungibilità.
7. **Tabellone e caselle** — Percorso numerato e tipi di casella: oca, salto,
   ritira il dado, avanza/retrocedi (fisso o casuale), attributo, imprevisto,
   sosta, trappola.
8. **Dado e movimento** — Dado configurabile, cammino, rimbalzo sul traguardo,
   catene di effetti; scrive l'attributo posizione.
9. **Imprevisti e carte** — Carte di solo testo o a scelta (due opzioni), verso
   il giocatore corrente o verso tutti. Il cuore del gioco.
10. **Regole di innesco degli eventi** — Prima "eventi del regista". Il regista
    non lancia eventi di sua iniziativa: valuta regole scritte nel pack
    (probabilità, round, casella, soglia di un attributo…) in punti definiti dal
    GDD 1.
11. **Vittoria e fine partita** — Primo arrivato, percentuale di arrivati,
    countdown e round massimi; classifica.
12. **IA avversaria** — Tre livelli (facile, normale, difficile) che valutano le
    scelte degli imprevisti.
13. **Giocatori, posti e personaggi** *(inferito)* — Chi controlla ogni posto
    (umano sul dispositivo, IA, remoto), pedina e colore.
14. **Oca master: regole di partita e map rotation** — La configurazione scritta
    prima della partita: regole, musica, rotazione delle mappe, pausa tra le
    partite.
15. **Modalità endless** — Il percorso ricomincia e aggiunge qualcosa al
    giocatore o al game loop.
16. **Modalità spettatore** — Segue timeline globale e locali senza giocare.
17. **Rendering 3D e scenografia** — Tabellone, pedine, marcatori delle caselle,
    scenografia, testi fluttuanti con l'icona dell'attributo cambiato.
18. **Telecamera** — Segue la pedina attiva; trascinando compare "Torna al
    focus"; inquadratura per telefono in verticale; inquadrature al
    rallentatore nei momenti forti (Full Vision).
19. **Illuminazione e ciclo giorno/notte** — Sole, luci della scena, aura dei
    giocatori, modificatori notturni. Con il tema scuro forzato la luce di giorno
    si attenua.
20. **Timeline e card dei loop** — In basso (a sinistra su telefono), con
    etichette "ora" e "futuro"; l'evidenziazione dell'elemento corrente non usa
    il colore del giocatore come sfondo.
21. **HUD di partita** *(inferito)* — Elenco giocatori, toast e una **zona azioni
    fissa** dove i pulsanti per andare avanti si impilano dal basso verso l'alto,
    nel punto dell'attuale "Tira il dado".
22. **Schermate e menu** *(inferito)* — Titolo, classifica, errori (pack non
    valido, WebGL assente).
23. **Audio e musica** — Musica scelta dall'oca master, pochi effetti, tutto
    tramite eventi audio.
24. **Accessibilità** *(inferito)* — Gamepad, movimento ridotto, modalità
    daltonici, testo scalabile, contrasto minimo.
25. **Impostazioni e profilo locale** *(inferito)* — Nome, volume, turbo, tema
    chiaro/scuro, lingua, salvati sul dispositivo.
26. **Pipeline degli asset e licenze** — Formati, cartelle, budget e licenze;
    solo `assets/openoca/` è ridistribuibile.
27. **Prestazioni e budget mobile** *(inferito)* — Il budget (poligoni, luci,
    draw call, memoria) che tiene i 60 fps su telefono.
28. **Ruoli e amministrazione della stanza** — Giocatore, spettatore, admin
    (kick, ban, gestione AFK, pausa). Admin è chi ha creato la stanza.
29. ~~**Lancio di eventi dell'oca master**~~ — **Annullato** (decisione dell'utente
    2026-12-26): nessuno lancia eventi a mano durante la partita. Gli eventi li lanciano le
    caselle, le carte e le regole del pack (9, 10). "Oca master" resta il nome di chi scrive
    il pack e le sue regole (14).
30. **Ritmo di presentazione** — Quanto resta a schermo ogni evento: barra di
    avanzamento, pulsante "salta" (in basso a sinistra, del colore dell'evento),
    modalità turbo. Saltare accelera solo la propria schermata, mai la partita.
31. **Lobby e configurazione partita** — Sostituisce la partenza immediata.
    Raccoglie le impostazioni della partita (umani sul dispositivo, IA, poi rete,
    tema, ora del giorno…) in un unico oggetto estensibile: ogni sistema
    aggiunge la sua opzione senza toccare la lobby.
32. **Temi e aspetto** — Un tema è un pack di soli dati: tavolozza, modelli del
    tabellone e del **dado** (colori, punti, emissione, variante notturna),
    preset di luce, colori dell'interfaccia in versione chiara e scura, con
    contrasto minimo garantito.
33. **Ghost challenge: sfida a distanza in singolo** — Una partita giocata da soli
    diventa un codice da condividere; ogni amico la gioca una volta sola, con le stesse
    domande, e alla fine vede la classifica. La tiene il server per 21 giorni. Un
    regolamento la chiede con `ghost_challenge` e il gioco, simulando partite, decide se
    è idoneo; il primo è un quiz fatto apposta
    ([ADR-0015](../../docs/architecture/adr-0015-ghost-challenge.md), decisione
    dell'utente 2026-12-26; prima: "partite registrate e sfide offline").
34. **Modalità quiz** *(in openoca "L'oca sapiente", 2026-12-20)* — Una seconda modalità
    del pack openoca: tabellone che gira, domande a 4 risposte sulle caselle di
    categoria, uno spicchio per categoria, vince chi li ha tutti.
36. **Modalità a carte contro un nemico** *(in openoca "La tana della volpe", 2026-12-25)* —
    Cooperativa: ogni turno si sceglie una di tre carte e il dado fa danni alla
    volpe ma anche avanzare; si vince se cade prima che qualcuno arrivi in fondo.

---

## Systems Enumeration

| # | System Name | Category | Priority | Status | Design Doc | Depends On |
|---|-------------|----------|----------|--------|------------|------------|
| 1 | Regista globale e loop a eventi | Core | MVP | Approved | [director.md](director.md) | 2, 4 |
| 2 | Formato dei pack e validazione | Core | MVP | Designed | [pack-format.md](pack-format.md) | — |
| 3 | Caricamento pack e override | Core | MVP | Designed | [pack-loading.md](pack-loading.md) | 2 |
| 4 | Attributi ed entità | Economy | MVP | Designed | [attributes.md](attributes.md) | 2 |
| 5 | Localizzazione dei testi (inferred) | Core | MVP | Designed | [localization.md](localization.md) | 2, 25 |
| 6 | Rete e regia (P2P, interim, headless) | Core | Vertical Slice | Approved (2026-12-13; POC costruita) | [network.md](network.md) | 1, 13 |
| 7 | Tabellone e caselle | Gameplay | MVP | Designed | [board.md](board.md) | 2, 4 |
| 8 | Dado e movimento | Gameplay | MVP | Designed | [dice-movement.md](dice-movement.md) | 1, 2, 4, 7 |
| 9 | Imprevisti e carte | Gameplay | MVP | Designed | [events-cards.md](events-cards.md) | 1, 2, 4, 7 |
| 10 | Regole di innesco degli eventi | Gameplay | MVP | Designed | [event-triggers.md](event-triggers.md) | 1, 2, 4, 9 |
| 11 | Vittoria e fine partita | Gameplay | MVP | Designed | [victory.md](victory.md) | 1, 2, 4, 7 |
| 12 | IA avversaria | Gameplay | MVP | Designed | [ai.md](ai.md) | 1, 4, 9 |
| 13 | Giocatori, posti e personaggi (inferred) | Gameplay | MVP | Designed | [players.md](players.md) | 2, 4, 32 |
| 14 | Oca master: regole di partita e map rotation (Mode, Ruleset, libreria del pack, playlist) | Gameplay | MVP (decisione 2026-12-07; playlist 2026-12-13) | Designed | [modes-rulesets.md](modes-rulesets.md) | 1, 2, 3, 11 |
| 15 | Modalità endless | Gameplay | Nice to have | Not Started | — | 7, 11, 14 |
| 16 | Modalità spettatore | Gameplay | Alpha | Implemented (nel Vertical Slice: chi entra senza posto guarda, GDD 6 AC-24) | [network.md](network.md) | 6, 20, 28 |
| 17 | Rendering 3D e scenografia | Core | MVP | Designed | [rendering.md](rendering.md) | 4, 7, 13, 26, 30, 32 |
| 18 | Telecamera | Core | MVP | Designed | [camera.md](camera.md) | 17, 30 |
| 19 | Illuminazione e ciclo giorno/notte (ora del giorno: fissa, da un'ora a un'altra, ciclo) | Core | Vertical Slice | Approved | [lighting-time-of-day.md](lighting-time-of-day.md) | 1, 10, 14, 17, 25, 31 |
| 20 | Timeline e card dei loop | UI | MVP | Designed | [timeline.md](timeline.md) | 1, 5, 10, 30 |
| 21 | HUD di partita (inferred) | UI | MVP | Designed | [hud.md](hud.md) | 1, 4, 5, 13, 20, 30, 32 |
| 22 | Schermate e menu (inferred) | UI | MVP | Designed | [screens.md](screens.md) | 5, 11, 31 |
| 23 | Audio e musica | Audio | Vertical Slice | Designed | [audio.md](audio.md) | 1, 14 |
| 24 | Accessibilità (inferred) | Meta | Vertical Slice | Approved | [accessibility.md](accessibility.md) | 18, 21, 22, 30, 32 |
| 25 | Impostazioni e profilo locale (inferred) | Persistence | MVP | Designed | [settings.md](settings.md) | — |
| 26 | Pipeline degli asset e licenze | Meta | MVP | Designed | [asset-pipeline.md](asset-pipeline.md) | 2 |
| 27 | Prestazioni e budget mobile (inferred) | Meta | MVP | Designed | [performance.md](performance.md) | 25, 26 |
| 28 | Ruoli e amministrazione della stanza | Gameplay | Alpha | Implemented (2026-12-26) | [room-roles.md](room-roles.md) | 6, 13 |
| 29 | ~~Lancio di eventi dell'oca master~~ | Gameplay | — | Annullato (decisione dell'utente 2026-12-26) | — | 1, 10, 28 |
| 30 | Ritmo di presentazione | UI | MVP | Designed | [presentation-pacing.md](presentation-pacing.md) | 1, 5, 25 |
| 31 | Lobby e configurazione partita | UI | MVP | Designed | [lobby.md](lobby.md) | 3, 5, 13, 25 |
| 32 | Temi e aspetto | UI | MVP | Designed | [themes.md](themes.md) | 2, 3, 25, 26 |
| 33 | Ghost challenge: sfida a distanza in singolo | Gameplay | Alpha | Implemented (2026-12-26) | [ghost-challenge.md](ghost-challenge.md) | 1, 2, 6, 11, 14, 17, 22, 31, 34 |
| 34 | Modalità quiz (L'oca sapiente) | Gameplay | Vertical Slice (decisione 2026-12-19) | Implemented | [quiz-mode.md](quiz-mode.md) | 4, 7, 9, 10, 11, 12, 14, 15 |
| 35 | Modalità cooperativa e attori (Tutti per oca / Oca per tutti) | Gameplay | Vertical Slice (decisione 2026-12-22) | Implemented | [coop-mode.md](coop-mode.md) | 1, 2, 4, 6, 7, 9, 10, 11, 12, 14 |
| 36 | Modalità a carte contro un nemico (La tana della volpe) | Gameplay | Alpha (decisione 2026-12-25) | Implemented | [card-mode.md](card-mode.md) | 1, 2, 4, 6, 9, 11, 12, 14, 35 |

---

## Categories

| Category | Description | Systems here |
|----------|-------------|--------------|
| **Core** | Fondamenta da cui dipende tutto: motore, dati, rete, scena | 1, 2, 3, 5, 6, 17, 18, 19 |
| **Gameplay** | I sistemi che rendono il gioco divertente | 7–16, 28, 29, 33–36 |
| **Economy** | Risorse create e consumate | 4 |
| **Persistence** | Stato salvato e continuità | 25 |
| **UI** | Informazioni mostrate al giocatore e ritmo con cui arrivano | 20, 21, 22, 30, 31, 32 |
| **Audio** | Musica ed effetti | 23 |
| **Meta** | Fuori dal loop: accessibilità, asset, prestazioni | 24, 26, 27 |

Progression e Narrative non hanno sistemi propri: gli imprevisti (9) portano la
narrativa emergente, e non c'è progressione tra partite in questa fase.

---

## Priority Tiers

| Tier | Definition | Target Milestone | Design Urgency |
|------|------------|------------------|----------------|
| **MVP** | Serve al ciclo di gioco: senza, non si verifica se gli imprevisti rendono divertente il dado (partite classiche da 5–10 minuti, decisione 2026-12-07) | MVP (concept: 1-2 mesi, ipotesi) | Design FIRST |
| **Vertical Slice** | Una partita completa e bella: rete P2P, luci, audio, map rotation, accessibilità | v1 del concept | Design SECOND |
| **Alpha** | Tutte le funzioni presenti in forma grezza: ruoli, ghost challenge, spettatore (l'oca master live è annullata, 2026-12-26) | v1 completa | Design THIRD |
| **Full Vision** | Contenuti e funzioni opzionali | Full Vision del concept | Design as needed |

Due spostamenti decisi per coerenza: 25 Impostazioni e 26 Pipeline asset sono
saliti in MVP perché ne dipendono i sistemi MVP 30, 31 e 32. Il 32 Temi è MVP
per scelta dell'utente: nell'MVP c'è il tema pastello con la sua variante scura,
già strutturato come dati.

> PR-SCOPE: skipped — Lean mode. CD-SYSTEMS: skipped — Lean mode.

---

## Dependency Map

### Foundation Layer (no dependencies)

1. 2 Formato dei pack e validazione — tutti i dati del gioco passano da qui (pilastro 3).
2. 4 Attributi ed entità — il modello di stato di ogni entità, posizione inclusa (legge il suo schema dal 2).
3. 5 Localizzazione dei testi — nessuna stringa visibile fuori dalle tabelle.
4. 25 Impostazioni e profilo locale — preferenze lette da ritmo, temi e lobby.
5. 26 Pipeline degli asset e licenze — formato degli asset di temi e pack.
6. 27 Prestazioni e budget mobile — un vincolo, non un fornitore: 17 e 19 lo rispettano.

### Core Layer (depends on foundation)

1. 1 Regista globale e loop a eventi — depends on: 2, 4
2. 3 Caricamento pack e override — depends on: 2
3. 7 Tabellone e caselle — depends on: 2, 4
4. 13 Giocatori, posti e personaggi — depends on: 2, 4

### Feature Layer (depends on core)

1. 8 Dado e movimento — depends on: 1, 2, 4, 7
2. 9 Imprevisti e carte — depends on: 1, 2, 4, 7
3. 10 Regole di innesco degli eventi — depends on: 1, 2, 4, 9
4. 11 Vittoria e fine partita — depends on: 1, 2, 4, 7
5. 12 IA avversaria — depends on: 1, 4, 9
6. 30 Ritmo di presentazione — depends on: 1, 5, 25
7. 31 Lobby e configurazione partita — depends on: 3, 5, 13, 25
8. 32 Temi e aspetto — depends on: 2, 3, 25, 26
9. 14 Oca master: regole di partita e map rotation — depends on: 1, 3, 11
10. 6 Rete e regia — depends on: 1, 13
11. 15 Modalità endless — depends on: 7, 11, 14
12. 28 Ruoli e amministrazione della stanza — depends on: 6, 13
13. ~~29 Lancio di eventi dell'oca master~~ — annullato
14. 33 Ghost challenge: sfida a distanza in singolo — depends on: 1, 2, 11
15. 34 Modalità quiz — depends on: 4, 7, 9, 10, 11, 12, 14, 15

### Presentation Layer (depends on features)

1. 17 Rendering 3D e scenografia — depends on: 4, 7, 13, 26, 30, 32 (vincolo: 27)
2. 18 Telecamera — depends on: 17, 30
3. 19 Illuminazione e ciclo giorno/notte — depends on: 14, 17, 25 (vincolo: 27)
4. 20 Timeline e card dei loop — depends on: 1, 5, 10, 30
5. 21 HUD di partita — depends on: 1, 4, 5, 13, 20, 30, 32
6. 22 Schermate e menu — depends on: 5, 11, 31
7. 23 Audio e musica — depends on: 1, 14
8. 16 Modalità spettatore — depends on: 6, 20, 28

### Polish Layer (depends on everything)

1. 24 Accessibilità — depends on: 18, 21, 22, 30, 32

### Colli di bottiglia e foglie

- **Colli di bottiglia** (molti dipendenti, alto rischio): 1 Regista (8, 9, 10,
  11, 12, 14, 6, 20, 21, 23, 30, 33), 2 Formato pack, 4 Attributi, 13
  Giocatori, 17 Rendering, 30 Ritmo, 32 Temi.
- **Foglie** (si progettano tardi a basso rischio): 15 Endless, 16 Spettatore,
  24 Accessibilità, 33 Ghost, 34 Quiz.

### Regola trasversale: l'ora del giorno è stato di partita

L'ora del giorno la sceglie la lobby (31) e, se il ciclo è dinamico, la fa
avanzare il regista (1) come evento del log. Luci (19) e temi (32) la leggono
soltanto. Così non c'è un ciclo 17 → 32 → 19 → 17, e in rete tutti vedono la
stessa ora.

---

## Recommended Design Order

| Order | System | Priority | Layer | Agent(s) | Est. Effort |
|-------|--------|----------|-------|----------|-------------|
| 1 | 2 Formato dei pack e validazione | MVP | Foundation | game-designer, engine-programmer | M |
| 2 | 4 Attributi ed entità | MVP | Foundation | systems-designer | S |
| 3 | 5 Localizzazione dei testi | MVP | Foundation | localization-lead | S |
| 4 | 25 Impostazioni e profilo locale | MVP | Foundation | ux-designer | S |
| 5 | 26 Pipeline degli asset e licenze | MVP | Foundation | technical-artist | S |
| 6 | 27 Prestazioni e budget mobile | MVP | Foundation | performance-analyst, technical-artist | S |
| 7 | 1 Regista globale e loop a eventi | MVP | Core | game-designer, engine-programmer, network-programmer (consulto) | L |
| 8 | 3 Caricamento pack e override | MVP | Core | engine-programmer, security-engineer | M |
| 9 | 7 Tabellone e caselle | MVP | Core | game-designer, level-designer | M |
| 10 | 13 Giocatori, posti e personaggi | MVP | Core | game-designer | S |
| 11 | 8 Dado e movimento | MVP | Feature | game-designer | S |
| 12 | 9 Imprevisti e carte | MVP | Feature | game-designer, writer | M |
| 13 | 10 Regole di innesco degli eventi | MVP | Feature | game-designer, systems-designer | M |
| 14 | 11 Vittoria e fine partita | MVP | Feature | game-designer | S |
| 15 | 12 IA avversaria | MVP | Feature | ai-programmer | M |
| 16 | 30 Ritmo di presentazione | MVP | Feature | ux-designer, game-designer | M |
| 17 | 31 Lobby e configurazione partita | MVP | Feature | ux-designer, ui-programmer | M |
| 18 | 32 Temi e aspetto | MVP | Feature | art-director, technical-artist | M |
| 19 | 17 Rendering 3D e scenografia | MVP | Presentation | technical-artist, art-director | M |
| 20 | 18 Telecamera | MVP | Presentation | technical-artist | S |
| 21 | 20 Timeline e card dei loop | MVP | Presentation | ux-designer | M |
| 22 | 21 HUD di partita | MVP | Presentation | ux-designer | M |
| 23 | 22 Schermate e menu | MVP | Presentation | ux-designer | S |
| 24 | 6 Rete e regia | Vertical Slice | Feature | network-programmer, security-engineer, technical-director | L |
| 25 | 14 Oca master: regole di partita e map rotation | Vertical Slice | Feature | game-designer | M |
| 26 | 19 Illuminazione e ciclo giorno/notte | Vertical Slice | Presentation | technical-artist | M |
| 27 | 23 Audio e musica | Vertical Slice | Presentation | audio-director, sound-designer | S |
| 28 | 24 Accessibilità | Vertical Slice | Polish | accessibility-specialist | M |
| 29 | 28 Ruoli e amministrazione della stanza | Alpha | Feature | network-programmer, game-designer | M |
| 30 | ~~29 Lancio di eventi dell'oca master~~ | annullato | Feature | — | — |
| 31 | 16 Modalità spettatore | Alpha | Presentation | ux-designer, network-programmer | S |
| 32 | 15 Modalità endless | Nice to have | Feature | game-designer | S |
| 33 | 33 Ghost challenge: sfida a distanza in singolo | Alpha | Feature | game-designer, network-programmer | M |

Effort: S = 1 sessione, M = 2-3 sessioni, L = 4+ sessioni.

**Prerequisito**: `/art-bible` prima dei GDD 32 Temi e 17 Rendering.

---

## Circular Dependencies

Nessun ciclo vero. Tre quasi-cicli, risolti con un contratto:

- **1 Regista ↔ 10 Regole di innesco**: il GDD 1 definisce i punti in cui il
  regista valuta le regole di innesco e il punto in cui accetta un inserimento
  esterno. Il 10 si aggancia a quei punti.
- **1 Regista ↔ 11 Vittoria**: il GDD 1 definisce un punto "controlla la fine";
  il 11 ne implementa le regole.
- **17 Rendering → 32 Temi → 19 Luci → 17**: rotto dalla regola "l'ora del
  giorno è stato di partita" (vedi Dependency Map).

> TD-SYSTEM-BOUNDARY: skipped — Lean mode.

---

## High-Risk Systems

| System | Risk Type | Risk Description | Mitigation |
|--------|-----------|-----------------|------------|
| 6 Rete e regia | Technical | Con solo STUN alcune reti non si connettono e serve TURN; un regista a interim non fidato può barare; la riconnessione deve ricostruire lo stato | Spike tecnico prima della Vertical Slice; il GDD 1 tiene il regista senza rete e con log numerato fin dall'MVP; barare tra amici dichiarato accettabile |
| 1 Regista globale | Technical / Design | Collo di bottiglia: pila di loop, sospensione e ripresa, determinismo, headless | Progettarlo per primo dopo le fondamenta; i test unitari del prototipo (stesso seed, stessa partita) restano la rete di sicurezza |
| 3 Caricamento pack | Technical (sicurezza) | Pack da URL sono contenuto ostile possibile: file enormi, testi con HTML, versioni incompatibili | Validazione stretta, limiti di dimensione, testi mai interpretati come HTML, versione dello schema obbligatoria |
| 27 / 19 / 32 Prestazioni | Technical | 60 fps su telefono con luci dinamiche, temi e giorno/notte non è dimostrato | Budget scritto nel GDD 27 e misura su un telefono vero presto (`/perf-profile`) |
| 30 Ritmo | Design | Tempi leggibili in una partita classica da 5–10 minuti | Formula con tempo per carattere tarabile; turbo; misura della durata nei playtest |
| 26 Licenze Meshy | Scope (legale) | La licenza dei modelli generati potrebbe non permettere la ridistribuzione libera | Verificare prima di pubblicare qualunque asset in `assets/openoca/` |
| Tutti | Scope | 33 sistemi per un primo gioco, motore e gioco insieme | MVP già in gran parte prototipato; Vertical Slice e oltre solo dopo l'MVP |

---

## Decisioni di design prese durante la mappatura

- **Il regista è passivo.** Non decide niente: esegue loop e valuta regole.
- **Evento "subito"**: chi lo lancia sceglie se eseguirlo subito. In quel caso
  va **prima** del loop corrente, che viene sospeso (anche con una scelta aperta,
  il cui timer è in pausa) e poi ripreso. Se l'attore del loop sospeso non esiste
  più, il loop cade da solo.
- **Ruoli**: amministrazione (kick, ban, AFK, pausa) e lancio di eventi di gioco
  sono poteri distinti. Admin = solo amministrazione; oca master = entrambi. Il
  creatore della stanza è oca master di default e può delegare.
- **Comandi del master e dell'admin** sono azioni nel log numerato, con la loro
  icona in timeline: riconnessione e riproducibilità restano valide.
- **Pack openoca**: gli eventi innescati dal regista colpiscono o aiutano
  **tutti**; se un effetto è asimmetrico, si applica comunque a tutti. È una linea
  guida del nostro pack: il motore continua a supportare eventi mirati.
- **Vittoria e classifica solo per posizione** (2026-12-05): gli attributi,
  soldi compresi, non contano per vincere né per la classifica; servono dentro
  imprevisti e regole. Vincolo per il GDD 11.

### Dall'art bible (2026-12-05, `design/art/art-bible.md`)

- **Fino a 12 giocatori** per partita (sistemi 13, 31). Ogni giocatore
  **sceglie il proprio colore**, legato a un **simbolo fisso** (coppia unica,
  mai condivisa tra due giocatori); i primi 6 colori sono l'ordine di
  assegnazione automatica per IA e peer. Il **regista** ha un grigio riservato
  `#60636c` che nessun giocatore può scegliere. Art bible, Sezioni 1 e 4c.
- **Archetipi delle pedine** del tema openoca: Cavaliere, Maga, Contadina,
  Mercante (sostituisce il Re: la corona è riservata a oca master e arrivo),
  Esploratrice, Monaco (sistema 13). Art bible, Sezione 5.
- **Modalità performance** attivabile su desktop, tablet e telefono: spegne le
  ombre più onerose (sistemi 25, 27). Di default anche le luci locali possono
  proiettare ombre, purché il default tenga i 60 fps sui dispositivi di
  riferimento (Pilastro 4). Art bible, Sezione 8.
- **Dispositivi di riferimento per il benchmark**: OnePlus Nord 2 (telefono) e
  Retroid Pocket 6 (console portatile Android con gamepad) (sistemi 27, 24: il
  gamepad è un input di riferimento, non un extra).
- **Il dado rotola con un'animazione procedurale**, non con la fisica, e si
  ferma sempre sulla faccia decisa dal regista (sistemi 8, 32). Art bible,
  Sezione 8.
- **Tema scuro dell'interfaccia**: di default segue l'ora del giorno (scuro da
  sera ad alba); il giocatore può forzarlo (sistemi 25, 32). Art bible, Sezione 2.
- **Pulsante "Salta"** degli eventi che avanzano da soli: nel popup in basso a
  sinistra e come primo della pila nella zona azioni; un tocco breve sulla card
  salta, una pressione lunga ferma la barra; impostazione "aspetta sempre me"
  (sistemi 21, 30). Art bible, Sezione 7.

---

## Evoluzioni dopo il prototipo

Richieste dall'utente dopo aver giocato il prototipo (2026-12-05). Ogni GDD
indicato deve coprirle.

| # | Richiesta | Sistema | Stato |
|---|-----------|---------|-------|
| 1 | I pulsanti per andare avanti compaiono impilati dal basso verso l'alto nella zona dell'attuale "Tira il dado", così l'utente sa sempre dove premere | 21 | Fatta (b25092c) |
| 2 | Gli eventi che avanzano da soli mostrano una barra di avanzamento in fondo al popup; al 100% si va avanti; un pulsante in basso a sinistra, del colore dell'evento, salta subito; modalità turbo; di regola resta il tempo per leggere e un po' di più | 30 (20, 21) | Fatta (412415f) |
| 3 | In timeline, un'etichetta "ora" sopra l'evento corrente e "futuro" sopra i successivi, discrete ma chiare | 20 | Fatta (eb090de) |
| 4 | La casella è un attributo del giocatore; ogni attributo ha un modellino o un'icona; i movimenti mostrano "−3 [icona casella]" sopra la pedina | 4, 8, 17 | In parte: pillole e "−3 [casella]" (ee997a4); modellini 3D no |
| 5 | Nel pack openoca il regista non penalizza una persona sola: colpisce tutti, aiuta tutti o applica a tutti l'effetto asimmetrico | 10 (contenuto) | Fatta (3a1016d) |
| 6 | L'evento corrente in timeline non deve mimetizzarsi con il colore del giocatore, mantenendo un forte riferimento visivo | 20 | Fatta (eb090de) |
| 7 | Una lobby prima della partita, estensibile: umani sul dispositivo, IA, poi rete, temi della board (cyberpunk, moderno…), ora del giorno (mezzogiorno, tramonto, sera, mezzanotte, alba) | 31 | In parte: prima versione senza GDD (2026-12-06) con posti umano / IA / vuoto, nomi, livello IA, turbo e tema; rete e ora del giorno no |
| 8 | Il dado è un asset tematizzabile (neon nel cyberpunk, scuro di notte) | 32 | Da fare |
| 9 | Tema scuro opzionale per tutta la grafica, legabile all'ora; se forzato, la luce di giorno si attenua; contrasto sempre buono | 32, 19, 25 | Da fare |

Richieste dopo aver giocato la versione col nuovo regista (2026-12-06):

| # | Richiesta | Sistema | Stato |
|---|-----------|---------|-------|
| 10 | Il turbo non sta nei popup: è un interruttore sotto la lista giocatori (o un'opzione della lobby). In multigiocatore accelera solo la propria schermata, mai quella degli altri (come lo "salta" del 30) | 30, 21, 31 | Fatta: interruttore (6a8d5d0) e opzione della lobby |
| 11 | Ogni casella speciale e ogni spostamento che causa dicono **perché**: chi, quale casella e cosa fa ("Gemma — Oca: avanzi di nuovo…"), poi "Oca: Gemma avanza di 5, fino alla casella 10"; la casella resta a schermo il tempo di leggerla | 21, 30 | Fatta |
| 12 | Coerenza dei pulsanti (modifica la 1): ogni azione del popup compare **anche** in basso a destra, con lo stesso tasto; si può premere in uno dei due posti. Vale per risposte, "OK" e "Avanti" | 21 | Fatta |
| 13 | La scelta dell'IA arriva **2 secondi** dopo che il popup compare (`ai_choice_seconds`), poi parte il countdown di lettura con la scelta evidenziata; "Avanti" fa scegliere subito l'IA e poi salta. Le opzioni dell'IA si vedono nel popup | 30, 12 | Fatta |
| 14 | Il popup ferma la partita per tutto il suo countdown: finché è aperto non succede altro a schermo, si chiude prima che gli effetti si vedano. Un popup a cui risponde un umano accetta la risposta subito. Tempi di lettura raddoppiati (`card_seconds` 2,8, `director_card_seconds` 4,4, `reading_words_per_second` 1,5, `reading_extra_seconds` 3) | 30, 21 | Fatta |
| 15 | In turbo la partita aspetta che il dado finisca di rotolare (il dado mantiene il suo tempo, da umano e da IA); le pedine saltano alla velocità del turbo e la partita aspetta che atterrino, anche nei salti diretti | 30, 17 | Fatta |
| 16 | Bug: un evento "tutti indietro" tirava fuori dal pozzo chi c'era dentro. Ora una pedina in trappola non viene mossa dagli effetti. Nuova regola: dal pozzo si esce anche con un numero pari (`trap.escape: even`), muovendosi del tiro | 1, 2, 7 | Fatta |
| 17 | In timeline un turno che verrà saltato porta un segnale di divieto (anche i turni del round successivo, in anteprima tratteggiata). La timeline è un rullo: il turno corrente resta sempre al centro dello schermo (in orizzontale; in verticale su telefono) e il resto scorre a sinistra (in su) quando la partita avanza; senza animazione con `prefers-reduced-motion` | 20 | Fatta |
| 18 | Tutti i tempi stanno nel motore, in un file solo con una nota per ciascuno: `data/config_timing.json` (`match`: ritmo della partita, `screen`: effetti dello schermo). Soste più brevi dopo un atterraggio: `event_seconds` 0,7→0,5, `loop_seconds` 0,35→0,3, `think_seconds` 0,6→0,45; una casella speciale si legge a `tile_words_per_second` 2,5 (era 1,5) e resta al massimo `tile_max_seconds` 5 | 30 | Fatta |
| 19 | Un menu di gioco: pulsante di pausa in alto a sinistra (tasto Esc). In pausa non va avanti niente: partita, pedine, dado, messaggi. Il menu ha "Riprendi" e "Torna al menu principale" (la lobby). Con la partita in rete il menu si aprirà ma la partita continuerà per gli altri (`pauseStopsMatch` in `main.ts`, oggi sempre vero: tutti giocano sullo stesso dispositivo) | 21 | Fatta |

---

## Progress Tracker

| Metric | Count |
|--------|-------|
| Total systems identified | 33 |
| Design docs started | 25 |
| Design docs reviewed | 24 (cross-review 2026-12-06b: nessun blocco, avvisi elencati lì) |
| Design docs approved | 1 (1 Regista) |
| MVP systems designed | 23/23 |
| Vertical Slice systems designed | 1/5 (23 Audio) |

---

## Next Steps

- [x] Review and approve this systems enumeration
- [ ] `/art-bible` prima dei GDD 32 e 17
- [ ] Design MVP-tier systems first (use `/design-system [system-name]`), a partire da 2 Formato dei pack
- [ ] Run `/design-review` on each completed GDD
- [ ] Run `/gate-check technical-setup` when MVP systems are designed
- [ ] Spike tecnico sul P2P (6) prima della Vertical Slice
