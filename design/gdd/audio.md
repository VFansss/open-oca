# Audio e musica

> **Status**: Designed
> **Author**: utente + Claude
> **Last Updated**: 2026-12-27
> **Last Verified**: 2026-12-07
> **Implements Pillar**: 1 "Un link, una partita" (tutto nel file, niente da scaricare dopo)
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-07 — Lean mode

## Summary

Ogni tema porta la sua colonna sonora: una o più tracce nel pack, suonate in
ordine o a caso, una dopo l'altra. Quando parte una traccia nuova un banner in
stile "radio del gioco" dice titolo, artista e album. Le Opzioni (menu
principale e pausa) regolano volume generale, musica ed effetti; in pausa una
nota apre al volo il cursore della musica. I crediti nominano ogni traccia.
Ogni momento del gioco ha il suo effetto sonoro (regola 10).

> **Quick reference** — Layer: `Presentation` · Priority: `Vertical Slice` · Key deps: 2 Formato dei pack, 32 Temi, 25 Impostazioni, 22 Schermate

## Overview

La musica cambia con il mondo: il Diorama pastello ha una musichetta di paese,
il Neon cyberpunk un brano elettronico, lo Spazio profondo un tema orchestrale,
il Natale sulla neve "Deck the Halls".
Le tracce stanno nella cartella del tema e il pack le dichiara nel
`theme.json`, con i loro crediti: chi scrive un pack porta anche la sua
musica. La musica non tocca mai la partita: non entra nel log né nell'hash
delle regole (ADR-0001), e lo stesso seed dà la stessa partita con o senza
audio.

## Detailed Design

### Core Rules

**1. Dove sta.** `themes/<id>/music/…` (`.mp3` o `.ogg`, GDD 2 regola 4), e in
`theme.json` la chiave facoltativa `music`:

```json
"music": {
  "order": "sequence",
  "tracks": [{ "file": "music/town-theme-rpg.mp3", "title": "Town Theme RPG",
               "artist": "cynicmusic (The Cynic Project)", "album": "Pixelsphere OST",
               "license": "CC0 1.0", "source": "https://opengameart.org/content/town-theme-rpg" }]
}
```

`order` è `sequence` (default) o `shuffle`; da 1 a 32 tracce; `file` è relativo
alla cartella del tema. `title`, `artist`, `license` obbligatori (1–80
caratteri), `album` e `source` (un link `https://`) facoltativi. Un file che non
c'è è un errore `theme_music_missing`; un file che non è `.mp3`/`.ogg`,
`theme_music_format`.

