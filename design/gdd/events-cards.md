# Imprevisti e carte

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 2 "L'imprevisto fa la storia", 3 "Le regole vivono nei pack"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Gli imprevisti sono gli eventi del pack: un titolo, un testo e degli effetti,
oppure due scelte. Sono raccolti in **gruppi** (`events`, `director`,
`bankruptcy` nel pack openoca). Quando un effetto `event` o una regola di innesco
(GDD 10) chiama un gruppo, il regista ne pesca uno a caso e lo mostra in una
**card**. Questo GDD definisce la pesca, il bersaglio, le scelte, chi le fa e
quanto resta a schermo la card.

> **Quick reference** — Layer: `Feature` · Priority: `MVP` · Key deps: `1 Regista, 2 Formato dei pack, 4 Attributi, 7 Tabellone`

## Overview

L'imprevisto è il cuore del Pilastro 2: fa nascere le storie che si raccontano
dopo la partita ("il mercante mi ha venduto la mappa e sono finita nel pozzo").
Nel gioco non ci sono mazzi né carte fisiche: "card" è solo il riquadro che
mostra un evento (GDD 2, regola 7). Ogni pesca usa il generatore del regista,
quindi con lo stesso seed escono gli stessi eventi. Un evento si gioca in un
**loop evento** (GDD 1): può toccare al giocatore che l'ha attivato (`current`)
o a tutti quelli in gara (`all`).

## Detailed Design

### Core Rules

**1. Gruppi.** `events.json` mappa un id di gruppo a una lista non vuota di
eventi. Il gruppo è l'unico modo di chiamare un evento: l'effetto `{ type:
"event", group }` di una casella o di un'opzione, una regola di innesco (GDD 10)
o il lancio dell'oca master (GDD 29, Alpha).

**2. Quando si pesca.** L'effetto `event` non pesca subito: mette il gruppo in
coda e il loop evento parte al confine della lista di effetti (GDD 1, regola 8,
passo 1). La pesca avviene quando il loop **inizia**, non quando viene messo in
timeline: un evento in attesa nella timeline mostra il gruppo, non l'evento.

**3. La pesca.** Uniforme, con reimmissione: ogni evento del gruppo ha la stessa
probabilità, e lo stesso evento può uscire due volte di fila. Il log ha
`eventDrawn` con gruppo, id e indice.

**4. Bersaglio.**
- `current`: il soggetto del loop, cioè chi ha attivato l'evento (o chi indica
  la regola di innesco). Se al momento della pesca non è più in gara (arrivato,
  uscito) il loop cade (`actor_gone`; `no_subject` se non c'era un soggetto).
- `all`: tutti i giocatori in gara al momento dell'inizio del loop, in ordine di
  posto. Ognuno applica gli effetti fino in fondo, un giocatore dopo l'altro.

**5. Effetti senza scelta.** Un evento con `effects` aspetta una conferma (`ack`)
dal soggetto, poi applica gli effetti (GDD 1, regola 8). Un evento `all` non
aspetta nessuno: la card resta per il tempo di lettura e gli effetti si
applicano a tutti.

**6. Scelte.** Un evento con `options` ha esattamente 2 scelte `{ label, effects
}`, solo con `target: current`. Il regista aspetta `choose` dal soggetto; il log
ha `chose` con l'indice. Allo scadere del tempo (`timeout`, GDD 1 regola 11)
vale `default`, oppure la scelta 0. Una scelta può avere `effects: []` (rifiutare).

**7. Eventi dentro un evento all.** Un effetto `event` o una casella raggiunta
durante un evento `all` non interrompe il giro: i loop che vorrebbe far partire
"ora" vengono messi da parte e partono alla fine dell'evento `all`, in ordine
(GDD 1, `deferredEvents`).

**8. Chi sceglie.** Un umano sceglie con i pulsanti della card o con i tasti `1`
e `2`. Un'IA sceglie con il punteggio del GDD 12; la sua card resta a schermo
per `ai_choice_seconds` prima della scelta, così gli altri leggono le opzioni.

**9. Testi.** `title`, `text` e `label` sono testi del pack: stringhe o mappe per
lingua (GDD 5), sempre mostrati come testo semplice, senza segnaposto. Una
`label` dice l'effetto in breve tra parentesi ("Compra la mappa (-40, avanti di
4)"): è una convenzione del pack, il gioco non la genera.

