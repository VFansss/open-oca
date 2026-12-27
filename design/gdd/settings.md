# Impostazioni e profilo locale

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-26
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 1 "Un link, una partita", 4 (60 fps su telefono, tramite la modalità performance)
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Le preferenze del giocatore (nome, lingua, volume, turbo, tema chiaro o scuro,
"aspetta sempre me", modalità performance e l'ultima lobby) restano sul
dispositivo tra una visita e l'altra, senza account e senza server. Il sistema
le legge all'avvio, le valida e le salva quando cambiano; se il browser non può
salvare, il gioco funziona lo stesso con i valori di default.

> **Quick reference** — Layer: `Foundation` · Priority: `MVP` · Key deps: `None` (lo leggono 5, 19, 23, 30, 31, 32)

## Overview

Un gioco "da link" non chiede di registrarsi (Pilastro 1), ma chi torna si
aspetta di ritrovare il proprio nome, il volume e i compagni di lobby. Le
Impostazioni sono un unico oggetto con versione, salvato nel `localStorage` del
browser. Ogni sistema che ha una preferenza la legge da qui; nessun altro sistema
scrive nel `localStorage`. Le impostazioni cambiano solo lo **schermo** di chi le
sceglie: non entrano mai nel log della partita né nel record (ADR-0001), tranne la
configurazione della lobby, che diventa la configurazione della partita solo
quando si preme "Gioca".

## Detailed Design

### Core Rules

**1. Un oggetto, una chiave.** Le impostazioni stanno in un solo valore JSON sotto
la chiave `open-oca.settings`, con un campo `version` (oggi `1`).

**2. I campi (versione 1).**

| Campo | Tipo | Default | Chi lo usa |
|---|---|---|---|
| `name` | testo, 1–16 caratteri dopo il trim | il primo nome di `config.json` `seats` ("Tu") | 31 Lobby (primo posto) |
| `language` | codice di lingua o `null` | `null` (come il browser, GDD 5) | 5 Localizzazione, regola 1b (Opzioni, "Lingua") |
| `volume` | numero 0–1, passo 0,05 | `config.json` `volume` (0,5) | 23 Audio |
| `music_volume` | numero 0–1, passo 0,05 | `config.json` `music_volume` (0,6) | 23 Audio (Opzioni, nota in pausa) |
| `sfx_volume` | numero 0–1, passo 0,05 | `config.json` `sfx_volume` (1) | 23 Audio (Opzioni) |
| `muted` | sì/no | no | 23 Audio (tasto M, Opzioni) |
| `turbo` | `off` (Normale) / `turbo` / `hyper` (Turbo 2); un vecchio `true` si legge `turbo` | `off` | 30 Ritmo, 31 Lobby |
| `ui_theme` | `auto` · `light` · `dark` | `auto` ("segue l'ora", art bible §2) | 32 Temi, 19 Illuminazione |
| `wait_for_me` | sì/no | no | 30 Ritmo: spegne l'avanzamento automatico delle card |
| `performance` | sì/no | no | 17 Rendering, 27 Prestazioni: solo ombre del sole e ombra di contatto finta (Opzioni, "Grafica") |
| `camera_shots` | `off`, `rare`, `often` | `rare` | 18 Telecamera, regola 10: quante inquadrature al rallentatore (Opzioni, "Grafica") |
| `show_fps` | sì/no | no | 27 Prestazioni, regola 12: l'etichetta degli FPS (Opzioni, "Grafica") |
| `text_scale` | 1 · 1,25 · 1,5 (passo 0,25, limitato a 1–1,5) | 1 | 24 Accessibilità, regola 2 (Opzioni, "Accessibilità") |
| `reduce_motion` | `auto` · `on` · `off` | `auto` (segue il dispositivo) | 24 Accessibilità, regola 3 |
| `colorblind` | sì/no | no | 24 Accessibilità, regola 4 |
| `reading_scale` | 1 · 1,5 · 2 (passo 0,25, limitato a 1–2) | 1 | 24 Accessibilità, regola 5; 30 Ritmo |
| `high_contrast` | sì/no | no | 24 Accessibilità, regola 6 |
| `debug` | sì/no | no | 22 Schermate, regola 5d (modalità debug nascosta) |
| `event_log` | `off`, `strong`, `light`, `faint` | `strong` | 21 HUD, regola 7b (registro eventi) |
| `event_log_size` | `{w, h}` in px (160–1600) o niente | niente (misura di default) | 21 HUD, regola 7b |
| `event_log_top` | px dall'alto (0–3000) o niente | niente (in cima) | 21 HUD, regola 7b |
| `event_log_short` | sì / no | no (righe intere) | 21 HUD, regola 7b (righe corte) |
| `lobby` | l'ultima configurazione della lobby (posti, nomi scritti a mano, livelli IA, tema o `*` = Casuale, orologio; `v: 2` dal 2026-12-25, GDD 31 regola 3) o `null` | `null` | 31 Lobby |

**3. Lettura all'avvio.** Si legge la chiave una volta, prima di creare la lobby:
- valore assente → tutti i default;
- JSON non leggibile, oppure non un oggetto → tutti i default;
- `version` maggiore di quella che il gioco conosce (salvato da una versione più
  nuova) → si usano i default **e non si sovrascrive** il valore salvato finché
  il giocatore non cambia qualcosa;
- `version` minore → si migra campo per campo (regola 6);
- ogni campo si valida da solo: un campo sbagliato prende il suo default, gli
  altri restano. I campi sconosciuti si ignorano.

**4. Scrittura.** Ogni cambiamento di un campo salva subito l'intero oggetto. Il
tasto M (muto), l'interruttore turbo, il sole/luna (`ui_theme`), la lobby (a ogni modifica) e il nome del
primo posto scrivono qui. Se la scrittura fallisce (spazio esaurito, navigazione
privata, archiviazione bloccata) il valore resta in memoria per questa visita e
non compare nessun errore.

**5. Un solo proprietario.** Solo il modulo delle impostazioni (in `src/play/` o
`src/ui/`, mai in `src/game/`, che non legge il browser: ADR-0003) tocca il
`localStorage`. Gli altri ricevono i valori come parametri.

**6. Migrazioni.** Ogni nuova versione dell'oggetto aggiunge una funzione
`vN → vN+1` che riempie i campi nuovi con il default. Una migrazione non cancella
mai un campo che il giocatore ha scelto, se ha ancora senso.

**7. Fuori dalla partita.** Nessuna impostazione cambia il risultato di una
partita: turbo, `wait_for_me`, tema, lingua e performance cambiano solo come e
quanto in fretta lo schermo mostra il log. Due giocatori con impostazioni
diverse vedono la stessa partita.

**8. Privacy.** Le impostazioni non lasciano mai il dispositivo. Il nome viaggia
in rete solo quando il giocatore entra in una partita online (GDD 6), come nome
del suo posto.

### States and Transitions

| Stato | Entra quando | Esce quando |
|---|---|---|
| **Default** | primo avvio, valore illeggibile o di una versione più nuova | il giocatore cambia un campo → Salvato |
| **Salvato** | un campo è stato scritto con successo | — |
| **Solo in memoria** | una scrittura fallisce | una scrittura successiva riesce → Salvato |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 5 Localizzazione | `language` | l'elenco delle lingue con una tabella |
| 23 Audio | `volume`, `music_volume`, `sfx_volume`, `muted` | — |
| 30 Ritmo di presentazione | `turbo`, `wait_for_me` | — |
| 31 Lobby | `name`, `turbo`, `lobby` | la lobby a ogni modifica |
| 32 Temi, 19 Illuminazione | `ui_theme` | — |
| 17 Rendering, 27 Prestazioni | `performance`, `show_fps` | — |
| 18 Telecamera | `camera_shots` | — |
| 21 HUD di partita | `event_log`, `event_log_size`, `event_log_top`, `event_log_short` | il pulsantino, il tasto `L`, l'angolo e la maniglia trascinati, il pulsantino delle righe corte |
| 24 Accessibilità | `text_scale`, `reduce_motion`, `colorblind`, `reading_scale`, `high_contrast` | — |
| 22 Schermate e menu | tutti i campi, per mostrarli | i cambiamenti del giocatore |

## Formulas

**Validazione di un numero.** Per `volume`, `music_volume` e `sfx_volume`:

`volume = arrotonda(clamp(v, 0, 1) / 0,05) × 0,05`, se `v` è un numero finito;
altrimenti il default.

| Variabile | Significato | Valori |
|---|---|---|
| `v` | valore letto | qualsiasi |
| `clamp(v, a, b)` | `v` riportato tra `a` e `b` | — |

Esempi: `0,73` → `0,75`; `4` → `1`; `-1` → `0`; `"forte"` → `0,5`.

**Nome.** `name = taglia(trim(n), 16)`; se il risultato è vuoto, il default.
Stessa regola della lobby (`renameSeat` in `src/play/match-setup.ts`).

## Edge Cases

- **Se il `localStorage` non esiste o lancia un'eccezione** (archiviazione
  bloccata, iframe con restrizioni): si gioca con i default, ogni scrittura è
  ignorata in silenzio.
