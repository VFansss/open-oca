# Game Brief: open-oca

## In your words

*(One redaction: the private folder's name is replaced by "[versione privata]", at the author's request.)*

allora, ti spiego cosa ho in mente per il progetto: open oca è al contempo sia un "gioco" che io voglio realizzare sia un "motore" che eventualmente gli altri possono usare per crearsi una loro versione del gioco dell'oca. La nostra abilità deve essere quella di creare il motore a contorno, e ovviamente al contempo anche implementare la "nostra" versione del gioco, basata sugli strumenti creati nel punto precedente. Il motore conterrà anche asset che creeremo noi e che renderemo letteralmente "liberi" per tutti (licenza free). Li genereremo con meshy in versione pro, che però per ora non ho ancora acquistato, lo farò quando cominceremo a fare modelli 3d. Pertanto dentro il nostro progetto dobbiamo avere sia una cartella "asset" dove mettiamo le cose di "openoca" e anche una cartella ASSOLUTAMENTE non committata chiamata "[versione privata]". Non fare riferimenti a questo nome nel briefing o altro, assicurati semplicemente che dentro "asset" sia escluso TUTTO tranne ciò che è dentro openoca, cioè le cose che noi scegliamo di ridistribuire gratuitamente.

Qualsiasi asset dovrà essere deciso se renderlo "open" quindi dentro openoca oppure privato in una "versione particolare" del gioco, nel nostro caso "[versione privata]". Il motore di gioco, che ti ricordo è basato su web, dovrà permettere tramite link in url o in altro modo (varenv?) di caricare "resource pack" che faranno override/aggiunte sul motore di base, che leggerà queste modifiche e le applicherà al gioco. In questo modo potremo inserire nuovi testi, scritte, modelli, livelli, musiche e altro.

Il target del progetto è quello di poter entrare su un link e atterrare facilmente in una partita. E' possibile effettivamente giocare in singleplayer, contro la AI oppure in cooperativa o versus online.

Il gioco deve essere perfettamente giocato da browser oppure da tablet. Da cellulare anche deve essere possibile, ma l'interfaccia in tal caso dovrà essere piu minimale in modo da non occupare troppo spazio.

La grafica deve essere bella ma leggera: i modelli 3d dovranno essere light in modo tale che raggiunga i 60fps anche da mobile. Lo stile grafico è quello alla for the king: colori pastello, modelli realistici ma non troppo, modelli semplici ma belli da vedere. Dovranno esserci effetti di luce e tutto.

Il sonoro sarà principalmente fatto da musiche di sottofondo, decise dal "map master " (tipo dungeon master di D&D) della partita, che avrà definito le regole nella sua partita. Queste regole, tipo "map rotation" di un fps o gioco action, entreranno in funzione quando il motore decide che sta per partire la nuova partita

Ora, entriamo nel vivo del gioco stesso: si, è fontamentalmente un gioco dell'oca, misto magari a un monopoli. Voglio introdurre anche degli elementi GDR, casuali, di scelta in modo tale da rendere la partita piu briosa, e divertente anche se giocata con gli amici. Chiaramente il fatto che si possa importare le proprie cose renderà magari la cosa piu divertente se giocata con degli amici che conoscono riferimenti e contesto

come funziona "una partita"? Si hanno le "caselle", configurabili dal map master. E' possibile sceglirsi il personaggio che si muoverà fisicamente sulla scacchiera: dovrà essere un modello 3d tra quelli disponibil (nelle prime fasi di prototipazione metteremo dei placeholder, magari).

Ho pensato che il gioco debba funzionare tipo "ad eventi": c'è una catena di eventi e un gameloop, quando finiscono gli eventi nel gameloop si scatena un evento "vai avanti", che nel caso piu ovvio è quello che i giocatori (in ordine) effettuano le loro azioni. Se non c'è niente da fare sulla casella o particolari azioni, l'unica azione da scegliere è quella di "gira il dado". Il dado può esser eimpotabile dal map maker, diciamo che per ora va da 1 a 6, il numero che esce è ovviamente randomico.

Di base, il personaggio si muove sul percorso numerato in base al numero uscito. Una volta che atterri, scatta il loop "player action", che è in breve quello descritto giu.

