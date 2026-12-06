# Schermate e menu

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-06
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Le schermate del gioco e come si passa dall'una all'altra: avvio, lobby,
partita, menu di pausa, classifica, e le due schermate d'errore (pack non
valido, grafica 3D che non parte). Ogni schermata ha i suoi tasti. La scena 3D
resta sempre dietro, tranne negli errori. Nell'MVP non c'è una schermata delle
impostazioni separata: le poche impostazioni stanno nella lobby e in partita.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `5 Localizzazione, 11 Vittoria, 31 Lobby`

## Overview

Pilastro 1: dal link al primo tiro con un tasto. Per questo il gioco non ha
schermate di caricamento né menu principale separato: la lobby **è** il menu
principale, già con il tabellone sullo sfondo. Le schermate sono pannelli HTML
sopra la scena, tutti con lo stesso stile (art bible §7).

## Detailed Design

### Core Rules

**1. Il flusso.**

```
avvio ─┬─ pack non valido ──▶ Errore del pack (fine)
       ├─ WebGL assente ────▶ Errore grafica (fine)
       └─▶ Lobby ──Gioca──▶ Partita ──fine──▶ Classifica ──Nuova partita──▶ Lobby
                              │  ▲
                         Esc/P│  │Riprendi
                              ▼  │
                           Pausa ──Torna al menu principale──▶ Lobby
```

**2. Avvio.** Carica la configurazione, la tabella delle stringhe e il pack
(GDD 3), lo valida, costruisce la scena 3D. Nessuna schermata di caricamento
nell'MVP: tutto è nel bundle (GDD 27: lobby entro 3 s).

**3. Errore del pack.** Se la validazione trova errori: "Il pack «openoca» non è
valido", l'elenco degli errori con file e percorso, e la versione del gioco. La
partita non parte (GDD 2, AC-20). Nessun pulsante: si corregge il pack.

**4. Errore grafica.** Se il browser non crea un contesto WebGL: "La grafica 3D
non parte" con cosa provare (Chrome o Edge, accelerazione hardware, VM). Mai una
pagina vuota.

**5. Lobby.** GDD 31. Tasto: Invio = Gioca (se avviabile).

**6. Partita.** GDD 21 (HUD). Tasti: Spazio/Invio (tira, OK, Avanti), `1`/`2`
(scelte), `T` (turbo), `M` (muto), `Esc`/`P` (pausa), trascinamento (vista).

**7. Menu di pausa** (richiesta 19). Pulsante ⏸ in alto a sinistra, o
`Esc`/`P`. Pannello "Pausa" con una riga di stato e due pulsanti:
- **Riprendi** (con il fuoco all'apertura; anche `Esc`/`P`);
- **Torna al menu principale**: chiude la partita e torna alla lobby, senza
  conferma.
Partita locale: "La partita è ferma." e tutto si ferma (GDD 30, regola 7). In
rete (VS): "La partita continua per gli altri." e il gioco va avanti dietro.

**8. Classifica.** GDD 11, regola 10. Tasto: Invio = Nuova partita.

**9. Le lingue.** Ogni testo delle schermate viene dalla tabella delle stringhe
(GDD 5); i nomi e i testi del pack sono testo semplice.

**10. Le schermate dopo l'MVP.** Impostazioni (GDD 25: volume, lingua,
interfaccia chiara/scura, modalità performance), scelta del pack, stanza di
rete (VS), crediti con le licenze degli asset (GDD 26).

### States and Transitions