**2. Musica a parte** (2026-12-28; prima era tutto in un file, decisione
dell'utente del 2026-12-07 "per ora"). Sul web le tracce di openoca sono file
accanto alla pagina: il gioco si apre senza aspettarle e scarica **solo la traccia
del tema sullo schermo**, dopo il menu. Intanto c'è silenzio; se la rete manca il
gioco va avanti senza musica e riprova al gesto dopo. **Con la musica a zero non si
scarica niente.** Nell'hash del pack una traccia conta per nome e lunghezza, che la
build scrive nella pagina: l'hash è lo stesso, scaricata o no. Nella build in un
file, e nei pack caricati da un file, le tracce restano dentro. Quelle di Marina,
Downtown e Città di montagna sono ricodificate in Ogg Vorbis a circa 64 kbit/s.
Gli effetti sonori (170 kB) restano nella pagina.

**3. Che cosa suona.** Suona la playlist del tema sullo schermo: nel menu e in
lobby il tema scelto, in partita quello della partita. Cambiare tema fa partire
la sua playlist dalla prima traccia (o da una a caso), con il banner. Quando una
traccia finisce parte la successiva, con il banner. **Con una sola traccia** la
traccia ricomincia da capo **senza** banner (richiesta dell'utente).

**4. Ordine.** `sequence`: dalla prima all'ultima, poi di nuovo dalla prima.
`shuffle`: ogni giro è un mescolamento (Fisher–Yates) di tutte le tracce, che
non comincia con la traccia appena finita. Il caso è del dispositivo
(`crypto`), non del seed della partita.

**5. Il banner** (ispirato alle radio dei giochi sportivi, richiesta
dell'utente). Su desktop e tablet: in basso a sinistra, entra da sinistra verso
destra; un tondo con il bordo nel colore d'accento del tema e una nota dentro,
poi titolo, artista e album (in corsivo), e la scritta verticale "OST". Resta
`track_banner_hold_seconds` e riesce a sinistra con l'animazione al contrario
(`track_banner_slide_seconds`). Su telefono (≤ 700 px): entra da destra verso
sinistra appena sotto l'interruttore Turbo, con il solo titolo. Con "riduci
movimento" appare e scompare in dissolvenza. Il banner non prende clic.

**6. Volumi e Opzioni.** Tre cursori 0–100 % a passi di 5: **Volume generale**
(tutto), **Musica**, **Effetti sonori**, più **Audio disattivato** (anche il
tasto `M`). Si salvano subito (GDD 25: `volume`, `music_volume`,
`sfx_volume`, `muted`). Musica a 0 = musica spenta: la traccia si ferma dove è e
riparte da lì. Le Opzioni si aprono da "Opzioni" nel menu principale (schermata
`options`, Indietro/`Esc` → menu) e da "Opzioni" nel menu di pausa
(Indietro/`Esc` → di nuovo il menu di pausa).

**7. La nota.** In alto nel menu principale e nel pannello di pausa, accanto al
sole/luna, un pulsante con la nota apre un piccolo cursore della sola musica; a 0
dice "Musica spenta" e la nota appare barrata. È la stessa impostazione
(`music_volume`) delle Opzioni: i cursori mostrano sempre lo stesso valore.
Chiudere la pausa chiude il cursore (richiesta dell'utente 2026-12-07: la nota
anche nel menu principale, per coerenza). A destra della percentuale un
pulsante con l'altoparlante spegne la musica (porta `music_volume` a 0) e la
riaccende al livello che aveva; se era già salvata a 0, al valore predefinito
(`music_volume` di `data/config.json`) (richiesta dell'utente 2026-12-13).

**8. Crediti.** "Crediti & Readme" elenca sotto "Colonna sonora" ogni traccia
del pack: titolo, artista, album, licenza e il link alla pagina. Il repository
ha `CREDITS.md` con gli stessi dati, il link di download originale e il testo
di attribuzione che l'autore chiede.

**9. Prima del primo gesto.** Il browser non suona finché il giocatore non
tocca, clicca o preme un tasto: la musica (e il suo banner) partono a quel
primo gesto. Una verifica a mano (`?manual=1`) non suona, salvo `?music=1`.

**10. Gli effetti sonori** (scelti a orecchio dall'utente, 2026-12-27). Sostituiscono i
toni generati. File in `assets/openoca/sounds/`, fatti da `tools/sounds.mjs`: mono,
stesso volume, Ogg Vorbis. Quali file ha un momento e quanto forte lo dice
`data/config_sounds.json`; sono del motore, non del pack, uguali per tutti i temi.

| Momento | Quando | Suono |
|---|---|---|
| `start` | comincia la partita | squillo di trombe (codice) |
| `roll` | si tira il dado | 3 lanci di dado (Kenney) |
| `step` | una pedina tocca una casella | 3 gettoni posati (Kenney) |
| `land` | arrivo su una casella con un tipo | nota breve (Kenney) |
| `card` | si apre un imprevisto, o una mano di carte | carta posata (Kenney) |
| `ask` | si apre una domanda del quiz | domanda (Kenney) |
| `right`, `wrong` | risposta giusta, sbagliata | conferma, errore (Kenney) |
| `gain`, `lose` | un attributo visibile di un giocatore sale, scende | manciata di gettoni, discesa (Kenney) |
| `rage` | sale la Rabbia nella tana della volpe (prima suonava come monete) | il tonfo di `fury`, più piano (codice) |
| `play` | si gioca una carta dalla mano | 2 carte (Kenney) |
| `hit`, `fury` | colpo al boss, colpo furioso | bip grave di prima, tonfo (codice) |
| `button` | si preme un pulsante qualsiasi | clic (Kenney) |
| `join` | qualcuno entra a partita iniziata | salita breve (Kenney) |
| `arrive` | una pedina finisce il percorso | bip di prima (codice) |
| `win`, `defeat` | risultati; `defeat` se la squadra perde | fanfara, trombone triste (codice) |

- Con più file se ne sceglie uno a caso, mai lo stesso due volte di fila. Il caso è
  del dispositivo, non del seed: i suoni non toccano la partita.
- Lo stesso momento non risuona prima di `min_gap_seconds`: passi rapidi in Turbo 2, o
  tutti pagati insieme, fanno un suono e non una raffica.
- In Turbo 2 `gain` e `lose` suonano solo per chi gioca su questo schermo.
- Prima del primo gesto, o con l'audio sospeso, un suono si perde: non arriva in ritardo.

### States and Transitions

| Stato | Entra | Esce |
|---|---|---|
| In attesa | avvio | primo gesto → In ascolto |
| In ascolto | primo gesto; musica > 0 | musica a 0 → In silenzio |
| In silenzio | musica a 0 | musica > 0 → In ascolto (riprende dove era) |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 2 Formato dei pack | le tracce e i loro file | — |
| 32 Temi | la playlist del tema sullo schermo | — |
| 25 Impostazioni | `volume`, `music_volume`, `sfx_volume`, `muted` | i cambiamenti dalle Opzioni |
| 22 Schermate | — | la schermata Opzioni, la nota in pausa, la sezione nei crediti |
| 21 HUD | — | il banner |

## Formulas

**Guadagno della musica** = `music_volume × volume × (muted ? 0 : 1)`;
**degli effetti** = `sfx_volume × volume × (muted ? 0 : 1)`. Tutti in 0–1, a
passi di 0,05 (GDD 25, validazione di un numero). Esempio: generale 0,8, musica
0,6 → 0,48.

**Durata del banner** = `slide + hold + slide` = 0,5 + 4,5 + 0,5 = 5,5 s.

## Edge Cases

- **Un tema senza `music`**: silenzio, nessun banner, nessuna riga nei crediti.
- **Lo stesso tema scelto di nuovo**: la traccia continua, niente banner.
- **Musica a 0 mentre il banner è fuori**: il banner finisce il suo giro.
- **Una traccia che il browser non riesce a leggere**: resta muta; alla fine
  (`ended` non arriva) nulla si rompe; il validatore ha già controllato la firma.
- **Un pack caricato con tracce più pesanti**: valgono i limiti di dimensione
  del GDD 3; l'hash conta l'audio solo per percorso e lunghezza (ADR-0001: la
  musica non cambia mai una partita).

- **Un effetto che il browser non riesce a leggere**: quel file resta muto, gli altri
  dello stesso momento suonano.

## Dependencies

**A monte:** 2 Formato dei pack, 25 Impostazioni, 26 Pipeline degli asset
(provenienza e licenze), 32 Temi.

**A valle:** 21 HUD (banner), 22 Schermate (Opzioni, pausa, crediti), 27
Prestazioni (peso della build).

## Tuning Knobs

| Valore | Dove | Default | Intervallo sicuro |
|---|---|---|---|
| `music_volume` | `data/config.json` | 0,6 | 0–1 |
| `sfx_volume` | `data/config.json` | 1 | 0–1 |
| `track_banner_slide_seconds` | `data/config_timing.json` | 0,5 | 0,2–1 |
| `track_banner_hold_seconds` | `data/config_timing.json` | 4,5 | 2–8 |
| `moments.*.volume` | `data/config_sounds.json` | 1 | 0–1,5 |
| `moments.*.files` | `data/config_sounds.json` | regola 10 | nomi in `assets/openoca/sounds/`; vuoto = silenzio |
| `min_gap_seconds` | `data/config_sounds.json` | 0,09 | 0–0,5 |

## Acceptance Criteria

- **AC-01** — **GIVEN** il pack openoca, **WHEN** si valida, **THEN** ogni tema
  ha una traccia con titolo, artista e licenza CC0 1.0, e i file sono nel pack
  (`tests/unit/play/bundled-pack.test.ts`).
- **AC-02** — **GIVEN** un tema che nomina un file che non c'è o un `.wav`,
  **WHEN** si valida, **THEN** errore `theme_music_missing` o
  `theme_music_format` (`tests/unit/game/pack/theme-music.test.ts`).
- **AC-03** — **GIVEN** il menu, **WHEN** il giocatore fa il primo gesto,
  **THEN** suona "Town Theme RPG" e il banner in basso a sinistra mostra
  titolo, artista e album, poi esce dopo 5,5 s; scegliere Neon cyberpunk in
  lobby fa partire "The Rush" con il banner
  (`tests/integration/music.spec.ts`;
  `production/qa/evidence/music-banner-desktop-2026-12-07.png`).
- **AC-04** — **GIVEN** un telefono 390×844 in partita, **WHEN** parte la
  musica, **THEN** il banner è contro il bordo destro sotto il Turbo, con il
  solo titolo (`music-banner-phone-2026-12-07.png`).
- **AC-05** — **GIVEN** un tema con una traccia, **WHEN** finisce, **THEN**
  ricomincia senza banner; con due tracce, **THEN** parte la seconda con il
  banner (`tests/unit/play/playlist.test.ts`, `music.test.ts`, e2e).
- **AC-06** — **GIVEN** le Opzioni dal menu, **WHEN** si muovono i cursori,
  **THEN** i valori sono salvati subito, musica a 0 ferma la musica, `Esc` torna
  al menu (`options-2026-12-07.png`).
- **AC-07** — **GIVEN** il menu principale o la pausa, **WHEN** si preme la nota e si porta il
  cursore a 0, **THEN** dice "Musica spenta" e la musica si ferma; "Opzioni"
  dalla pausa torna alla pausa; il valore scelto nel menu principale è quello
della pausa (`pause-music-2026-12-07.png`, `main-menu-music-2026-12-07.png`).
- **AC-07b** — **GIVEN** la musica al 40%, **WHEN** si preme l'altoparlante,
  **THEN** dice "Musica spenta", la musica si ferma e il salvato è 0; premuto di
  nuovo torna al 40%. Salvata a 0, lo riaccende al 60% predefinito (e2e
  `music.spec.ts`; `music-mute-2026-12-13.png`).
- **AC-08** — **GIVEN** "Crediti & Readme", **WHEN** si apre, **THEN** elenca le
  9 tracce con artista, licenza e link; le CC-BY nominano l'autore, Market on
  the Sea come chiede la sua licenza: "Jonathan Shaw (www.jshaw.co.uk)"
  (`credits-music-2026-12-07.png`).

- **AC-09** — **GIVEN** un momento con più file, **WHEN** suona 40 volte, **THEN** si sentono
  tutti e mai lo stesso due volte di fila; entro `min_gap_seconds` lo stesso momento non
  risuona (`tests/unit/play/sounds.test.ts`).
- **AC-10** — **GIVEN** `data/config_sounds.json`, **WHEN** si confronta con
  `assets/openoca/sounds/`, **THEN** ogni file nominato c'è e nessuno avanza (stesso test).
- **AC-11** — **GIVEN** una partita intera dopo il primo gesto, **WHEN** finisce, **THEN** hanno
  suonato inizio, dado, passi, imprevisti e vittoria, e i Crediti ringraziano Kenney con il
  link (`tests/integration/music.spec.ts`; `credits-sounds-2026-12-27.png`).
- **AC-12** — **GIVEN** la pagina web, **WHEN** si apre con la musica accesa, **THEN** scarica
  solo la traccia del tema sullo schermo e dopo il primo gesto la suona; con la musica a zero
  non ne scarica finché non la si alza (`tests/integration/loading.spec.ts`).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| **Ducking con la chat vocale**: quando ci sarà la chat audio nel gioco, la musica scende da sola al 20 % o meno mentre qualcuno parla (richiesta dell'utente 2026-12-07, da non fare ora) | audio-director, network-programmer | con la chat vocale |
| Effetti sonori propri dei temi (oggi uguali per tutti, regola 10) | sound-designer | non deciso |
| Ricomprimere le tracce (oggi sono i file originali, intatti come chiede tebruno99 per i tag ID3) | technical-artist | con il multipack |
