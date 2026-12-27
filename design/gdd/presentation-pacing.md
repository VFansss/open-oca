# Ritmo di presentazione

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-07
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 2 "L'imprevisto fa la storia"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Il regista risolve un turno in un istante; lo schermo invece lo racconta un
passo alla volta. Il **match controller** legge il log del regista un evento
alla volta e tiene ciascuno a schermo per una durata definita (salti, dado,
card, caselle, attributi). Solo quando lo schermo è in pari l'IA può agire e i
pulsanti dell'umano funzionano. Il turbo accorcia i turni degli altri, mai il proprio; "Avanti"
salta l'attesa di una card da leggere; la pausa ferma tutto. Tutti i tempi
stanno in `data/config_timing.json`.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `1 Regista, 5 Localizzazione, 25 Impostazioni`

## Overview

Il gioco dell'oca è divertente se si **vede** che cosa succede: la pedina che
conta le caselle, l'oca che la rilancia, la card che si apre. Il regista
(headless, GDD 1) non conosce il tempo; il match controller (`src/play`) dà il
tempo agli eventi. Lo schermo non va mai avanti rispetto al log e non mostra
mai qualcosa che il log non ha ancora: per questo lista giocatori, timeline e
pedine leggono lo stato "come mostrato", non lo stato vero del regista.

## Detailed Design

### Core Rules

**1. Riproduzione del log.** Il controller ha un cursore sul log del regista. A
ogni passo, se non c'è un'attesa in corso, prende il prossimo evento, lo
consegna alla presentazione (`sink.show`) e lo tiene a schermo per la sua
durata (regola 2). Gli eventi con durata 0 passano nello stesso passo.

**2. Durate.** Per tipo di evento:

