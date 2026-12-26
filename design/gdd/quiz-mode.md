# Modalità quiz

> **Status**: Implemented — 2026-12-20 (abbozzo chiuso; i rimandati in fondo)
> **Author**: utente + Claude
> **Last Updated**: 2026-12-20
> **Sistema**: 34 "Modalità quiz" (systems-index); in openoca "L'oca sapiente"
> **Priority**: da decidere (dopo il gate della milestone 2)

## Summary

Una seconda modalità del pack openoca, scelta dal selettore delle modalità
come la classica: il tabellone **gira** (dopo l'ultima casella si riparte
dall'1), le caselle di categoria fanno una **domanda da 2 a 4 risposte**, e
una risposta giusta vince lo **spicchio** di quella categoria. Vince chi raccoglie
tutti gli spicchi. Il motore impara tre cose che servono anche ad altre
modalità: il tabellone che gira con il conteggio dei giri, le carte fino a 4
risposte con una giusta, e la pesca senza reimmissione.

> **Quick reference** — Layer: `Feature` · Priority: da decidere · Key deps: 7 Tabellone, 9 Carte, 11 Vittoria, 12 IA, 14 Modalità, 15 Endless

## Overview

L'oca sapiente è la seconda modalità del pack openoca: si
sceglie dal selettore delle modalità, sotto la classica. Il tabellone non ha
arrivo e **gira**: dopo l'ultima casella si riparte dall'1, e ogni giro sale di
1 un attributo dei giri. Quasi tutte le caselle sono di una **categoria** (6 in
openoca). Chi si ferma su una casella di categoria risponde a una **domanda a 4
risposte**, pescata dal mazzo di quella categoria e del tema in gioco; se
risponde giusto prende la **piuma** di quella categoria, se non ce l'ha già.
Dopo la risposta, giusta o sbagliata, il turno passa. Vince chi raccoglie per
primo tutte le piume. La partita resta deterministica come la classica
(regista, seed, log): online, ghost, timeline e log degli eventi funzionano
uguali. Categorie, piume, domande, timer e fine partita sono dati del pack: un
pack custom fa un quiz con 4 categorie e trofei al posto delle piume senza
toccare il motore.

## Decisioni prese (2026-12-19)

1. **Una modalità a sé.** Nel selettore delle modalità (GDD 31, regola 1b)
   compare sotto la classica e cambia tutto: tabellone, caselle, eventi,
   vittoria. La classica e il suo contenuto non cambiano (GDD 14, decisione 11).
   Vive nel pack openoca e ne riusa tema, musica, pedine e figure.
2. **Il tabellone gira.** Un tabellone può dichiarare che gira. Dopo l'ultima
   casella (63 in openoca) si riparte dall'**1**: la partenza (0) serve solo
   all'inizio della partita. Sulla spirale c'è una casella in più dopo l'ultima
   ("64"), disegnata con una freccia che dice "si torna all'inizio": su di lei non
   ci si ferma mai. Un tabellone pensato per girare potrà avere un'altra
   disposizione (ad anello) invece della spirale.
3. **I giri sono un attributo.** Ogni volta che una pedina passa oltre l'ultima
   casella, un attributo dei giri (`laps`, anche nascosto, GDD 4 regola 8) sale
   di 1. Che cosa dà un giro lo decide il pack, con le regole di innesco sulla
   soglia di un attributo (GDD 4 F4, GDD 10): il motore conta soltanto. Serve
   anche alla modalità endless (15) e a un futuro GDR.
4. **Domande a 4 risposte.** Una carta può avere fino a 4 risposte, una sola
   giusta. Risposta giusta: il giocatore vince lo spicchio della categoria della
   casella.
5. **Il turno finisce sempre** dopo la risposta, giusta o sbagliata. È una regola
   del regolamento (`correct_answer_rolls_again`, qui `false`), così un altro
   regolamento può far ritirare chi risponde giusto.
6. **Pesca senza reimmissione** per le domande: una domanda non esce due volte
   finché il mazzo della categoria non è finito.
7. **Caselle speciali.** Niente oche. Pochi pozzi. Imprevisti sì, ma con un
   gruppo di eventi proprio della modalità, non quelli dell'oca.
8. **Fine partita configurabile.** Una regola dice se all'ultimo spicchio serve
   una domanda finale; in openoca no: si vince appena si ha l'ultimo spicchio.
9. **Timer dal pack.** Il tempo per rispondere è il tempo di lettura della
   domanda e delle risposte (come le card, GDD 30) più un tempo per pensare
   impostato dal pack (3–5 secondi). Se scade, la risposta conta come sbagliata.
10. **Categorie dal pack.** Una lista nel pack; 6 in openoca. Gli spicchi da
    vincere sono tanti quante le categorie, così il numero può cambiare senza
    toccare il motore.
11. **IA con una finestra di precisione.** Facile risponde a caso. Medio e
    difficile hanno una finestra di precisione (0–100), più larga e bassa per
    medio, più stretta e alta per difficile: per ogni domanda si tira una
    precisione nella finestra col seed della partita, ed è la probabilità di
    rispondere giusto.

12. **Il pozzo** (decisione 2026-12-19). Resta solo il pozzo con uscita sui
    numeri pari (`escape: even`, GDD 7 regola 6), in poche caselle:
    - **Quando ci cadi:** la pedina si ferma nel pozzo e il turno finisce.
      Nessuna domanda: la casella del pozzo non ha categoria.
    - **Ai tuoi turni dopo:** tiri il dado. Pari: esci e avanzi di quel numero;
      dove arrivi vale come un arrivo normale (una casella di categoria fa la
      sua domanda). Dispari: resti nel pozzo e il turno finisce.
    - **Se un altro ci cade:** ti libera. Tu al turno dopo giochi normalmente,
      lui resta nel pozzo al posto tuo.
    - **Un messaggio lo spiega** quando ci cadi ("Sei nel pozzo: tira un numero
      pari per uscire") e a ogni tiro dentro il pozzo.
    - Un pozzo senza `escape` non c'è in questa modalità: la regola "si apre da
      solo se nessuno è dietro" non ha senso su un tabellone che gira.
13. **La risposta giusta sta nel pack** (decisione 2026-12-19). Online, chi apre
    gli strumenti del browser può leggerla: accettato, si gioca tra amici.

14. **Dove sta il contenuto di una modalità** (decisione 2026-12-19). Il tema
    porta l'aspetto e la musica, che valgono per tutte le modalità; il contenuto
    dipende dalla modalità e sta sotto di lei:

    ```text
    themes/japan/theme.json, music/      ← aspetto e musica, comuni
    modes/classic.json                   ← la ricetta, come oggi
    modes/classic/japan/events.json      ← gli eventi del Giappone nell'oca
    modes/quiz.json
    modes/quiz/japan/questions.json      ← le domande del Giappone nel quiz
    modes/quiz/japan/events.json         ← gli imprevisti del Giappone nel quiz
    modes/quiz/japan/theme.json, music/  ← facoltativi: ritocchi del tema solo qui
    ```

    - **Contenuto**: eventi e domande stanno solo in `modes/<mode>/<theme>/`.
      Un tema senza contenuto per una modalità non si propone in quella
      modalità (GDD 14, regola 14).
    - **Ritocchi del tema per una modalità**: `modes/<mode>/<theme>/` può avere
      un `theme.json` parziale e una cartella `music/`, che si fondono sopra
      `themes/<theme>/` solo in quella modalità, con le regole di fusione del
      GDD 14 (decisione 4). Così una modalità o un tema possono avere musiche
      esclusive senza copiare il resto.
    - **Migrazione**: gli eventi dell'oca passano da `themes/<t>/events.json` a
      `modes/classic/<t>/events.json`. Cambiano il GDD 14 (decisione 12) e
      l'ADR-0004; è il primo passo dell'implementazione, con i test verdi
      prima e dopo.

15. **Gli spicchi sono attributi del pack** (decisione 2026-12-19). Uno
    spicchio è un attributo per categoria (0 o 1) con nome, icona e modellino
    dati dal pack (GDD 4), come i soldi: il motore non sa che aspetto hanno. In
    openoca sono **piume**, una per categoria, e vince chi completa la coda; un
    pack custom li chiama e li disegna come vuole. Anche il nome della modalità
    è un testo del pack: in openoca "L'oca sapiente" (definitivo, utente 2026-12-20) ("The Wise
    Goose"). Né il nome né l'aspetto riprendono quelli di giochi esistenti.

## Player Fantasy

*"Questa la so!"* Il dado ti porta su una categoria, la domanda compare e hai
pochi secondi: è il quiz tra amici sul divano, dove conta sapere e conta il
coraggio di rispondere in fretta. Il dado decide **dove** arrivi, ma la piuma
te la guadagni tu. A differenza dell'oca classica, dove la fortuna è tutto, qui
chi sa ha un vantaggio vero; il pozzo e gli imprevisti tengono la partita
aperta fino alla fine. Le piume di ognuno si vedono nel HUD: tutti sanno chi è
vicino a vincere e quale categoria gli manca. Da solo, il giocatore ha IA che
sbagliano in modo credibile: la facile tira a caso, la difficile mette davvero
in difficoltà.

## Detailed Design

### Core Rules

**Il tabellone che gira**

1. **`wrap`.** Un tabellone può dichiarare `"wrap": true` (GDD 7). Le caselle
   del giro vanno da 1 a `length`; la partenza (0) esiste solo all'inizio della
   partita e non ha effetti. Un tabellone che gira non ha arrivo: nessuno
   "arriva" (GDD 11, regola 1) e `exact_finish` non si usa.
2. **Avanti.** Un cammino che da `length` fa un altro passo va sulla casella 1.
   Ogni volta che un cammino passa da `length` a 1, l'attributo dei giri del
   giocatore sale di 1 (regola 4). Le caselle attraversate restano inerti
   (GDD 7, regola 2): solo quella d'arrivo agisce.
3. **Indietro.** Un cammino indietro che dalla casella 1 fa un altro passo va
   su `length`. I giri non scendono mai. Un `move_to 0` riporta alla partenza;
   da lì il cammino successivo riparte dall'1, come a inizio partita.
4. **I giri.** Il Mode indica quale attributo conta i giri (`laps_attribute`,
   GDD 4; di solito nascosto). Ogni passaggio è un cambio `+1` di
   quell'attributo, con i suoi limiti e le sue soglie (GDD 4 F1 e F4): un pack
   premia i giri con una regola `attribute_threshold` (GDD 10). Senza
   `laps_attribute` i giri non si contano.
5. **Il disegno.** Sulla spirale (GDD 17) dopo `length` c'è una casella in più,
   disegnata con una freccia verso l'inizio: è solo un disegno, non ha indice e
   nessuna pedina ci si ferma. La pedina che gira passa sopra la freccia e
   salta alla casella 1 con un arco (come un `move_to`). Una disposizione ad
   anello è un'aggiunta futura del tema, non di questa modalità.
6. **Un solo verso.** Il dado muove sempre in avanti; non si sceglie la
   direzione.

**Categorie e piume**

7. **Le categorie** sono una risorsa della libreria (`categories/<file>.json`,
   GDD 14 decisione 2) che il Mode riferisce: una lista di
   `{ id, name, color, attribute }`, da 2 a 12. `attribute` è l'attributo
   dello spicchio di quella categoria (0 o 1, GDD 4), con nome, icona e
   modellino del pack. In openoca: 6 categorie, spicchi = piume.
8. **Le caselle di categoria** hanno l'effetto `{ "type": "question",
   "category": "<id>" }` (GDD 2). Come `event`, non chiede subito: mette in
   coda un **loop domanda** che parte al confine della lista di effetti
   (GDD 1, regola 8).

**Le domande**

9. **Il formato.** Una domanda è `{ id, category, text, answers }`, con
   `answers` da 2 a 4 testi, e **la prima è quella giusta**. Chi scrive il pack
   non pensa a dove metterla: il gioco la mescola (regola 12). Le traduzioni
   (`questions.it.json`) portano gli stessi id con `text` e `answers` nello
   stesso numero (GDD 14, decisione 9).
10. **Dove stanno** (decisione 14). `modes/<mode>/questions.json` per le domande
    comuni a tutti i temi, `modes/<mode>/<theme>/questions.json` per quelle del
    tema. In una partita valgono le comuni **più** quelle del tema scelto (a
    differenza degli eventi, una domanda comune non va dichiarata dal tema: non
    ha testi da riscrivere).
11. **Il mazzo.** All'inizio della partita, per ogni categoria, il regista
    mescola le domande di quella categoria con il suo generatore (Formulas, Q1).
    Una domanda si pesca dalla cima e non torna nel mazzo. Quando il mazzo di
    una categoria finisce, si rimescola tutto il mazzo di quella categoria
    (`deckReshuffled`) e si ricomincia. Nessuna domanda esce due volte prima che
    siano uscite tutte le altre della sua categoria.
12. **L'ordine delle risposte.** Alla pesca il regista mescola anche le
    risposte (Q1). Il log ha `questionDrawn { category, questionId, order,
    subject }`, dove `order` dice in che posto sta ogni risposta: ogni peer
    vede lo stesso ordine e il replay lo rifà.
13. **La risposta.** Il regista aspetta `choose(i)` dal soggetto, con `i` da 0
    al numero di risposte − 1. Un umano risponde con i pulsanti della card o con
    i tasti `1`–`4`. Il log ha `answered { questionId, index, correct }`.
14. **Il timer.** La card ha un conto alla rovescia di durata `T` (Formulas,
    Q2). Allo scadere chi tiene l'orologio (GDD 1 regola 11, GDD 6) invia
    `timeout`: la risposta è sbagliata (`answered` con `index: null`). Il timer
    di una domanda **vale sempre**, anche in partite locali e anche dove i
    timer delle card sono spenti, perché è una regola della modalità e non una
    difesa dall'AFK. Il turbo non lo accorcia: il turbo accelera solo la propria
    schermata (GDD 30), il tempo per rispondere è uguale per tutti.
15. **Risposta giusta.** Se lo spicchio della categoria vale 0, diventa 1
    (`attribute` con `set: 1`, GDD 4), con la sua pillola e la sua riga nel log.
    Se vale già 1, non succede nulla: la risposta è solo giusta.
15b. **Piuma già presa, risposta sbagliata.** Con
    `rules.held_token_lost_on_wrong: true` (default `false`; openoca: solo nel
    regolamento "Piume in bilico") una risposta sbagliata o scaduta su una
    categoria di cui si ha già lo spicchio lo fa tornare a 0 (`attribute` con
    `set: 0`), con la sua pillola e la sua riga nel log. Vale anche fuori dal
    proprio turno. Su uno spicchio che manca una sbagliata non toglie nulla
    (playtest del 2026-12-21, decisione dell'utente del 2026-12-22).
16. **Dopo la risposta.** La card resta `answer_reveal_seconds` (GDD 30) con la
    risposta giusta in verde e, se diversa, quella scelta in rosso. Poi il loop
    domanda finisce. Se la domanda è nel turno del soggetto, **il turno
    finisce** (regola 17). Fuori dal suo turno (un imprevisto lo ha portato su
    una categoria) non c'è un turno da chiudere.
17. **Ritirare.** `rules.correct_answer_rolls_again` (default `false`; openoca
    `false`). Con `true`, una risposta giusta **nel proprio turno** dà un altro
    tiro (`reroll`, GDD 8 regola 8); una sbagliata o scaduta chiude il turno.
17b. **Ritirare su una piuma già presa.** `rules.held_token_rerolls` (default
    `0`; openoca `1`): una risposta giusta **nel proprio turno** su una
    categoria di cui si ha già lo spicchio dà un altro tiro, al massimo
    `held_token_rerolls` volte nello stesso turno. Finito il conto, una giusta
    su una piuma già presa chiude il turno come le altre. Il tetto c'è perché
    non si tiri all'infinito (playtest del 2026-12-21: "azzeccate non ti dà
    niente"; decisione dell'utente del 2026-12-22, opzione A). Con
    `correct_answer_rolls_again: true` questa regola non serve: ogni giusta
    fa già ritirare, senza tetto.
17d. **Niente domanda se non c'è niente in gioco.** Con
    `rules.skip_idle_questions: true` (default `false`; openoca `true`) una
    domanda su uno spicchio già preso che non darebbe un tiro (17b: tetto
    raggiunto, o fuori dal proprio turno), non lo farebbe perdere (15b) e non
    è la domanda finale (22) non si fa: giusta o sbagliata non cambierebbe
    nulla. Il log ha `questionSkipped { category, subject }` e una riga
    ("Gemma: Storia, piuma già presa: niente domanda"); nel proprio turno il
    turno finisce, come dopo una risposta. Così si va più veloci. Con "Piume in
    bilico" non succede mai: la piuma si può sempre perdere (utente,
    2026-12-22).
17c. **La card lo dice.** Una domanda su uno spicchio già preso ha sotto il
    titolo una pillola che dice che cosa c'è in gioco: "Piuma già presa",
    con "giusta: ritiri" se la regola 17b darebbe un tiro e "sbagliata: la
    perdi" con la regola 15b. Si calcola alla pesca, così è la stessa per
    tutti e nel replay.

**Le altre caselle**

18. **Il pozzo** (decisione 12): trappola con `escape: even` (GDD 7, regola 6).
    Su un tabellone che gira una trappola **senza** `escape` è un errore del
    validatore (`trap_needs_escape_on_wrap`): la sua apertura automatica dipende
    da "chi è dietro", che su un giro non esiste.
19. **Gli imprevisti** usano un gruppo di eventi della modalità
    (`modes/quiz/<theme>/events.json`), non quelli della classica. Restano gli
    eventi normali del GDD 9, con 2–4 opzioni.
20. **Niente oche** nel tabellone openoca della modalità. Il motore non vieta
    `move_again`: è una scelta del pack.

**La vittoria**

21. **`win: { "type": "collect" }`** (GDD 11). Un giocatore ha **completato**
    quando tutti gli attributi spicchio delle categorie del Mode valgono 1. Il
    controllo è quello del GDD 11, regola 1: alla fine di ogni loop, in ordine
    di posto. Con `final_question: false` (openoca) chi ha completato **vince**
    subito e la partita finisce (`win`).
22. **La domanda finale** (`rules.final_question: true`). Chi ha completato non
    vince ancora: la prossima domanda giusta (su qualunque categoria) lo fa
    vincere; una sbagliata non toglie nulla.
23. **Limite di round.** `max_rounds` vale come nel GDD 11, regola 5; la
    partita finisce con `rounds` e vince il primo della classifica.
24. **Classifica** (al posto del GDD 11, regola 9, in questa modalità): chi è
    uscito in fondo; poi per numero di spicchi, dal più alto; poi per giri; poi
    per casella, dalla più avanti; poi per ordine di posto. La schermata dei
    risultati mostra gli spicchi al posto del primo attributo visibile.

**L'IA**

25. **Livelli** (GDD 12). Su una domanda:
    - `easy`: una risposta a caso, uniforme.
    - `normal` e `hard`: tira una **precisione** `p` nella finestra del suo
      livello (Formulas, Q3) con il generatore dell'IA (GDD 12, regola 7). Con
      probabilità `p` sceglie quella giusta, altrimenti una sbagliata a caso.
26. **Niente trucchi visibili.** L'IA conosce la risposta giusta (sta nel
    pack), ma risponde solo come dice la regola 25. Aspetta `ai_answer_seconds`
    prima di rispondere, così gli altri leggono la domanda.

**Il pack openoca**

27. **Mode `quiz`** ("L'oca sapiente"): tabellone `quiz-42` con
    `wrap: true`, 6 categorie con le piume, 2 pozzi, 4 imprevisti della
    modalità, `win: collect`, `final_question: false`,
    `correct_answer_rolls_again: false`, `held_token_rerolls: 1`,
    `skip_idle_questions: true`, giri
    contati in `laps` (nascosto, nessun premio). La disposizione delle caselle
    è nei Tuning Knobs.
27b. **Regolamenti del quiz.** "L'oca sapiente" (`quiz`), le regole del Mode;
    "Piume in bilico" (`quiz-risk`, utente 2026-12-22): estende `quiz` con
    `held_token_lost_on_wrong: true`. Su una piuma già presa giusta ritiri,
    sbagliata la perdi: più rischio, più rimonte.

### States and Transitions

Il loop domanda è un loop del regista come il loop evento (GDD 1):

| Stato | Entra quando | Esce con | Verso |
|---|---|---|---|
| `queued` | un effetto `question` | inizio del loop | `drawing` |
| `drawing` | il loop parte | pesca e mescola (`questionDrawn`) | `await_choice` |
| `await_choice` | la card è a schermo, timer `T` | `choose(i)` o `timeout` | `applying` |
| `applying` | `answered` | spicchio (se giusta e mancante), poi fine | `done` |
| `done` | fine della lista di effetti | controllo vittoria (GDD 11, regola 7) | — |

Se al momento della pesca il soggetto non è più in gara, il loop cade
(`actor_gone`), come un evento (GDD 9, regola 4).

### Interactions with Other Systems

| Sistema | Dà a questa modalità | Riceve |
|---|---|---|
| 1 Regista | loop, generatore, attese, `timeout` | loop domanda, eventi di log `questionDrawn`, `answered`, `deckReshuffled`, `lapped` |
| 2 Formato pack | validazione | `wrap`, effetto `question`, `categories/`, `questions.json`, regole nuove |
| 4 Attributi | spicchi e giri come attributi, soglie | — |
| 6 Rete | orologio di chi tiene il timer | nessun messaggio nuovo: risposte e `timeout` sono azioni |
| 28 Ruoli e pausa ([room-roles.md](room-roles.md)) | la pausa per tutti | l'orologio della domanda si ferma e la domanda non si vede |
| 7 Tabellone | caselle, trappola | `wrap`, divieto di trappole senza `escape` su `wrap` |
| 8 Dado e movimento | cammino | cammino che gira, `lapped` |
| 9 Carte | card, scelta | domanda (2–4 risposte, una giusta), mazzo senza reimmissione; anche gli eventi passano a 2–4 opzioni |
| 10 Innesco | `attribute_threshold` sui giri | — |
| 11 Vittoria | controllo a fine loop, round | `win: collect`, `final_question`, classifica per spicchi |
| 12 IA | livelli, generatore | precisione sulle domande |
| 14 Modalità | selettore, libreria, fusione | cartella `modes/<mode>/<theme>/` (decisione 14) |
| 15 Endless | — | condivide `wrap` e i giri |
| 17 Rendering | spirale | casella-freccia dopo `length`, arco del giro |
| 20 Timeline, 21 HUD | card, log, elenco giocatori | card domanda, spicchi nell'elenco |
| 30 Ritmo | tempi di lettura | `T` della domanda, `answer_reveal_seconds`, `ai_answer_seconds` |

## Formulas

### Q1. Mescolata

Fisher–Yates con il generatore del regista, dall'ultimo elemento al primo:
per `i` da `n − 1` a 1, `j = ⌊rng() · (i + 1)⌋`, scambia `i` e `j`. Si usa per
il mazzo di ogni categoria (all'inizio della partita, in ordine di categoria
come le elenca il Mode, e a ogni rimescolata) e per le risposte di ogni
domanda pescata. Consuma `n − 1` numeri: lo stesso seed dà gli stessi mazzi e
lo stesso ordine delle risposte su ogni peer.

### Q2. Tempo per rispondere

`T = parole(text + answers) / question_words_per_second + think`

| Variabile | Da | Valore | Intervallo | Significato |
|---|---|---|---|---|
| `parole` | testo tradotto | — | — | pezzi separati da spazi, come nel GDD 30 |
| `question_words_per_second` | `config_timing.json` | 3 | 1–8 | velocità di lettura di una domanda (180 parole al minuto) |
| `think` | Ruleset, `answer_think_seconds` | 4 | 1–15 | secondi per pensare |

Esempio: "In che anno è caduto il muro di Berlino?" (8 parole) + "1989",
"1991", "1987", "1985" (4) = 12 parole: `T = 12 / 3 + 4 = 8 s`. Una domanda
lunga, 30 parole in tutto: `T = 10 + 4 = 14 s`.

### Q3. Precisione dell'IA

`p = min + ⌊rng_ia() · (max − min + 1)⌋` (un intero da `min` a `max`, in
percento); risposta giusta se `rng_ia() · 100 < p`.

| Livello | `min` | `max` | Media | Note |
|---|---|---|---|---|
| `easy` | — | — | `1 / risposte` (25% con 4) | a caso, nessuna finestra |
| `normal` | 40 | 75 | 57,5% | finestra larga: sbaglia spesso, a volte è brillante |
| `hard` | 70 | 95 | 82,5% | finestra stretta e alta |

I valori stanno in `data/config.json`, blocco `ai` (`quiz_normal`,
`quiz_hard`), come gli altri pesi dell'IA (GDD 12, regola 9).

### Q4. Durata di una partita

Con `C` categorie, probabilità `q` di fermarsi su una casella di categoria e
probabilità `a` di rispondere giusto, i turni attesi per completare sono quelli
del collezionista di figurine:

`turni ≈ C · H(C) / (q · a)`, con `H(C) = 1 + 1/2 + … + 1/C`

Openoca (`C = 6`, `H = 2,45`, `q = 24/42 ≈ 0,57`, `a ≈ 0,6`):
`6 · 2,45 / 0,34 ≈ 43` turni per giocatore. Il vincitore, il più fortunato di
4, ci mette meno: circa 24 turni suoi, quindi circa 95 turni in tutto
(misurati, 80 partite), di cui circa 56 con una domanda. Un turno con domanda
dura circa `0,3 + 0,7 + 0,7 + 5 + 1,5 ≈ 8 s` (loop, dado, cammino, risposta,
rivelazione), uno senza circa 2 s: **11–13 minuti** a 4 giocatori, contro i
5–10 della classica. Con `C = 4` (`H = 2,08`): `≈ 16` turni per giocatore, circa
6–7 minuti. Con `correct_answer_rolls_again: true` i turni scendono di circa
un terzo.

## Edge Cases

- **Un mazzo vuoto.** Una categoria del Mode senza nessuna domanda (né comune
  né del tema) è un errore del validatore (`category_without_questions`), come
  un gruppo senza eventi (GDD 14, regola 14). Un tema così non si propone per
  questa modalità.
- **Mazzo finito.** Si rimescola (regola 11): la domanda appena uscita può
  uscire di nuovo subito, se il mazzo ha una sola domanda. Il log ha
  `deckReshuffled`.
- **Spicchio già preso.** La domanda si fa lo stesso; giusta non dà lo
  spicchio (regola 15) ma, nel proprio turno, ritira una volta (17b); con
  "Piume in bilico" sbagliata lo toglie (15b). La card lo dice (17c).
- **Due piume già prese di fila.** Giusta sulla prima: si ritira. Sulla
  seconda, nello stesso turno, in "L'oca sapiente" la domanda non si fa e il
  turno finisce (17b, il tetto; 17d); con "Piume in bilico" si fa, e
  sbagliata la si perde.
- **Domanda finale e piume in bilico.** Con `final_question: true` chi ha
  tutto e sbaglia la domanda finale su "Piume in bilico" perde lo spicchio
  di quella casella e non è più completo.
- **Timer scaduto.** Conta come sbagliata. Online, se chi risponde è
  disconnesso, il timer scade normalmente: nessuna attesa in più.
- **Un imprevisto `all` porta più giocatori su caselle di categoria.** I loop
  domanda vengono messi da parte e partono alla fine dell'evento, in ordine di
  posto (GDD 9, regola 7). Ognuno risponde alla sua.
- **Due giocatori completano nello stesso loop** (un evento `all` che dà
  spicchi). Il controllo è in ordine di posto (GDD 11, regola 1): vince il
  primo posto.
- **Uno spicchio dato da un effetto** (un evento che fa `set 1` su una piuma) è
  valido: la vittoria guarda gli attributi, non come sono arrivati.
- **Nel pozzo.** Nessuna domanda: il pozzo non ha categoria. Chi esce con un
  pari e arriva su una categoria risponde. Una pedina nel pozzo non è mossa
  dagli imprevisti (GDD 7, regola 6), quindi non riceve domande.
- **Indietro oltre la casella 1.** Va su `length`; i giri non scendono
  (regola 3). Un `move_to` su una casella del giro non conta giri.
- **`move_to` oltre `length`** o sotto 0: errore del validatore, come oggi.
- **Un `move` lungo** (più di `length` caselle) fa più giri: ogni passaggio da
  `length` a 1 conta.
- **Un giocatore entra a partita iniziata** (ADR-0012): parte da 0, senza
  spicchi e senza giri.
- **Pack con `win: collect` su un tabellone senza `wrap`.** Valido: si può
  arrivare in fondo; chi arriva esce dal giro (GDD 11, regola 2) senza vincere.
  Non è il caso di openoca.
- **`win: first` o `percent` su un tabellone con `wrap`.** Errore del
  validatore (`wrap_without_finish`): non c'è un arrivo.
- **Risposte uguali** (due testi identici nella stessa domanda): errore del
  validatore (`duplicate_answers`), nella lingua base e in ogni traduzione.
- **Testo lungo su telefono.** Le 4 risposte vanno una sotto l'altra; la card
  scorre se serve, il timer resta in vista.

## Dependencies

| Sistema | Tipo | Che cosa serve |
|---|---|---|
| 1 Regista | forte | loop domanda, generatore, `timeout` |
| 2 Formato pack | forte | `wrap`, `question`, categorie, domande, regole |
| 4 Attributi | forte | spicchi e giri |
| 7 Tabellone | forte | `wrap`, trappola con `escape` |
| 8 Dado e movimento | forte | cammino che gira |
| 9 Imprevisti e carte | forte | card a 2–4 risposte, imprevisti della modalità |
| 11 Vittoria | forte | `collect`, `final_question`, classifica |
| 12 IA | forte | precisione |
| 14 Modalità | forte | Mode, Ruleset, `modes/<mode>/<theme>/` |
| 10 Innesco | debole | premi dei giri (non usati in openoca) |
| 15 Endless | condivide | `wrap` e giri |
| 17, 20, 21, 30 | presentazione | freccia del giro, card domanda, spicchi nel HUD, tempi |

Ognuno di questi GDD rimanda a questo (aggiornamenti del 2026-12-19).

## Tuning Knobs

| Knob | Dove | Openoca | Intervallo sicuro | Che cosa cambia |
|---|---|---|---|---|
| numero di categorie | `categories/` | 6 | 2–12 | durata (Q4) e varietà |
| `length` del tabellone | board | 42 | 12–100 | quanto spesso si gira; con più caselle speciali, meno domande |
| caselle di categoria | board | 24 (4 per categoria, a rotazione) | ≥ 60% delle caselle | `q` in Q4: meno caselle di categoria, partita più lunga |
| caselle vuote | board | 12 | 0–12 | durata ed entropia: un tiro a vuoto ogni tanto (playtest del 2026-12-20); oltre 12 si tira più che rispondere |
| pozzi | board | 2 | 0–4 | dramma; più di 4 blocca troppo |
| imprevisti | board | 4 | 0–8 | varietà; ogni imprevisto toglie una domanda |
| `answer_think_seconds` | Ruleset | 4 | 1–15 | pressione: sotto 3 si sbaglia per fretta |
| `question_words_per_second` | `config_timing.json` | 3 | 1–8 | tempo per leggere |
| `answer_reveal_seconds` | `config_timing.json` | 1,5 | 0,5–5 | quanto si vede la risposta giusta |
| `ai_answer_seconds` | `config_timing.json` | 3 | 1–8 | attesa prima che l'IA risponda |
| `quiz_normal`, `quiz_hard` | `config.json`, `ai` | 40–75, 70–95 | 0–100, `min ≤ max` | difficoltà dell'IA (Q3) |
| `correct_answer_rolls_again` | Ruleset | `false` | sì/no | ritmo: con `true` vince chi sa, più in fretta |
| `held_token_rerolls` | Ruleset | 1 | 0–9 | quanto vale una giusta su una piuma già presa; oltre 2 i turni di chi sa si allungano troppo |
| `skip_idle_questions` | Ruleset | `true` | sì/no | ritmo: niente domande che non cambiano nulla |
| `held_token_lost_on_wrong` | Ruleset | `false` (`true` in "Piume in bilico") | sì/no | rischio e rimonte: le piume si possono perdere, la partita dura di più |
| `final_question` | Ruleset | `false` | sì/no | un ultimo ostacolo prima di vincere |
| `max_rounds` | Ruleset | `null` | `null` o ≥ 10 | tetto alla durata |
| domande per categoria | pack | ≥ 30 per tema | ≥ 10 | sotto 10 si ripetono entro una partita (Q4: ~5 domande per categoria a testa) |

La disposizione di `quiz-42`: le 6 categorie a rotazione (1, 2, 3, 4, 5, 6, 1,
…), con i 2 pozzi (10, 31), i 4 imprevisti (4, 15, 26, 37) e 12 caselle vuote
(3, 7, 11, 14, 18, 21, 24, 28, 32, 35, 39, 42) al posto di alcune caselle, distanti tra loro; nessuna
categoria ha due caselle di fila. Le caselle vuote vengono dal playtest del
2026-12-20: la piuma resta su ogni casella di categoria (niente "quartier
generale": partita più viva, e un pack non deve scrivere centinaia di
domande), ma qualche tiro a vuoto allunga un poco la partita. Simulazione,
4 IA medie: 36 caselle di categoria → 72 turni in media e 54 domande; 30 → 72;
24 (questa) → 95 turni e 56 domande, cioè un minuto circa in più senza più
domande ripetute; 18 → 117.

## Acceptance Criteria

1. **GIVEN** il pack openoca, **WHEN** si apre il selettore delle modalità,
   **THEN** "L'oca sapiente" compare sotto la classica; la classica gioca come
   prima (tutti i test esistenti verdi).
2. **GIVEN** un tabellone `wrap` di 42 caselle e una pedina sulla 40, **WHEN**
   tira 5, **THEN** arriva sulla 3, `laps` sale di 1 e il log ha `lapped`.
3. **GIVEN** una pedina sulla 2 di un tabellone `wrap`, **WHEN** un effetto la
   sposta di −4, **THEN** arriva sulla 40 e `laps` non cambia.
4. **GIVEN** lo stesso seed, **WHEN** si gioca due volte con le stesse azioni,
   **THEN** mazzi, domande pescate e ordine delle risposte sono identici
   (anche tra host e ospite online).
5. **GIVEN** una categoria con 3 domande, **WHEN** se ne pescano 3, **THEN**
   sono tutte diverse; alla quarta il log ha `deckReshuffled`.
6. **GIVEN** una domanda a schermo, **WHEN** l'umano preme `2`, **THEN** è
   scelta la seconda risposta mostrata; se è giusta e la piuma manca, la piuma
   vale 1; in ogni caso il turno finisce.
7. **GIVEN** una domanda di 12 parole e `think` 4, **WHEN** nessuno risponde,
   **THEN** dopo 8 s (turbo acceso o spento) arriva `timeout` e la risposta è
   sbagliata, anche in una partita locale.
8. **GIVEN** un giocatore con 5 piume su 6, **WHEN** risponde giusto
   sull'ultima categoria, **THEN** la partita finisce con `win` e lui è primo.
9. **GIVEN** 10 000 domande a 4 risposte, **WHEN** risponde un'IA `easy`,
   `normal`, `hard`, **THEN** le risposte giuste sono 25% ± 2, 57,5% ± 2,
   82,5% ± 2.
10. **GIVEN** un pack con una trappola senza `escape` su un tabellone `wrap`,
    **WHEN** si carica, **THEN** il validatore dà `trap_needs_escape_on_wrap`.
11. **GIVEN** un pack con una categoria senza domande nel tema scelto, **WHEN**
    si carica, **THEN** il validatore dà `category_without_questions`.
12. **GIVEN** una pedina che finisce nel pozzo, **WHEN** al turno dopo tira 3,
    **THEN** resta e il turno finisce; **WHEN** tira 4, **THEN** esce, avanza
    di 4 e, se arriva su una categoria, risponde.
13. **GIVEN** la schermata dei risultati, **THEN** la classifica è per
    spicchi, poi giri, poi casella, e mostra gli spicchi di ognuno.
14. **GIVEN** il log degli eventi (in partita e nel debug), **THEN** ogni
    domanda ha una riga breve ("Gemma: Storia, risposta giusta — piuma!").
15. Screenshot conservati in `production/qa/evidence/`: card domanda su
    desktop e telefono, rivelazione giusta/sbagliata, casella-freccia del giro,
    risultati.
16. **GIVEN** un giocatore con la piuma della Storia e `held_token_rerolls: 1`,
    **WHEN** nel suo turno risponde giusto su una casella della Storia, **THEN**
    ritira; **WHEN** risponde giusto su un'altra piuma già presa nello stesso
    turno, **THEN** il turno passa.
17. **GIVEN** il regolamento "Piume in bilico" e un giocatore con la piuma
    della Storia, **WHEN** sbaglia (o scade il tempo) su una casella della
    Storia, **THEN** la piuma torna a 0, con la sua riga nel log; su una
    categoria che non ha, una sbagliata non toglie nulla.
18. **GIVEN** una domanda su una piuma già presa, **THEN** la card mostra la
    pillola "Piuma già presa" con quello che c'è in gioco (regola 17c).
19. **GIVEN** "L'oca sapiente" e un giocatore che ha già ritirato in questo
    turno, **WHEN** finisce su un'altra piuma già presa, **THEN** nessuna
    domanda, il log ha la riga "piuma già presa: niente domanda" e il turno
    passa; con "Piume in bilico" la domanda si fa.

## Open Questions

- [x] Nome definitivo della modalità in openoca: **"L'oca sapiente"** ("The
  wise goose"), deciso dall'utente il 2026-12-20.

## Rimandati (da vedere più avanti, utente 2026-12-20)

Fuori dall'abbozzo: l'utente li rivede più avanti; nessuno blocca la modalità.

- [ ] (Claude) **Aspetto e musica per modalità o per tema**: un
  `modes/<mode>/<theme>/theme.json` e una cartella `music/` che sovrascrivono
  quelli di `themes/<theme>/` (regole 19–22 di modes-rulesets, decisione 14).
  Oggi la musica si cerca solo in `themes/<t>/`.
- [ ] (tu) **Piume sulla pedina**: si vedono solo nell'HUD e nei risultati;
  arrivano con il nuovo sistema di pedine.
- [ ] (tu/Claude) **Domande del tema**: il formato le accetta
  (`modes/quiz/<theme>/questions.json`), ma openoca ha solo le 240 comuni (40 per categoria).
- [ ] (tu/Claude) **Imprevisti del quiz per tema**: oggi i 5 di
  `events/quiz.json` valgono per tutti i temi, senza testi propri del tema.
- [ ] (tu) **Prova online con amici**: il controllo automatico host + ospite
  passa (`online.spec.ts`, "the wise goose online"), la prova vera no.