- **Se la lobby salvata nomina un tema che il pack non ha più**: si usa il primo
  tema del pack; il resto della lobby resta.
- **Se la lobby salvata ha più posti di quanti ne preveda `config.json`**: si
  tengono i primi; con meno posti, i mancanti prendono il default.
- **Se la lobby salvata non può iniziare** (nessun umano): si carica com'è; il
  pulsante "Gioca" resta disabilitato con il suo messaggio (GDD 31).
- **Se il giocatore apre il gioco in due schede**: ogni scheda legge all'avvio e
  scrive i propri cambiamenti; vince l'ultima scrittura. Nessuna sincronizzazione
  tra schede nell'MVP.
- **Se `language` nomina una lingua senza tabella** (tabella rimossa in una
  versione nuova): si usa la regola 1 del GDD 5 come se fosse `null`.
- **Se `name` è il "Tu" di un'altra lingua** (salvato prima di cambiare la lingua del gioco o
  del browser): vale come nessun nome, e il primo posto è il "Tu" della lingua corrente.
- **Se una partita è in corso e il giocatore cambia il turbo**: cambia subito
  solo la velocità del suo schermo (GDD 30); la partita non cambia.
- **Se il nome contiene HTML**: si salva com'è e si mostra come testo (GDD 5,
  regola 7).