**10. Gruppi del regista.** I gruppi che parte il regista da solo (`director`,
`bankruptcy`) sono normali gruppi di eventi; li distingue solo chi li chiama (le
regole di innesco, GDD 10) e il loro aspetto in timeline, che il core dà per
ogni gruppo e il tema può cambiare (GDD 20 regola 5, GDD 32 regola 2b).

**11. Da 2 a 4 opzioni (GDD 34, 2026-12-19).** La regola 6 si allarga: un
evento con `options` ne ha **da 2 a 4**; i tasti sono `1`–`4`. La probabilità
dell'IA `normal` di scegliere la migliore diventa `(1 − m) + m / k` con `k`
opzioni (GDD 12).

**12. Domande (GDD 34).** La modalità quiz aggiunge l'effetto `question`: un
loop domanda con 2–4 risposte, una giusta (la prima nel pack, mescolata alla
pesca), da un mazzo per categoria **senza reimmissione** che si rimescola
quando finisce. Gli eventi restano con la pesca della regola 3 (con
reimmissione).

### States and Transitions

Un loop evento passa per: **in timeline (gruppo) → iniziato (pesca) → aspetta
ack / choose (o nessuna attesa per `all`) → effetti → chiuso**. Se il soggetto
non è in gara alla pesca: **iniziato → caduto**.

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | i gruppi, gli effetti | generatore, loop evento, attese, `deferredEvents` |
| 2 Formato | — | `events.json`, validazione (2 scelte, `default`) |
| 4 Attributi, 7 Tabellone, 8 Movimento | gli effetti | il loro significato |
| 10 Regole di innesco | — | quando partono i gruppi del regista |
| 12 IA | le opzioni | la scelta |
| 20 Timeline, 21 HUD | `eventDrawn`, `chose` | la card, i pulsanti |
| 30 Ritmo | l'evento | tempi di lettura |

## Formulas

**Pesca.** Con `n` eventi nel gruppo e `r` del generatore in [0, 1):

`indice = ⌊r · n⌋`, probabilità di ogni evento `1 / n`

Esempio: gruppo `events` del pack openoca, `n = 16`, `r = 0,4` → indice 6
(`village-feast`). Probabilità di vedere lo stesso evento due volte di fila:
`1 / n` (6,25 %).

**Tempo di una card** (presentazione, `data/config_timing.json`):

`parole = parole di title + text + label`
`lettura = parole / reading_words_per_second + reading_extra_seconds`
`card = max(base, lettura)`, con `base = director_card_seconds` per un evento
`all`, `card_seconds` per gli altri. Una card con scelte di un'IA resta
`ai_choice_seconds` prima della scelta, poi ancora `max(card_seconds, lettura)`
con la scelta evidenziata. Una card con scelte o "OK" di un umano non ha tempo:
aspetta la risposta.

| Variabile | Valore | Intervallo |
|---|---|---|
| `reading_words_per_second` | 1,5 | 0,5–8 |
| `reading_extra_seconds` | 3 | 0–10 |
| `card_seconds` | 2,8 | 0,3–8 |
| `director_card_seconds` | 4,4 | 0,5–10 |
| `ai_choice_seconds` | 2 | 0,5–5 |

Esempio: "Pioggia improvvisa" + il suo testo = 14 parole → 14 / 1,5 + 3 = 12,3
s, contro una base di 2,8 → la card resta 12,3 s, salvo "Avanti" (una card da
leggere si chiude prima con il pulsante, GDD 20). In Turbo la card di
un'IA diventa un messaggio (GDD 30 regola 5); una card che si vede non accelera.

## Edge Cases

