# Telecamera

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-27
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

La telecamera segue la pedina di chi ha il loop a schermo, da fuori della
spirale, un po' dall'alto. Il giocatore può ruotarla trascinando; quando si
allontana dal focus compare "Torna al focus", che la riporta dolcemente. Su un
telefono in verticale si allontana e sale, così si vede abbastanza tabellone.
La rotellina o il pizzico avvicinano e allontanano la vista entro limiti;
"Torna al focus" annulla anche lo zoom. Nei momenti forti la telecamera si
avvicina al rallentatore, ogni tanto e mai fuori dal tavolo (regola 10).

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
radianti, o lo zoom si allontana da 1 oltre `off_zoom` (in logaritmo), compare
il pulsante "Torna al focus". Premuto, rotazione e zoom si riducono fino alla
vista di partenza (Formulas). Un nuovo trascinamento, pizzico o colpo di
rotellina ferma il ritorno.

**6. Telefono in verticale.** Con lo schermo più alto che largo (`aspect < 1`)
la telecamera si allontana di `√(1/aspect)` e sale di `1/aspect`, e guarda un
po' oltre la pedina, così la pedina sta più in basso e sopra c'è più
tabellone.

**7. Nebbia.** La nebbia si regola sulla distanza della telecamera, così il
tabellone non sparisce mai e l'orizzonte si sfuma.

**8. Zoom del giocatore** (richiesta del 2026-12-20). Durante la partita (scena
`play`, non in pausa) la rotellina sulla scena e il pizzico a due dita
avvicinano o allontanano la telecamera: distanza e altezza si moltiplicano per
lo stesso fattore, così l'angolo resta e la vista si allarga. Rotellina giù o
dita che si avvicinano: si allontana; rotellina su o dita che si allargano: si
avvicina. Il fattore resta fra `zoom_min` e `zoom_max`. La rotellina ascolta solo
la scena: sopra un pannello (registro eventi, menu) non zooma. Con due dita sulla
scena non si ruota; il dito che resta dopo il pizzico riprende a ruotare. Dalla
tastiera nessuna azione (per ora).

**9. Movimento ridotto.** Con `prefers-reduced-motion` l'inseguimento resta (la
telecamera deve seguire), ma il ritorno al focus è immediato (oggi non ancora:
Open Questions).

**10. Inquadrature al rallentatore** (utente, 2026-12-27: "come Sniper Elite").
Nei momenti forti la telecamera lascia per un attimo la vista della partita, va
vicino al soggetto, gli gira un po' intorno e torna. Intanto il tavolo e la
partita vanno al rallentatore, **solo su questo schermo**, come il Turbo: il
risultato non cambia mai (ADR-0001).

| Inquadratura | Quando | Soggetto |
|---|---|---|
| `setback` | un salto indietro di almeno `setback_share` del tabellone (bancarotta, teschio); mai su un tabellone ad anello | la pedina, dal decollo all'arrivo |
| `finish` | la mossa che porta il primo al traguardo; parte agli ultimi `finish_hops` salti | la pedina che arriva |
| `fury` | un colpo in fiamme (GDD 36 regola 7) | la statua |
| `fall` | il colpo che toglie l'ultima vita | la statua che cade |
| `victory` | fine partita con un vincitore, se la statua non è già caduta e la squadra non ha perso; continua dietro la classifica | chi ha vinto |

- **10a. Quante.** L'opzione `camera_shots` (GDD 25): Mai, **Raramente** (di
  partenza), Spesso. Un momento ha la sua inquadratura con la probabilità
  `chance` e se dall'ultima sono passati `gap_seconds`. `fall` e `victory`
  capitano una volta a partita: si vedono sempre, tranne con Mai. Il caso è del
  dispositivo, non della partita.
- **10b. Quando no.** Mai con il Turbo, con il movimento ridotto (GDD 24), in una
  sfida contro i ghost (il tempo conta), con la vista girata o zoomata dal
  giocatore. Finisce subito se tocca a chi è qui, se si apre una carta, se il
  giocatore trascina o zooma.
- **10c. Dentro l'arena.** L'inquadratura si progetta prima di partire
  (`planShot`): l'occhio resta sopra il tavolo (raggio più `edge`), quindi mai
  fra gli alberi o le torri del paesaggio; né lui né la strada per arrivarci
  passano nella statua; la statua non copre la pedina; e l'occhio guarda
  abbastanza in basso da non mostrare mai il terreno oltre `view_reach` raggi,
  cioè la fine del mondo. Si provano più direzioni e distanze; se nessuna va
  bene, **niente inquadratura**.
- **10d. Niente che si attraversa.** Mentre la telecamera è vicina, il segnaposto
  di una casella scende nel tavolo dove una pedina ci sta sopra, e risale quando
  se ne va. Sotto la statua caduta resta giù. Le pillole vicine all'occhio si
  rimpiccioliscono.

I pack non dichiarano niente: tutto viene dagli eventi della partita e dalla
forma del tabellone.

### States and Transitions

| Stato | Entra | Esce |
|---|---|---|
| Segue | inizio, ritorno completato | trascinamento oltre `off_focus` o zoom oltre `off_zoom` → Girata |
| Girata | trascinamento, zoom | "Torna al focus" → Ritorno |
| Inquadratura | un momento della regola 10, da Segue | fine del tempo, turno di chi è qui, carta aperta → Segue; trascinamento o zoom → Girata |
| Ritorno | "Torna al focus" | rotazione e zoom (log) < 0,005 → Segue; trascinamento o zoom → Girata |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 17 Rendering | posizione delle pedine e delle caselle | la vista |
| 30 Ritmo | `loopStarted` con il soggetto, gli eventi della regola 10 | la velocità della partita su questo schermo (`timeScale`) |
| 21 HUD | — | `offFocus` (pulsante) |
| 27 Prestazioni | — | nessun costo proprio |

