# Giocatori, posti e personaggi

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-19
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Chi gioca e come lo si riconosce: i **posti** della partita, ciascuno occupato
da un umano, da un'IA o vuoto; l'id, il nome e l'ordine di gioco di ogni
giocatore; l'**identità** (il colore, unico nella partita) distinta dal
**personaggio** (l'archetipo della pedina); e che cosa succede quando un
giocatore lascia. Più umani possono giocare sullo stesso dispositivo, a turno.

> **Quick reference** — Layer: `Core` · Priority: `MVP` · Key deps: `2 Formato dei pack, 4 Attributi, 32 Temi`

## Overview

Una partita di open-oca ha da 2 a 6 giocatori, tra persone e IA. Ognuno occupa un
**posto**: il posto decide l'ordine dei turni; colore e figura della pedina si
scelgono nella lobby (GDD 31 regola 6b). Il
regista conosce solo `id`, nome e chi controlla il posto (umano o IA); colori
e modelli appartengono alla presentazione. L'art bible (§5) separa
**identità** e **personaggio**; per decisione dell'utente del 2026-12-20 due
giocatori non hanno mai né lo stesso colore né la stessa figura.

## Detailed Design

### Core Rules

**1. Posti.** Una partita ha `N` posti, dove `N` è il numero di nomi in
`config.json` `seats` (oggi 6). Ogni posto è `human`, `ai` o `empty` (lobby, GDD
31). Il primo posto non è mai vuoto.

**2. Quanti giocatori.** Per iniziare servono almeno `min_players` (in
`config.json`, oggi 2) posti occupati e almeno un umano. Il massimo è `N`. Il
regista accetta anche 1 giocatore (test, ghost), ma la lobby no.

**3. Id e ordine.** L'id di un giocatore è `p` + indice del posto (`p0`, `p1`,
`p3` se il posto 2 è vuoto): resta lo stesso qualunque posto sia vuoto. I turni
seguono l'ordine dei posti occupati (GDD 1, regola 4). Il regista riceve i
giocatori già in quest'ordine (`playersOf` in `src/play/match-setup.ts`).

**4. Nome.** 1–16 caratteri dopo il trim; un nome vuoto torna al nome di default
del posto: quello del suo personaggio (GDD 31 regola 5). I nomi non devono essere unici: l'identità è il colore. Il nome
si mostra sempre come testo semplice (GDD 5, regola 7).

**5. Controllo.** `human` o `ai`. Un'IA ha un livello (`easy`, `normal`, `hard`,
GDD 12). Con più umani sullo stesso dispositivo ("hot seat") l'input vale per
l'umano di turno: il gioco firma l'azione con l'id di chi deve agire (GDD 1,
regola 10). L'etichetta "(tu)" accanto a un nome compare solo quando nella
partita c'è **un solo** umano.

