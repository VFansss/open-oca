# Attributi ed entità

> **Status**: Designed
> **Author**: utente + Claude
> **Last Updated**: 2026-12-25
> **Last Verified**: 2026-12-05
> **Implements Pillar**: 2 "L'imprevisto fa la storia", 5 "Il motore serve ogni versione"

## Summary

Gli attributi sono i valori interi con nome (nel pack openoca soldi e posizione; un pack ne aggiunge altri)
che giocatori e regista portano con sé; caselle ed eventi li cambiano, entro
limiti, e ogni cambio si vede come "+50 [moneta]". Per chi gioca sono il peso
delle scelte: un imprevisto conta perché si sente cosa costa. Quando un
attributo attraversa una soglia scritta nel pack (per esempio la bancarotta),
si lancia un evento, subito o pianificato.

> **Quick reference** — Layer: `Foundation` · Priority: `MVP` · Key deps: `Formato dei pack e validazione`
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-05 — Lean mode

## Overview

Un **attributo** è un valore con nome, intero, che un'**entità** porta con sé:
soldi, vita, fortuna, sfacciataggine, o qualunque altro attributo dichiari il
pack. Le entità sono i giocatori e il regista; il motore permette di dare
attributi a ogni entità futura senza casi speciali (Pilastro 5). Ogni attributo
ha un valore iniziale, limiti facoltativi (min e max) e una **rappresentazione**
decisa dal pack (etichetta, icona, eventualmente un modellino), usata da ogni
feedback. Anche la **posizione sul tabellone** è un attributo, `position`,
gestito dal motore: per questo un movimento si mostra come "−3 [icona della
casella]" sopra la pedina, con la stessa grammatica di "+50 [moneta]". Caselle
ed eventi cambiano gli attributi solo attraverso l'effetto `attribute` del
formato dei pack. Questo sistema definisce anche la **bancarotta**: cosa succede
quando un attributo scende sotto una soglia scritta nel pack.

Per chi gioca, gli attributi sono **il peso delle scelte**. Un imprevisto con
due opzioni conta perché si sente cosa costa: rischiare 50 monete per avanzare
di tre caselle, o pagare per salvare un turno. Senza attributi
il gioco dell'oca resta pura fortuna di dado. Con attributi leggeri, pochi e
leggibili (anti-pilastro "niente simulazione complessa"), le scelte degli
imprevisti diventano decisioni da raccontare (Pilastro 2).

## Detailed Design

### Core Rules

1. **Entità.** Oggi sono i giocatori e il regista. Ogni nuovo tipo di entità
   riceve attributi allo stesso modo, senza casi speciali.
2. **Dichiarazione** (`attributes.json`, GDD 2): un attributo è
   `{ id, label, initial, min?, max?, icon, model?, visible?, entities?, show?, by_players? }`.
   - `model`: nome facoltativo di un modellino del tema, per il feedback 3D;
   - `visible`: default `true`;
   - `entities`: a quali entità appartiene, default `["player"]`; si può
     aggiungere `"director"`.

   Un attributo non dichiarato **non esiste**: non si legge come 0 (come nel
   prototipo); il pack non passa la validazione.
3. **Valori:** sempre interi. Ogni entità parte da `initial`.
4. **Limiti:** `nuovo = clamp(vecchio + delta, min, max)`. Il **cambio
   applicato** è `nuovo − vecchio`, ed è quello che vede il giocatore: con 30
   monete e −50 il feedback mostra "−30" e il valore resta a 0.
5. **Cambi:** un attributo cambia **solo** con l'effetto `attribute` (GDD 2),
   in tre forme: `delta`; `min` / `max` (estratti dal generatore casuale del
   regista); `set` (un valore preciso, per esempio "riparti con 100 monete").
6. **Ogni cambio è un evento del log:**
   `{ entity, attribute, requested, applied, value, cause }`, dove `cause` è la
   casella, l'evento o la soglia che l'ha provocato. Replay e rete lo
   riproducono identico.
