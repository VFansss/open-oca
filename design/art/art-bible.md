# Art Bible: open-oca

> **Status**: Approved
> **Owned By**: art-director
> **Last Updated**: 2026-12-05
> **Art Director Sign-Off (AD-ART-BIBLE)**: REVISED 2026-12-05 — 13 punti della revisione corretti e approvati dall'utente; budget rinviati al GDD 27

`/art-bible` writes these nine sections in this order and replaces each
section's `[To be designed]` line as that section is approved. A section still
holding its placeholder is incomplete; a later run fills only those.

## 1. Visual Identity Statement

### Regola visiva (vale per ogni tema)

> **Ogni tema è un diorama in miniatura su un tavolo: il percorso, le pedine e
> il loro colore si leggono al primo sguardo, su un telefono, a 60 fps. Tutto il
> resto è atmosfera e cede il passo.**

Se una scelta visiva è ambigua, si risponde a una domanda sola: *questa scelta
aiuta o ostacola la lettura del tabellone su un telefono?* Se la ostacola, si
cambia la scelta, mai la leggibilità.

### Principi universali

**1. Il tabellone vince sempre.** *Serve il Pilastro 1, "Un link, una partita".*
Chi entra da un link non ha tutorial, account né pazienza: deve capire in un
attimo dove si trova, dove può andare e di chi è il turno. Caselle, percorso,
pedine e colore del giocatore hanno la priorità visiva più alta in ogni tema.
Nessun elemento decorativo, effetto o scelta di palette può coprirli,
confonderli o rubare loro contrasto. Testo e icone dell'interfaccia restano ben
contrastati sia nella variante chiara sia in quella scura.
*Test: quando un elemento del tema (asset decorativo, nebbia, bloom, colore
d'ambiente) compete con una casella, una pedina o il colore di un giocatore, si
attenua, si sposta o si toglie l'elemento del tema.*

**2. Forma e luce prima, dettaglio ultimo.** *Serve il Pilastro 4, "Leggero e
bello ovunque".* Su mobile la bellezza si paga in frame, quindi si spende dove
rende di più: prima una silhouette che si riconosce da lontano, poi una luce che
crea atmosfera e racconta l'ora del giorno, per ultima la texture. La luce dà
atmosfera senza abbagliare: in modalità scura, o quando arrivano sera e notte,
la luminosità si abbassa e nessun passaggio fa un flash a schermo.
*Test: quando non è chiaro se aggiungere poligoni, texture più ricche o un
effetto, si sceglie prima una forma più semplice e una luce migliore. Se
l'effetto costa i 60 fps su mobile, su mobile si semplifica o si spegne.*

**3. Un tema cambia i dati, non le regole.** *Serve il Pilastro 5, "Il motore
serve ogni versione".* Un tema (cyberpunk, giapponese, dark fantasy, spazio) è
un pack di dati: palette, modelli del tabellone e del dado, preset di luce,
colori dell'interfaccia. Non è un'eccezione nel codice. Il pack decide l'aspetto;
la cornice del diorama, la gerarchia di lettura e il budget mobile restano gli
stessi per tutti.
*Test: quando un tema chiede qualcosa che i principi 1–2 non permettono, o che
il motore non sa fare (per esempio il neon emissivo del cyberpunk), si aggiunge
al motore una capacità generica guidata dai dati, utilizzabile da ogni tema. Mai
un caso speciale per quel tema, mai una regola universale allentata.*

**4. Solo l'evento può interrompere la lettura del tabellone.** *Serve il
Pilastro 2, "L'imprevisto fa la storia".* Imprevisti, scelte e card degli eventi
hanno il diritto di stare in primo piano sopra il tabellone, perché sono il
momento da raccontare. Nient'altro ha questo diritto: decorazioni, notifiche
secondarie ed effetti di atmosfera restano sotto.
*Test: quando un elemento vuole coprire il tabellone, lo può fare solo se è
l'evento in corso (o la sua scelta); altrimenti si sposta ai margini o si
riduce.*

### La cornice del diorama: il tavolo

Il "tavolo" è una **cornice**, non necessariamente un mobile: nel tema openoca è
un tavolo di legno, nel cyberpunk può essere un tavolo olografico, nello spazio
una piattaforma sospesa. In ogni tema la superficie su cui poggia il tabellone è
**opaca e in forte contrasto** con il tabellone e con lo sfondo: mai
trasparente o semitrasparente, perché causa urto visivo e confonde la lettura
del percorso.

### I colori dei giocatori

- Ogni tema può **ritoccare** la tavolozza dei colori dei giocatori per
  armonizzarla con la sua palette, purché restino distinti tra loro e sicuri per
  i daltonici (con un segnale di supporto oltre al colore, vedi Sezione 4).
- Il giocatore **sceglie il proprio colore** dalla tavolozza del tema.
- Fino a **12 giocatori**; **nessun colore è condiviso** tra due giocatori.
- Il **regista** ha un **grigio forte**, riservato: nessun giocatore può
  sceglierlo.

### Tema openoca (default)

Il tema di base è il **diorama pastello** in stile *For the King*. Aggiunge alle
regole universali:

- **Forme:** low-poly morbido e arrotondato, da giocattolo di legno. Leggibile
  prima che dettagliato.
- **Colore:** pastello moderatamente saturo, né slavato né acceso. Ogni
  giocatore ha un colore, sempre lo stesso su pedina, timeline e card.
- **Luce:** calda, racconta l'ora del giorno (mezzogiorno, tramonto, sera,
  mezzanotte, alba). La notte desatura e raffredda la scena; le luci locali
  (lanterne, finestre, caselle attive) la riscaldano.
- **Dado:** chiaro, effetto legno o osso di giorno, più scuro di notte, sempre
  leggibile.

### Cosa può cambiare un tema, e cosa no

> Un tema **può** cambiare palette (colori dei giocatori inclusi, entro le
> regole sopra), materiali, modelli del tabellone e del dado, preset di luce,
> ambientazione intorno al tavolo e colori dell'interfaccia (chiari e scuri).
> **Non può** cambiare la cornice del diorama su una superficie opaca, la
> priorità di lettura di percorso, pedine e colori dei giocatori, il diritto
> esclusivo dell'evento di andare in primo piano, il contrasto minimo
> dell'interfaccia, il comfort luminoso (nessun flash), il grigio riservato al
> regista né il budget dei 60 fps su mobile.

## 2. Mood & Atmosphere

### Regole di mood valide per ogni tema

- **Il mood si fa con la luce della scena, non con l'interfaccia.** Ogni stato
  si distingue per esposizione, temperatura e una luce locale; il tabellone
  resta sempre leggibile.
- **Nessun flash (Principio 2).** L'esposizione non cambia più del 30% in meno
  di 300 ms. Ogni passaggio di luce dura almeno 300 ms, con un'accelerazione
  morbida. Mai riempimenti bianchi a tutto schermo; nessun bloom satura i
  bianchi.
- **Soglia minima di lettura.** Durante una partita la luce sul tabellone non
  scende mai sotto il **55%** di quella di mezzogiorno. Ogni oscuramento si
  misura dalla luce dell'ora corrente.
  *Come si misura:* la luminanza resa di una casella crema `#f3e7cf` al centro
  del tabellone, con tutte le luci della scena accese (principale, ambiente,
  riempimento, luci locali), confrontata con la stessa casella a mezzogiorno.
  Le intensità della tabella 4d sono della **sola luce principale**: ambiente e
  riempimento coprono la differenza fino alla soglia.
- **Una sola luce protagonista per stato.** In ogni momento c'è una sola luce
  locale "che racconta": la pozza sotto la pedina attiva, la carta, la casella
  colpita.

### Stati di gioco

**Lobby / titolo**
- **Obiettivo emotivo:** l'invito. Un tavolo apparecchiato che aspetta gli
  amici: curiosità e calore, nessuna fretta.
- **Luce:** fissa a "tarda mattina", calda e morbida, poco contrasto, ombre
  corte. Non segue l'ora della partita.
- **Descrittori:** accogliente, ordinato, giocattolo, quieto.
- **Energia:** bassa-media.
- **Elemento che porta il mood:** la camera gira lenta intorno al diorama; ogni
  giocatore che entra **appare come pedina sul bordo del tavolo** con un piccolo
  saltello, nel colore e col simbolo che ha scelto.