| Scena (`scene` in `main.ts`) | Entra | Esce |
|---|---|---|
| `error` | pack non valido o WebGL assente | — |
| `title` (lobby) | avvio, "Nuova partita", "Torna al menu principale" | Gioca → `play` |
| `play` | Gioca | fine → `results`; menu → `title` |
| `play` + pausa | `Esc`/`P`/⏸ | Riprendi → `play` |
| `results` | `matchOver` mostrato | Invio / Nuova partita → `title` |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 3 Caricamento, 2 Formato | — | il pack o gli errori |
| 31 Lobby | — | la configurazione, "Gioca" |
| 21 HUD | — | la partita |
| 30 Ritmo | la pausa | lo stato `done` |
| 11 Vittoria | — | la classifica |
| 5 Localizzazione | — | i testi |
| 25 Impostazioni (dopo l'MVP) | — | la schermata impostazioni |

## Formulas

Nessuna: le schermate non hanno regole numeriche. I tempi di passaggio sono nel
GDD 30 (`end_seconds` prima della classifica).

## Edge Cases

- **Se si preme `Esc` nella lobby**: nulla (la pausa esiste solo in partita).
- **Se si preme "Torna al menu principale" durante la card di un evento**: la
  partita si chiude, la card sparisce; nessuna conferma (partita locale, si
  perde poco). In rete servirà una conferma (domanda aperta).
- **Se arriva la fine mentre il menu di pausa è aperto**: non succede in locale
  (la pausa ferma tutto); in rete la classifica arriva sotto il menu.
- **Se il pack ha solo avvisi** (nessun errore): si gioca; gli avvisi non si
  mostrano al giocatore (sono per chi scrive il pack).
- **Se il pack non è valido e WebGL manca**: si mostra l'errore del pack (è il
  primo controllo).
- **Se la finestra è molto piccola** (320 px): i pannelli scorrono dentro lo
  schermo, mai fuori.

## Dependencies

**A monte:** 2 Formato, 3 Caricamento, 5 Localizzazione, 11 Vittoria, 21 HUD,
25 Impostazioni, 30 Ritmo, 31 Lobby.

**A valle:** 24 Accessibilità (VS), 6 Rete (VS).

## Visual/Audio Requirements

Pannelli chiari arrotondati sopra la scena attenuata (art bible §7); le
schermate d'errore su fondo azzurro pieno, senza scena. Tre note ascendenti
alla classifica.

## Game Feel

Mai più di un tasto tra una partita e la successiva (Invio sulla classifica,
Invio sulla lobby). La pausa si apre e si chiude con lo stesso tasto.

## UI Requirements

Il menu di pausa è un dialogo modale (`role="dialog"`, `aria-modal`) con il
fuoco su "Riprendi". Le schermate d'errore sono `role="alert"`. Ogni pulsante
ha il suo tasto scritto o un aiuto sotto ("Invio per giocare", "Esc per
riprendere").

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 3 | [pack-format.md](pack-format.md), AC-20 | errore del pack |
| Regola 5 | [lobby.md](lobby.md) | lobby |
| Regola 7 | [presentation-pacing.md](presentation-pacing.md), regola 7 | pausa |
| Regola 8 | [victory.md](victory.md), regola 10 | classifica |
| Regola 10 | [settings.md](settings.md) | impostazioni |

## Acceptance Criteria

- **AC-01** — **GIVEN** un pack con un errore, **WHEN** si apre il gioco,
  **THEN** compare "Il pack «…» non è valido" con l'errore e la versione, e la
  lobby non compare.
- **AC-02** — **GIVEN** un browser senza WebGL, **WHEN** si apre il gioco,
  **THEN** compare "La grafica 3D non parte".
- **AC-03** — **GIVEN** la lobby, **WHEN** si preme Invio, **THEN** parte la
  partita.
- **AC-04** — **GIVEN** una partita, **WHEN** si preme `Esc`, **THEN** si apre la
  pausa con il fuoco su "Riprendi" e nulla si muove; `Esc` di nuovo la chiude.
- **AC-05** — **GIVEN** la pausa, **WHEN** si preme "Torna al menu principale",
  **THEN** compare la lobby con la configurazione di prima.
- **AC-06** — **GIVEN** la classifica, **WHEN** si preme Invio, **THEN** compare
  la lobby.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Schermata impostazioni (volume, lingua, chiaro/scuro, performance) | ux-designer | MVP, con l'implementazione del GDD 25 |
| Conferma prima di lasciare una partita in rete | ux-designer | Vertical Slice |
| Crediti con le licenze degli asset (CC-BY richiede l'attribuzione) | producer | prima della pubblicazione |