- **Se un gruppo chiamato non esiste**: il validatore rifiuta il pack (errore
  sull'effetto o sulla regola); un comando `launch` dell'oca master con un
  gruppo sconosciuto viene rifiutato dal regista.
- **Se un gruppo ha un solo evento** (`bankruptcy`): esce sempre quello.
- **Se il soggetto arriva prima che il suo evento inizi**: il loop cade, la card
  non si mostra; la timeline lo segna caduto.
- **Se un evento `all` parte quando nessuno è in gara**: non succede, perché la
  partita è già finita (GDD 11).
- **Se un'opzione contiene `event`**: il nuovo loop parte dopo gli effetti
  dell'opzione, come per le caselle.
- **Se un'opzione contiene `reroll` o `move_again` fuori dal turno del
  giocatore**: `reroll` gli dà un turno in più subito dopo il loop corrente,
  `move_again` ripete il cammino che l'ha portato lì (GDD 8, regole 7–8). Nessuna
  carta del regista dà un "tira ancora": un tiro regalato a tutti non è
  un'imprevisto, è un turno in più per tutti (decisione dell'utente 2026-12-06).
- **Se un evento `all` fa arrivare qualcuno**: chi arriva esce dalla gara; gli
  effetti per chi segue continuano.
- **Se un'IA e un umano hanno lo stesso evento con scelta**: l'IA non può scegliere
  per l'umano; ogni azione è firmata dal soggetto (GDD 1, regola 10).
- **Se il giocatore umano chiude la card con "Avanti" su un evento con scelte**:
  non si può; un evento con scelte si chiude solo scegliendo.

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** il vocabolario degli effetti ha anche `flood` e `drain`; gli effetti per i giocatori hanno `who` (`self`, `chosen`, `others`, `all`, `leader`, `last`) e `among`; un'opzione con `who: chosen` chiede un giocatore (regola 13 del GDD 35).

**A monte:** 1 Regista, 2 Formato dei pack, 4 Attributi, 7 Tabellone, 8 Movimento
(significato degli effetti).

**A valle:** 10 Regole di innesco, 12 IA, 20 Timeline e card, 21 HUD, 29 Lancio
di eventi dell'oca master, 30 Ritmo.

## Visual/Audio Requirements

- Card: riquadro con titolo, testo e, se ci sono, le due scelte numerate; bordo nel
  colore del soggetto, con l'aspetto del regista per i gruppi del regista (art
  bible §7, GDD 20).
- Card di un'IA: le scelte elencate, non premibili; quella scelta si evidenzia
  quando arriva.
- Un suono breve all'apertura della card; uno diverso per le card del regista.

## Game Feel

L'imprevisto deve sembrare un piccolo colpo di scena: la card si apre al
centro, si legge con calma e la scelta conta (soldi contro caselle). Le scelte
dell'IA si vedono, così si può ridere delle sue decisioni.

## UI Requirements

Pulsanti delle due scelte nella card e nella zona azioni, con i tasti `1` e `2`;
"Avanti" per le card da leggere; barra che si riempie per il tempo di lettura
(GDD 20, 21).

**Avviso sulle scelte** (decisione dell'utente 2026-12-06, cross-review D2-1).
Un'opzione che per quel giocatore farebbe scattare una regola a soglia del pack
(GDD 10) porta un'etichetta "⚠ <nome del gruppo>" nel colore del gruppo (GDD 32,
regola 2b), per esempio "⚠ Bancarotta" su "Compra la mappa (−40)" con 30 soldi;
il titolo dice "Questa scelta fa scattare: Bancarotta". Il regista lo calcola
senza cambiare nulla (`optionThresholds`): contano solo i cambi fissi
(`delta`, `set`), applicati in ordine con `min`/`max` dell'attributo; un
intervallo casuale non si prevede. Vale per le card da scegliere e per quelle
da leggere di un altro giocatore. È generico: il pack non dichiara nulla.

