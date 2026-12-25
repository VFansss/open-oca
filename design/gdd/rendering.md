# Rendering 3D e scenografia

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 2 "L'imprevisto fa la storia"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

La scena 3D del tavolo (three.js, `src/world`): il tabellone a spirale sul
tavolo, le caselle con numero e segnaposto, le pedine, gli alberi e le rocce
intorno, il sole con le ombre, le "pill" che salgono sopra pedine e caselle. La
scena **solo disegna**: riceve dal match controller che cosa è successo (salti,
arrivi, attributi) e non legge mai lo stato del regista. La telecamera è del GDD
18.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `4 Attributi, 7 Tabellone, 13 Giocatori, 26 Asset, 30 Ritmo, 32 Temi`

## Overview

L'art bible chiede un **diorama**: un tabellone giocattolo su un tavolo, visto
da vicino, con pedine che saltellano. Nell'MVP tutto è procedurale (forme
semplici di three.js e colori dell'art bible): nessun modello caricato. La
scena deve restare dentro i budget del GDD 27 su un telefono di fascia media.
Il confine è rigido: three.js solo in `src/world`, che non importa `src/ui`.

## Detailed Design

### Core Rules

**1. Composizione.** Dal centro verso fuori: il tabellone (una spirale di
caselle), il tavolo (un disco basso), il prato (un disco ampio), le
decorazioni (alberi e rocce) oltre il bordo del tavolo, la nebbia e il cielo.

**2. La spirale.** Le `length + 1` caselle stanno su una spirale di Archimede
dalla partenza (fuori) all'arrivo (centro), a distanza costante lungo la curva
(Formulas). Ogni casella conosce la direzione del percorso (`heading`). Forma
regolata da `config.json` `layout`.

**3. Una casella.** Un cilindro basso a 8 lati con sopra il numero, leggibile da
fuori della spirale (dove sta la telecamera). Il colore viene dal `look` del
tipo di casella; se la scena non conosce il `look`, dal `relief` (art bible §3).
La partenza e l'arrivo hanno colori propri. Una casella speciale ha un
**segnaposto** 3D (oca, ponte, labirinto, teschio, prigione, locanda, pozzo,
freccia, dado, monete) e il numero più piccolo sul bordo esterno.

**4. Le pedine.** Una per giocatore, con la sagoma del suo posto e il colore del
tema (GDD 13, 32). Più pedine sulla stessa casella si dispongono in un piccolo
cerchio. Una pedina guarda nella direzione del salto.

**5. I salti.** `movePawn(id, path, hopSeconds, cause)` mette in fila un salto
per casella del `path`. Un salto verso una casella lontana (più di 1,6 volte la
distanza tra caselle) è un arco alto (1,6) e, se è l'unico salto, dura 3 salti
(GDD 8, regola 12). Il salto della bancarotta è ancora più alto (2,4). Alla fine
le pedine si ridispongono. **Bug noto:** la scena confronta la causa con
`bankrupt`, ma il regista scrive `event:bankrupt`, quindi oggi il salto alto non
scatta mai (Open Questions).

**6. Impulso della casella.** All'arrivo la casella si alza e torna giù in
`tile_pulse_seconds`.

**7. Pill.** Un cartellino che sale e svanisce: sopra la pedina per un attributo
("+50 [moneta]"), sopra la casella d'arrivo per un movimento da effetto ("−3
[casella]"). Un cambio applicato di 0 non mostra nulla (GDD 4, AC-09). Durata
`pill_seconds`, velocità di salita `feedback.pill_drift`.

**8. Decorazioni.** 26 alberi e 14 rocce in posizioni casuali con un generatore
proprio (seed + 17): stesso seed, stesso tavolo. Non toccano mai il tabellone.

**9. Luci e ombre.** Una luce emisferica (cielo caldo, prato verde) e un sole
direzionale con ombre (`graphics.shadows`, mappa `shadow_map_size`). Budget:
GDD 27 (2 luci con ombre, 8 in tutto).

**10. Modalità economica** (`?cheap=1`, e la modalità performance del GDD 25):
mezza risoluzione, niente antialiasing, niente ombre. Il rapporto pixel è al
massimo `graphics.max_pixel_ratio`.

**11. Il dado.** Nell'MVP è nell'interfaccia (GDD 21), non nella scena. Il dado
3D del tema (richiesta 8) arriva dopo l'MVP con il rotolamento procedurale che
si ferma sulla faccia del regista (art bible §8, Conflitto A).

**12. Interfaccia della scena.** La scena espone solo: `setFocus`,
`movePawn`, `pulseTile`, `attributePill`, `movePill`, `drag`, `returnToFocus`,
`update(dt)`, `render()`, `resize`. Il chiamante (`main.ts`) traduce gli eventi
del log in queste chiamate.

### States and Transitions

Ogni pedina: **ferma** ↔ **in salto** (coda di salti non vuota). Ogni casella:
**ferma** ↔ **impulso**. Ogni pill: **sale** → **svanisce** → rimossa.

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 30 Ritmo | le chiamate per ogni evento mostrato | — |
| 7 Tabellone | `length`, caselle, `look`, `relief` | — |
| 13 Giocatori, 32 Temi | sagoma, colori | — |
| 4 Attributi | icona dell'attributo | — |
| 18 Telecamera | — | posizione delle pedine e delle caselle |
| 27 Prestazioni | — | draw call, triangoli, luci |
| 25 Impostazioni | modalità performance | — |

