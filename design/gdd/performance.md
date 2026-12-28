# Prestazioni e budget mobile

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-19
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 4 "Leggero e bello ovunque", 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

I numeri che il gioco deve rispettare per restare a 60 fps su un telefono di
fascia media e aprirsi in fretta da un link: tempo per frame, draw call,
triangoli per categoria di modello, luci con ombra, peso della pagina, memoria e
tempo di avvio. Definisce anche come si misura: test automatici per ciò che si
conta (draw call, triangoli, peso della build) e un protocollo sui due dispositivi
di riferimento per ciò che si cronometra.

> **Quick reference** — Layer: `Foundation` · Priority: `MVP` · Key deps: `25 Impostazioni (modalità performance), 26 Pipeline asset`

## Overview

Il Pilastro 4 promette "60 fps anche su mobile" e il suo test di design dice: se un
effetto costa i 60 fps su mobile, si semplifica o si spegne. L'art bible (§8,
"Vista tecnica") ha rimandato qui tutti i numeri. I budget valgono sui
**dispositivi di riferimento** dell'utente: OnePlus Nord 2 (telefono Android) e
Retroid Pocket 6 (console Android con gamepad). Un budget superato è un difetto:
si toglie o si semplifica qualcosa (meno triangoli, meno luci), non si cambia il
numero senza decisione dell'utente. I budget sono **provvisori** finché il primo
benchmark sui dispositivi non li conferma (Open Questions).

## Detailed Design

### Core Rules

**1. Frame.** Sui dispositivi di riferimento, durante una partita normale, il
95° percentile del tempo per frame resta sotto i **16,7 ms** (60 fps), con la
modalità performance spenta. Sotto i 20 ms (50 fps) il gioco è ancora accettabile
per l'MVP; oltre è un difetto bloccante.

**2. Ripartizione del frame** (indicativa, per sapere dove guardare):

| Parte | Budget |
|---|---|
| Logica (regista, controller, HUD) | ≤ 2 ms |
| Scena (animazioni, telecamera, matrici) | ≤ 3 ms |
| Disegno (GPU) | ≤ 10 ms |
| Margine | il resto |

**3. Draw call.** Al massimo **200** per frame nella vista di partita, passaggio
delle ombre compreso. Erano 465 il 2026-12-06 (seed 7, 4 giocatori); con il
batch statico (`src/world/systems/static-batch.ts`: tavolo fermo in una mesh, numeri
delle caselle in un atlante) sono 49 con le ombre. Caselle,
alberi e oggetti ripetuti si disegnano in istanza (un modello, molte copie, una
chiamata: art bible §8). Lo scenario fermo di un tema usa un solo materiale (la
texture-palette) per poter essere unito.

**4. Triangoli** (per oggetto, LOD vicino / lontano):

| Categoria | Vicino | Lontano |
|---|---|---|
| Pedina | 3.000 | 600 (corpo semplice sulla pedana colorata) |
| Segnaposto di casella | 1.500 | icona stampata sulla casella |
| Oggetto di scenario | 2.000 | — (un solo livello) |
| Dado | 1.000 | — |
| Casella | 200 | — |

Totale della scena visibile: al massimo **150.000** triangoli (oggi circa 12.800,
passaggio delle ombre compreso).

Una **figura di un pack** (GDD 2, regola 13) conta come una pedina: al massimo
3.000 triangoli, controllati dal validatore, e nessun livello lontano. Sei figure
fanno al massimo 18.000 triangoli, 36.000 con il passaggio delle ombre.

**5. Luci e ombre.**
- Di default: il sole con ombra (mappa `graphics.shadow_map_size`, oggi 1024) e
  al massimo **2** luci locali con ombra; al massimo **8** luci locali in tutto.
- Modalità performance (impostazione del GDD 25): solo l'ombra del sole, più
  un'ombra di contatto finta (disco morbido) sotto ogni pedina; nessuna luce
  locale con ombra.