Conviene anche avere un global loop ordinato, al cui interno si muove un "local loop" alla volta: se giochi in singolo, c'è solo il "player loop" che gira e fa le azioni. Magari in futuro potremo inserire anche altri loop che si incastrano tra un player loop e l'altro (e.g. eventi casuali, eventi del master o altro).

Questi "loop", in un modo graficamente comprensibile e non troppo invasivo, devono essere visualizzati all'utente in basso tramite una timeline orizzontale (da mobile si vedrà in versione ridotta sulla sx dello schermo)

ogni loop di un tipo ha anche un colore (e.g. i player loop hanno il colore base del player) e magari anche un'icona (che è opzionale. PEr esempio i player loop hanno l'icona del player, mentre altri eventi ne hanno una e.g. fissata)

Lo scopo del gioco è configurabile dal map master: di base predisponiamoci che sia arrivare alla fine del percorso, però potremmo anche settare altri obiettivi: la partita finisce quando scade un countdown (in tal caso per dire il "regista generale" (l'entità che gestisce il gameloop) potrebbe inserire l'evento "termine" della partita nella timeline, che non arriva mai ma lo vedi nella timeline perchè è "futuro".

Questi loop li ho immaginati che sono evidenziabili, e esce una card con descrizione, eventuali elementi (come per esempio appunto il countdown, nel caso di fine partita).

Predisponiamo il map master anche per fargli settare una eventuale modalità "endless", dove il percorso quando arrivi alla fine ritorni all'inizio e aggiunge "qualcosa" al player oppure al gameloop.

Anche in virtù di questo, tra gli attributi dei player (e delle altre entità) devono esserci cose che tengono in memoria gli stati, e sono modificabili dagli eventi. magari soldi, vita, attributi come fortuna, sfacciataggine o altro.

Il target medio della durata di una partita è 45 minuti.

come si vince? in modalità classica, devi arrivare per primo alla fine. il game master può settare che la partita finisce subito oppure aspetta una percentuale di giocatori della partita che arrivano alla fine (tipo il 30%, cosi 2 su 10 possono ancora terminare per dire)

Quando arrivi alla fine scatta il map rotation, c'è una breve pausa di 1 minuto e poi il regista globale (chiamiamolo proprio cosi!) carica la mappa nuova.

Le caselle in termine di numero globale o cosa si trova in un certo posto, possono essere settare dal map master.

Rinominiamo la figura di Map master in "oca master" (per scimmiottare il dungeon master)

tra le tipologie di caselle che un oca master può inserire nel tabellone ci sono:

- re-roll del dado (quindi ottiene un player loop su se stesso omaggio)
- retrocedi di X caselle (random oppure fissate da oca master)
- avanza di x caselle (random oppure fissate da oca master)
- aggiungi attributi (e.g. denaro, vita, caratteristiche), sia in negativo che positivo (e.g. dai -50 soldi)
- imprevisti (questi possono essere sia decisi dall'oca master e infilarsi nel game loop o player loop corrente oppure verso tutti i player loop
    - imprevisti sono un po il core del gioco: possono essere testi semplici, scelte da fare con relative conseguenze. Per ora ci fermiamo qua, in futuro potremmo anche mettere azioni verso altri giocatori o altre "entità" globali o meno

gli eventi sono dentro il gameloop o playerloop, e possiamo usare lo stesso stile ad eventi per valuta condizioni come gameover per bancarotta o eventi casuali tipo "sei molto fortunato, hai trovato X denaro"

A livello generale, la telecamera segue il player che sta giocando il player loop in quel momento. La visuale è tutta in 3d, la mappa è un tabellone che è a livello del terreno, ci sono delle telecamere fisse in alcuni punti focali che seguono al centro dello schermo il player che gioca o si muove. In momenti di pausa possono esserci anche degli stacchi della telecamera su alcuni oggetti specifici della mappa, a mo di intermezzo.

la mappa è composta dalle tessere sul tabellone, da asset in 3d sparsi qua e la (sfortunatamente ora non ho in mente come un oca master possa "disegnare" una mappa, mettiamolo come open point), effetti di luce (che possono venire sia dal giocatore che da elementi nella mappa e ovviamente anche dal sole).

La mappa può essere ambientata nelle varie ore del giorno, e potenzialmente si può giocare di giorno, di notte, alba, tramonto o anche avere un ciclo giorno notte continuo impostabile dall'oca master. Dopo un certo orario (e.g. 5 di sera fino alle 7 del mattino) gli asset possono anche possedere caratteristiche nell'engine particolari (come e.g. un lampione si illumina o un giocatore ha un'aura vicina di luce cosi vede nelle sue vicinanze) o anche dare all'oca master la possibilità di caratteristiche extra ai personaggi o agli eventi (e.g. modificatore vampiro).

a livello tech, mi ero immaginato che in caso di multiplayer, i giocatori comunicano tra di loro in modo P2P, magari con webrtc. E' importante passare attraverso nat tramite tun o stun, magari di google o cloudflare.

avevo pensato che ogni round map è identificato da un tick di quando è iniziata la partita (e.g. 202612051306) e da un numero progressivo dell'evento (e.g. 0) che viene incrementato da chi ha il ruolo di regia (uno dei player o un server selfhosted, per dire) che si occupa di sicurezza e coordinazione. è possibile tenere in cache un certo numero di eventi e.g. 1000 in modo tale che se un player si disconnette o ha problemi di connessione il server autoritativo può reinviagli tutti gli eventi dall'ultimo in suo possesso fino all'ultimo possibile, in modo tale che fisicamente torna in partita senza essere cacciato. Se un player non è raggiungibile da un certo tempo fissato (e.g. 2 minuti) viene kicckato per sempre.

Prevediamo una modalità spettatore, nel caso. Non partecipa ma vede le timeline globali e locali.

1. Avversari: dobbiamo predisporci anche al multiplayer "locale", o ibrido (e.g. 2 giocano dal mio dispositivo, altri no). Per il prototipo va bene anche me contro un numero di AI configurabile (la AI deve avere 3 livelli di difficoltà, ma per il prototipo basta quella "normale")
2. Durata: la durata di 45 minuti è indicativa: potrebbe durare di piu o di meno, non poniamoci limiti. se il dado è da 6, 30 caselle mi paiono poche. con 50 caselle la partita dura poco, ma va bene per il nostro prototipo
3. Attributi: predisponiamo il motore per lavorare con gli attributi su un po tutto (il player loop, gli attori, il gameloop, la timeline, tutto) però per ora possiamo anche inserire solo i soldi sul player
4. Imprevisti: falli tutti. Testi e contenuti puoi inventarli. Per la "baseline" openoca, prendi un classico gioco dell'oca
5. Camera: la prima cosa. LA camera libera andrebbe bene, ma per ora facciamola comunque fissa su un certo punto. Se cominci a ruotare, fai apparire qualcosa tipo "torna velocemente al focus"
6. Slice: partita completa
Rule: ricordati di fare tutto sotto classi di test, sempre. DOBBIAMO lavorare con le classi di test per evitare regressioni
Build: A — in src/ TypeScript con test Vitest per ogni parte della logica

**Pitch:** Un gioco dell'oca 3D da browser dove ogni casella può scatenare un imprevisto, e una timeline di eventi ti mostra chi muove, cosa sta succedendo e cosa arriverà.

**Genre:** gioco da tavolo digitale (gioco dell'oca + imprevisti alla Monopoli)

**Controls:** mouse o tocco: "Tira il dado" e le scelte degli imprevisti sono pulsanti; Spazio/Invio tira il dado; trascinare ruota la camera, e appare "Torna al focus" *(inferred (strong))*

**Question:** gli imprevisti, il denaro e la timeline rendono divertente tirare il dado per un'intera partita?

**Hooks:** il regista globale e la timeline di eventi visibile; caselle e imprevisti definiti come dati di un pack

**Intent:**

## Look and references
- Look: diorama pastello alla For the King: tabellone a terra in un piccolo mondo 3D low-poly, colori pastello, modelli semplici ma belli, luce calda del sole e ombre morbide finte; ogni giocatore ha un colore base ripetuto su pedina, timeline e card; caselle speciali riconoscibili da forma e colore (oca, ponte, locanda, pozzo, labirinto, prigione, scheletro); pedine come piccoli personaggi stilizzati placeholder, ognuno con la sua silhouette; every figure drawn, no emoji, no plain circles.
- References: For the King (stile pastello e tabellone 3D), il gioco dell'oca classico (percorso e caselle).
- View: 3D · Camera: fissa su punti focali, segue al centro la pedina di turno; trascinando ruota, e compare "Torna al focus".

## First minute
Si sceglie il numero di avversari AI (default 3) e si parte. La camera inquadra la tua pedina alla partenza; la timeline in basso mostra i turni in arrivo, ognuno col colore del giocatore. Premi "Tira il dado": il dado rotola, la pedina salta casella per casella, la camera la segue. Gli AI muovono a loro volta, ognuno evidenziato nella timeline. Entro il primo minuto qualcuno atterra su un'oca e vola avanti, poi arriva il primo imprevisto: una card con due scelte, e i soldi cambiano.

## Challenge
Dalla 2ª-3ª rotazione di turni arrivano le prime caselle negative (labirinto, locanda, pozzo) e imprevisti che costano soldi. Con i soldi sotto zero si va in bancarotta: si torna alla partenza con il denaro iniziale *(guessed)*. Lo scheletro alla casella 58 rimanda alla 1. L'arrivo va centrato esatto: se sfori, rimbalzi indietro. La partita si vince arrivando primi alla 63.

## Core loop
- Il regista mette in timeline il player loop di turno; tocca a te o a un AI.
- Tiri il dado (1-6) e la pedina avanza; la casella applica il suo effetto (oca, ponte, avanza, retrocedi, ritira, soldi, imprevisto, fermo).
- Gli imprevisti danno testo o una scelta con conseguenze su soldi e posizione.
- Il regista passa al loop successivo, finché qualcuno arriva alla fine.

## Goal & fail state
- Vince chi arriva primo alla casella finale con un tiro esatto. Non c'è eliminazione: la bancarotta (soldi sotto zero) rimanda alla partenza *(guessed)*.

## Features
- [ ] Regista globale: global loop ordinato che esegue un local loop alla volta (player loop + eventi casuali del regista)
- [ ] Timeline orizzontale in basso (a sinistra su mobile), colori e icone per loop, card al tocco
- [ ] Tabellone classico da 63 caselle definito come dati di un pack `openoca` *(inferred (strong))*
- [ ] Tipi di casella: oca, ponte, locanda, pozzo, labirinto, prigione, scheletro, avanza X, retrocedi X, ritira il dado, soldi ±, imprevisto
- [ ] Imprevisti: testo semplice e scelta a due opzioni con conseguenze, rivolti al giocatore di turno o a tutti
- [ ] Attributi generici su ogni entità (giocatore, regista, timeline); per ora solo i soldi sul giocatore
- [ ] Tu contro N AI configurabili (1-5) a livello "normale"; camera fissa che segue, con "Torna al focus"

## Your systems
- regista globale e loop a eventi · in the slice
- timeline con card · in the slice
- caselle configurabili dall'oca master · in the slice
- imprevisti · in the slice
- attributi su tutto · thin stand-in
- AI con 3 livelli di difficoltà · thin stand-in
- multiplayer locale / ibrido · later
- multiplayer P2P · later
- resource pack da URL · later
- map rotation · later
- camera libera · thin stand-in
- ciclo giorno/notte · later
- modalità endless · later
- spettatore · later

## Keep
-

## Avoid
- niente script nei pack: solo dati
- niente simulazione complessa
- non copiare For the King: solo lo stile pastello come riferimento

## Out of scope
- multiplayer locale/ibrido: grow it
- multiplayer P2P online, spettatore: needs a server
- resource pack da URL, map rotation: grow it
- AI facile e difficile: add it as a feature
- ciclo giorno/notte, endless, stacchi di camera: add it as a feature
- modelli Meshy: change it after play (placeholder ora)

## Build order
1. La partita completa contro gli AI: regista + timeline + tabellone classico + caselle + imprevisti + soldi, dalla partenza alla vittoria.
2. Card della timeline e "Torna al focus".
3. Lucidatura del look pastello.

---
**Kill condition:** se dopo due giri di modifiche tirare il dado resta noioso anche con gli imprevisti.

**Who it's for / what they feel:** amici che vogliono ridere degli imprevisti in una serata.

**Games you love / don't:** For the King (lo stile).