## Formulas

**Spirale** (`layout`): con `b = ring_gap / 2π`, raggio `r = inner_radius + b ·
θ`; tra due caselle `Δθ = spacing / √(r² + b²)`, così la distanza lungo la curva
è circa `spacing`. Le caselle si generano dal centro e si invertono (indice 0
fuori).

| Variabile | Valore | Intervallo |
|---|---|---|
| `spacing` | 1,25 | 0,8–2 |
| `ring_gap` | 1,9 | 1,2–3 |
| `inner_radius` | 1,6 | 0,5–4 |

Esempio: 64 caselle (openoca) → raggio del tabellone circa 7,1 unità.

**Salto:** posizione `lerp(da, a, k)`, altezza `y = y₀ + sin(k · π) · h`, con
`k = t / durata`; `h = 0,35` (vicino), `1,6` (lontano), `2,4` (bancarotta).

**Pedine sulla stessa casella:** `n > 1` pedine su un cerchio di raggio 0,24,
angolo `2π · k / n`.

## Edge Cases

- **Se un pack ha un `look` che la scena non conosce**: colore dal `relief`,
  nessun segnaposto.
- **Se il tabellone è molto lungo** (999 caselle): la spirale si allarga; i
  triangoli restano nei budget? Oggi ogni casella è una mesh: 465 draw call già
  con 64 caselle (GDD 27). Serve l'instancing.
- **Se il tabellone è corto** (`length 2`): tre caselle al centro; la telecamera
  le inquadra tutte.
- **Se WebGL non è disponibile**: il renderer lancia un errore e il gioco mostra
  la schermata d'errore (GDD 22), non una pagina vuota.
- **Se 6 pedine sono sulla stessa casella**: cerchio di 6, nessuna sovrapposta.
- **Se arriva un salto mentre la pedina è ancora in volo**: si mette in coda,
  nessun salto si perde.
- **Se il giocatore lascia**: la pedina dovrebbe dissolversi (GDD 13); oggi resta
  (lacuna).

## Dependencies

**Modalità cooperativa (GDD 35, [coop-mode.md](coop-mode.md)):** gli stati a rischio (fascia a strisce giallo-nere che lampeggia) e sparita (tratteggio chiaro e scuro) sono globali, unlit, sotto i numeri delle caselle (regole 27b–27f).

**A monte:** 4 Attributi, 7 Tabellone, 13 Giocatori, 26 Asset, 30 Ritmo, 32 Temi.

**A valle:** 18 Telecamera, 19 Illuminazione (VS), 27 Prestazioni.

## Visual/Audio Requirements

Tutte nell'art bible: §3 forme (pedine, caselle), §4 colori, §5 personaggi, §6
ambiente, §8 dado. Lacune note dell'MVP: pedine senza archetipi (sagome
semplici), niente cornice scura del tavolo (`table_frame`), niente modelli.

## Game Feel

Le pedine devono sembrare giocattoli che saltellano: archi morbidi, nessuno
scatto, un piccolo impulso della casella all'arrivo. Il salto alto di un ponte
o di una bancarotta si riconosce senza leggere.

## UI Requirements

Nessuna: la scena non ha controlli propri, solo il trascinamento della
telecamera (GDD 18).

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 3 | [board.md](board.md); art bible §3 | `look`, `relief` |
| Regola 5 | [dice-movement.md](dice-movement.md), regola 12 | `hopCount` |
| Regola 7 | [attributes.md](attributes.md), AC-09 | pill |
| Regola 9, Edge Cases | [performance.md](performance.md) | budget |
| Regola 4 | [themes.md](themes.md), [players.md](players.md) | colori, sagome |

## Acceptance Criteria

- **AC-01** — **GIVEN** il pack openoca, **WHEN** si apre il gioco, **THEN** si
  vedono 64 caselle a spirale con i numeri 0–63 e i segnaposto delle caselle
  speciali (screenshot in `production/qa/evidence/`).
- **AC-02** — **GIVEN** un `moved` con `path [5, 6, 7]`, **WHEN** si mostra,
  **THEN** la pedina fa 3 salti in `3 · hop_seconds`.
- **AC-03** — **GIVEN** un `move_to` dalla 6 alla 12, **WHEN** si mostra, **THEN**
  la pedina fa un arco alto lungo `3 · hop_seconds`.
- **AC-04** — **GIVEN** tre pedine sulla casella 0, **WHEN** sono ferme, **THEN**
  nessuna si sovrappone.
- **AC-05** — **GIVEN** `?cheap=1`, **WHEN** si apre il gioco, **THEN** niente
  ombre e mezza risoluzione.
- **AC-06** — **GIVEN** lo stesso seed, **WHEN** si apre due volte, **THEN**
  alberi e rocce sono negli stessi posti.
- **AC-07** — **GIVEN** un attributo cambiato di 0, **WHEN** si mostra, **THEN**
  nessuna pill.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Instancing delle caselle per stare nei 200 draw call (GDD 27) | technical-artist | prima storia di prestazioni |
| Colori della scena dal tema invece che dal codice (GDD 32) | technical-artist | con il GDD 32 |
| Pedine con gli archetipi dell'art bible §5 | art-director | Vertical Slice |
| Dissolvenza della pedina di chi lascia | gameplay-programmer | con la rete (VS) |
| Correggere il salto della bancarotta (`cause` è `event:bankrupt`) | gameplay-programmer | prossima storia della scena |