7. **Posizione:** `position` è del motore. Vale da 0 alla lunghezza del
   tabellone, cambia solo con gli effetti di movimento (GDD 8), è sempre
   visibile; il pack le dà solo `label` e `icon`. Il suo cambio usa la stessa
   grammatica: "−3 [icona della casella]". Limiti e rimbalzo oltre l'arrivo sono
   del GDD 8; qui il cambio applicato è la differenza tra posizione finale e
   iniziale.
8. **Attributi nascosti** (`visible: false`): nessun feedback a schermo, niente
   HUD, niente schermata dei risultati. Restano nel log e le regole possono
   usarli.
9. **Soglie:** una regola di innesco del pack (GDD 10) può osservare un
   attributo con `at_most: N` o `at_least: N`. Questo sistema segnala
   l'**attraversamento**: per `at_most`, quando il valore arriva a ≤ N dopo
   essere stato sopra N; per `at_least`, quando arriva a ≥ N dopo essere stato
   sotto N. La regola decide quale evento lanciare e **quando** (subito, come
   prossimo loop, in prospettiva). Una pedina sulla casella d'arrivo non fa
   scattare soglie: l'arrivo vale più della bancarotta (GDD 11, decisione
   dell'utente 2026-12-06).

   **Quando si valuta** (decisione 2026-12-05): a **fine di ogni lista di
   effetti**, mai in mezzo. Gli effetti di una casella o di un evento si
   applicano tutti (per un evento `all`, a tutti i bersagli) e si giocano gli
   imprevisti che la lista lancia (effetti `event`), e alla fine di ciascuno si
   valutano già tutte le soglie; poi scattano le regole `tile_landed` della
   casella e infine si valutano le soglie non ancora scattate (ordine completo:
   GDD 1, regola 8, passi 1–2). Le soglie si guardano sul valore di quel momento, non sui cambi intermedi: +50 e −50
   nella stessa lista non fanno scattare niente. Se una lista ne fa scattare
   un'altra (un movimento che porta su una casella), si valuta alla fine di
   ciascuna, la più interna per prima, tranne dentro un evento `all`: lì le
   liste interne (caselle raggiunte con un movimento) non sono punti di
   valutazione, e le soglie si valutano una volta dopo l'ultimo bersaglio.
   Un evento lanciato "subito" entra a quel confine (GDD 1, regola 8).
   La **bancarotta** del pack openoca è questa regola: "soldi ≤ 0 → lancia
   subito l'evento *Bancarotta*", con effetti `release` (esce dalla
   trappola, GDD 7), `move_to: 0` e `attribute set: 100`.
10. **Come si mostra** (`show`, 2026-12-25; GDD 36): `number` (il default, un
    numero), `steps` (una tacca per punto) o `bar` (una barra piena). Per tacche
    e barre `max` è il 100%; senza `max` si mostra il numero. Vale nelle righe
    dei giocatori e in ogni forma, corta o lunga; il valore resta scritto
    nell'etichetta letta ad alta voce.
11. **Valori per numero di giocatori** (`by_players`, 2026-12-25; GDD 36 regola
    8): una lista che dà a `initial` e a `max` il valore per 1, 2, 3… giocatori
    all'inizio della partita; oltre la fine della lista vale l'ultimo.

### States and Transitions

Per ogni coppia (entità, regola di innesco con soglia; due regole con la stessa
soglia hanno stati separati):

| Stato | Passa a | Quando |
|---|---|---|
| Armata | Scattata | a un punto di valutazione (regola 9) il valore è dal lato sbagliato (≤ N per `at_most`, ≥ N per `at_least`) |
| Scattata | Armata | a un punto di valutazione il valore è dal lato sicuro (> N per `at_most`, < N per `at_least`) |
| Scattata | Scattata | altri punti di valutazione dal lato sbagliato non fanno scattare di nuovo |