**Turno normale (attesa del lancio)**
- **Obiettivo emotivo:** calma e attesa, con un "tocca a te" chiaro.
- **Luce:** quella dell'ora del giorno, senza modifiche. La pedina attiva sta in
  una **pozza di luce calda** (raggio circa 1,5 caselle, +15% di luminosità) ed
  è appena sollevata; le altre pedine sono alla luce d'ambiente.
- **Descrittori:** riposo, sospeso, leggibile, domestico.
- **Energia:** bassa.
- **Elemento che porta il mood:** la pozza di luce della pedina attiva, più il
  dado in primo piano nella zona azioni.

**Movimento**
- **Obiettivo emotivo:** il ritmo del gioco, contare le caselle insieme alla
  pedina.
- **Luce:** quella dell'ora del giorno. Ogni casella toccata si scalda per un
  attimo (+15% al massimo, ritorno in 250 ms); la pozza di luce segue la pedina.
- **Descrittori:** saltellante, ritmico, allegro, leggero.
- **Energia:** media.
- **Elemento che porta il mood:** il saltello con un leggero schiacciamento
  all'atterraggio e la **scia di caselle che si accendono una dopo l'altra**,
  come un conteggio.

**Imprevisto / carta a scelta (il momento del Pilastro 2)**
- **Obiettivo emotivo:** il fiato sospeso: "il momento da raccontare dopo".
- **Luce:** la scena scende del 25% (sempre sopra la soglia minima) e perde il
  30% di saturazione, con una vignetta morbida, in 400 ms. **La pedina coinvolta
  resta l'unica cosa illuminata** del tabellone; la carta sale in primo piano
  con luce propria, calda.
- **Descrittori:** teatrale, intimo, sospeso, decisivo.
- **Energia:** alta ma trattenuta.
- **Elemento che porta il mood:** la carta lavanda che sale e la pedina che
  resta l'unica illuminata.

**Evento del regista / dell'oca master**

> L'oca master che lancia eventi dal vivo è annullata (sistema 29, decisione dell'utente
> 2026-12-26): stendardo, corona e accento oro qui e nelle altre sezioni non si producono.

- **Obiettivo emotivo:** "entra in scena il narratore": cerimonioso e corale,
  riguarda tutto il tavolo e non una pedina sola. Così si distingue
  dall'imprevisto, caldo e intimo.
- **Luce:** oscuramento lieve (−15%) e la luce si **raffredda verso il grigio
  del regista**, uniforme su tutto il tavolo; nessuna pozza di luce sulle
  pedine. Per l'evento lanciato dal vivo dall'oca master si aggiunge una luce
  d'accento oro sul bordo del tavolo.
- **Descrittori:** solenne, corale, da sipario, inatteso (per l'oca master).
- **Energia:** media-alta.
- **Elemento che porta il mood:** per il regista una **carta grigia con l'icona
  del ciak** che esce dalla timeline; per l'oca master uno **stendardo grigio
  con la corona oro** (le forme sono quelle della Sezione 3).

**Trappola / penalità (pozzo, prigione, locanda, perdi turno)**
- **Obiettivo emotivo:** un "oops" ironico, mai una punizione.
- **Luce:** la casella colpita si raffredda (tinta ardesia, −20% di
  saturazione); il resto della scena non cambia.
- **Descrittori:** buffo, appesantito, breve, bloccato.
- **Energia:** un calo breve.
- **Elemento che porta il mood:** l'animazione della casella (la pedina che
  affonda nel pozzo, le sbarre che scendono, le "z" della locanda). Finché è
  bloccata, la pedina è **desaturata del 30%** con un'icona di stato sopra; il
  suo colore resta riconoscibile.

**Arrivo / vittoria e risultati**
- **Obiettivo emotivo:** la festa e lo sfogo, poi un calore che resta.
- **Luce:** in 1,5 s passa a una luce dorata calda, il momento più saturo della
  partita (+10% di saturazione, mai sopra i colori dei giocatori). Il vincitore
  sale su un podio con la propria luce; coriandoli di carta low-poly nei colori
  dei giocatori cadono lenti, senza brillare. Nella schermata dei risultati la
  luce si abbassa a una sera calda e la camera arretra sul tavolo intero.
- **Descrittori:** festoso, dorato, generoso, conclusivo.
- **Energia:** massima, poi in calo.
- **Elemento che porta il mood:** la luce oro del traguardo con i coriandoli nei
  colori dei giocatori.

**Schermate d'errore**
- **Obiettivo emotivo:** "il tavolo è in pausa": rassicura, non allarma.
- **Luce:** la scena si ferma, scende del 30% e perde il 50% di saturazione
  dietro una card calma. Nessun rosso d'allarme a tutto campo: solo un accento
  salmone sull'icona.