- La densità dei pixel è limitata da `graphics.max_pixel_ratio` (oggi 2).

**6. Peso e avvio.**
- Sul **web** quello che si scarica prima del menu principale pesa al massimo
  **3 MB compressi con gzip**; oggi circa 0,6 MB. La musica è fuori: le tracce sono
  file accanto alla pagina, scaricate dopo e solo quelle del tema sullo schermo
  (GDD 23 regola 2; 2026-12-28, il "multipack" previsto dopo l'MVP, per la musica).
  Fino alla 1.5.2 erano dentro la pagina: 15,4 MB, per il 96% musica.
- La **build in un file** (`dist-single/`, per le verifiche e per chi scarica il
  gioco) ha ancora tutto dentro: al massimo **25 MB** (limite dell'utente,
  2026-12-21).
- Dall'apertura del link alla lobby utilizzabile: al massimo **3 s** sul telefono
  di riferimento con una connessione da 10 Mbit/s, senza aspettare la musica.
- La validazione del pack base: meno di **100 ms** sul telefono di riferimento
  (GDD 2, AC-28; registro `pack_validation_budget_ms`).

**7. Memoria.** Heap JavaScript sotto i **150 MB** e texture sotto i **64 MB** dopo
una partita intera; nessuna crescita tra una partita e la successiva (la scena
vecchia si libera: `renderer.dispose()` e geometrie e materiali della scena).
Ogni figura di un pack ha al massimo un'immagine da 1024×1024 (GDD 2, regola
13): circa 5,6 MB di texture con le mipmap, circa 34 MB con sei figure, dentro i
64 MB.

**8. Riposo.** Quando non si muove niente (il gioco aspetta un giocatore umano e
nessuna animazione è in corso) la scena si ridisegna al massimo **30** volte al
secondo; tornano 60 al primo movimento o input. Con la scheda nascosta il gioco
non disegna (il browser ferma `requestAnimationFrame`).

**9. Logica headless.** Una partita intera di 4 IA sul pack base, simulata dal
regista senza schermo (come in `replay`), dura meno di **200 ms** su un computer
da sviluppo: serve a verifiche, ghost (GDD 33) e server headless (GDD 6).

**10. Suggerimento della modalità performance.** Se nei primi 10 s di partita il
95° percentile del frame supera i 20 ms, il gioco mostra una volta per visita il
messaggio "Il gioco va a scatti? Prova la modalità performance" con un pulsante
che la accende. Non la accende da solo. La modalità si accende e si spegne
anche dalle Opzioni ("Grafica", GDD 22 regola 5d), con effetto immediato
sul tavolo: spenta, torna il pixel ratio e la mappa delle ombre della grafica
normale.

**12. Mostra FPS** (richiesta dell'utente 2026-12-07, per misurare sul
telefono). Un interruttore nelle Opzioni ("Grafica"), salvato
(`show_fps`, GDD 25), spento di default. Acceso, un'etichetta piccola dice
"<n> FPS · max <ms> ms": i fotogrammi **disegnati** al secondo nell'ultima
finestra (`fps_window_seconds`, 0,5 s) e il fotogramma più lungo. Se nella
finestra il riposo della regola 8 ha saltato dei disegni aggiunge "· a
riposo": il numero basso è voluto, non un rallentamento. Sta in alto a destra
su schermo largo, sotto il pulsante di pausa sul telefono; non prende tocchi.
La misura è di `src/play/fps-meter.ts` (pura, testata).

**11. Come si misura.**
- **Automatico (a ogni `npm test`)**: draw call e triangoli della vista di
  partita letti da `renderer.info` tramite il gancio di test (`window.game`);
  peso di `dist-single/index.html` compresso; durata della partita headless
  (regola 9).
- **Sul dispositivo (a ogni milestone)**: il protocollo del Formulas, con il
  risultato in `production/qa/perf-<data>.md`.

### States and Transitions

