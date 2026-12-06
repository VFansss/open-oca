# Telecamera

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

La telecamera segue la pedina di chi ha il loop a schermo, da fuori della
spirale, un po' dall'alto. Il giocatore può ruotarla trascinando; quando si
allontana dal focus compare "Torna al focus", che la riporta dolcemente. Su un
telefono in verticale si allontana e sale, così si vede abbastanza tabellone.
Nessuno zoom libero nell'MVP: la vista resta sempre leggibile.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `17 Rendering, 30 Ritmo`

## Overview

Il game brief ha risposto così sulla telecamera: "fissa, che segue chi gioca,
con la possibilità di guardarsi intorno e un pulsante per tornare". Una
telecamera libera fa perdere il filo; una fissa nasconde il resto del
tabellone. La via di mezzo è una telecamera **al guinzaglio**: si gira, ma
torna.

## Detailed Design

### Core Rules

**1. Il focus.** All'inizio di ogni loop con un soggetto (turno, evento
`current`) la telecamera segue la pedina del soggetto (`setFocus`). Un loop
senza soggetto (un evento `all` del regista) non cambia il focus. All'inizio
della partita il focus è la partenza.

**2. Inseguimento.** Il punto guardato si avvicina alla pedina in modo
esponenziale (Formulas): la telecamera non scatta, scivola. Segue la pedina
anche durante i salti.

**3. Da dove guarda.** Da fuori della spirale, nella direzione che va dal
centro del tabellone al focus (`outwardYaw`), a distanza `distance` e altezza
`height`. Così il percorso davanti alla pedina si vede, e i numeri delle
caselle (scritti per chi sta fuori) si leggono. Vicino al centro (meno di 0,5
unità) mantiene l'ultima direzione.

**4. Rotazione del giocatore.** Trascinare in orizzontale sulla scena ruota la
telecamera intorno al focus (`drag_speed` radianti per pixel). La rotazione del
giocatore si somma a quella automatica e resta finché non torna al focus.

**5. Torna al focus.** Quando la rotazione del giocatore supera `off_focus`
radianti compare il pulsante "Torna al focus". Premuto, la rotazione si riduce
fino a 0 (Formulas). Un nuovo trascinamento ferma il ritorno.

**6. Telefono in verticale.** Con lo schermo più alto che largo (`aspect < 1`)
la telecamera si allontana di `√(1/aspect)` e sale di `1/aspect`, e guarda un
po' oltre la pedina, così la pedina sta più in basso e sopra c'è più
tabellone.

**7. Nebbia.** La nebbia si regola sulla distanza della telecamera, così il
tabellone non sparisce mai e l'orizzonte si sfuma.

**8. Nessuno zoom.** Né rotellina né pizzico nell'MVP: distanza e altezza vengono
da `config.json` `camera`. Lo zoom è una domanda aperta (accessibilità, GDD 24).

**9. Movimento ridotto.** Con `prefers-reduced-motion` l'inseguimento resta (la
telecamera deve seguire), ma il ritorno al focus è immediato (oggi non ancora:
Open Questions).

### States and Transitions

| Stato | Entra | Esce |
|---|---|---|
| Segue | inizio, ritorno completato | trascinamento oltre `off_focus` → Girata |
| Girata | trascinamento | "Torna al focus" → Ritorno |
| Ritorno | "Torna al focus" | rotazione < 0,005 → Segue; trascinamento → Girata |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 17 Rendering | posizione delle pedine e delle caselle | la vista |
| 30 Ritmo | `loopStarted` con il soggetto | — |
| 21 HUD | — | `offFocus` (pulsante) |
| 27 Prestazioni | — | nessun costo proprio |

## Formulas

**Inseguimento** (per passo `dt`): `k = 1 − e^(−follow · dt)`, `focus ←
lerp(focus, pedina, k)`; la direzione automatica si muove di `0,6 · k` verso
quella voluta.