A inizio partita la soglia è **Armata** se il valore iniziale è dal lato
sicuro, **Scattata** se è già oltre: in quel caso scatta solo dopo che il
valore è tornato dal lato sicuro e l'ha riattraversata.

### Interactions with Other Systems

| Sistema | Riceve da questo | Gli fornisce |
|---|---|---|
| 2 Formato dei pack | — | schema di `attributes.json` (con `visible`, `model`, `entities`) ed effetto `attribute` (con `set`) |
| 1 Regista | eventi di cambio nel log, segnali di soglia | generatore casuale, il momento in cui si applicano gli effetti |
| 10 Regole di innesco | attraversamenti di soglia | quale evento lanciare e quando |
| 8 Dado e movimento | — | i cambi di `position` |
| 9 Imprevisti | — | gli effetti `attribute` degli eventi |
| 11 Vittoria | nessuno: gli attributi non contano per vincere né per la classifica (decisione 2026-12-05) | — |
| 12 IA | i valori visibili | — |
| 17 Rendering, 21 HUD | cambi applicati, rappresentazione, `visible` | la disposizione a schermo (UI Requirements) |

## Formulas

### F1. Cambio con limiti

The attribute_change formula is defined as:

`nuovo = clamp(vecchio + delta, lo, hi)`; `applicato = nuovo − vecchio`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| vecchio | int | lo–hi | calculated | valore prima del cambio |
| delta | int | −9 999 – 9 999 | data file (effetto) | cambio chiesto |
| lo | int | `min` del pack, altrimenti −9 999 | data file / constant | limite inferiore |
| hi | int | `max` del pack, altrimenti 9 999 | data file / constant | limite superiore |

**Output Range:** `applicato` tra `lo − vecchio` e `hi − vecchio`; il valore
resta sempre tra `lo` e `hi`.
**Example:** 30 monete, `min` 0, delta −50 → nuovo 0, applicato −30 (il
feedback mostra "−30").

*Perché ±9 999 (decisione 2026-12-05):* numeri da gioco da tavolo, pillole di
feedback corte su telefono. Un pack può stringere il limite con `min` / `max`,
non allargarlo.

### F2. Cambio casuale

The random_delta formula is defined as:

`delta = min_d + floor(r × (max_d − min_d + 1))`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| min_d, max_d | int | −9 999 – 9 999, min_d ≤ max_d | data file (effetto) | estremi, inclusi |
| r | float | [0, 1) | calculated (RNG seedato del regista, GDD 1) | numero casuale |

**Output Range:** da `min_d` a `max_d`, ogni valore con la stessa probabilità.
**Example:** `min −4`, `max −1`, r = 0,6 → −4 + floor(2,4) = −2.

### F3. Impostazione

The attribute_set formula is defined as:

`nuovo = clamp(set, lo, hi)`; `applicato = nuovo − vecchio`

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| set | int | −9 999 – 9 999 | data file (effetto) | valore da impostare |

**Output Range:** come F1.
**Example:** soldi a 0, `set 100` → applicato +100.

### F4. Attraversamento di soglia

The threshold_crossing formula is defined as:

`at_most N`: scatta ⇔ armata ∧ `valore ≤ N`;
`at_least N`: scatta ⇔ armata ∧ `valore ≥ N`

La formula si applica a un **punto di valutazione** (fine di una lista di
effetti, regola 9): `valore` è quello di quel momento.

**Variables:**
| Variable | Type | Range | Source | Description |
|----------|------|-------|--------|-------------|
| N | int | lo–hi | data file (regola di innesco, GDD 10) | soglia |
| valore | int | lo–hi | calculated | valore dell'attributo al punto di valutazione |
| armata | bool | — | calculated (States and Transitions) | la soglia può scattare |