**6. Identità: il colore** (decisione dell'utente del 2026-12-19: "solo colore"). Il colore di un giocatore è uno dei 12
colori del tema (GDD 32, art bible §4c), scelto nella lobby (GDD 31 regola 6b,
decisione del 2026-12-20); di default il posto `i` prende il colore `i`. Due
giocatori non hanno mai lo stesso colore. I simboli dei giocatori, che prima
affiancavano il colore, non esistono più.
Il colore scuro (`dark`) di ogni colore si calcola con la formula del GDD 2 (D4).

**7. Personaggio: pedana e figura** *(decisione dell'utente del 2026-12-19)*.
La pedina è una **pedana** disegnata dal gioco nel colore del giocatore, con il
bordo nel colore scuro, e sopra una **figura**. Se il pack ha delle figure
(GDD 2, regola 13), il posto `i` prende la figura `i` finché ce ne sono; gli
altri posti prendono l'archetipo `i mod numero_archetipi` del tema (art bible
§5). Questo è il **default**: nella lobby ogni posto sceglie la sua figura tra
quelle del pack e gli archetipi, e due giocatori non hanno mai la stessa figura
(GDD 31 regola 6b, decisione del 2026-12-20). Il gioco porta ogni figura del pack all'altezza della pedina, la centra
sulla pedana e ve la appoggia; la figura guarda verso +Z, come le pedine della
pipeline (GDD 26, regola 7). Se la figura ha una parte nel colore del
giocatore (GDD 2, regola 13, per esempio la maglia), quella parte prende il
colore scelto, sul tavolo e nell'anteprima della lobby (decisione dell'utente
del 2026-12-20). Il personaggio non ha effetti sulle regole.
Di notte, attorno alla pedana, una luce morbida del colore del giocatore
illumina il terreno, così la pedina si trova subito sul tabellone (richiesta
dell'utente del 2026-12-20); di giorno non c'è.

**8. Attributi.** Ogni giocatore parte con gli attributi del pack che hanno
`player` tra le entità (GDD 4), con il loro `initial`, e con posizione 0.

**9. Lasciare la partita.** Un giocatore lascia per un comando `kick` (oca
master o, in rete, "Espelli" di chi ospita, GDD 6 regola 8d). Da quel momento non è più "in
gara": i suoi turni futuri cadono, un suo loop sospeso cade al ritorno (GDD 1),
non conta per la liberazione dalle trappole né per la classifica di chi
arriva. Quando lo schermo mostra l'uscita, la sua riga lascia la lista giocatori e
la sua pedina il tabellone *(richiesta dell'utente del 2026-12-13)*; nella
classifica finale compare in fondo. Se non resta
nessuno in gara la partita finisce (GDD 11, motivo `empty` o `allFinished`).

**10. Nessuno stato fuori dal regista.** Tutto ciò che conta per le regole
(posizione, attributi, turni da saltare, trappola, arrivo, uscita) sta nello
stato del regista; la presentazione legge da lì (o dal log, per non andare in
anticipo sullo schermo: GDD 21).

### States and Transitions

| Stato del giocatore | Entra | Esce |
|---|---|---|
| **In gara** | inizio partita | arriva → Arrivato; lascia → Uscito |
| **Arrivato** | raggiunge l'arrivo (GDD 11) | — |
| **Uscito** | comando `kick` | — |

Gli stati del tabellone (libero, in sosta, in trappola) sono del GDD 7.

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 1 Regista | id, nome, controllo, ordine | turni, `left`, log `kicked` |
| 4 Attributi | — | attributi iniziali per `player` |
| 12 IA | i posti `ai` e il loro livello | le azioni |
| 31 Lobby | le regole 1–5 | i posti scelti |
| 32 Temi | indice del posto | colore, archetipo |
| 2 Formato dei pack | indice del posto | la figura del posto, se il pack ne ha (regola 7) |
| 17 Rendering | indice, colore, figura o archetipo | pedine: pedana e figura (regola 7) |
| 21 HUD | nome, colore, "(tu)", stato | — |
| 6 Rete (VS) | id e nome | chi è connesso, "Espelli" di chi ospita (regola 8d) |

## Formulas

**Id di un giocatore:** `id(i) = "p" + i`, con `i` indice del posto (0…N−1).

**Colore e archetipo** del posto `i`:

`colore(i) = colori_tema[i]`,
`archetipo(i) = archetipi_tema[i mod A]`

| Variabile | Significato | Valori |
|---|---|---|
| `i` | indice del posto | 0…N−1, N ≤ 12 |
| `colori_tema` | i 12 colori dei giocatori del tema (GDD 32) | 12 |
| `A` | archetipi del tema | ≥ 6 (art bible §5) |

Esempio: posti 0, 1, 3 occupati → `p0` colore 0, `p1` colore 1, `p3` colore 3 (il
colore 2 non compare in partita).

**Figura del posto** `i`, con `F` figure nel pack (GDD 2, regola 13):

`figura(i) = figure_pack[i]` se `i < F`, altrimenti `archetipi_tema[i mod A]`

Esempio: 2 figure e i posti 0, 1, 3 occupati → `p0` e `p1` hanno le figure 0 e 1,
`p3` l'archetipo 3.

**Scala di una figura del pack:** `s = H / h`, dove `h` è l'altezza del riquadro
che contiene il modello e `H` = 0,82 unità: sopra la pedana alta 0,08, la pedina
arriva a circa 0,9 come le sagome di oggi. Il modello, scalato, si sposta perché
il centro del riquadro, in pianta, cada sul centro della pedana e il suo punto più
basso sulla faccia di sopra della pedana.

| Variabile | Significato | Valori |
|---|---|---|
| `F` | figure del pack | 0 o più (0: solo archetipi) |
| `h` | altezza del modello nel suo `.glb` | > 0, in qualunque unità |
| `H` | altezza della figura sopra la pedana | 0,82 unità (1 unità = una casella) |

Esempio: un modello alto 1,8 → `s = 0,82 / 1,8 ≈ 0,456`.

**Può iniziare:** `occupati ≥ min_players` e `umani ≥ 1`.

## Edge Cases

- **Se tutti i posti tranne il primo sono vuoti**: la lobby non avvia ("Servono
  almeno 2 giocatori, di cui almeno un umano").
- **Se due giocatori si chiamano "Bruna"**: si gioca; il colore li
  distingue. I messaggi dicono il nome con il pallino del colore (GDD 21).
- **Se ci sono solo IA tranne un umano che poi viene cacciato**: la partita
  continua tra le IA fino alla fine (in rete l'oca master decide; nell'MVP il
  `kick` non è esposto all'umano locale).
- **Se un giocatore lascia mentre è il suo turno**: il turno cade (`actor_gone`)
  e tocca al successivo.
- **Se un giocatore lascia mentre è in trappola**: nessuno viene liberato (GDD 7).
- **Se il tema ha meno di 12 colori**: impossibile, il validatore lo rifiuta (GDD
  2, regola dei 12).
- **Se `config.json` ha più di 12 posti**: il test della configurazione fallisce
  (i colori sono 12).
- **Se il pack ha meno figure dei posti occupati**: i posti oltre l'ultima
  figura prendono il loro archetipo (Formulas).
- **Se il `.glb` di una figura non si apre nel browser**, anche se il validatore
  l'ha accettato: quel posto prende il suo archetipo, il diario di debug lo dice e
  la partita parte lo stesso.
- **Icona 2D** (lobby, lista giocatori, timeline, stanza online): per un
  archetipo il suo disegno; per una figura del pack una **foto** che il gioco
  scatta da solo (testa e spalle, di fronte), su un disco del colore del
  giocatore con il bordo scuro (decisione dell'utente del 2026-12-20). La foto
  porta il colore del giocatore dove la figura lo prende (GDD 2, regola 13):
  una foto per figura e colore, scattata la prima volta che serve e tenuta. Una figura che non si carica non ha foto: l'icona è il disegno
  dell'archetipo del posto.
- **In rete** tutti giocano lo stesso pack (GDD 6, regola 3d), quindi ogni
  schermo dà a ogni posto la stessa figura.

## Dependencies

**A monte:** 2 Formato dei pack (temi e figure), 4 Attributi (valori iniziali),
32 Temi (colori, archetipi).

**A valle:** 1 Regista, 6 Rete, 12 IA, 17 Rendering, 21 HUD, 28 Ruoli, 31 Lobby.

## Visual/Audio Requirements

- Pedine (regola 7): la **pedana** nel colore del giocatore con il bordo scuro,
  e sopra la **figura**, un archetipo del tema o una figura del pack. La pedana
  deve essere **ben visibile** *(richiesta dell'utente del 2026-12-19)*: colore
  pieno e saturo, più larga dei piedi della figura così che se ne veda un anello
  tutto intorno, abbastanza alta da leggersi anche dalla telecamera della
  partita sul telefono; si riconosce il giocatore dalla pedana prima che dalla
  figura. Cambia
  l'art bible §5, che voleva il basamento scuro (decisione dell'utente del
  2026-12-19).
- La pedina di chi ha il turno oscilla lentamente; le altre restano ferme.
- Chi ha lasciato: pedina tolta dal tabellone con una dissolvenza breve.

## Game Feel

Riconoscere la propria pedina deve essere immediato (Pilastro 1): il colore del
proprio posto è lo stesso nella lista giocatori, nella timeline e sulla pedana.

## UI Requirements

La riga di un giocatore (GDD 21) mostra pedina, nome, "(tu)" se serve, casella e
stato; la lobby (GDD 31) mostra i posti con tipo, nome e livello IA.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 3 | [director.md](director.md), regola 4 | ordine dei turni |
| Regola 5 | [director.md](director.md), regola 10; systems-index richiesta 7 | azioni firmate, hot seat |
| Regole 6–7 | art bible §4c, §5; [pack-format.md](pack-format.md), regola 13 | 12 colori, archetipi, figure |
| Regola 8 | [attributes.md](attributes.md) | `entities`, `initial` |
| Regola 9 | [director.md](director.md), `kick` | turni che cadono |

## Acceptance Criteria

- **AC-01** — **GIVEN** la lobby con i posti 0 (umano), 1 (IA), 2 (vuoto), 3 (IA),
  **WHEN** si avvia, **THEN** il regista riceve `p0`, `p1`, `p3` in quest'ordine e
  i turni seguono quell'ordine.
- **AC-02** — **GIVEN** la stessa partita, **WHEN** si guardano le pedine, **THEN**
  `p3` ha il colore di indice 3, diverso da quelli di `p0` e `p1`.
- **AC-03** — **GIVEN** due umani e due IA sullo stesso dispositivo, **WHEN** tocca
  al secondo umano e si preme Spazio, **THEN** il log ha l'azione firmata con il
  suo id; nessun nome ha "(tu)".
- **AC-04** — **GIVEN** un solo umano, **WHEN** si guarda la lista giocatori,
  **THEN** il suo nome ha "(tu)".
- **AC-05** — **GIVEN** un nome di 30 caratteri o di soli spazi, **WHEN** si
  conferma in lobby, **THEN** diventa di 16 caratteri o torna al default.
- **AC-06** — **GIVEN** 3 giocatori e un `kick` di `p1` durante il turno di `p0`,
  **WHEN** si gioca il round, **THEN** il turno di `p1` cade e tocca a `p3`; `p1`
  non compare nella classifica di chi arriva.
- **AC-06b** — **GIVEN** un ospite espulso in rete, **WHEN** lo schermo mostra
  `kicked`, **THEN** la sua riga e la sua pedina spariscono, da chi ospita e da chi
  guarda (`tests/unit/ui/shown-rows.test.ts`, e2e online della regola 8d).
- **AC-07** — **GIVEN** un pack con `money` iniziale 100, **WHEN** la partita
  inizia, **THEN** ogni giocatore ha 100 soldi e posizione 0.
- **AC-08** *(2026-12-19)* — **GIVEN** un pack con 2 figure e 4 posti occupati,
  **WHEN** la partita inizia, **THEN** `p0` e `p1` hanno le figure 0 e 1 del
  pack, `p2` e `p3` gli archetipi 2 e 3, e ogni pedina sta su una pedana del
  colore del suo posto (test unitario della scelta; screenshot con la figura di
  prova del repo, GDD 26 regola 12).
- **AC-09** *(2026-12-19)* — **GIVEN** due modelli alti 1,8 e 0,05, spostati
  dall'origine, **WHEN** il gioco li mette sulla pedana, **THEN** tutti e due
  sono alti 0,82 sopra la pedana, centrati in pianta e appoggiati sulla sua faccia
  di sopra (test unitario della scala).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| ~~Scelta dell'archetipo in lobby (e del colore?)~~ Da ripensare da capo: figure del pack, archetipi, colore e, online, chi sceglie (utente, 2026-12-19: "lo facciamo in un taskino separato") | utente + ux-designer | lavoro a parte, dopo le figure nei pack |
| Pedane proprie dei pack (con una parte che il gioco colora) e animazioni delle figure (gli scheletri sono ammessi e oggi ignorati) | utente | più avanti |
| Oltre 6 giocatori (fino a 12, quanti i colori del tema)? Serve una lista giocatori più compatta | utente | dopo l'MVP |