**Ritorno al focus:** `rotazione ← rotazione · e^(−6 · dt)`; finisce sotto 0,005
radianti. Da 1 radiante servono circa `ln(200) / 6 ≈ 0,9 s`.

**Verticale:** `p = max(1, 1/aspect)`; `distanza = distance · √p`; `altezza =
height · p`; sguardo spostato in avanti di `(p − 1) · 1,6`.

| Variabile (`config.json`, `camera`) | Valore | Intervallo | Effetto |
|---|---|---|---|
| `fov` | 42 | 25–70 | campo visivo verticale, in gradi |
| `distance` | 8,5 | 4–20 | distanza orizzontale dal focus |
| `height` | 7,5 | 2–20 | altezza |
| `follow` | 3,5 | 0,5–10 | rapidità dell'inseguimento |
| `drag_speed` | 0,008 | 0,001–0,03 | radianti per pixel trascinato |
| `off_focus` | 0,08 | 0,01–0,5 | rotazione oltre cui compare il pulsante |

Esempio: telefono 390 × 844 (`aspect` 0,46) → `p = 2,16`, distanza 12,5,
altezza 16,2.

## Edge Cases

- **Se il focus passa da una pedina sulla 2 a una sulla 50**: la telecamera
  scivola attraverso il tabellone in circa 1 s, senza tagli.
- **Se il giocatore trascina durante un salto**: la rotazione si applica, il
  focus continua a seguire.
- **Se il soggetto ha lasciato**: il suo loop cade e il focus resta dov'era fino
  al loop successivo.
- **Se il trascinamento inizia su un pulsante dell'interfaccia**: non ruota (il
  trascinamento ascolta solo la scena).
- **Se la finestra cambia forma** (telefono ruotato): la telecamera si ricalcola
  al passo successivo (`resize`).

## Dependencies

**A monte:** 17 Rendering, 30 Ritmo.

**A valle:** 21 HUD (pulsante), 24 Accessibilità (VS), 16 Spettatore (Alpha).

## Visual/Audio Requirements

Nessun taglio di montaggio: ogni cambio di vista è un movimento continuo.

## Game Feel

Si deve sempre sapere dove guardare: la pedina che si muove è al centro, un po'
in basso. Girarsi intorno è un piacere, non un rischio: un tasto riporta a
casa.

## UI Requirements

Pulsante "Torna al focus" (HUD, GDD 21) visibile solo quando la vista è girata.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 1 | [presentation-pacing.md](presentation-pacing.md) | `loopStarted` mostrato |
| Regola 3 | [rendering.md](rendering.md), regola 3 | numeri letti da fuori |
| Formulas | `data/config.json`, `camera` | valori |

## Acceptance Criteria

- **AC-01** — **GIVEN** il turno di `p1`, **WHEN** inizia il suo loop, **THEN**
  entro 1,5 s la pedina di `p1` è vicina al centro orizzontale dello schermo.
- **AC-02** — **GIVEN** un trascinamento di 100 px, **WHEN** finisce, **THEN** la
  vista è girata di 0,8 radianti e compare "Torna al focus".
- **AC-03** — **GIVEN** la vista girata, **WHEN** si preme "Torna al focus",
  **THEN** entro 1 s il pulsante sparisce e la vista è quella automatica.
- **AC-04** — **GIVEN** un telefono in verticale, **WHEN** si gioca, **THEN** la
  pedina del focus è nella metà bassa dello schermo e si vedono almeno 6 caselle
  davanti (screenshot in `production/qa/evidence/`).
- **AC-05** — **GIVEN** un evento `all` del regista, **WHEN** inizia, **THEN** il
  focus non cambia.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Zoom (rotellina, pizzico) entro limiti | ux-designer | Vertical Slice (GDD 24) |
| Ritorno al focus immediato con `prefers-reduced-motion` | ui-programmer | GDD 24 |
| Vista d'insieme del tabellone (tasto) | utente | dopo l'MVP |
