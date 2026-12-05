# Art Bible: open-oca

> **Status**: Draft
> **Owned By**: art-director
> **Last Updated**: 2026-12-05
> **Art Director Sign-Off (AD-ART-BIBLE)**: [Not yet reviewed]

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
- **Obiettivo emotivo:** "entra in scena il narratore": cerimonioso e corale,
  riguarda tutto il tavolo e non una pedina sola. Così si distingue
  dall'imprevisto, caldo e intimo.
- **Luce:** oscuramento lieve (−15%) e la luce si **raffredda verso il grigio
  del regista**, uniforme su tutto il tavolo; nessuna pozza di luce sulle
  pedine. Per l'evento lanciato dal vivo dall'oca master si aggiunge una luce
  d'accento oro sul bordo del tavolo.
- **Descrittori:** solenne, corale, da sipario, inatteso (per l'oca master).
- **Energia:** media-alta.
- **Elemento che porta il mood:** uno **stendardo** che esce dalla timeline:
  grigio per il regista, grigio con la corona oro per l'oca master.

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
- **Scuro forzato di giorno:** l'esposizione della scena va a ×0,8 e la
  luminosità del cielo ha un tetto (vedi Sezione 4d), così un pannello scuro non
  si apre mai su un cielo che abbaglia.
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

**La forma come segnale di supporto al colore.**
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
- **Inchiostro e varianti scure:** L ≤ 30%.

Così la pedina si stacca dalla casella anche in scala di grigi. Il basamento
scuro della pedina garantisce lo stacco anche con i colori chiari (giallo,
menta).

### a) Palette principale openoca

| Ruolo | Nome | Hex |
|---|---|---|
| Superficie del tabellone, casella semplice | Crema carta | `#f3e7cf` |
| Terreno del diorama sotto il percorso | Prato salvia | `#b5d1a0` |
| Cornice-tavolo, opaca e scura per contrasto | Noce del tavolo | `#8a5a3c` |
| Sfondo a mezzogiorno | Cielo | `#cfe6f2` |
| Testo, contorni, numeri delle caselle | Inchiostro | `#3d3548` |
| Imprevisto ed eventi | Lavanda | `#cfbfec` |
| Arrivo e vittoria | Oro festa | `#d9b44a` |

Il tavolo noce sta tra il cielo chiaro e il tabellone chiaro: è la cornice
opaca e ad alto contrasto chiesta dalla Sezione 1.

### b) Colori semantici

- **Bene e male non si affidano mai al solo colore.** Il valore porta sempre il
  segno (+/−) e un'icona.
  - Testo "bene": chiaro `#2f7a4a`, scuro `#7fd39a`.
  - Testo "male": chiaro `#b23a48`, scuro `#f08a96`.
- **Soldi:** icona della moneta `#e0b23a`; il numero resta in inchiostro.
- **Imprevisto:** lavanda. È il colore della storia (Pilastro 2); nessun altro
  elemento dell'interfaccia lo usa.
- **Regista:** grigio ardesia forte `#5c6070`, versione chiara `#9ea2b0`.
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
| | teschio | `#e3a7a0` | più intenso di "indietro" |
| Teletrasporto | ponte, salto, labirinto | `#b9d7ec` | nuovo colore di famiglia |
| Soldi | soldi + | `#f5dc86` | |
| | soldi − | `#eab0a6` | |
| Imprevisto | imprevisto | `#cfbfec` | |
| Perdi turni | locanda, sosta | `#ecc49c` | |
| | prigione | `#b9b2c3` | |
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
| 2 | Blu | `#5a8ad8` | `#4a679e` | rombo |
| 3 | Giallo | `#f0c040` | `#ab8a3c` | stella |
| 4 | Verde | `#5cb874` | `#4b855d` | triangolo |
| 5 | Viola | `#9470d4` | `#6f569c` | luna |
| 6 | Arancio | `#f09050` | `#ab6b46` | cerchio |
| 7 | Azzurro | `#5cc4dc` | `#4b8ca1` | goccia |
| 8 | Rosa | `#f095c0` | `#ab6e8f` | fiore |
| 9 | Lime | `#b0d050` | `#819446` | fungo |
| 10 | Marrone | `#b07a50` | `#815c46` | quadrato |
| 11 | Bordeaux | `#9a3c5c` | `#73344e` | campana |
| 12 | Menta | `#6cd4b4` | `#559787` | nuvola |

- **Coppia fissa:** colore e simbolo si scelgono insieme (Sezione 3).
- **Ordine:** i primi 6 sono i più distinti tra loro e sono l'ordine di
  assegnazione automatica (IA, peer online). Gli umani scelgono liberamente tra i
  colori ancora liberi.
- I primi sei restano vicini come tinta al prototipo, ma più saturi e più scuri,
  così le pedine non si perdono sulle caselle pastello.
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
- **Scuro forzato di giorno:** intensità della luce principale ×0,75 e cielo
  limitato a una luminanza relativa ≤ 0,35 (per esempio il cielo di
  mezzogiorno diventa `#9fb6c4`).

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

[To be designed] — the player character's visual archetype, how players tell
enemies, NPCs and allies apart at a glance, expression and pose style, and how
much detail survives at game camera distance (LOD philosophy).

## 6. Environment Design Language

[To be designed] — architectural style and its tie to the world's culture,
texture philosophy (painted, PBR or stylised, and why), prop density rules per
area type, and environmental storytelling guidelines.

## 7. UI/HUD Visual Direction

[To be designed] — diegetic versus screen-space HUD, typography (personality,
weight, size hierarchy, minimum readable size), iconography style, UI animation
feel, and any art-direction versus readability conflict and how it was decided.

## 8. Asset Standards

[To be designed] — file formats, naming convention, texture resolution tiers,
LOD levels, export settings, and the engine's hard limits (poly budgets per
asset category, texture memory, material slots). Where an art preference and a
technical limit disagree, record both and the trade-off chosen.

## 9. Reference Direction

[To be designed] — 3–5 references (games, films, art styles or artists). For
each: the specific element to take from it, and what to avoid so the result
does not read as a copy.