## Formulas

**Inseguimento** (per passo `dt`): `k = 1 − e^(−follow · dt)`, `focus ←
lerp(focus, pedina, k)`; la direzione automatica si muove di `0,6 · k` verso
quella voluta.

**Ritorno al focus:** `rotazione ← rotazione · e^(−6 · dt)`; finisce sotto 0,005
radianti. Da 1 radiante servono circa `ln(200) / 6 ≈ 0,9 s`.

**Zoom:** tenuto come logaritmo `z` (0 = vista di partenza); fattore `e^z`,
limitato a `[zoom_min, zoom_max]`. Rotellina: `z += deltaY · wheel_zoom` (pixel;
una riga vale 16 pixel, una pagina 800). Pizzico: `z += ln(span_prima /
span_dopo)`. Ritorno: `z ← z · e^(−6 · dt)`, come la rotazione. Distanza e
altezza (e lo sguardo in avanti del verticale) si moltiplicano per `e^z`; il
piano lontano della telecamera è `raggio · 8 · zoom_max`.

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
| `zoom_min` | 0,4 | 0,2–1 | fattore di distanza più vicino |
| `zoom_max` | 1,6 | 1–4 | fattore di distanza più lontano (non oltre: più lontano il tabellone si perde; un po' decentrato va bene, 2026-12-20) |
| `wheel_zoom` | 0,0015 | 0,0002–0,01 | zoom (log) per pixel di rotellina |
| `off_zoom` | 0,08 | 0,01–0,5 | zoom (log) oltre cui compare il pulsante |

**Inquadrature** (`camera_shots`): entrata e uscita con `3k² − 2k³` in
`in_seconds` e `out_seconds` reali; il tempo del tavolo si moltiplica per `slow`.
In verticale distanza e altezza si moltiplicano per `√p`; per la statua la
distanza non supera il bordo. L'occhio ad altezza `h` guarda in basso di almeno
`fov / 2 + atan(h / (raggio · view_reach))`; se il soggetto resterebbe fuori
centro, sale. Il segnaposto è giù del tutto con la pedina entro 0,45 unità dal
centro della casella, su del tutto da 0,9.

| Variabile (`camera_shots`) | Valore | Effetto |
|---|---|---|
| `rare` | 0,35 ogni 60 s | probabilità e pausa minima con Raramente |
| `often` | 1 ogni 8 s | lo stesso con Spesso |
| `in_seconds`, `out_seconds` | 0,45 e 0,6 | entrata e uscita |
| `edge` | 0,8 | quanto l'occhio può stare oltre le caselle più esterne |
| `view_reach` | 4 | il terreno più lontano in vista, in raggi |
| `setback_share` | 0,35 | quota di tabellone di un ritorno pesante |
| `finish_hops` | 3 | salti finali mostrati all'arrivo |

| `kinds` | secondi | velocità | distanza | altezza | giro (rad) |
|---|---|---|---|---|---|
| `setback` | 2,2 | 0,35 | 4 | 3,5 | 0,3 |
| `finish` | 1,9 | 0,4 | 3,5 | 3 | 0,4 |
| `fury` | 1,7 | 0,4 | 5,5 | 4 | 0,35 |
| `fall` | 2,8 | 0,5 | 6 | 4,5 | 0,5 |
| `victory` | 3 | 0,5 | 4 | 3 | 2,6 |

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

**A valle:** 21 HUD (pulsante), 25 Impostazioni (`camera_shots`), 24 Accessibilità (VS), 16 Spettatore (Alpha).

## Visual/Audio Requirements

Nessun taglio di montaggio: ogni cambio di vista è un movimento continuo,
anche le inquadrature della regola 10.

## Game Feel

Si deve sempre sapere dove guardare: la pedina che si muove è al centro, un po'
in basso. Girarsi intorno è un piacere, non un rischio: un tasto riporta a
casa.

## UI Requirements

Pulsante "Torna al focus" (HUD, GDD 21) visibile solo quando la vista è girata
o zoomata.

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
- **AC-06** — **GIVEN** una partita, **WHEN** si gira la rotellina in giù sulla
  scena, **THEN** la vista si allontana, compare "Torna al focus" e premuto lo
  zoom torna a 1; rotellina su non avvicina oltre `zoom_min`.
- **AC-07** — **GIVEN** un telefono, **WHEN** due dita si avvicinano da 240 a
  120 px, **THEN** la vista si allontana fino a `zoom_max` (non oltre) e compare
  "Torna al focus".
- **AC-08** — **GIVEN** "Spesso", **WHEN** si gioca una Classica e una Tana,
  **THEN** ognuna delle cinque inquadrature arriva e finisce, l'occhio resta
  sopra il tavolo e il terreno in vista non supera `view_reach`, su desktop e a
  307 px (`camera-shots.spec.ts`; ogni tabellone e ogni paesaggio in
  `camera-shot.test.ts`).
- **AC-09** — **GIVEN** "Mai", il movimento ridotto o il Turbo, **WHEN** si gioca
  una partita intera, **THEN** nessuna inquadratura.
- **AC-10** — **GIVEN** un'inquadratura, **WHEN** il giocatore trascina, **THEN**
  finisce e la partita torna alla sua velocità.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Ritorno al focus immediato con `prefers-reduced-motion` | ui-programmer | GDD 24 |
| Vista d'insieme del tabellone (tasto) | utente | dopo l'MVP |
