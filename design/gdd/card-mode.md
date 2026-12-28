# Modalità a carte contro un nemico (La tana della volpe)

> **Status**: Implemented — 2026-12-25
> **Author**: utente + Claude
> **Last Updated**: 2026-12-25
> **Sistema**: 36 "Modalità a carte contro un nemico" (systems-index); in openoca "La tana della volpe"
> **Priority**: Alpha

## Summary

Una modalità cooperativa in cui la squadra deve **buttare giù la volpe prima
che qualcuno arrivi in fondo**. A ogni turno il giocatore sceglie una di tre
carte, poi il dado tira da solo: lo stesso numero colpisce la volpe e fa
avanzare la pedina. Chi viene colpito si arrabbia; a 3 di Rabbia prende fuoco
e il colpo dopo vale doppio.

> **Quick reference** — Layer: `Feature` · Priority: Alpha · Key deps: 1 Regista, 2 Formato dei pack, 4 Attributi, 9 Carte, 11 Vittoria, 12 IA, 14 Modalità, 35 Attori

## Overview

È l'oca al contrario: arrivare è la sconfitta. Il tabellone di 40 caselle è il
tempo che resta alla squadra, la barra della volpe è il lavoro da fare, e ogni
carta è un baratto tra i due. Il motore non impara "la volpe": impara una mano
di carte (`rules.cards`), un colpo contro l'attributo di un attore (`strike`) e
una vittoria per nemico abbattuto (`win: defeat`). Nome del nemico, figura,
carte, numeri e testi sono del pack, quindi un pack custom mette al posto della
volpe il nemico che vuole senza toccare il codice.

## Decisioni prese (utente, 2026-12-25)

1. **PvE per tutti**, da 1 a 6 giocatori; niente PvP in questa modalità.
2. **Tre righe bastano a spiegarla.** Una regola che non ci sta non entra:
   > Buttate giù la volpe prima che qualcuno arrivi in fondo.
   > Scegli una carta e tira: il dado fa danni, ma ti fa anche avanzare.
   > Se lei ti colpisce ti arrabbi: a 3 prendi fuoco e il colpo dopo vale doppio.
3. **La carta si sceglie a ogni turno.** Come tornano le carte usate è la
   differenza tra i due regolamenti (regola 5).
4. **La vita della volpe cresce con i giocatori** (regola 8).
5. **Le carte sono carte**: un ventaglio che si apre dal basso, non tre bottoni.
   Sotto è la stessa scelta delle altre card (tasti, online, log).
6. **La Rabbia si vede, non si legge**: tacche al posto del numero, fumo e
   fiamme sulla pedina.
7. **Si vince giocando bene**: chi sceglie a caso o carica sempre deve perdere
   quasi sempre (AC-10).

## Player Fantasy

*"Ancora un colpo e cade… ma se tiro sei siamo fritti."* La squadra picchia
qualcosa di grosso insieme e sente la fine del tabellone avvicinarsi. Il momento
da raccontare è la Carica in fiamme: tenuta da parte per due turni, giocata al
limite, con il dado che decide davanti a tutti. Farsi colpire non è solo una
sfortuna: è benzina.

## Detailed Design

### Core Rules

1. **Vittoria e sconfitta.** La squadra vince quando la vita del nemico scende
   a 0 (`win: { type: defeat, actor, attribute, at_most }`). Perde appena
   **chiunque** arriva all'ultima casella, o se finisce `max_rounds` (40). Il
   colpo viene prima dei passi: il tiro che fa entrambe le cose vince.
2. **La volpe.** A ogni round prepara una mossa e la fa entro il round (attore,
   GDD 35), tre eventi con lo stesso peso:

   | Mossa | Chi | Effetto |
   |---|---|---|
   | La volpe insegue | il primo | +3 caselle, +1 Rabbia |
   | La volpe sbuca fuori | l'ultimo | +3 caselle, +1 Rabbia |
   | La volpe ringhia | tutti | +2 caselle, +1 Rabbia |
3. **Tre carte**, uguali per tutti (evento con `cards: true`; ogni opzione ha
   un disegno `art`: `feet`, `beak`, `charge`):

   | Carta | Danni | Passi |
   |---|---|---|
   | Zampe piantate | metà dado, per eccesso | 0 |
   | Beccata | il dado | il dado |
   | Carica | il doppio | il doppio |
4. **Il colpo** (`strike: { hit, steps }`). La carta scelta vale per il tiro di
   quel turno: prima i danni a `rules.cards.target`, poi i passi. Con 0 passi la
   pedina non si muove e la sua casella non scatta di nuovo. `strike` esiste
   solo dentro un'opzione (errore `strike_outside_option`).