**Output Range:** vero o falso.
**Example:** soldi da 20 a 0 con `at_most 0` → scatta; poi da 0 a −10 (con
`min −100`) → non scatta di nuovo; poi a 5 (si riarma) e a 0 → scatta.

### Valori estremi e cicli

- `delta = 0`, o un valore già al limite → applicato 0: **nessuna pillola di
  feedback**, ma il cambio resta nel log.
- Una soglia fuori da `lo`–`hi` (per esempio `at_most −5` con `min 0`) non può
  scattare: avviso del validatore.
- La bancarotta del pack openoca è un **meccanismo di recupero** voluto
  (decisione 2026-12-05): chi resta senza soldi riparte dalla partenza con 100.
  Costa poco a chi è indietro e molto a chi è avanti, e tiene la partita aperta
  (Pilastro 2). Se un giocatore la sfrutta apposta, il pack può aggiungere
  `cooldown_rounds` alla regola (GDD 10). Il motore non crea cicli che premiano
  chi è avanti; se ce ne sono, vengono dagli eventi del pack. Il bilanciamento
  di entrate e uscite lo verificano il GDD 9 e i playtest.

## Edge Cases

**Dichiarazione**

- **Se `min` > `max`, `initial` è fuori da `min` / `max`, o un valore supera
  ±9 999**: errore del validatore (GDD 2).
- **Se `min` = `max`**: avviso; l'attributo non può cambiare.
- **Se un attributo con `entities: ["director"]` viene cambiato sul giocatore
  (o il contrario)**: errore del validatore se l'entità è nota (una casella, un
  evento `current` su un giocatore), avviso se non lo è (soggetto non
  giocatore, GDD 9). Un'entità ha solo gli attributi dichiarati per il suo
  tipo.

**Cambi**

- **Se un evento con `target: all` cambia un attributo**: il cambio si applica
  a ogni giocatore in gara, uno alla volta nell'ordine dei posti; ogni cambio è
  un evento del log a sé.
- **Se lo stesso effetto composto cambia due volte lo stesso attributo** (+50
  poi −30): i cambi si applicano in ordine, ognuno con il suo limite e il suo
  feedback.
- **Se un cambio supera il limite** (−50 con 30 monete e `min` 0): il valore va
  al limite e il feedback mostra il cambio applicato, "−30" (F1).
- **Se l'applicato è 0**: nessuna pillola di feedback; il cambio resta nel log.
- **Se un giocatore ha già finito la gara**: gli eventi `target: all` non lo
  toccano (valgono per chi è in gara, GDD 2); i suoi attributi restano fermi; non
  contano per la classifica, che dipende solo dalla posizione (GDD 11).
- **Se un giocatore viene cacciato o esce**: i suoi attributi restano nel log,
  ma per lui non scatta più nessuna soglia.

**Soglie**

- **Se allo stesso punto di valutazione scattano più soglie** (da 20 a 0 con
  `at_most 0` e `at_most 10`): scattano tutte, nell'ordine in cui sono scritte
  in `rules.triggers`; ogni regola lancia il suo evento. In un evento `all`
  si valuta una volta, dopo l'ultimo bersaglio, nell'ordine dei posti, anche
  quando l'evento sposta le pedine su caselle con effetti (GDD 1, regola 8,
  "Evento `all`").
- **Se in una stessa lista un attributo passa oltre la soglia e torna indietro**
  (−50 poi +50): a fine lista il valore è dal lato sicuro e non scatta niente;
  i due cambi restano nel log.
- **Se l'evento lanciato da una soglia cambia di nuovo lo stesso attributo**
  (la bancarotta fa `set 100`): al punto di valutazione successivo il valore è
  dal lato sicuro e la soglia si riarma. Il giro "≤ 0 → set 100" non si ripete
  da solo, perché una soglia Scattata non scatta di nuovo; le catene di eventi
  "subito" restano limitate da `max_chain` (GDD 1).