| Stato | Entra | Esce |
|---|---|---|
| **Normale** | avvio, modalità performance spenta | il giocatore la accende → Performance |
| **Performance** | il giocatore la accende (impostazioni o suggerimento) | il giocatore la spegne → Normale |
| **Riposo** (sottostato di entrambi) | niente si muove e si aspetta un umano | un'animazione o un input |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 17 Rendering, 19 Illuminazione | i budget delle regole 3–5 e 8 | `renderer.info`, il numero di luci |
| 25 Impostazioni | la richiesta della regola 10 | `performance` |
| 26 Pipeline asset | i budget di triangoli della regola 4 | i modelli |
| 2 / 3 Pack | il budget di validazione e di peso | — |
| 1 Regista | il budget della regola 9 | — |

## Formulas

**Percentile del frame.** Su una finestra di `N` frame consecutivi con durate
`d₁ … d_N` (ms), ordinate in modo crescente:

`p95 = d_⌈0,95 · N⌉`

| Variabile | Significato | Valori |
|---|---|---|
| `N` | frame nella finestra | 600 (10 s a 60 fps) |
| `dᵢ` | tempo tra due frame consecutivi | ms, > 0 |

Esempio: 600 frame, il 570° più breve dura 17,1 ms → p95 = 17,1 ms: oltre i 16,7 ms
(regola 1), sotto i 20 ms (accettabile per l'MVP).

**Protocollo sul dispositivo.** Partita con 4 IA, seed 7, turbo spento, pack
base, modalità performance spenta; si misura il p95 su 5 minuti e si ripete con
la modalità accesa. Il risultato passa se p95 ≤ 16,7 ms (o ≤ 20 ms in via
provvisoria).

**Peso.** `peso = dimensione(gzip(dist-single/index.html))` ≤ 25 MB ; `gzip` di ciò che il web scarica prima del menu ≤ 3 MB (regola 6).

## Edge Cases

- **Se un tema supera il budget di triangoli** (modelli Meshy troppo densi): il
  test dei triangoli fallisce; si riducono i modelli (GDD 26, regola 7), non si
  alza il budget.
- **Se il telefono riduce la frequenza per il calore** dopo 10 minuti: il
  protocollo lo registra; se il p95 supera i 20 ms solo per il calore, si apre
  una domanda all'utente (non si cambia il default da soli: art bible §8,
  Conflitto B).
- **Se il browser non dà WebGL**: schermata d'errore leggibile (già in gioco); il
  budget non si applica.
- **Se lo schermo ha densità 3** (molti telefoni): si disegna a 2
  (`max_pixel_ratio`); la differenza è poco visibile e risparmia più del 40% dei
  pixel.
- **Se il gioco gira in un renderer software** (le verifiche automatiche, una VM):
  il parametro `cheap=1` disegna a metà risoluzione senza ombre; i numeri di
  questo GDD non valgono lì, tranne draw call e triangoli, che non dipendono dal
  renderer.
- **Se il suggerimento della regola 10 compare e il giocatore lo ignora**: non
  ricompare fino alla prossima visita.
- **Se un pack scaricato è enorme**: il limite è del GDD 3; questo GDD fissa solo
  il peso del pack base.

## Dependencies

**A monte:** 25 Impostazioni (la modalità performance), 26 Pipeline asset (come si
riducono i modelli).

**A valle:** 17 Rendering e scenografia, 18 Telecamera (nessun costo per frame
oltre la regola 2), 19 Illuminazione, 32 Temi, 3 Caricamento pack.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 1 | game concept, Pilastro 4 | 60 fps su mobile, design test |
| Regole 3–5 | art bible §8 "Vista tecnica" e "Conflitto B" | istanze, materiale unico, ombre, modalità performance |
| Regola 6 | [pack-format.md](pack-format.md), AC-28 | 100 ms di validazione |
| Regola 9 | ADR-0001, [director.md](director.md) | `replay` headless |
| Regola 10 | [settings.md](settings.md) | campo `performance` |

## Acceptance Criteria