## Dependencies

**A monte:** nessuna. Il sistema è una fondazione.

**A valle:** 5 Localizzazione, 17 Rendering, 19 Illuminazione, 23 Audio, 27
Prestazioni, 30 Ritmo di presentazione, 31 Lobby, 32 Temi, 22 Schermate e menu
(che mostra la schermata delle impostazioni).

**Interfaccia prevista** (`src/play/settings.ts`, puro tranne l'accesso allo
storage, iniettato):
- `loadSettings(storage, defaults): Settings`
- `saveSettings(storage, settings): boolean` (falso se non ha potuto salvare)
- `validateSettings(raw, defaults): Settings` — pura, testabile senza browser.

## UI Requirements

La schermata delle impostazioni è del GDD 22. Il GDD 25 chiede solo che:
- ogni campo della tabella abbia un controllo, tranne `lobby` (si cambia dalla
  lobby) e `language` quando c'è una sola lingua;
- il cambiamento si veda subito (volume con un suono di prova, tema all'istante).

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| `ui_theme`, default `auto` | art bible §2 "Tema scuro dell'interfaccia" | "segue l'ora", forzabile |
| `wait_for_me` | art bible §7 "Vista UX", punto 2 | spegne l'avanzamento automatico |
| `performance` | art bible §8 "Conflitto B: le ombre" | cosa spegne |
| `language` | [localization.md](localization.md), regola 1 | ordine di scelta della lingua |
| Regola 7 | ADR-0001 | le impostazioni non entrano nel record |

## Acceptance Criteria

- **AC-01** — **GIVEN** un browser senza nessun valore salvato, **WHEN** si apre
  il gioco, **THEN** la lobby mostra "Tu" sul primo posto, il turbo è spento e il
  volume è 0,5.
- **AC-02** — **GIVEN** il giocatore rinomina il primo posto in "Zia Carla" e
  accende il turbo, **WHEN** ricarica la pagina, **THEN** la lobby mostra "Zia
  Carla" e il turbo acceso.
- **AC-03** — **GIVEN** il valore salvato `{"version":1,"volume":4,"turbo":"sì"}`,
  **WHEN** il gioco si avvia, **THEN** il volume è 1 e il turbo è spento
  (default), senza errori.
- **AC-04** — **GIVEN** il valore salvato `"{non json"`, **WHEN** il gioco si
  avvia, **THEN** si usano tutti i default e non compare nessun errore.
- **AC-05** — **GIVEN** il valore salvato con `version: 2`, **WHEN** il gioco
  (versione 1) si avvia e il giocatore non cambia niente, **THEN** il valore
  salvato resta identico.
- **AC-06** — **GIVEN** un `localStorage` che lancia a ogni scrittura, **WHEN** il
  giocatore accende il turbo, **THEN** il turbo è acceso per questa visita e non
  compare nessun errore.
- **AC-07** — **GIVEN** due giocatori nella stessa partita, uno con turbo e uno
  senza, **WHEN** la partita finisce, **THEN** i due log hanno lo stesso hash
  finale.
- **AC-08** — **GIVEN** una lobby salvata con il tema "notte" e un pack senza quel
  tema, **WHEN** si apre la lobby, **THEN** è scelto il primo tema del pack e i
  posti sono quelli salvati.
- **AC-09** — **GIVEN** `validateSettings`, **WHEN** riceve `volume` 0,73,
  **THEN** restituisce 0,75 (test unitario, senza browser).

- **AC-10** (2026-12-26) — **GIVEN** il nome salvato "You" e un browser in italiano, **WHEN** si
  apre la lobby, **THEN** il primo posto si chiama "Tu". *(e2e `language.spec.ts`)*

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Salvare anche il seed casuale o la storia delle partite (per i ghost, GDD 33)? | game-designer | Alpha |
| Esportare e importare le impostazioni (cambio di dispositivo)? | ux-designer | dopo l'MVP |