- **Descrittori:** sospeso, calmo, chiaro, recuperabile.
- **Energia:** bassa.
- **Elemento che porta il mood:** un'icona d'errore illustrata (una pedina
  rovesciata, un'oca assonnata) e un'azione chiara.

### Ore del giorno (tema openoca)

| Ora | Mood | Carattere della luce |
|---|---|---|
| Alba | fresco, ripartenza | luce principale rosa-pesca e bassa, ambiente fresco, contrasto basso |
| Mezzogiorno | chiarezza | luce neutra-calda e piena, ombre corte; è il riferimento (100%) |
| Tramonto | nostalgia, culmine | arancio radente, ombre lunghe, ambiente viola |
| Sera | intimità, casa | luce principale fredda e lunare; si accendono le luci locali calde (lanterne, finestre) |
| Mezzanotte | mistero raccolto | la più scura (sempre sopra la soglia minima), scena desaturata al massimo del 25%; comandano le luci locali calde |

- Il passaggio da un'ora all'altra è un'interpolazione di almeno 2 s, mai un
  salto.
- La desaturazione notturna vale per scena e ambiente, **non per pedine e
  caselle**: il loro colore si sposta al massimo del 10%.

### Tema scuro dell'interfaccia

- **Default: "segue l'ora".** L'interfaccia passa allo scuro dalla sera
  all'alba, quando la scena è già scura. Il giocatore può sempre forzare chiaro
  o scuro nelle impostazioni.
- **Scuro forzato di giorno:** la luce si abbassa e la luminosità del cielo ha
  un tetto, così un pannello scuro non si apre mai su un cielo che abbaglia. I
  valori stanno **solo** nella Sezione 4d.
- Il passaggio chiaro↔scuro dura almeno 400 ms, con dissolvenza di scena e
  interfaccia insieme.

### Temi futuri (una riga ciascuno)

- **Cyberpunk:** notte permanente; il mood lo fanno le luci locali al neon (con
  la capacità generica di emissione del motore), non il cielo.
- **Giapponese:** luce piena e giocosa da mezzogiorno perpetuo; l'energia sta
  nelle animazioni, non nella luce.
- **Dark fantasy:** contrasto più alto, braci e fiaccole come luci locali; la
  soglia di lettura resta la stessa.
- **Spazio:** sfondo stellato scuro con il tavolo-piattaforma illuminato come un
  palco; un pianeta prende il posto del sole come luce principale.

## 3. Shape Language

### Principio guida

**La forma distingue, il colore conferma.** In ogni elemento che conta (pedine,
caselle, voci della timeline) il significato si deve leggere anche in scala di
grigi. *Serve il Principio 1 (il tabellone vince) e il Pilastro 1 (si capisce
senza tutorial).*

### Pedine (gerarchia: protagonista)

**Struttura fissa in tre parti: basamento + corpo + cimiero.**
- **Basamento:** disco basso nella **variante scura** del colore del giocatore.
  Stacca la pedina da qualunque casella pastello e porta l'ombra di contatto.
- **Corpo:** cambia con l'archetipo della pedina (Sezione 5). Ogni archetipo ha
  **un solo tratto distintivo** che si legge come silhouette (cappello a punta,
  orecchie, elmo…). Nessun dettaglio sotto i 4 px a distanza di gioco.
- **Cimiero:** il **simbolo del giocatore** in rilievo, sopra la testa e rivolto
  alla camera.

**Silhouette da miniatura.** La pedina si riconosce in un riquadro di 24×24 px
sul telefono. Proporzioni: altezza circa 1,6 volte il diametro del basamento;
corpo tozzo e tondo, da pedina di legno (regola del tema openoca).

**La forma come segnale di supporto al colore.** *Superata il 2026-12-19
(decisione dell'utente: "solo colore"): i simboli dei giocatori sono stati tolti
dal gioco, l'identità è solo il colore (GDD 13, regola 6) con la pedana colorata
sotto la figura (GDD 13, regola 7). Il testo qui sotto resta come storia.*
- 12 colori non possono essere tutti distinguibili per chi è daltonico. Per
  questo **ogni colore della tavolozza è legato a un simbolo fisso**: colore e
  simbolo sono un'unica identità e il giocatore li sceglie insieme (tabella in
  Sezione 4c).
- Il simbolo compare **ovunque compaia il colore**: cimiero della pedina,
  gettone della timeline, card, coriandoli, risultati.
- I simboli sono forme piene e massicce, scelte perché le coppie di colori che
  si confondono abbiano geometrie opposte (tonda contro spigolosa): cerchio,
  quadrato, triangolo, rombo, stella, cuore, luna, goccia, fiore, fungo,
  campana, nuvola.
- **Regola:** nessun simbolo ha parti più sottili di 1/8 della sua larghezza,
  così resta leggibile a 12 px.

### Tabellone e caselle (gerarchia: secondario)

- **Tutte le caselle hanno la stessa forma**: una lastra quadrata dagli angoli
  arrotondati, perché il percorso a spirale si legga come un nastro continuo.
  Il numero è inciso in inchiostro sul bordo verso la camera.
- **Il rilievo dice se la casella è buona o cattiva**, e si legge anche in
  grigio grazie all'ombra:

  | Tipo di casella | Rilievo | Spessore |
  |---|---|---|
  | Bonus | in rilievo | +30% |
  | Neutra | piatta | normale |
  | Malus | incassata, con un bordino | −30% |
  | Bloccante (pozzo, trappola) | incassata e scura dentro | — |

  **Rilievo casella per casella** (tema openoca; un pack che aggiunge un tipo di
  casella dichiara il suo rilievo):

  | Rilievo | Caselle |
  |---|---|
  | Bonus | oca, ponte, avanti, ritira il dado, soldi +, arrivo |
  | Neutra | partenza, semplice, imprevisto (l'esito non si conosce prima) |
  | Malus | labirinto, teschio, indietro, soldi −, locanda / sosta, prigione |
  | Bloccante | pozzo, trappola |
  | Dipende dalla destinazione scritta nel pack | salto: bonus se porta avanti, malus se porta indietro |

- **Il segnaposto dice di che tipo è la casella.** È un piccolo oggetto
  low-poly sul bordo lontano dalla camera; copre al massimo il 40% della casella
  e **non supera mai la spalla di una pedina**, così non copre le pedine davanti.
  A distanza l'oggetto lascia il posto a un'icona stampata sulla faccia della
  casella.

  | Casella | Segnaposto |
  |---|---|
  | Partenza | bandierina |
  | Oca | papera bianca |
  | Ponte | arco |
  | Salto | freccia ad arco |
  | Labirinto | spirale |
  | Teschio | teschio |
  | Avanti di N | chevron in avanti + N puntini |
  | Indietro di N | chevron all'indietro + N puntini |
  | Ritira il dado | dado |
  | Soldi + | pila di monete |
  | Soldi − | borsa bucata |
  | Imprevisto | carta con "?" |
  | Locanda / sosta | casetta |
  | Prigione | sbarre |
  | Pozzo | anello di pietra |
  | Trappola | tagliola |
  | Arrivo | traguardo più grande, con corona oro |

### Ambiente (gerarchia: di supporto)

- **Ordine di lettura:** (1) la pedina attiva, (2) le altre pedine, (3) percorso
  e caselle, (4) il tavolo-cornice, (5) lo scenario intorno al tabellone.
- **Lo scenario** (alberi, casette, rocce) usa forme più tonde e semplici delle
  caselle, con meno saturazione e meno contrasto. Entro una casella di distanza
  dal percorso nessun elemento di scenario supera l'altezza di una pedina.
- **Il tavolo** è una lastra spessa e opaca con bordo smussato: una cornice
  semplice che non attira l'occhio.

### Forme dell'interfaccia

L'interfaccia **richiama il diorama**, come se fosse fatta di **pezzi da gioco
in cartone**. *Serve il Principio 3: ogni tema ritocca colori e raggi, la
grammatica resta la stessa.*

- **Angoli arrotondati:** pannelli 12 px, card 16 px; pulsanti a pillola.
- **Spessore del cartone:** un'ombra piena spostata di 3 px in basso, senza
  sfocatura, nella tinta scura del pannello. Costa poco e richiama i pezzi
  fisici. Niente vetro smerigliato né trasparenze dietro il testo.
- **Card evento:** verticale, proporzione 5:7 come una carta da gioco. Fascia
  d'intestazione nel colore della famiglia dell'evento, illustrazione al centro,
  **le due scelte come due grandi pulsanti a pillola impilati** in basso. È
  l'unico elemento che può coprire il tabellone (Principio 4).
- **Timeline: la forma di una voce dice il tipo di loop.**

  | Tipo di loop | Forma della voce | Colore e icona |
  |---|---|---|
  | Turno di un giocatore | gettone tondo | colore del giocatore + il suo simbolo |
  | Evento del pack | carta (rettangolo verticale arrotondato) | grigio regista + icona del ciak |
  | Evento dal vivo dell'oca master | stendardo (gagliardetto) | grigio regista + corona oro |

- **Zona azioni:** il pulsante principale è una pillola alta almeno 56 px; i
  secondari sono pillole da 44 px, impilati sopra il principale. Nessun pulsante
  esce dall'angolo in basso a destra.
- **Testo fluttuante sopra le pedine:** una piccola pillola color crema con, in
  ordine, segno, valore e icona dell'attributo. Mai testo libero sopra lo sfondo
  3D.

### Forme protagoniste e di supporto

- **Protagoniste:** la pedina attiva, la carta dell'imprevisto, l'arrivo. Hanno
  la silhouette più grande e le forme più rotonde e piene.
- **Di supporto:** più piccole e più basse; ripetono una variante del modulo
  base (la casella, la pillola).

### Temi futuri (una riga ciascuno)

- **Cyberpunk:** caselle a esagono smussato e cimieri come ologrammi in rilievo,
  con lo stesso schema basamento + corpo + cimiero.
- **Giapponese:** tutto ancora più tondo e gonfio (Katamari), simboli in stile
  timbro.
- **Dark fantasy:** forme spigolose e pesanti; il rilievo delle caselle si legge
  come pietra scolpita.
- **Spazio:** caselle come piattaforme fluttuanti con bordo luminoso, sempre su
  un tavolo-piattaforma opaco.

## 4. Color System

### Regola strutturale

La luminosità separa i livelli di lettura:
- **Caselle e tavolo-cornice di gioco:** pastello chiaro, luminosità L ≥ 75%
  (il tavolo è l'eccezione scura, vedi a).
- **Colori dei giocatori:** tinte medie, L tra 45% e 70%, più sature delle
  caselle.
- **Inchiostro:** L ≤ 30%.
- **Varianti scure dei giocatori:** contrasto **≥ 3:1** con la casella crema e
  con il pannello chiaro (formula in c).

Così la pedina si stacca dalla casella anche in scala di grigi: il basamento
nella variante scura garantisce lo stacco su ogni casella. Sul tavolo scuro la
pedina si legge invece dal corpo e dal cimiero nel colore pieno, che col tavolo
superano tutti 3:1.

### a) Palette principale openoca

| Ruolo | Nome | Hex |
|---|---|---|
| Superficie del tabellone, casella semplice | Crema carta | `#f3e7cf` |
| Terreno del diorama sotto il percorso | Prato salvia | `#b5d1a0` |
| Cornice-tavolo, opaca e scura per contrasto | Noce scuro, quasi ebano | `#2d1c12` |
| Sfondo a mezzogiorno | Cielo | `#cfe6f2` |
| Testo, contorni, numeri delle caselle | Inchiostro | `#3d3548` |
| Solo imprevisti | Lavanda | `#cfbfec` |
| Arrivo e vittoria | Oro festa | `#d9b44a` |

Il tavolo ebano sta tra il cielo chiaro e il tabellone chiaro: è la cornice
opaca e ad alto contrasto chiesta dalla Sezione 1. Contrasto col cielo 12,6:1,
col tabellone 13,3:1, col prato 9,8:1; ogni colore pieno dei giocatori lo supera
di almeno 3:1 (il minimo è il bordeaux, 3,2:1). Il pulsante principale
dell'interfaccia resta nocciola `#8a5a3c` (vedi e).

### b) Colori semantici

- **Bene e male non si affidano mai al solo colore.** Il valore porta sempre il
  segno (+/−) e un'icona.
  - Testo "bene": chiaro `#2f7a4a`, scuro `#7fd39a`.
  - Testo "male": chiaro `#b23a48`, scuro `#f08a96`.
- **Soldi:** icona della moneta `#e0b23a`; il numero resta in inchiostro.
- **Imprevisto:** lavanda. È il colore della storia (Pilastro 2); nessun altro
  elemento dell'interfaccia lo usa.
- **Regista:** grigio ardesia forte `#60636c`, versione chiara `#9ea2b0`.
  *(Correzione 2026-12-06: il `#5c6070` di prima misura C\* 9,8 con la
  formula D3 del GDD 2 e superava la soglia C ≤ 8 qui sotto; `#60636c` ha
  L\* 42, C\* 5,5.)*
  Sostituisce il `#8a8fa3` del prototipo, troppo bluastro e chiaro, quindi
  vicino al blu e al viola dei giocatori. Il grigio è riservato e **quasi privo
  di saturazione** (C ≤ 8), mentre ogni colore dei giocatori ha C ≥ 35.
- **Oca master:** grigio del regista con un accento **oro** `#c9a23a` (corona,
  bordo dello stendardo). Mai un riempimento pieno d'oro, così non si confonde
  col giallo dei giocatori; si riconosce dalla forma a corona.

**Caselle per famiglia.** Il colore conferma; segnaposto e rilievo (Sezione 3)
identificano.

| Famiglia | Casella | Hex | Note |
|---|---|---|---|
| Neutre | partenza | `#e9d9b5` | |
| | semplice | `#f3e7cf` | |
| | oca | `#fbf6ec` | |
| Arrivo | arrivo | `#f1cf6b` | |
| Avanti | avanti | `#c4e6c5` | |
| | ritira il dado | `#dfe8a6` (pistacchio) | il `#f6dc95` del prototipo si confondeva con soldi+ e arrivo |
| Indietro | indietro | `#f2bdb4` | |
| | teschio | `#faa89e` | più intenso di "indietro", distinto da soldi − |
| Teletrasporto | ponte, salto, labirinto | `#b9d7ec` | nuovo colore di famiglia |
| Soldi | soldi + | `#f5dc86` | |
| | soldi − | `#eab0a6` | |
| Imprevisto | imprevisto | `#cfbfec` | |
| Perdi turni | locanda, sosta | `#ecc49c` | |
| | prigione | `#c4b9cc` | |
| Bloccanti | pozzo, trappola | `#a9c1d3` | |

### c) Tavolozza dei 12 giocatori (openoca)

**La variante scura è una formula, non una scelta a occhio:**
`scuro = mix(colore, #2b2433, 35%)`. Si usa per basamento, contorni, l'anello
della timeline e il lato in ombra. Ogni tema applica la stessa formula al
proprio inchiostro.

**Regola:** il colore del giocatore non si usa mai come colore del testo. I
nomi sono in inchiostro accanto al gettone colorato; la variante scura deve solo
raggiungere un contrasto di 3:1 per le parti grafiche.

| # | Colore | Hex | Scuro | Simbolo |
|---|---|---|---|---|
| 1 | Rosso corallo | `#e06070` | `#a14b5b` | cuore |
| 2 | Blu | `#5a8ad8` | `#4a669e` | rombo |
| 3 | Giallo senape | `#b0a010` | `#81751c` | stella |
| 4 | Verde | `#5cb874` | `#4b845d` | triangolo |
| 5 | Viola | `#9470d4` | `#6f559c` | luna |
| 6 | Arancio | `#f09050` | `#ab6a46` | cerchio |
| 7 | Azzurro ciano | `#009cc4` | `#0f7291` | goccia |
| 8 | Rosa | `#e080b0` | `#a16084` | fiore |
| 9 | Lime | `#7fa83a` | `#627a38` | fungo |
| 10 | Marrone | `#b07a50` | `#815c46` | quadrato |
| 11 | Bordeaux | `#b04c70` | `#813e5b` | campana |
| 12 | Menta | `#3fa88a` | `#387a6c` | nuvola |

Verifica (2026-12-05): tutti i 12 colori stanno nella fascia L* 45–70 e
C* ≥ 35; ogni variante scura supera 3:1 sulla casella crema e sul pannello
chiaro; la coppia più vicina ha ΔE 20,9.

- **Coppia fissa:** colore e simbolo si scelgono insieme (Sezione 3).
- **Ordine:** i primi 6 sono i più distinti tra loro e sono l'ordine di
  assegnazione automatica (IA, peer online). Gli umani scelgono liberamente tra i
  colori ancora liberi.
- I primi sei restano vicini come tinta al prototipo, ma più saturi e più scuri,
  così le pedine non si perdono sulle caselle pastello. Giallo e azzurro sono
  diventati senape e ciano per rientrare nella fascia: meno pastello, ma
  leggibili e lontani dall'oro della vittoria.
- **Esclusi** dalla tavolozza: grigi, bianco, nero e qualunque colore con C < 30
  (riservati al regista e alla cornice), e i gialli troppo vicini all'oro della
  vittoria.

### d) Temperatura per ora del giorno (openoca)

| Ora | Luce principale (colore, intensità) | Ambiente | Cielo |
|---|---|---|---|
| Alba | `#ffd6b8`, 0,80 | `#c8d4ec` | `#f6d9cf` → `#cfe0f0` |
| Mezzogiorno | `#fff4e0`, 1,00 | `#e6eef5` | `#cfe6f2` |
| Tramonto | `#ffb27a`, 0,85 | `#b9a6d0` | `#f4c3a0` → `#b9a6d0` |
| Sera | `#9fb0d8`, 0,60 | `#6f7aa0` | `#4a5680` |
| Mezzanotte | `#8090c0`, 0,45 | `#4a5275` | `#232a45` |

- **Luci locali** (lanterne, finestre): `#ffc070`, accese da sera ad alba.
- Le pedine hanno una luce di riempimento dall'alto che tiene la luce totale su
  di loro sopra la soglia minima (Sezione 2).
- Le intensità della tabella sono della **sola luce principale**; la soglia del
  55% (Sezione 2) si misura sulla luce totale.
- **Scuro forzato di giorno** (unico punto in cui stanno questi valori):
  intensità della luce principale ×0,75 e cielo limitato a una luminanza
  relativa ≤ 0,35 (per esempio il cielo di mezzogiorno diventa `#90a0a9`,
  luminanza 0,339).

### e) Palette dell'interfaccia

| Ruolo | Chiaro | Scuro |
|---|---|---|
| Sfondo pannello | `#fffaf2` | `#2a2433` |
| Pannello secondario / timeline | `#f3ead9` | `#352e40` |
| Bordo e spessore del cartone | `#e2d5bd` | `#4a4157` |
| Testo principale | `#3d3548` (circa 11:1) | `#f3ead9` (circa 13:1) |
| Testo secondario | `#6b6175` (circa 5,8:1) | `#b9aec6` (circa 7:1) |
| Pulsante principale (sfondo / testo) | `#8a5a3c` / `#fffaf2` (circa 5,8:1) | `#d9a670` / `#2a2433` |
| Disattivato | `#c9bfb0` | `#5a5066` |
| Anello di focus | `#3d3548` | `#f3ead9` |
| Velo dietro la card evento | `#3d3548` al 45% | `#0a0810` al 55% |

**Contrasto minimo, obbligatorio in ogni tema e in entrambe le varianti:** WCAG
AA, **4,5:1** per il testo e **3:1** per icone e parti grafiche
dell'interfaccia (bordi, anelli, gettoni) rispetto al loro sfondo. Ogni pack di
tema va verificato contro questa tabella prima di essere accettato.

- Il **bordo e lo spessore del cartone** sono decorativi: non separano
  componenti né portano informazione, quindi sono esenti dal 3:1. Un pulsante
  raggiunge il 3:1 col suo **riempimento**, non col bordo.

### f) Evidenziazione nella timeline

**Regola: due superfici dello stesso colore di giocatore non si toccano mai.**

Il gettone attivo:
- conserva il proprio disco colorato con il simbolo;
- cresce a 1,25×, si solleva di 4 px e prende un'ombra di cartone più marcata;
- è circondato da un **anello neutro** di 2 px nel colore del pannello;
- fuori da questo ha un **anello di 3 px nella variante scura** del giocatore.

Il collegamento col giocatore, senza sovrapporre i colori:
- sotto il gettone c'è una **linguetta** (una tacca corta) nel colore pieno del
  giocatore, separata dal gettone da 2 px di pannello;
- il segmento di timeline del loop in corso è colorato nella variante scura al
  25%.

Lo sfondo della voce attiva **non si riempie mai** col colore del giocatore. Lo
stesso schema vale per le card e per il testo fluttuante.

### g) Sicurezza per daltonici

**Coppie a rischio nella tavolozza dei 12:**

| Tipo di daltonismo | Coppie |
|---|---|
| Protanopia e deuteranopia | rosso/verde/marrone/arancio, verde/lime, rosa/azzurro, bordeaux/marrone |
| Tritanopia | blu/verde, azzurro/menta, giallo/rosa, lime/giallo |
| Con tutti i tipi | blu/viola |

**Segnali di supporto obbligatori, sempre attivi e non disattivabili:**
- **Giocatori:** il simbolo fisso del colore su pedina, timeline, card e
  risultati, più l'iniziale del nome sul gettone nella lista giocatori. Le
  coppie a rischio hanno simboli di geometria opposta (tabella in c).
- **L'iniziale sul gettone** sta sempre su un **dischetto neutro**, uguale per
  tutti i 12 colori: dischetto `#fffaf2` con iniziale in inchiostro
  nell'interfaccia chiara, dischetto `#2a2433` con iniziale crema in quella
  scura. Così il contrasto non dipende dal colore del giocatore.
- **Caselle:** segnaposto più rilievo (in rilievo, piatta, incassata); il colore
  della famiglia è solo una conferma.
- **Bene/male, soldi:** segno + o −, icona dell'attributo e direzione
  dell'animazione (sale o scende).
- **Regista e oca master:** la forma della voce in timeline (carta, stendardo) e
  l'icona (ciak, corona), non il grigio.

### h) Temi futuri

**Regole che ogni palette di tema deve rispettare:**
1. 12 colori dei giocatori con L tra 45% e 70% e C ≥ 35, distinti tra loro,
   ciascuno col suo simbolo (il tema può ridisegnare lo stile del simbolo, non
   cambiarne la forma).
2. Caselle con L ≥ 75% oppure ≤ 30% (contrasto invertito per i temi scuri), mai
   nella fascia media dei giocatori.
3. Un grigio del regista con C ≤ 8, escluso dalla tavolozza dei giocatori.
4. Cornice opaca con contrasto ≥ 3:1 sia col tabellone sia con lo sfondo.
5. Interfaccia chiara e scura che rispetta la tabella dei contrasti in (e).
6. Variante scura dei giocatori ottenuta con la formula in (c), applicata
   all'inchiostro del tema.

**Direzione per tema:**
- **Cyberpunk:** caselle grafite scure, giocatori in neon saturi (con la
  capacità generica di emissione), magenta e ciano come accenti d'ambiente e mai
  come colore del regista.
- **Giapponese:** carta di riso e lacca, giocatori come caramelle vivaci
  (Katamari), rosso e oro come colori festivi.
- **Dark fantasy:** pietra, bronzo e muschio con poca saturazione; i giocatori
  sono stendardi saturi che emergono dal buio.
- **Spazio:** blu notte profondo e nebulose desaturate dietro, caselle chiare
  come piattaforme, giocatori in tinte pulite da segnale.

## 5. Character Design Direction

### Chi sono i personaggi

In open-oca i personaggi sono **solo le pedine dei giocatori**: sul tabellone
non ci sono nemici né png. Il regista e l'oca master non hanno un corpo:
esistono nell'interfaccia (grigio, ciak, corona). Gli spettatori non compaiono in
3D, così il tabellone resta pulito (Principio 1).

### Identità e personaggio sono due cose distinte

- **L'identità** è il **colore** (Sezione 4c; il simbolo è stato tolto il
  2026-12-19): unico in partita, dice *chi* è il giocatore.
- **Il personaggio** è l'archetipo della pedina: dice *chi interpreta*. Due
  giocatori possono scegliere lo stesso archetipo; li distinguono colore e
  simbolo.

*Serve il Pilastro 1: un giocatore si ritrova al primo sguardo dal suo colore e
dal suo simbolo, qualunque personaggio abbia scelto.*

### Archetipi del tema openoca

Sei archetipi, ciascuno con **un solo tratto distintivo** di silhouette:

| Archetipo | Tratto distintivo |
|---|---|
| Cavaliere | elmo con pennacchio |
| Maga | cappello a punta alto |
| Contadina | cappello di paglia a tesa larga |
| Mercante | cilindro |
| Esploratrice | zaino tondo sulla schiena |
| Monaco | cappuccio a punta morbida |

- Il Mercante sostituisce il "Re" del prototipo: la **corona** è riservata
  all'oca master e all'arrivo (Sezione 4b) e nessuna pedina la porta.
- Due archetipi non usano mai la stessa zona per il tratto distintivo (testa
  alta, testa larga, schiena…): si riconoscono in silhouette nera a 24 px.
- Ogni tema definisce **almeno 6 archetipi** con la stessa struttura basamento +
  corpo + cimiero (Sezione 3); il tema ne cambia l'aspetto, non la struttura.

*Test: quando due archetipi si somigliano in silhouette nera a 24 px, si cambia
il tratto distintivo di uno dei due, non si aggiunge dettaglio.*

### Pedine e segnaposto: come si distinguono a colpo d'occhio

- **Pedine:** hanno sempre basamento scuro e cimiero col simbolo; sono le uniche
  figure che si muovono.
- **Segnaposto delle caselle** (oca, teschio, monete…): non hanno mai basamento
  né cimiero, sono più bassi della spalla di una pedina e restano fermi (al
  massimo un'animazione ciclica lenta, come il fumo della locanda).

### Posa ed espressione: un giocattolo rigido

- Le pedine **non hanno espressioni facciali** (al massimo due punti per gli
  occhi) e **non hanno ossa animate**.
- L'emozione è **movimento di tutto il pezzo**, come un giocattolo mosso da una
  mano:

  | Momento | Movimento |
  |---|---|
  | Movimento sul percorso | saltello con schiacciamento all'atterraggio |
  | Attesa del proprio turno | oscillazione lenta, solo per la pedina attiva |
  | Trappola, pozzo, prigione | affonda e trema, poi resta desaturata (Sezione 2) |
  | Bancarotta | piccolo afflosciamento, si rialza schiacciata |
  | Vittoria | salto con giravolta sul podio |

- Ogni movimento rispetta la regola del movimento ridotto (Sezione 7): con il
  movimento ridotto attivo si sostituisce con uno spostamento semplice.

*Serve il Pilastro 4: pezzi statici animati per trasformazione costano poco, e
vanno d'accordo con modelli generati (Meshy) senza rig.*

### Dettaglio alla distanza di gioco

- **Vicino** (camera di gioco che segue la pedina): il tratto distintivo e il
  simbolo in rilievo si leggono.
- **Lontano** (panoramica, risultati, telefono in verticale): il corpo si
  semplifica e il simbolo del cimiero diventa un'**icona piatta sempre rivolta
  alla camera**, così l'identità resta leggibile.
- **Nessun dettaglio sotto i 4 px** alla distanza di gioco: se non si vede, non
  si modella.

## 6. Environment Design Language

### Architettura e cultura (tema openoca)

**Un borgo di campagna italiano, in versione giocattolo.** Il gioco dell'oca
nasce in Italia nel Rinascimento, e le sue caselle classiche (ponte, locanda,
pozzo, labirinto, prigione, teschio) vengono da quel mondo. Lo scenario continua
quell'iconografia: case in pietra chiara con tetti in coppi, cipressi e ulivi
tondeggianti, un ponte in pietra, una torretta per la prigione, un pozzo con la
carrucola. Tutto è low-poly morbido, senza dettaglio realistico: sono **edifici
da plastico**.

*Test: quando un oggetto di scenario è ambiguo tra "realistico" e "da
plastico", vince la versione da plastico: meno facce, forme più tonde.*

### Superfici: colori pieni, non PBR

- **Ogni faccia ha un colore pieno della palette** (flat shading). La luce
  (Sezione 2) fa il lavoro che altrove fa la texture. *Serve il Principio 2 e il
  Pilastro 4.*
- Al massimo **una piccola texture-palette condivisa** per tutto il tema; niente
  texture dipinte per singolo oggetto, niente mappe di dettaglio.
- I modelli generati (Meshy) arrivano con texture realistiche: vanno **riportati
  alla palette** del tema. Il come è in Sezione 8.

### Densità degli oggetti, per fascia

| Fascia | Cosa ci può stare |
|---|---|
| Percorso | solo caselle e segnaposto |
| Bordo del percorso (entro 1 casella) | solo oggetti bassi, sotto l'altezza di una pedina: fiori, sassi, steccati |
| Centro della spirale | un solo protagonista: il traguardo (torre con la corona oro) |
| Margini del tavolo | scenario a **gruppi** di 3-5 oggetti (alberi più una casetta), mai distribuiti in modo uniforme; spazi vuoti tra un gruppo e l'altro |
| Oltre il tavolo | sfondo morbido e poco saturo, a bassa densità, che sfuma nella luce del cielo |

*Test: quando non è chiaro se aggiungere un oggetto, lo si aggiunge solo a un
gruppo già esistente ai margini del tavolo, mai nelle prime tre fasce.*

### Lo scenario racconta il viaggio, senza testo

- **Tappe lungo la spirale:** alla partenza il borgo e le case; a metà campagna,
  bosco e fiume col ponte; verso la fine un terreno più selvatico (labirinto di
  siepi, teschio) prima della torre del traguardo. Così ci si accorge di essere
  avanti o indietro guardando cosa c'è intorno.
- **I segnaposto raccontano da soli:** la locanda fuma dal camino, il pozzo ha la
  carrucola, le monete brillano piano (senza bagliore).
- **L'ora del giorno si vede negli oggetti:** finestre e lanterne si accendono
  dalla sera all'alba (Sezione 4d).

### Pedine e ambiente si leggono una sull'altro

- Lo scenario è meno saturo e più chiaro dei colori dei giocatori.
- Il basamento scuro stacca ogni pedina dalla casella.
- Nessun oggetto di scenario usa uno dei 12 colori dei giocatori o il grigio del
  regista.

### Temi futuri

Stesse cinque fasce, architettura diversa: **cyberpunk** un quartiere di torri e
insegne; **giapponese** un villaggio con santuario e ciliegi; **dark fantasy**
rovine e foresta; **spazio** asteroidi e stazioni. Il tema cambia gli oggetti, le
fasce restano.

## 7. UI/HUD Visual Direction

### Vista artistica

**HUD sullo schermo, pochi elementi nel mondo.** Quasi tutta l'interfaccia sta
sullo schermo ed è fatta di **pezzi di cartone** (Sezione 3). Nel mondo 3D ci
sono solo:
- le **pillole dei valori** sopra le pedine ("−3 [icona casella]", "+50
  [moneta]");
- la **pozza di luce** sotto la pedina attiva;
- il **dado 3D**, lanciato sul tavolo accanto alla pedina attiva. È un asset del
  tema (Sezione 8); il risultato è ripetuto nella zona azioni, perché su telefono
  il dado sul tavolo può essere piccolo.

**Tipografia.** Una sola famiglia arrotondata e amichevole, con numeri molto
chiari: **Nunito** (licenza OFL), ospitata dentro il gioco (nessuna chiamata a
servizi esterni, Pilastro 1), pesi 400, 700 e 800. Dal 2026-12-27 la usano la
scelta modalità, la lobby e il
menu principale (titolo sul coperchio a 900, eccezione: è una scritta da scatola; la scatola è
spessa 5 px, i pulsanti principali 4, e un pulsante premuto scende del proprio spessore); un tema con un carattere suo tiene il
suo. Il resto dell'interfaccia passa a Nunito dopo il sì dell'utente.

**Foto dei tavoli.** Le immagini delle modalità non si disegnano: le scatta il gioco
sul tavolo vero, col tema e l'ora del momento (GDD 31 regola 1b).

| Uso | Dimensione | Peso |
|---|---|---|
| Titolo della card | 22–26 px | 800 |
| Testo della card | 18 px (16 su telefono) | 400 |
| Interfaccia (pulsanti, lista giocatori) | 16 px | 700 |
| Etichette non essenziali ("ORA", "FUTURO", suggerimenti tasti) | 12 px, maiuscoletto | 700 |

**Icone.** Forme piene e arrotondate con contorno d'inchiostro di 2 px, come
gettoni. I 12 simboli dei giocatori sono gli stessi del 3D.
**Regola:** le icone degli attributi non riusano mai i simboli dei giocatori.
- **Vita:** ampolla (il cuore è il simbolo del giocatore 1).
- **Soldi:** moneta. **Fortuna:** quadrifoglio. **Posizione:** una casella col
  numero.

**Timeline.** Gettoni, carte e stendardi come in Sezione 3, con l'evidenziazione
della Sezione 4f.
- Sopra la voce corrente l'etichetta **ORA**; sopra le successive l'etichetta
  **FUTURO** con una sottile staffa che le abbraccia. Etichette da 12 px in
  maiuscoletto, nel colore del testo secondario: discrete ma inequivocabili.
- Le voci passate sono al 50% di opacità.

**Popup che avanzano da soli.**
- Lungo il bordo inferiore del popup una **barra di 4 px** si riempie da
  sinistra a destra; quando arriva al 100% si va avanti.
- Il pulsante **"Salta"** compare in **due punti**: in basso a sinistra del
  popup e come primo pulsante della pila nella zona azioni. Anche un **tocco
  breve sulla card** salta (solo per i popup che avanzano da soli, mai per le
  card con una scelta).
- **Colore del "Salta":** pieno, nella **variante scura** del colore
  dell'evento, con testo crema `#fffaf2`. Se il contrasto è sotto 4,5:1, il
  fondo si scurisce ancora verso l'inchiostro del tema a passi del 5% finché lo
  raggiunge. Il calcolo è automatico e vale per ogni tema. Valori per openoca:

  | Giocatore | Variante scura | Fondo del pulsante | Contrasto |
  |---|---|---|---|
  | Corallo | `#a14b5b` | `#a14b5b` | 5,5:1 |
  | Blu | `#4a669e` | `#4a669e` | 5,5:1 |
  | Giallo senape | `#81751c` | `#7d711d` | 4,8:1 |
  | Verde | `#4b845d` | `#497f5b` | 4,5:1 |
  | Viola | `#6f559c` | `#6f559c` | 5,8:1 |
  | Arancio | `#ab6a46` | `#9e6344` | 4,7:1 |
  | Azzurro ciano | `#0f7291` | `#0f7291` | 5,3:1 |
  | Rosa | `#a16084` | `#9b5d80` | 4,7:1 |
  | Lime | `#627a38` | `#627a38` | 4,6:1 |
  | Marrone | `#815c46` | `#815c46` | 5,7:1 |
  | Bordeaux | `#813e5b` | `#813e5b` | 7,3:1 |
  | Menta | `#387a6c` | `#387a6c` | 4,8:1 |

  Per gli eventi del regista e dell'oca master il fondo è il grigio del regista
  `#60636c` (5,8:1 con il testo crema).

**Card evento.** Verticale 5:7 su desktop e su telefono in verticale; **su
telefono in orizzontale si gira in 7:5**, con il testo a sinistra e le due
scelte impilate a destra.

**Zona azioni.** Il pulsante principale (pillola alta almeno 56 px) sta in basso
a destra; i pulsanti per andare avanti si **impilano sopra di lui dal basso
verso l'alto** (pillole da 44 px). È l'unico posto dello schermo dove si preme
per far avanzare la partita, oltre al "Salta" del popup.

**Animazioni da cartone.** Le card entrano girandosi (250 ms, leggero
rimbalzo); i pulsanti premuti scendono di 2 px e l'ombra si accorcia; i toast
salgono dal basso. **Nell'interfaccia** nessuna animazione in loop continuo.
Nel mondo 3D sono ammesse animazioni lente e cicliche (l'oscillazione della
pedina attiva, il fumo della locanda, il luccichio delle monete), che con il
movimento ridotto attivo si fermano.

**Disposizione.**

| Elemento | Desktop e tablet | Telefono in verticale |
|---|---|---|
| Timeline | in basso al centro | verticale a sinistra |
| Zona azioni | in basso a destra | in basso a destra |
| Giocatori | in alto a destra, lista completa | giocatore attivo più un contatore, lista a richiesta |
| Toast | in alto al centro | in alto al centro |
| Card evento | al centro | al centro |

### Vista UX

1. **Leggibilità.** La card evento è l'unica cosa che copre il tabellone
   (Principio 4) e la zona azioni è sempre nello stesso posto: il giocatore sa
   dove guardare e dove premere.
2. **Tempo regolabile (WCAG 2.2.1).** L'avanzamento automatico deve essere
   regolabile:
   - tenendo premuta la card, o con il focus su di essa, la barra **si ferma**;
   - il turbo la accelera (sistema 30);
   - nelle impostazioni c'è "**aspetta sempre me**", che spegne l'avanzamento
     automatico.
   Il tocco breve sulla card salta, la pressione lunga la ferma: le due azioni
   si distinguono dalla durata (sotto/sopra 300 ms).
3. **Dimensione minima.** Il testo che il giocatore deve leggere per decidere
   non scende mai sotto i 16 px, nemmeno su telefono. Le etichette da 12 px sono
   ammesse solo per elementi non essenziali. Il testo scala dal 100% al 150%
   (sistema 24).
4. **Tastiera e gamepad.** Ogni pulsante mostra il suo tasto ("Spazio", "1",
   "2"); quando si usa un gamepad, i tasti diventano i pulsanti del gamepad.
   L'anello di focus è quello della Sezione 4e.
5. **Feedback.** Ogni cambio di valore ha la sua pillola con icona sopra la
   pedina e una riga nella timeline: il giocatore sa sempre cosa è successo e
   perché.
6. **Movimento ridotto.** Con il movimento ridotto attivo, card, saltelli e
   rimbalzi diventano dissolvenze brevi; le pedine si spostano senza saltelli
   (Sezione 5).

### Conflitti e decisioni

| Conflitto | Vista artistica | Vista UX | Decisione (2026-12-05) |
|---|---|---|---|
| Dove sta "Salta" | in basso a sinistra del popup | tutti i pulsanti per avanzare nella zona azioni, un solo punto da ricordare | **Entrambi**, più il tocco breve sulla card |
| Colore di "Salta" | colore dell'evento | il colore pieno dei giocatori non regge il testo (es. bianco su `#5a8ad8` ≈ 3,6:1) | **Variante scura piena**, scurita in automatico fino a 4,5:1 |
| Card su telefono in orizzontale | carta verticale 5:7 | in ~360 px di altezza non ci sta senza scorrere | **Si gira in 7:5** in orizzontale |

## 8. Asset Standards

### Vista artistica

**Formati.**

| Tipo | Formato |
|---|---|
| Modelli 3D | glTF 2.0 binario (`.glb`) |
| Texture-palette | PNG |
| Icone dell'interfaccia | SVG |
| Font | woff2 |

**Nomi.** Minuscolo con trattini bassi, `[categoria]_[nome]_[variante]`:
`pawn_knight.glb`, `marker_well.glb`, `prop_cypress_a.glb`, `die_default.glb`,
`palette_openoca_256.png`, `icon_coin.svg`. Struttura:
`assets/openoca/themes/<tema>/{pawns,markers,props,dice,ui}/`.

**Texture.** **Una texture-palette 256×256 per tema**, condivisa da tutti i suoi
modelli. Niente texture per singolo oggetto; i punti del dado sono geometria, non
texture.

**Dado.** `die_<tema>.glb`, un cubo dagli spigoli arrotondati di lato **0,35
unità**, con i punti in **geometria** (incavi), mai in texture. Usa la
texture-palette del tema. La variante notturna non è un secondo modello: si
ottiene con i parametri del materiale nel pack del tema (tinta e luminosità per
ora del giorno). Il bagliore al neon dei temi che lo chiedono passa dalla
capacità generica di emissione del motore (Principio 3). Il dado si ferma
sempre sulla faccia decisa dal regista (Conflitto A).

**Icone dell'interfaccia.** SVG su griglia **24×24**, contorno d'inchiostro di
**2 px**, forme piene e arrotondate (Sezione 7), area utile 20×20 con 2 px di
margine. Devono restare leggibili a 12 px, con la regola dell'1/8 della Sezione
3: nessuna parte più sottile di 1/8 della larghezza dell'icona. Nome
`icon_<nome>.svg`.

**Livelli di dettaglio (LOD).**

| Categoria | Livelli |
|---|---|
| Pedine | 2: vicino; lontano con corpo semplificato e simbolo come icona piatta rivolta alla camera (Sezione 5) |
| Segnaposto delle caselle | 2: oggetto vicino; icona stampata sulla casella da lontano (Sezione 3) |
| Scenario | 1 (già semplice) |

**Esportazione.**
- **1 unità = la larghezza di una casella.** Asse Y in alto.
- Pedine: guardano verso +Z; origine al centro del basamento, a terra;
  basamento di diametro 0,5 unità, altezza 0,8 (proporzione della Sezione 3).
- Segnaposto e scenario: origine al centro della base, a terra.

**Provenienza e licenze.** Ogni file in `assets/openoca/` ha la sua voce in
`assets/provenance.yaml` (origine, strumento, licenza, data). La licenza dei
modelli generati con Meshy va verificata prima di pubblicarli come asset liberi.

### Vista tecnica

**Budget: non ancora fissati.** Né `project.yaml` né
`.claude/docs/technical-preferences.md` stabiliscono un budget di prestazioni.
Questa sezione non inventa numeri: sono **da fissare nel GDD 27 (Prestazioni e
budget mobile)** con misure su dispositivi veri:

- triangoli per categoria (pedina, segnaposto, oggetto di scenario, dado);
- draw call per frame;
- memoria per le texture;
- numero di luci locali reali e di luci con ombra.

**Dispositivi di riferimento per il benchmark** (forniti dall'utente): OnePlus
Nord 2 (telefono) e Retroid Pocket 6 (console portatile Android, con gamepad).

**Regole che valgono senza numeri.**
- **Un solo materiale per tema** (la texture-palette). Permette di unire lo
  scenario fermo in pochi oggetti e ridurre le draw call; il prezzo è che uno
  scenario unito non si nasconde pezzo per pezzo, cosa che su un tabellone
  piccolo conta poco.
- **Caselle e alberi ripetuti si disegnano in istanza** (un modello, molte
  copie, una chiamata). *Non verificato: il riferimento del motore in
  `docs/engine-reference/web/` non copre il disegno in istanza.*
- **Le pedine restano oggetti separati** perché si muovono; al massimo 12.
- **Ombre:** tipo `PCFShadowMap` (in three.js r182 `PCFSoftShadowMap` è
  deprecato su `WebGLRenderer`, fonte `threejs.md`); dimensione dalla chiave
  `graphics.shadow_map_size` di `data/config.json` (oggi 1024).
- **Densità dei pixel:** limitata da `graphics.max_pixel_ratio` di
  `data/config.json` (oggi 2, regolabile da 0,5 a 3).
- **Nessun motore fisico** (`physics: none` in `project.yaml`).
- **Import da Meshy:** ridurre i triangoli fino al budget della categoria;
  togliere le texture realistiche e rimappare alla palette del tema; un solo
  materiale; controllare scala, orientamento e origine come sopra.
- **Compressione Draco:** disponibile, ma `DRACOLoader.setDecoderConfig()` è
  deprecato dalla r185 (`threejs.md`) e i decoder sono un download in più, in
  contrasto con la build in un solo file. Da decidere nel GDD 26.
- **Caricamento dei modelli glTF:** il loader non è coperto dal riferimento del
  motore. *Non verificato*: da controllare nel GDD 26 prima dell'uso.
- **Pack scaricati da un URL:** serve un limite di dimensione per file e per
  pack (numero nel GDD 3, per sicurezza).

### Conflitti e decisioni

**Conflitto A: il lancio del dado.**
- *Ideale artistico:* il dado vola, rimbalza e rotola in modo realistico.
- *Vincolo tecnico:* nessun motore fisico; il risultato lo decide il regista con
  il suo RNG, e il dado deve fermarsi su quella faccia.
- **Decisione (2026-12-05): rotolamento animato.** Un'animazione procedurale
  (rimbalzi, giravolte, assestamento) che finisce sempre sulla faccia decisa dal
  regista. Leggera e sempre corretta, anche in rete e nei replay.

**Conflitto B: le ombre.**
- *Ideale artistico:* pedine e oggetti proiettano ombre morbide; di notte anche
  lanterne e finestre fanno ombra.
- *Vincolo tecnico:* ogni luce con ombra costa un passaggio di disegno in più,
  molto pesante su telefono.
- **Decisione (2026-12-05): anche le luci locali proiettano ombre, con una
  "modalità performance".**
  - Di default sole e luci locali possono proiettare ombre.
  - La **modalità performance** si attiva su desktop, tablet e telefono
    (impostazione del sistema 25) e spegne le ombre più onerose: restano solo
    quelle del sole, più un'ombra di contatto finta (disco scuro morbido) sotto
    le pedine.
  - **Vincolo del Pilastro 4:** il default deve comunque tenere i 60 fps sui
    dispositivi di riferimento. Se il benchmark mostra che le ombre delle luci
    locali li fanno perdere, si torna all'utente per decidere il default di quella
    classe di dispositivi; il pilastro non si riscrive.

## 9. Reference Direction

Ogni riferimento **governa una sola area** del tema openoca, così due
riferimenti non tirano mai nella stessa direzione. Da ciascuno si prende **una
tecnica**, mai "lo stile in generale". Se un riferimento è in conflitto con le
Sezioni 1–8, vince la sezione e il riferimento si scarta.

### Tema openoca (default)

| Riferimento | Governa |
|---|---|
| *For the King* | luce e superfici |
| Tavole a stampa del gioco dell'oca | percorso e iconografia |
| Plastici e fotografia tilt-shift | camera e composizione |
| Presepe napoletano | disposizione del borgo |
| Giocattoli di legno dei Monti Metalliferi | riduzione delle forme |

**1. *For the King* (IronOak Games)** — il riferimento principale.
- **Prendere:** le facce low-poly a colore pieno, dove ogni faccia è un'unica
  tinta e il volume lo fa solo la luce; e la luce che cambia temperatura con
  l'ora (giorno caldo, notte fredda) mentre le luci locali restano calde. È il
  modello diretto per le Sezioni 4d e 6 ("colori pieni, non PBR").
- **Evitare:** la griglia esagonale (le nostre caselle sono lastre quadrate in
  spirale); l'interfaccia in pergamena con cornici decorate (la nostra è fatta
  di pezzi di cartone); i personaggi con volto e arti animati (le nostre pedine
  sono giocattoli rigidi, Sezione 5); la nebbia di guerra e i toni cupi del
  combattimento.

**2. Le tavole a stampa del gioco dell'oca (Italia, XVI–XVIII secolo)**
- **Prendere:** la spirale che corre dal bordo verso il centro, con il traguardo
  al centro come unico protagonista; e la regola per cui **ogni casella speciale
  è un solo pittogramma che si legge da solo** (ponte, locanda, pozzo, labirinto,
  prigione, teschio). È la base delle icone stampate sulle caselle a distanza
  (LOD) e dei segnaposto della Sezione 3.
- **Evitare:** il tratteggio a incisione, la carta ingiallita e color seppia, le
  scritte in volgare, i bordi decorati a riempire ogni vuoto. Nessuna texture
  "carta antica": il crema `#f3e7cf` è un colore pieno, non un materiale
  invecchiato.

**3. Plastici ferroviari e fotografia tilt-shift in miniatura**
- **Prendere:** la grammatica della camera. Inquadratura alta e obliqua (circa
  35–50°), che fa leggere il mondo come qualcosa che sta su un tavolo; una luce
  principale da un lato, con ombre corte e nette; il bordo del plastico sempre
  visibile: il diorama finisce, e la cornice opaca (Sezione 1) lo dichiara.
- **Evitare:** la sfocatura di profondità (tilt-shift) sul tabellone, che costa
  frame e toglie leggibilità al percorso: la scala si suggerisce con la camera e
  l'atmosfera, non con un effetto. Evitare anche i materiali realistici da
  modellismo (erba elettrostatica, ruggine, sporco invecchiato) e la saturazione
  gonfiata tipica delle foto tilt-shift.

**4. Il presepe napoletano**
- **Prendere:** la composizione di un borgo in miniatura su un terreno a
  gradoni: edifici a **gruppi** collegati da sentieri che salgono verso un unico
  punto focale, con spazi vuoti tra un gruppo e l'altro. È la regola delle fasce
  della Sezione 6 (gruppi di 3–5 oggetti ai margini, un solo protagonista al
  centro), presa da una tradizione italiana di diorami.
- **Evitare:** ogni iconografia religiosa, le figure in terracotta dettagliate e
  realistiche, la folla di personaggi (sul tabellone le sole figure sono le
  pedine, Sezione 5) e l'affollamento barocco: noi teniamo i vuoti.

**5. I giocattoli di legno dei Monti Metalliferi (borghi e figure in legno
tornito di Seiffen)**
- **Prendere:** la riduzione di figure e case a pochi volumi torniti e smussati,
  dipinti in colori pieni, dove **un solo tratto** dice cosa sono (un cappello,
  un tetto, una chioma). È il modello per gli archetipi delle pedine (Sezione 5)
  e per gli "edifici da plastico" (Sezione 6).
- **Evitare:** la venatura del legno come texture (le superfici restano a colore
  pieno); il legno naturale non dipinto sulle pedine, che cadrebbe nella fascia
  di luminosità dei giocatori; l'architettura e l'iconografia natalizia tedesca
  (case a graticcio, candele, schiaccianoci). Le forme sono quelle di un borgo
  italiano: pietra chiara, tetti in coppi, cipressi.

*Test: quando un elemento nuovo non ha un riferimento chiaro, si sceglie il
riferimento dell'area a cui appartiene (tabella sopra) e se ne prende la
tecnica. Non si aggiunge un sesto riferimento per coprirlo.*

### Temi futuri

Ogni riferimento passa per le regole universali: il tabellone si legge su un
telefono, la cornice è opaca, si tengono i 60 fps e non ci sono flash.

**Cyberpunk — *Cyberpunk 2077***
- **Prendere:** le insegne al neon come **sorgenti di luce locali che tingono il
  suolo** intorno a loro, con zone buie tra un'insegna e l'altra; le torri
  verticali solo ai margini del tavolo.
- **Evitare:** asfalto bagnato con riflessi, sfarfallii, glitch e aberrazione
  cromatica (sono flash), materiali PBR, insegne con testo vicino al percorso.

**Giapponese — *Katamari Damacy***
- **Prendere:** gli oggetti di tutti i giorni ridotti a pochi volumi gonfi, in
  colori pieni da caramella senza texture; questi colori valgono per pedine e
  scenario, mai per le caselle.
- **Evitare:** gli sfondi psichedelici a strisce e a motivi, gli oggetti
  ammassati senza fasce di densità, i cambi di scala del mondo durante la
  partita.

**Dark fantasy — *Divinity: Original Sin***
- **Prendere:** la gerarchia di contrasto: ambiente in pietra e bronzo
  desaturato, con pedine e caselle attive come unici accenti saturi; la camera
  alta che legge il terreno come una mappa.
- **Evitare:** le texture dipinte a mano e i materiali PBR, gli effetti di
  superficie animati sulle caselle (fuoco, veleno, ghiaccio), il realismo
  macabro: il teschio resta un giocattolo.

**Spazio — *No Man's Sky***
- **Prendere:** i cieli in gradiente a due colori complementari e i pianeti come
  grandi dischi semplici sullo sfondo, che fanno da luce principale (Sezione 2).
- **Evitare:** la nebbia volumetrica, il bloom sulle stelle e i colori generati a
  caso: la palette del pack è fissa e verificata contro la Sezione 4h.