- **AC-01** — **GIVEN** la build in un file, **WHEN** si comprime con gzip,
  **THEN** pesa al massimo 25 MB (test automatico; regola 6).
- **AC-01b** — **GIVEN** la build a cartella servita da un sito, **WHEN** si apre il
  menu principale, **THEN** ha scaricato al massimo 3 MB, il file del gioco una
  volta sola e nessuna traccia, e l'hash della partita di controllo è quello della
  build in un file (e2e `loading.spec.ts`).
- **AC-02** — **GIVEN** una partita a 4 IA sulla vista di partita con `cheap=1`,
  **WHEN** il test legge `renderer.info.render.calls` dopo 10 s, **THEN** sono al
  massimo 200 (regola 3; prima del batch statico 465, dopo 49 con le ombre: e2e "a 4-AI match draws in at most 200 calls").
- **AC-03** — **GIVEN** la stessa partita, **WHEN** il test legge
  `renderer.info.render.triangles`, **THEN** sono al massimo 150.000.
- **AC-04** — **GIVEN** il pack base e 4 IA con seed 7, **WHEN** si simula la
  partita intera con il regista senza schermo, **THEN** finisce in meno di 200 ms
  (media di 5 esecuzioni sul computer da sviluppo; oggi circa 40 ms).
- **AC-05** *(sul dispositivo)* — **GIVEN** il protocollo del Formulas sul OnePlus
  Nord 2, **WHEN** si gioca 5 minuti, **THEN** il p95 del frame è al massimo
  16,7 ms (al massimo 20 ms in via provvisoria).
- **AC-06** *(sul dispositivo; rinviato dopo l'MVP, decisione utente 2026-12-12)* — **GIVEN** il Retroid Pocket 6 con la modalità
  performance accesa, **WHEN** si gioca 5 minuti, **THEN** il p95 è al massimo
  16,7 ms.
- **AC-07** — **GIVEN** il gioco in attesa del tiro dell'umano, senza animazioni,
  **WHEN** si contano i frame disegnati in 2 s, **THEN** sono al massimo 62.
- **AC-08** — **GIVEN** tre partite di fila nella stessa visita, **WHEN** si misura
  l'heap dopo ognuna (strumenti del browser), **THEN** non cresce più del 10% tra
  la seconda e la terza.
- **AC-09** — **GIVEN** un frame forzato a 30 ms per 10 s in partita (test con
  ritardo iniettato), **WHEN** passano i 10 s, **THEN** compare una volta il
  suggerimento della modalità performance; nella stessa visita non ricompare.
- **AC-10** — **GIVEN** le Opzioni, **WHEN** si accende "Mostra FPS", **THEN**
  in alto a destra compare "<n> FPS · max <ms> ms", la scelta resta dopo un
  ricaricamento e spegnerla lo toglie (`tests/integration/performance.spec.ts`;
  `tests/unit/play/fps-meter.test.ts` per i numeri;
  `production/qa/evidence/fps-display-2026-12-07.png`).
- **AC-11** — **GIVEN** uno schermo a 2 pixel per punto, **WHEN** si accende
  "Modalità performance" nelle Opzioni, **THEN** il pixel ratio passa subito a 1
  e la scelta è salvata; spenta, torna a 2
  (`production/qa/evidence/options-graphics-2026-12-07.png`).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| ~~"Multipack": musica a parte, per tornare a 3 MB di pagina (regola 6)~~ fatto per la musica il 2026-12-28; i pack opzionali restano nella pagina finché c'è solo openoca | — | — |
| Primo benchmark sui due dispositivi: confermare o rivedere i numeri delle regole 1–7 | utente + performance-analyst | prima della Vertical Slice |
| Il disegno in istanza non è nel riferimento del motore (`docs/engine-reference/web/`): verificare l'API di `InstancedMesh` in r186 | engine-programmer | prima dei modelli Meshy |
| La regola 8 (riposo a 30 fps) vale anche per la lobby? | ux-designer | con il GDD 22 |