5. **La carta usata riposa** (`rules.cards.rest`):
   - **Mano aperta** (`den`, `rest: 1`): salta la mano dopo, poi torna da sola.
     Resta nel ventaglio, a faccia in giù.
   - **Mano contata** (`den-count`, `rest: until_empty`): sparisce dal ventaglio;
     tornano tutte su una casella carte, o quando sono state usate tutte.

   Un tempo scaduto o un'IA non giocano mai una carta a riposo.
6. **Le caselle**: *Nido* (3 indietro), *Rovi* (`hold`: la volpe si impiglia e
   salta il prossimo attacco, cioè un intero giro di giocatori; GDD 35 regola 6b,
   richiesta dell'utente del 2026-12-28, prima davano +1 Rabbia), *Carte fresche*
   (`deal`: tutta la mano torna). Quattro per tipo, le altre sono vuote.
7. **La Rabbia** (attributo 0–3, `rules.cards.fury`). A 3 il prossimo colpo fa
   danni ×2, **non** i passi, poi la Rabbia torna a 0. Sulla pedina: fumo che
   cresce a 1 e 2, fiamme del colore del giocatore a 3; le carte in mano
   prendono fuoco ai bordi e i danni stampati sono già raddoppiati.
8. **La vita della volpe** dipende dai giocatori all'inizio (`by_players`,
   GDD 4 regola 11): 48, 91, 135, 175, 218, 254 da 1 a 6. Chi entra a partita
   iniziata non la cambia. Un Regolamento può darle un'altra scala con
   `rules.cards.target.by_players`, che vale al posto di quella dell'attributo: la
   **Mano contata** ha 45, 83, 119, 153, 186, 216, perché con meno carte pronte si
   colpisce meno (prova dell'utente del 2026-12-25: era quasi impossibile).
9. **Il ventaglio.** Un tocco (o 1–3) alza la carta, un altro la gioca; un'altra
   carta alzata abbassa la prima. Invio o Spazio (A sul gamepad) alzano la
   prima carta pronta o giocano quella alzata, Esc la abbassa. Con le tacche,
   la barra e i numeri fa i conti il gioco: ogni carta dice da quanto a quanto
   colpisce e cammina con questo dado.
10. **Il ritmo.** La carta giocata va sul tavolo accanto al dado, che **tira da
    solo**: la carta è l'unica decisione del turno. Poi i numeri ("10 danni, 10
    passi"), poi la pedina cammina. Nella timeline la mano fa parte del turno,
    non è un passo a sé. Tempi in `data/config_timing.json`: `hand_seconds`,
    `card_play_seconds`, `strike_seconds`.
11. **I due numeri che contano** stanno sempre in alto: la vita del nemico e
    quanto è vicino all'arrivo il primo. Le ultime 6 caselle libere sono rosse
    (`hud.danger_tiles`). Una carta che può chiudere la partita lo dice prima:
    "6: vincete", "4–6: perdono tutti".
12. **La volpe reagisce**: barcolla a ogni colpo, di più se è in fiamme
    (`statue.hit_seconds`); al colpo che la azzera cade su un fianco e resta giù
    (`statue.fall_seconds`). Con il movimento ridotto non barcolla e si trova
    già a terra.
13. **I risultati** dicono perché è finita (volpe a terra dopo N round, chi è
    arrivato e quanta vita restava, tempo scaduto) e i danni di ciascuno. Nessuna
    classifica.
14. **Online** è la scelta di sempre (`choose`), poi un `roll` mandato dal
    dispositivo di chi ha giocato la carta; se l'host non risponde in 3 secondi
    lo rimanda. Protocollo versione 8 (dal 2026-12-28, per `hold`): un ospite di versione 7 non entra.

### States and Transitions

| Stato di una carta | Passa a | Quando |
|---|---|---|
| In mano | A riposo | giocata |
| A riposo | In mano | `rest` mani dopo; con `until_empty`, quando tutte sono state usate; con `deal` |

| Rabbia | Passa a | Quando |
|---|---|---|
| 0–2 | +1 (fino a 3) | la volpe colpisce |
| 3 | 0 | il colpo dopo, con danni ×2 |

### Interactions with Other Systems

| Sistema | Cosa cambia |
|---|---|
| 1 Regista | mano, riposo, colpo e furia nel log (`strike`, `dealt`, `eventShown.resting`) |
| 2 Formato dei pack | `rules.cards`, `win.defeat`, effetti `strike`, `deal` e `hold`, `cards` e `art` negli eventi |
| 4 Attributi | `show` e `by_players` (regole 10 e 11) |
| 6 Rete | versione 8 |
| 11 Vittoria | terza vittoria di squadra, senza classifica |
| 12 IA | punteggio K4 |
| 17 Rendering | fumo e fiamme, statua colpita, caselle rosse, disegni `cards` e `brambles` |
| 20 Timeline | la mano dentro il turno |
| 21 HUD | ventaglio, carta sul tavolo, barre del nemico |
| 32 Temi | icona di gruppo `fox` |

## Formulas

**K1. Danni** = `ceil(dado × hit) × furia`, con `furia` 2 a 3 di Rabbia, altrimenti 1.
Zampe piantate con un 5: `ceil(5 × 0,5) = 3`, in fiamme 6.

**K2. Passi** = `dado × steps`. La furia non li tocca.

**K3. Vita del nemico** = `by_players[giocatori − 1]`; oltre l'ultima voce vale
l'ultima. Cresce poco meno che in proporzione: più pedine portano più danni,
ma basta che ne arrivi una per perdere.

**K4. Punteggio dell'IA** per una carta: media, su tutti i tiri, di
- 1 se il nemico cade, 0 se la pedina arriva;
- altrimenti `forza / (forza + vita rimasta)`, dove
  `forza = Σ max(0, caselle rimaste − margine) × danno per casella` su tutta la
  squadra, ridotta fino a `pericolo` se il prossimo tiro può arrivare.

| Variabile | Config | Valore | Intervallo |
|---|---|---|---|
| danno per casella | `cards_tile_damage` | 1,6 | 0–6 |
| margine | `cards_margin` | 2 | 0–10 |
| pericolo | `cards_danger` | 0,6 | 0–1 |

### Bilanciamento misurato

Partite vinte su 100 (600 partite per caso, 2026-12-28, con i Rovi che fermano la
volpe), Mano aperta:

| Giocatori | IA facile | normale | difficile | sempre Carica | sempre Zampe |
|---|---|---|---|---|---|
| 1 | 27 | 64 | 72 | 17 | 26 |
| 2 | 15 | 58 | 76 | 4 | 43 |
| 3 | 4 | 48 | 70 | 0 | 45 |
| 4 | 5 | 44 | 74 | 0 | 54 |
| 5 | 2 | 46 | 71 | 0 | 51 |
| 6 | 2 | 43 | 70 | 0 | 60 |

Con la vita di prima (240 in 6) e i blocchi che si sommavano, *sempre Zampe*
vinceva il 78% in 6, più di chi gioca bene: per questo non si sommano e la vita è
un po' salita da 2 a 6 giocatori.

*Sempre Zampe* gioca la carta più prudente fra quelle pronte, *sempre Carica* la
più forte.
*(Misura del 2026-12-25.)* Con due compagni normali conta anche **un solo** giocatore: se gioca a caso si
vince il 24%, sempre Carica 2%, normale 49%, difficile 56%.

Mano contata, con la sua vita, rimasta uguale (600 partite per caso, 2026-12-28):

| Giocatori | IA facile | normale | difficile | sempre Carica | sempre Zampe |
|---|---|---|---|---|---|
| 1 | 39 | 64 | 70 | 33 | 45 |
| 2 | 34 | 62 | 70 | 24 | 46 |
| 3 | 31 | 56 | 63 | 20 | 41 |
| 4 | 29 | 50 | 57 | 18 | 42 |
| 5 | 26 | 47 | 58 | 18 | 44 |
| 6 | 27 | 56 | 65 | 17 | 44 |

Con la vita della Mano aperta, in 3, erano 8 / 29 / 38. Resta un po' più larga
della Mano aperta per chi gioca a caso, perché finire la mano obbliga a usare
tutte e tre le carte.

**Durata** con sole IA normali: 2,8 minuti da soli, 5,2 in 3, 8 in 6 (circa 10
round); un umano aggiunge il tempo di pensare.

## Edge Cases

- **Un colpo che abbatte la volpe e fa arrivare**: vince (regola 1).
- **Più danni della vita rimasta**: la vita si ferma a 0.
- **La volpe spinge qualcuno sull'ultima casella**: la squadra perde, anche se
  non era il suo turno.
- **Tutte le carte a riposo**: con `rest: 1` non succede; con `until_empty` la
  mano torna intera alla mano successiva.
- **Casella carte con tutta la mano pronta**: nessuna riga nel log.
- **Rabbia già a 3**: altri colpi della volpe spostano ma non aggiungono nulla.
- **Turno perso**: la mano non si apre e le carte a riposo non si avvicinano.
- **Un giocatore espulso o uscito**: la vita della volpe non cambia; dell'assente
  gioca l'IA (GDD 6 regola 8d).

## Dependencies

- **Dipende da**: 1, 2, 4, 6, 7, 8, 9, 10, 11, 12, 14, 20, 21, 35.
- **Dipendono da questo**: nessuno. Un pack custom può riusarla con un altro
  nemico cambiando attore, testi, figura ed eventi.

## Tuning Knobs

| Manopola | Dove | Valore | Se sale |
|---|---|---|---|
| vita per giocatori | `attributes/den.json` `by_players` | 48…254 | partita più lunga e più difficile |
| vita nella Mano contata | `rulesets/den-count.json` `cards.target.by_players` | 45…216 | uguale, solo per quel Regolamento |
| lunghezza del tabellone | `boards/den-40.json` | 40 | più facile |
| spinta della volpe | `events/den.json` | +3 / +2 | più difficile |
| soglia e moltiplicatore della furia | `rules/den.json` | 3 / ×2 | colpi più rari / più forti |
| riposo | `rules.cards.rest` | 1 o `until_empty` | meno libertà |
| ritmo | `hand_seconds`, `card_play_seconds`, `strike_seconds` | 0,7 / 1 / 1,4 | più lenta |
| caselle rosse | `hud.danger_tiles` | 6 | avviso prima |

## Visual/Audio Requirements

- Tre disegni di carta fatti dal gioco (zampe, becco, corsa), mai file del pack.
- Fumo e fiamme in due soli disegni per tutto il tavolo; fermi con il movimento
  ridotto.
- I Rovi sono una casella buona: pedana verde. Quando ferma, la volpe barcolla.
- Suoni sintetici: carta giocata, colpo, colpo in fiamme più basso e lungo.

## UI Requirements

- Desktop: ventaglio sopra la timeline, consiglio alla sua sinistra. Telefono:
  barre a tutta larghezza sotto la pausa, carte dentro i margini, bersaglio di
  almeno 48 px. Schermi bassi (handheld): carte più piccole, consiglio sopra.
- Ogni carta è un bottone con etichetta letta ad alta voce (nome, danni, passi,
  tiri che chiudono la partita); le barre sono `meter`.

## Acceptance Criteria

- **AC-01** — **GIVEN** un 5, **WHEN** si giocano Zampe, Beccata o Carica,
  **THEN** i danni sono 3, 5, 10 e i passi 0, 5, 10.
- **AC-02** — **GIVEN** 3 di Rabbia, **WHEN** si colpisce, **THEN** i danni
  raddoppiano, i passi no, e la Rabbia torna a 0.
- **AC-03** — **GIVEN** Mano aperta, **WHEN** si gioca una carta, **THEN** è
  coperta alla mano dopo e pronta a quella successiva.
- **AC-04** — **GIVEN** Mano contata, **WHEN** si gioca una carta, **THEN**
  sparisce, e torna su una casella carte o dopo le altre due.
- **AC-05** — **GIVEN** un tiro che abbatte la volpe e arriva, **WHEN** si
  risolve, **THEN** la squadra vince.
- **AC-06** — **GIVEN** la volpe ancora in piedi, **WHEN** uno arriva, **THEN**
  perdono tutti e i risultati dicono chi e quanta vita restava.
- **AC-07** — **GIVEN** il ventaglio aperto, **WHEN** si tocca due volte una
  carta o si preme due volte il suo numero, **THEN** la carta è giocata e il dado
  tira senza altri comandi.
- **AC-08** — **GIVEN** una carta che con certi tiri vince o perde, **WHEN** il
  ventaglio si apre, **THEN** la carta dice quali.
- **AC-09** — **GIVEN** un host e un ospite, **WHEN** giocano fino alla fine,
  **THEN** gli hash sono uguali e ogni carta dell'ospite ha un solo tiro.
- **AC-10** — **GIVEN** 100 partite per caso con 1, 3 e 6 giocatori, **WHEN**
  giocano le IA, **THEN** difficile vince 55–85, facile al massimo 40, almeno 30
  punti sotto, e caricare sempre vince meno di difficile.
- **AC-11** — **GIVEN** da 1 a 6 giocatori, **WHEN** parte la partita, **THEN**
  la vita della volpe è ogni volta più alta.
- **AC-12** — **GIVEN** gli altri regolamenti, **WHEN** si rigiocano con gli
  stessi seed, **THEN** le partite sono mossa per mossa quelle di prima.
- **AC-13** — **GIVEN** la volpe in piedi, **WHEN** una pedina si ferma sui Rovi,
  **THEN** sotto la sua vita si legge "Salta il prossimo attacco", il suo turno
  dopo passa senza carta, e poi torna ad attaccare.

Prove: `tests/unit/game/director/cards.test.ts`, `tests/unit/play/hand.test.ts`,
`tests/integration/den.spec.ts`, `tests/integration/online.spec.ts`; schermate
`production/qa/evidence/den-*-2026-12-25.png`, comprese quelle di una partita
vera (1 umano e 2 IA normali, vinta all'11° round).

## Open Questions

- Nessuna. ~~Le carte in mano PvP previste come "Modalità 3"~~: tagliate, questa
  modalità le sostituisce (decisione dell'utente, 2026-12-25).