- **Se la soglia scatta durante il turno del giocatore, con lancio "subito"**:
  l'evento entra **prima** del loop corrente, al confine di fine lista; il
  loop corrente viene sospeso e riprende dal passo dopo la lista (indice dei
  sistemi; lo definisce il GDD 1).
- **Se la soglia è su un attributo nascosto**: scatta normalmente; l'evento si
  vede, il valore no.

**Visibilità e IA**

- **Se un attributo è nascosto**: l'IA (GDD 12) non lo vede, come un umano. Il
  log in rete lo contiene: in P2P chi vuole barare può leggerlo, e tra amici è
  accettato (indice dei sistemi, rischio del sistema 6).

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** oltre ai giocatori, un attributo può avere entità `actor:<id>` (un attore del regista, al posto della vecchia entità `director`); un effetto `attribute` su un attore porta il campo `actor`. In openoca è il `level` della piena.

**A monte:**

| Sistema | Tipo | Cosa fornisce |
|---|---|---|
| 2 Formato dei pack (`design/gdd/pack-format.md`) | forte | schema di `attributes.json`, effetto `attribute` |

Il GDD 2 elenca già il 4 tra i sistemi a valle: il legame è bidirezionale.

**Nessuna dipendenza dal Regista:** le regole di questo sistema sono calcoli
puri. Il regista (GDD 1) li chiama, passa il numero casuale e scrive il log;
quindi è il 1 a dipendere dal 4, non il contrario.

**A valle:**

| Sistema | Tipo | Cosa usa |
|---|---|---|
| 1 Regista | forte | F1–F4, evento di cambio nel log, segnali di soglia |
| 7 Tabellone | forte | effetti `attribute` sulle caselle |
| 8 Dado e movimento | forte | `position` |
| 9 Imprevisti | forte | effetti `attribute` degli eventi |
| 10 Regole di innesco | forte | soglie `at_most` / `at_least` |
| 11 Vittoria | forte | solo `position`: gli altri attributi non contano per vittoria e classifica |
| 12 IA | debole | valori visibili |
| 13 Giocatori | forte | attributi di ogni giocatore |
| 17 Rendering | debole | `model`, pillole 3D |
| 21 HUD | debole | `label`, `icon`, `visible`, regole di disposizione |

Nell'indice dei sistemi il 4 è tra le dipendenze di 10, 12 e 21 (decisione
2026-12-05, già registrata).

## Tuning Knobs

| Manopola | Dove | Intervallo sicuro | Cosa cambia |
|---|---|---|---|
| `initial`, `min`, `max` di un attributo | pack (`attributes.json`) | dentro ±9 999; `min` ≤ `initial` ≤ `max` | quanto pesa ogni scelta; `min` = `max` blocca l'attributo |
| `delta`, `min` / `max`, `set` di un effetto | pack (caselle, eventi) | dentro ±9 999 | quanto costa o rende un evento (il bilancio è del GDD 9 e dei playtest) |
| soglia `N` di una regola | pack (`rules.triggers`) | dentro `min`–`max` dell'attributo | quando scatta la bancarotta o un evento a soglia |
| limite ±9 999 | costante del motore | non modificabile dal pack | lunghezza delle pillole di feedback; cambiarlo richiede una minor del gioco |

## Visual/Audio Requirements

*`art-director` non consultato — modalità Lean (sistema Economy). Rivedere a
mano prima della produzione.*

- **Pillola di feedback** (art bible, Sezioni 3 e 7): pillola crema sopra la
  pedina con segno, valore e icona, in quest'ordine; mai testo libero sopra il
  3D. "Bene" in verde (`#2f7a4a` chiaro, `#7fd39a` scuro), "male" in rosso
  (`#b23a48` chiaro, `#f08a96` scuro). Il colore non è mai l'unico segnale:
  sempre segno e direzione (il guadagno sale, la perdita scende).