**La faccia del giocatore** (richiesta dell'utente del 2026-12-20). Una card per
un giocatore mostra la sua icona (GDD 13 regola 7: la foto della figura del pack
nel suo colore, o il disegno dell'archetipo) in un cerchio a cavallo del bordo
alto, centrata. Su un telefono o uno schermo basso (gli stessi limiti che tolgono
i pulsanti dalla card, GDD 22 regola 5) non c'è. Una card per tutti non ha faccia.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regole 1, 6 | [pack-format.md](pack-format.md), regola 7 | `events.json`, 2 scelte, `default` |
| Regole 2, 7 | [director.md](director.md), regola 8 | confine della lista, eventi rimandati |
| Regola 4 | [director.md](director.md), regola 9 | soggetto del loop |
| Regola 6 | [director.md](director.md), regola 11 | `timeout` |
| Regola 10 | [event-triggers.md](event-triggers.md) | gruppi del regista |
| Formulas | `data/config_timing.json`, `readingSeconds` in `src/play/match-controller.ts` | tempi della card |

## Acceptance Criteria

- **AC-01** — **GIVEN** un gruppo di 4 eventi e il generatore che dà 0,6, **WHEN**
  il loop inizia, **THEN** esce l'evento di indice 2 e il log ha `eventDrawn`
  con quell'indice.
- **AC-02** — **GIVEN** lo stesso seed, **WHEN** si gioca due volte la stessa
  partita, **THEN** escono gli stessi eventi nello stesso ordine.
- **AC-03** — **GIVEN** un evento `all` con `money +20` e 3 giocatori in gara su 4
  (uno arrivato), **WHEN** si applica, **THEN** solo i 3 in gara ricevono 20.
- **AC-04** — **GIVEN** un evento con scelte per un umano, **WHEN** preme `2`,
  **THEN** il log ha `chose` con `option 1` e si applicano gli effetti della
  seconda scelta.
- **AC-05** — **GIVEN** un evento con scelte e `default: 1`, **WHEN** arriva
  `timeout`, **THEN** si applica la scelta 1; senza `default` la scelta 0.
- **AC-06** — **GIVEN** un evento `current` in timeline per un giocatore, **WHEN**
  quel giocatore arriva prima che l'evento inizi, **THEN** il loop cade con
  `actor_gone` e nessuna card si mostra.
- **AC-07** — **GIVEN** un evento `all` durante il quale un giocatore finisce su
  una casella con `event`, **WHEN** l'evento `all` finisce, **THEN** il nuovo
  evento parte dopo, non nel mezzo.
- **AC-08** — **GIVEN** la card di un'IA con scelte, **WHEN** si mostra, **THEN**
  resta `ai_choice_seconds` prima della scelta e le opzioni non sono premibili.
- **AC-09** — **GIVEN** 30 soldi, una soglia `at_most 0` e un'opzione "−40",
  **WHEN** si mostra la card, **THEN** l'opzione ha "⚠ Bancarotta" e le altre no;
  **GIVEN** 0 soldi, **THEN** nessuna etichetta (non c'è più niente da
  attraversare) (test unitario del regista; e2e
  `production/qa/evidence/card-bankruptcy-warning-2026-12-06.png`).
- **AC-10** *(2026-12-20)* — **GIVEN** una card che aspetta la risposta del
  giocatore 0 con una figura del pack, su uno schermo da 1280 × 720, **THEN** la
  card ha in alto al centro, sopra il bordo, la stessa foto della sua riga nel
  pannello giocatori; **WHEN** lo schermo diventa 390 × 844, **THEN** la faccia non
  si vede (e2e con screenshot `card-face-desktop`).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Pesi diversi per evento (`weight`) o eventi "rari"? Oggi la pesca è uniforme | game-designer | dopo l'MVP |
| Eventi con condizioni (solo se `money ≥ 40`)? Oggi un'opzione si può sempre scegliere, anche con soldi insufficienti | game-designer, utente | Vertical Slice |
| Più di 2 scelte per evento? | ux-designer | dopo l'MVP |