| Evento | Durata |
|---|---|
| `moved` | `hopCount · hop_seconds` (un salto per casella; un salto diretto lontano = 3) |
| `rolled` | `roll_seconds`, **senza turbo** (regola 5) |
| `eventShown` (card da leggere) | `max(base, lettura)`, GDD 9 |
| `eventShown` (card con scelte di un'IA) | `ai_choice_seconds` |
| `eventShown` (card a cui risponde un umano) | 0: aspetta la risposta |
| `chose` di un'IA | `max(card_seconds, lettura)` |
| card che apre **ogni** turno, scelta di un'IA o di un altro schermo | `eventShown` di un'IA `hand_seconds`; `chose` = tempo del messaggio dell'opzione scelta, almeno `card_play_seconds` |
| `chose` di un umano | `event_seconds` |
| `landed` su casella speciale | `max(event_seconds, min(tile_max_seconds, parole / tile_words_per_second))` |
| `landed` su casella semplice | `event_seconds` |
| `loopStarted` | `loop_seconds` |
| `attribute` | `attribute_seconds` |
| `skipped`, `stuck`, `trapped`, `released`, `trapReleased`, `trapEscaped`, `finished`, `reroll`, `skipNext`, `chainStopped`, `kicked` | `event_seconds` |
| `matchOver` | `end_seconds` |
| altri | 0 |

**2b. La card di ogni turno** (utente, 2026-12-27). Una card che un innesco lancia
all'inizio di ogni turno, sempre la stessa, dopo il primo giro si sa a memoria: di quella
degli altri conta solo che cosa hanno scelto. Prima teneva lo schermo 27 secondi a turno;
misurato in 4 (un umano e 3 IA), "Tutti per oca" passa da 24–31 a 10–15 minuti e "Oca per
tutti" da 11–15 a 4–7. Il turno di un umano di questo schermo non cambia.

**3. Stati.** `playing` (un evento è a schermo o il log ha eventi non mostrati),
`caughtUp` (tutto mostrato, il regista aspetta qualcuno), `done` (partita finita
e mostrata).

**4. Chi può agire.** Solo in `caughtUp`. Un'IA agisce dopo `think_seconds` per
tiro e conferma, subito per una scelta (GDD 12). L'input di un umano prima di
`caughtUp` è ignorato (nessuna azione "in anticipo").

**5. Velocità** *(riscritta con la prova dell'utente del 2026-12-25)*.
Impostazione del giocatore (GDD 25), commutabile in partita (tasto `T`), un passo
per pressione: **Normale → Turbo ⚡ → Turbo 2 ⚡⚡ → Normale** (nel codice `off`,
`turbo`, `hyper`).

| | Normale | Turbo | Turbo 2 |
|---|---|---|---|
| Il proprio turno | tutto, ritmo pieno | uguale | uguale |
| Turni degli altri | ritmo pieno | `turbo_speed` | `hyper_speed` |
| Card di un'IA | si vede, con la sua scelta | un messaggio: "Maga · Il bivio: Destra" | niente |
| Card per tutti, carta giocata dalla mano | si vede | si vede | niente, nei turni degli altri |
| Casella speciale degli altri | messaggio, tempo di lettura | messaggio, tempo di lettura | solo la mossa |

- **Normale fa vedere tutto**: nessuna card e nessuna casella si salta.
- **Il turno di un umano di questo schermo va sempre a ritmo pieno**, a ogni
  velocità: si accorcia solo l'attesa.
- **Una card aperta da leggere non accelera in Turbo.** Il dado non accelera mai:
  rotola `roll_seconds` in tempo reale, perché il suo risultato si legge
  (richiesta 15).
- Una card a cui deve rispondere un umano si vede sempre.

In Turbo la card saltata lascia il posto al suo messaggio: una card con scelte
aspetta la scelta e dice titolo e scelta insieme; una senza scelte dice il titolo.
Il messaggio resta per tutto il tempo che la partita lo aspetta.

**5b. Turbo 2.** **I turni che nessun umano di questo schermo gioca** (quelli delle
IA e del regista) mostrano solo le azioni: dado, salti, pedine e i tag sopra le
pedine ("−3 [casella]", "+50 [moneta]"). Il tempo di quegli eventi cambia così:
- `eventShown` e `chose` valgono 0;
- `landed` su una casella speciale vale `event_seconds`, non il tempo di lettura.

Un messaggio compare solo se tocca un umano di questo schermo (spostato, fermato,
un attributo che cambia) nel turno di un altro. Online ogni velocità vale solo per
il proprio schermo.

**6. Avanti.** Su una card da leggere (`eventShown` o `chose` con tempo), il
pulsante "Avanti", Spazio o Invio chiudono subito l'attesa: si passa al
prossimo evento. Non vale per le altre attese (salti, dado).

**6b. Che cosa chiude una card.** Ogni evento del turno che viene dopo la card la
chiude. **Non** la chiude ciò che arriva da fuori del turno, in qualunque momento:
l'ora che passa (`timeOfDay`, GDD 19) e chi entra in corsa (`joined`). Una card
chiusa in anticipo lascia la partita ferma, senza spiegazione, per tutto il suo
tempo di lettura: era il blocco di 10–28 secondi visto nella prova del
2026-12-25 con il ciclo giorno e notte acceso (`src/ui/card-events.ts`).

**7. Pausa.** In una partita locale la pausa (GDD 22) ferma il controller: il
tempo non scorre, l'IA non agisce, il regista non accetta azioni. In rete (VS)
la pausa apre solo il menu e la partita continua. La **pausa per tutti** di chi ospita
([room-roles.md](room-roles.md), GDD 28) ferma il controller di ogni schermo come in
locale, e lo fa ripartire dopo 3 secondi da dov'era (`src/play/match-hold.ts`).

**8. Lo stato mostrato.** HUD, timeline e pedine si aggiornano con gli eventi
mostrati, non con lo stato del regista. Esempio: la casella di un giocatore
nella lista cambia quando la sua pedina arriva, non quando il regista ha già
risolto il turno (GDD 21).

**9. Tempi dell'interfaccia.** Il blocco `screen` di `config_timing.json` tiene
i tempi che non riguardano il log: messaggi (`toast_seconds`, più
`roll_toast_extra_seconds` per il tiro), etichette brevi (`pill_seconds`),
impulso di una casella (`tile_pulse_seconds`), scorrimento della timeline
(`timeline_slide_seconds`). Questi non dipendono dal turbo.

**10. Un file solo.** Ogni tempo ha `value`, `min`, `max`, `step` e `note` in
italiano. Sono del motore, non del pack (richiesta 18): un pack non cambia il
ritmo. `prefers-reduced-motion` toglie gli scorrimenti (timeline), non le attese.

**Domande (GDD 34, 2026-12-19).** La card di una domanda ha un conto alla
rovescia `T = parole / question_words_per_second + answer_think_seconds`
(GDD 34, Q2) che **non** si accorcia col turbo e vale anche nelle partite
locali, dove i timer delle card sono spenti: è una regola della modalità, non
una difesa dall'AFK. Dopo la risposta la card resta `answer_reveal_seconds`
con la risposta giusta in verde e quella scelta, se sbagliata, in rosso. Valori
nuovi in `config_timing.json`: `question_words_per_second` (3),
`answer_reveal_seconds` (1,5), `ai_answer_seconds` (3).

### States and Transitions

| Da | A | Quando |
|---|---|---|
| playing | playing | finisce la durata, c'è un altro evento |
| playing | caughtUp | finisce la durata, il log è finito, il regista aspetta |
| playing | done | mostrato `matchOver` |
| caughtUp | playing | un'azione aggiunge eventi al log |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | le azioni (quando in pari) | il log, la fase |
| 12 IA | il permesso di agire | l'azione |
| 17 Rendering, 20 Timeline, 21 HUD | `show(e)`, `hold` (barra) | — |
| 25 Impostazioni | — | turbo, movimento ridotto |
| 22 Schermate | lo stato `done` | pausa |
| 5 Localizzazione | — | i testi da contare |

## Formulas

**Tempo di gioco:** `dt_gioco = dt_reale · ritmo`; il dado consuma `dt_reale`.
`ritmo = 1` nel turno di un umano di questo schermo e in Normale; altrimenti
`turbo_speed` in Turbo (1 con una card da leggere aperta), `hyper_speed` in
Turbo 2. In Turbo 2 un evento "zitto" (regola 5b) dura 0, oppure `event_seconds`
se è l'atterraggio su una casella speciale.

**Card saltata in Turbo:** la durata è quella del suo messaggio, con la formula
della casella speciale: sulle parole di titolo e scelta per `chose`, sul titolo per
una card senza scelte, 0 per una card che aspetta la scelta. Esempio, 12 parole:
`12 / 2,5 = 4,8 s` di gioco, `4,8 / 1,5 = 3,2 s` reali.

**Parole:** si contano i pezzi separati da spazi nel testo già tradotto nella
lingua del giocatore (GDD 5).

**Casella speciale:** `max(event_seconds, min(tile_max_seconds, parole /
tile_words_per_second))`. Esempio, l'oca "Oca" + "Avanzi di nuovo dello stesso
numero." (7 parole): `7 / 2,5 = 2,8 s`. Il pozzo con un testo di 20 parole: `min(5, 8) = 5
s`.

**Durata di un turno tipico** (1d6, tiro 4, casella semplice):
`loop 0,3 + think/IA 0,45 + dado 0,7 + 4 · 0,2 + landed 0,5 ≈ 2,75 s`; quello di
un'IA in Turbo `≈ 2,05 / 1,5 + 0,7 ≈ 2,07 s`, in Turbo 2 `≈ 2,05 / 3 + 0,7 ≈ 1,38 s`.

| Variabile | Valore | Intervallo | Effetto |
|---|---|---|---|
| `hop_seconds` | 0,2 | 0,05–0,6 | velocità della pedina |
| `roll_seconds` | 0,7 | 0,1–2 | attesa del dado |
| `loop_seconds` | 0,3 | 0–2 | pausa all'inizio di ogni loop |
| `think_seconds` | 0,45 | 0–3 | "pensiero" dell'IA |
| `event_seconds` | 0,5 | 0,1–2 | eventi brevi |
| `tile_words_per_second` | 2,5 | 0,5–8 | lettura delle caselle |
| `tile_max_seconds` | 5 | 0,5–15 | tetto per una casella |
| `attribute_seconds` | 0,45 | 0–2 | cambio di un attributo |
| `end_seconds` | 1,5 | 0–5 | prima della classifica |
| `turbo_speed` | 1,5 | 1–4 | ritmo dei turni degli altri in Turbo |
| `hyper_speed` | 3 | 1,5–8 | ritmo dei turni degli altri in Turbo 2 |

I tempi delle card sono nel GDD 9.

## Edge Cases

- **Se il giocatore attiva il turbo durante un salto**: il resto dell'attesa
  scorre più veloce dal passo successivo; nessun salto si ripete.
- **Se l'umano preme Spazio mentre una card dell'IA è a schermo**: chiude solo
  quell'attesa (regola 6); non tira il dado finché lo schermo non è in pari.
- **Se il log ha 30 eventi in fila** (catena di oche e un evento `all`): li
  mostra tutti, uno dopo l'altro; nessuno si salta.
- **Se la finestra perde il fuoco**: il gioco avanza a passi fissi di 1/60 s per
  fotogramma (`STEP` in `src/main.ts`) e il browser smette di chiedere
  fotogrammi; la partita si ferma e riprende da dove era, senza saltare attese.
  In rete (VS) questo non basta: è una domanda aperta.
- **Se `loop_seconds` o `attribute_seconds` è 0**: l'evento passa nello stesso
  passo, senza pausa.
- **Se la pausa arriva a metà di una card da leggere**: la barra si ferma e
  riprende da lì.
- **Se il testo è lunghissimo** (un pack con una card di 200 parole): la card
  resta `200 / 1,5 + 3 ≈ 136 s`, ma "Avanti" la chiude; un tetto per le card è
  una domanda aperta.

## Dependencies

**A monte:** 1 Regista, 5 Localizzazione, 25 Impostazioni (turbo).

**A valle:** 12 IA, 17 Rendering, 18 Telecamera, 20 Timeline, 21 HUD, 22
Schermate (pausa), 24 Accessibilità (VS), 28 Ruoli (la pausa per tutti).

## Visual/Audio Requirements

- La barra sotto una card da leggere si riempie con `hold.elapsed / hold.total`.
- La velocità si vede: il pulsante sotto i giocatori dice "Turbo" attenuato (Normale),
  "Turbo ⚡" o "Turbo ⚡⚡" (GDD 21 regola 8).

## Game Feel

Il ritmo normale deve lasciare il tempo di capire senza annoiare; il turbo serve
a chi conosce già le card. La regola d'oro: **mai** una pedina che si muove
prima che il dado si fermi, **mai** un pulsante attivo mentre la scena sta
ancora raccontando.

## UI Requirements

Pulsante turbo (`T`), "Avanti" su una card da leggere (Spazio/Invio), pausa
(`Esc`/`P`).

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 1 | [director.md](director.md) | il log |
| Regola 2 | [events-cards.md](events-cards.md), Formulas | tempi delle card |
| Regola 2 | [dice-movement.md](dice-movement.md), regola 12 | `hopCount` |
| Regola 4 | [ai.md](ai.md), regola 6 | quando agisce l'IA |
| Regola 5 | [settings.md](settings.md) | `turbo` |
| Regole 9–10 | `data/config_timing.json` | tutti i tempi |

## Acceptance Criteria

- **AC-01** — **GIVEN** un tiro di 4 su una casella semplice, **WHEN** si gioca,
  **THEN** la pedina parte dopo che il dado si è fermato e arriva dopo `4 ·
  hop_seconds`.
- **AC-02** — **GIVEN** il Turbo, **WHEN** tira un'IA, **THEN** il dado resta
  `roll_seconds` e i salti durano `hop_seconds / turbo_speed`; **WHEN** tira l'umano
  di questo schermo, a qualunque velocità, **THEN** durano `hop_seconds`.
- **AC-03** — **GIVEN** lo schermo che mostra ancora un salto, **WHEN** l'umano
  preme Spazio per tirare, **THEN** il regista non riceve `roll`.
- **AC-04** — **GIVEN** una card da leggere, **WHEN** si preme "Avanti", **THEN**
  si passa subito all'evento successivo.
- **AC-05** — **GIVEN** la pausa in una partita locale, **WHEN** passano 10 passi,
  **THEN** il cursore del log e l'attesa restano uguali.
- **AC-06** — **GIVEN** un giocatore che risolve un turno con un'oca, **WHEN** la
  pedina è ancora a metà del primo cammino, **THEN** la lista giocatori mostra
  ancora la casella di partenza.
- **AC-07** — **GIVEN** `config_timing.json`, **WHEN** il test della
  configurazione lo legge, **THEN** ogni tempo ha `value` tra `min` e `max` e una
  `note`.
- **AC-08** — **GIVEN** il Turbo 2, **WHEN** un'IA atterra su un imprevisto e
  sceglie, **THEN** la card, la scelta e il messaggio non compaiono, `eventShown` e
  `chose` durano 0, e una casella speciale dell'IA dura `event_seconds`. Una card a
  cui risponde un umano si vede (`tests/unit/play/match-controller.test.ts`,
  "hyperturbo"; e2e "hyperturbo hides the cards…").
- **AC-09** — **GIVEN** la stessa partita di IA più un umano, **WHEN** la si gioca
  alle tre velocità, **THEN** in Normale si apre ogni card; in Turbo nessuna card di
  un'IA, un messaggio per ogni sua scelta, e le card per tutti come in Normale; in
  Turbo 2 nessuna delle due; e ogni velocità finisce prima della precedente (e2e
  `boot.spec.ts`).
- **AC-10** — **GIVEN** il ciclo giorno e notte più veloce, **WHEN** si gioca una
  partita intera in Normale, **THEN** la partita non aspetta mai il tempo di una card
  che non è a schermo (e2e `time-of-day.spec.ts`, regola 6b).

- **AC-11** — **GIVEN** la card "Il tuo turno" della coop (GDD 35 regola 20), **WHEN**
  sceglie un'IA o un altro schermo, **THEN** resta solo il tempo di leggere l'opzione
  scelta; una card che esce solo in certi turni, o non è sempre la stessa, tiene il suo
  tempo di lettura (`tests/unit/play/match-controller.test.ts`).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Un tetto alla durata di una card da leggere (oggi solo "Avanti" la chiude) | ux-designer | Vertical Slice |
| In rete il ritmo è dell'host o di ciascuno? | network-programmer | Vertical Slice |