- **Posizione:** usa l'icona della casella d'arrivo, "−3 [icona]".
- **`model`:** se presente, un piccolo modellino 3D accompagna la pillola (per
  esempio una pila di monete); facoltativo, deciso dal GDD 17.
- **Audio:** un suono breve per guadagno e per perdita, tramite gli eventi
  audio del GDD 23; nessun suono per gli attributi nascosti.

## Game Feel

- Il cambio si vede **nel momento dell'evento che lo causa**; la pillola resta
  il tempo di lettura del GDD 30.
- Si vede sempre il **cambio applicato**, mai quello chiesto ("−30" se c'erano
  solo 30 monete), così il giocatore non si sente imbrogliato.
- Un attraversamento di soglia arriva **dopo** la pillola che l'ha causato:
  prima "−50", poi l'evento (per esempio la bancarotta).

## UI Requirements

Regole decise dall'utente (2026-12-05):

1. **Forma lunga:** etichetta, valore e icona. **Forma corta:** valore e icona,
   senza etichetta.
2. **Telefono:** sempre la forma corta.
3. **Schermi più grandi:** forma lunga; ciò che non ci sta passa alla forma
   corta.
4. **Priorità al proprio personaggio:** i suoi attributi in forma lunga quando
   c'è spazio; quelli degli altri sempre in forma corta.
5. **Mai sforare lo schermo:** se nemmeno la forma corta ci sta, si mostrano i
   primi attributi nell'ordine di dichiarazione del pack più un gettone "+N"
   che apre l'elenco completo. Nessun numero tagliato a metà.
6. Testo di almeno 16 px, salvo le etichette non essenziali (art bible,
   Sezione 7).

> **📌 UX Flag — Attributi ed entità**: questo sistema ha requisiti di
> interfaccia. Prima delle epiche, `/ux-design` deve definire lista giocatori e
> pillole, insieme al GDD 21.

## Cross-References

| Documento | Cosa si usa |
|---|---|
| `design/gdd/pack-format.md` | schema di `attributes.json`, effetto `attribute` (con `set`), id `position` riservato, valori interi |
| `design/gdd/systems-index.md` | bancarotta come evento, inserimento "subito" prima del loop corrente, rischio "barare in P2P" |
| `design/gdd/game-concept.md` | Pilastri 2 e 5, anti-pilastro "niente simulazione complessa" |
| `design/art/art-bible.md` Sezioni 3, 4b, 7 | pillola, colori bene/male, icone, 16 px |

## Acceptance Criteria

Test automatici (Vitest, `tests/unit/game/attributes/`) tranne AC-14 (screenshot).

**Regole**

- **AC-01** — **GIVEN** un pack con `money` (initial 100), **WHEN** parte una
  partita a 3 giocatori, **THEN** ogni giocatore ha `money` = 100 e il regista
  non ha `money` (`entities` di default `["player"]`).
- **AC-02** — **GIVEN** un evento che legge o cambia `fame`, non dichiarato,
  **WHEN** si valida il pack, **THEN** c'è un errore; in partita nessuna
  lettura restituisce 0 in silenzio.
- **AC-03** — **GIVEN** `money` a 30 con `min` 0, **WHEN** arriva `delta −50`,
  **THEN** il valore è 0, l'applicato −30 e il log contiene
  `{ requested: −50, applied: −30, value: 0 }`.
- **AC-04** — **GIVEN** `money` a 0, **WHEN** arriva `set 100`, **THEN** il
  valore è 100 e l'applicato +100.
- **AC-05** — **GIVEN** `position` alla casella 10, **WHEN** un effetto
  `attribute` prova a cambiarla, **THEN** il validatore dà errore; **WHEN**
  arriva `move −3`, **THEN** il log contiene un cambio di `position` con
  applicato −3.
- **AC-06** — **GIVEN** un attributo `visible: false` cambiato di +5, **WHEN**
  si legge il feedback, **THEN** non c'è pillola né HUD, ma il log contiene il
  cambio.

**Formule**

- **AC-07** — **GIVEN** un attributo senza `min` / `max` a 9 990, **WHEN**
  arriva `delta +50`, **THEN** il valore è 9 999; a −9 990 con −50 è −9 999.
- **AC-08** — **GIVEN** `min −4, max −1` e un RNG fisso che dà r = 0,0, 0,6,
  0,999, **WHEN** si estrae, **THEN** i delta sono −4, −2, −1; con lo stesso
  seed la sequenza è identica.
- **AC-09** — **GIVEN** `delta 0`, oppure un valore già a `max` con delta
  positivo, **WHEN** si applica, **THEN** l'applicato è 0, nessuna pillola, il
  log c'è.

**Soglie**

- **AC-10** — **GIVEN** `at_most 0` su `money` a 20, **WHEN** `money` va a 0,
  **THEN** la soglia scatta una volta; **WHEN** poi va a −10 (`min −100`),
  **THEN** non scatta; **WHEN** torna a 5 e poi a 0, **THEN** scatta di nuovo.
- **AC-11** — **GIVEN** `money` iniziale 0 e `at_most 0`, **WHEN** parte la
  partita, **THEN** la soglia non scatta.
- **AC-12** — **GIVEN** `at_most 10` e `at_most 0`, in quest'ordine, e `money`
  a 20, **WHEN** `money` va a 0, **THEN** scattano entrambe, nell'ordine
  scritto.
- **AC-15** — **GIVEN** `at_most 0` su `money` a 20, **WHEN** una lista di
  effetti fa −50 e poi +50, **THEN** a fine lista nessuna soglia scatta e il
  log contiene entrambi i cambi; **GIVEN** un evento `all` con −50 e P2 a 20
  soldi, **WHEN** si applica ai 3 giocatori, **THEN** la bancarotta di P2 entra
  solo dopo che P3 ha ricevuto il suo −50.

**Tra sistemi**

- **AC-13** — **GIVEN** il pack openoca con la regola "soldi ≤ 0 → evento
  *Bancarotta* subito" (`move_to 0`, `set 100`), **WHEN** un giocatore alla
  casella 30 scende a −20, **THEN** l'evento entra prima del loop corrente, il
  giocatore va alla casella 0 con 100 monete e il loop sospeso riprende
  (regressione della bancarotta del prototipo, tramite il GDD 1).
- **AC-14** *(screenshot in `production/qa/evidence/`)* — **GIVEN** un telefono
  in verticale e un desktop, **WHEN** il proprio giocatore guadagna +50
  monete, **THEN** su telefono la pillola mostra valore e icona, su desktop
  etichetta, valore e icona, e nulla esce dallo schermo.

**Non coperti qui:** la lista giocatori (gli altri con sola icona) è dei criteri
del GDD 21; il modellino 3D di un attributo (`model`) del GDD 17.

## Open Questions

| # | Domanda | Chi | Entro |
|---|---|---|---|
| 1 | Attributi anche su altre entità (caselle, voci della timeline)? | GDD 1 | GDD 1 |
| 2 | Gli attributi nascosti si rivelano nella schermata dei risultati (colpo di scena)? Non contano per la classifica | GDD 11 / 22 | GDD 11 |
| 3 | ~~Vittoria basata su un attributo?~~ **Risolta 2026-12-05:** no. Gli attributi, soldi compresi, non contano per vittoria e classifica: decide la posizione. Vincolo per il GDD 11 | utente | — |
| 4 | Un suono diverso per ogni attributo? | GDD 23 | GDD 23 |
| 5 | Che conseguenze hanno vita e fortuna? **Rimandata (decisione utente 2026-12-05):** non blocca l'MVP. Dal 2026-12-06 il pack openoca ha solo `position` e `money`: vita e fortuna torneranno quando un effetto le userà | utente / GDD 9 | dopo l'MVP |
