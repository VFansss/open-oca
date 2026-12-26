# Illuminazione e ora del giorno

> **Status**: Approved (2026-12-14, dall'utente; scritto e costruito da Claude sulla richiesta dell'utente del 2026-12-13)
> **Author**: Claude (stesura), utente (decisioni: ora fissa, da un'ora a un'altra in un tempo reale, ciclo continuo con la durata delle 24 ore; il Mode o il Ruleset la può fissare, altrimenti sceglie la lobby)
> **Last Updated**: 2026-12-13
> **Last Verified**: 2026-12-13 (costruito sul branch `feature/vertical-slice`, test unitari ed e2e verdi)
> **Implements Pillar**: 2 "Il tavolo è vivo", 3 "Il pack decide"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-13 — Lean mode
> **Architettura**: [ADR-0010](../../docs/architecture/adr-0010-time-of-day-clock.md); ADR-0008 decisione 6 (chi tiene l'orologio), ADR-0006 decisione 5 (la notte come parametri delle luci), ADR-0001 (log e hash)

## Summary

Ogni partita può avere un **orologio**: un'ora fissa, un intervallo da un'ora a
un'altra percorso in un tempo reale, oppure un ciclo continuo di 24 ore di cui si
sceglie la durata reale. Il Mode o il Ruleset di un pack lo possono fissare;
altrimenti lo sceglie la lobby. L'ora cambia la luce del tavolo, compare in un
piccolo orologio sullo schermo e dice alle regole del pack se è alba, giorno,
tramonto o notte.

> **Quick reference** — Layer: `Core` · Priority: `Vertical Slice` · Key deps: `1 Regista, 10 Trigger, 14 Mode e Ruleset, 17 Rendering, 31 Lobby`

## Overview

Prima di questo sistema la notte era solo l'interfaccia scura: il pulsante
sole/luna cambiava insieme il tema dell'interfaccia e la luce del tavolo. Adesso
una partita può avere un proprio orologio. **Il regista non legge mai un
orologio** (ADR-0001): chi tiene l'orologio (in locale l'unica pagina, online
chi ospita; ADR-0008 decisione 6) gli manda un comando `time` con l'ora e il
periodo. Il comando finisce nel log come ogni azione, quindi replay, rete e hash
vedono la stessa partita. Le regole con `time_of_day` leggono il periodo
dell'ultimo comando. La luce del tavolo, la notte di ogni tema (GDD 32), segue
la curva della notte dell'ora; l'interfaccia resta come la vuole il giocatore.

## Player Fantasy

"Abbiamo cominciato al tramonto e adesso è notte fonda": la partita ha un tempo
suo. Un pack può raccontare una notte di Halloween che non finisce mai, una
giornata che va dall'alba al tramonto in venti minuti, o un mondo che gira a
ciclo continuo. Chi gioca vede il cielo cambiare, legge l'ora nell'angolo e sente
che le carte "della notte" arrivano quando fa buio.

## Detailed Design

### Core Rules

1. **Nessun orologio di default.** Senza un'impostazione la partita fa come prima:
   il pulsante sole/luna dell'interfaccia decide la luce del tavolo, e il
   periodo per le regole è `day` o `night` secondo quel pulsante (regola 11).
2. **Tre tipi di orologio** (`ClockSetting`, forma uguale nei pack e nella lobby):
   - `{ "type": "fixed", "at": "21:00" }`: l'ora non si muove;
   - `{ "type": "span", "from": "17:00", "to": "22:00", "minutes": 20 }`: da `from`
     a `to` in `minutes` minuti reali, poi resta a `to`. `to` prima di `from` passa
     la mezzanotte (`22:00 → 02:00`); `minutes: 0` è subito `to`;
   - `{ "type": "cycle", "from": "08:00", "minutes": 24 }`: parte da `from` e fa
     le 24 ore in `minutes` minuti reali, all'infinito (almeno 1).
   Le ore sono `HH:MM` da `00:00` a `23:59`.
3. **Chi lo fissa.** Un Mode può avere `time`; un Ruleset può avere `time`, che
   sostituisce quello del Mode, oppure `"time": null`, che lo toglie e lascia
   scegliere la lobby. `time` fa parte della lista chiusa delle chiavi di un
   Ruleset (GDD 14, decisione 5) e passa per `extends` come le altre chiavi.
4. **La lobby** mostra la riga "Ora del giorno" solo se il Ruleset non fissa un
   orologio (dal 2026-12-13, GDD 31 regola 1b: la lobby offre solo ciò che si può
   cambiare; l'ora fissata la dice la descrizione del Regolamento nel primo passo).
   Altrimenti offre un menu con "Come
   l'interfaccia", "Ora fissa", "Da un'ora a un'altra" e "Ciclo giorno e notte";
   per i tre tipi compaiono i campi ora (`<input type="time">`) e minuti reali.
   Un tipo nuovo parte dai valori di `data/config.json`. La scelta si salva con
   la lobby e torna alla visita dopo; una scelta salvata non valida si scarta.
5. **L'orologio della partita** è quello del Ruleset se c'è, altrimenti quello
   della lobby (`matchClock`). Si sigilla nella configurazione della partita
   (`MatchConfig.clock`): entra nell'hash iniziale e nel record. Una partita
   senza orologio non ha la chiave e ha l'hash di sempre.
6. **I periodi** sono quattro: `dawn`, `day`, `dusk`, `night`. A ogni minuto del
   giorno corrisponde un periodo (F4, orari in `data/config.json`). Il periodo
   iniziale va al regista come opzione `timeOfDay`; le condizioni `time_of_day`
   delle regole (GDD 10) leggono il periodo corrente. Il validatore accetta in
   `time_of_day` solo questi quattro nomi.
7. **Chi tiene l'orologio manda l'ora.** Ogni passo della partita (non in pausa
   locale, non a partita finita) l'orologio avanza del tempo reale del passo. Il
   comando `{ kind: 'time', minute, period }` (con `by: 'clock'`) parte quando
   cambia il periodo, quando sono passati `sync_seconds` secondi reali con un
   minuto nuovo, e una volta quando un intervallo arriva alla fine. Il regista lo
   accetta anche in pausa, con `minute` intero tra 0 e 1439, e scrive nel log
   `{ type: 'timeOfDay', minute, period }`. Un orologio fisso non manda niente.
8. **Gli ospiti** (GDD 6) non mandano comandi di tempo: ricevono quelli di chi
   ospita nel log. Il loro orologio parte dall'impostazione del record, va avanti
   col proprio tempo reale e a ogni voce `timeOfDay` mostrata si rimette all'ora
   di chi ospita (`sync`); in un ciclo sceglie il giro più vicino, mai un giorno
   indietro.
9. **Sullo schermo.** Con un orologio, accanto al pulsante di pausa c'è un
   piccolo orologio con l'ora `HH:MM` e il sole o la luna (luna quando la notte è
   almeno 0,5). Quando una voce `timeOfDay` porta un periodo diverso da quello
   mostrato, un messaggio lo dice ("Sorge l'alba", "È giorno", "Il sole tramonta",
   "Cala la notte"); in iperturbo i turni nascosti non lo mostrano.
10. **La luce del tavolo** segue la notte dell'ora (F5) da 0 (giorno) a 1 (notte),
    tra le luci giorno e notte del tema (GDD 32 regola 8; ADR-0006 decisione 5:
    nessuna luce in più). Durante una partita con orologio il pulsante sole/luna
    cambia solo l'interfaccia. Fuori dalla partita (lobby, menu) la luce torna
    quella del pulsante.
11. **Senza orologio** (regola 1), chi tiene l'orologio manda un comando `time`
    quando il giocatore cambia il pulsante sole/luna durante la partita: `night`
    alle `00:00` o `day` alle `12:00`. Così le regole `time_of_day` funzionano
    anche senza orologio. Gli ospiti vedono la propria luce, ma le regole seguono
    il pulsante di chi ospita.

### States and Transitions

| Stato | Entra quando | Esce quando |
|---|---|---|
| Fermo (`fixed`, o `span` finito) | La partita parte con un'ora fissa, o l'intervallo arriva a `to` | Mai: la partita finisce |
| In moto (`span` prima della fine, `cycle`) | La partita parte | `span`: alla fine dei minuti reali; `cycle`: mai |
| Sospeso | Pausa locale (in locale la pausa ferma tutto) | Ripresa |
| Spento | Partita finita, o fuori dal tavolo | Nuova partita |

### Interactions with Other Systems

- **Regista (GDD 1):** il comando `time`, la voce `timeOfDay`, il periodo corrente (`timePeriod`), `MatchConfig.clock`.
- **Trigger (GDD 10):** `time_of_day: ["dawn" | "day" | "dusk" | "night"]`.
- **Mode e Ruleset (GDD 14):** la chiave `time`.
- **Rete (GDD 6):** il comando viaggia nei lotti di azioni come le altre; gli ospiti seguono l'ora di chi ospita.
- **Rendering (GDD 17) e Temi (GDD 32):** `BoardScene.setNight(0…1)`.
- **Lobby (GDD 31) e Impostazioni (GDD 25):** la riga "Ora del giorno", salvata con la lobby.
- **HUD (GDD 21):** il piccolo orologio e i messaggi di periodo.

## Formulas

Tutte le ore sono minuti da mezzanotte, `m ∈ [0, 1440)`; `t` sono i secondi reali
di partita (non in pausa locale); `wrap(x) = x mod 1440` sempre positivo.

- **F1, fisso:** `m(t) = at`.
- **F2, intervallo:** `L = wrap(to − from)`; `k = min(1, t / (minutes · 60))`
  (`k = 1` con `minutes = 0`); `m(t) = wrap(from + L · k)`.
  Esempio: 17:00 → 22:00 in 10 minuti, `L = 300`; a `t = 300 s`, `k = 0,5`, `m = 1170` (19:30).
  Passa la mezzanotte: 22:00 → 02:00 in 4 minuti, a `t = 120 s` è 00:00.
- **F3, ciclo:** `m(t) = wrap(from + (t / (minutes · 60)) · 1440)`.
  Esempio: 6 minuti reali sono quattro minuti di gioco al secondo; dalle 08:00, a `t = 60 s` sono le 12:00, a `t = 360 s` di nuovo le 08:00.
- **Inversa (per gli ospiti):** `s(m)` = i secondi in cui l'orologio mostra `m` la
  prima volta: `wrap(m − from) / L · minutes · 60` per l'intervallo (fino a `L`),
  `wrap(m − from) / 1440 · minutes · 60` per il ciclo.
- **F4, periodo:** l'ultimo periodo il cui inizio è `≤ m`; prima del primo, l'ultimo
  (la notte continua dopo mezzanotte). Valori: alba 05:30, giorno 07:30,
  tramonto 18:30, notte 20:30.
- **F5, notte:** interpolazione lineare sui punti della curva
  `[(00:00, 1), (05:30, 1), (07:30, 0), (18:30, 0), (20:30, 1), (24:00, 1)]`.
  Esempio: alle 19:30 la notte è 0,5. La scena la arrotonda ai centesimi.
- **Frequenza dei comandi:** al massimo uno ogni `sync_seconds` secondi reali più
  uno per ogni cambio di periodo; con un ciclo di 6 minuti e `sync_seconds = 20`
  sono circa 18 + 4 comandi a giro.

## Edge Cases

- **Il Ruleset fissa un orologio e la lobby ne ha salvato un altro:** vale quello
  del Ruleset; la scelta della lobby resta salvata per un Ruleset che non ne fissa.
- **`span` con `from` uguale a `to`, o `minutes: 0`:** l'ora è subito `to` e non si muove.
- **Un campo ora lasciato vuoto o sbagliato nella lobby:** resta il valore di prima.
  I minuti fuori dai limiti vengono riportati nei limiti.
- **Un ciclo molto veloce (1 minuto):** il periodo cambia ogni ~15 secondi; i
  comandi restano pochi (F, frequenza).
- **Pausa locale:** l'orologio si ferma con la partita. **Online** la pausa non
  ferma la partita e nemmeno l'orologio di chi ospita.
- **Un ospite entra a partita iniziata:** rigioca il record, quindi mostra le voci
  `timeOfDay` passate; l'ultima lo rimette all'ora di chi ospita.
- **Turbo e iperturbo:** cambiano solo i tempi dello schermo; l'orologio va col
  tempo reale (GDD 30), non col turbo.
- **Partita finita:** l'orologio si ferma; la schermata dei risultati mostra il
  tavolo con l'ultima luce. Tornando alla lobby torna la luce del pulsante.
- **Un record con un `clock` non valido:** il regista non lo legge; la pagina non
  crea l'orologio e il tavolo segue il pulsante.
- **`prefers-reduced-motion`:** la luce cambia senza dissolvenza.

## Dependencies

| Sistema | Direzione | Cosa |
|---|---|---|
| 1 Regista | dipende | comando `time`, voce `timeOfDay`, `MatchConfig.clock` |
| 10 Trigger | è usato da | `time_of_day` legge il periodo corrente |
| 14 Mode e Ruleset | dipende | chiave `time` (lista chiusa) |
| 6 Rete | collabora | i comandi di tempo nei lotti; l'ospite segue |
| 17 Rendering / 32 Temi | dipende | luci giorno e notte del tema |
| 31 Lobby / 25 Impostazioni | dipende | la scelta salvata con la lobby |
| 21 HUD | dipende | orologio e messaggi |

## Tuning Knobs

| Valore | Dove | Default | Intervallo sicuro | Effetto |
|---|---|---|---|---|
| `time_of_day.periods` | `data/config.json` | alba 05:30, giorno 07:30, tramonto 18:30, notte 20:30 | in ordine, solo i 4 periodi | Quando le regole `time_of_day` vedono un periodo |
| `time_of_day.night` | `data/config.json` | curva F5 | punti da 00:00 a 24:00, valori 0–1 | Quanto è buio il tavolo a ogni ora |
| `time_of_day.sync_seconds` | `data/config.json` | 20 | 5–120 | Quanto spesso chi ospita ridice l'ora (più basso: ospiti più precisi, log più lungo) |
| `time_of_day.lobby.*` | `data/config.json` | fisso 21:00; 17:00 → 22:00 in 20 min; dalle 08:00 in 6 min (24 fino al 2026-12-25: in una partita la notte non arrivava) | impostazioni valide | Da dove parte un tipo scelto nella lobby |
| `time_of_day.minutes` | `data/config.json` | 1–240, passo 1 | 1–1440 | I minuti reali offerti dalla lobby |
| `screen.night_fade_seconds` | `data/config_timing.json` | (esistente) | — | La dissolvenza della luce tra due valori |

## Acceptance Criteria

- **AC-01** (unit) Un Mode con `time` lo passa ai suoi Ruleset; un Ruleset con `time` lo sostituisce; `"time": null` lascia scegliere la lobby. *(clock-setting.test.ts)*
- **AC-02** (unit) Un'ora non valida (`24:00`, `9:00`), un tipo sconosciuto, un ciclo di 0 minuti o minuti negativi sono errori con percorso `time…` nel file del Ruleset. *(clock-setting.test.ts)*
- **AC-03** (unit) F1–F5 e l'inversa danno i valori degli esempi. *(play/clock.test.ts)*
- **AC-04** (e2e) Con "Ora fissa" 21:00 la partita non scrive voci `timeOfDay`, l'orologio mostra 21:00 e il tavolo è di notte. *(time-of-day.spec.ts)*
- **AC-05** (e2e) La lobby offre "Ora del giorno" con quattro scelte; per il ciclo compaiono "Dalle" e "Minuti reali" con i valori di `data/config.json`. *(time-of-day.spec.ts, schermata `lobby-clock-2026-12-13.png`)*
- **AC-06** (e2e) Un ciclo di 1 minuto dalle 17:00: alla partenza è giorno, dopo 12 secondi reali è notte, l'orologio mostra 21:xx e il tavolo è buio. *(time-of-day.spec.ts, `clock-day-…`, `clock-night-2026-12-13.png`)*
- **AC-07** (e2e) La scelta della lobby torna dopo un ricaricamento. *(time-of-day.spec.ts)*
- **AC-08** (unit + e2e) Il comando `time` scrive l'ora e il periodo nel log, anche in pausa; un'ora fuori dal giorno è rifiutata senza scrivere niente; una regola `time_of_day: ["night"]` scatta solo dopo che è arrivata la notte. *(director/time-of-day.test.ts)*
- **AC-09** (e2e) Senza orologio non c'è l'orologio sullo schermo e il periodo è `day` o `night` come il pulsante. *(time-of-day.spec.ts)*
- **AC-10** (unit) L'orologio entra nel record e nell'hash; il replay arriva allo stesso hash e allo stesso periodo; una partita senza orologio non ha la chiave `clock`. *(director/time-of-day.test.ts)*
- **AC-11** (unit) Chi tiene l'orologio manda un comando a ogni cambio di periodo, al massimo ogni `sync_seconds` e alla fine di un intervallo; un ospite che riceve un'ora va avanti da lì, mai un giorno indietro. *(play/clock.test.ts)*
- **AC-12** (manuale) Su un telefono (Nord 2) il ciclo non abbassa i 60 fps (ADR-0006, Verification Required). ✅ 2026-12-14, utente: Nord 2 su Chrome, ciclo di 3 minuti, tra 65 e 90 fps (il limite impostato); un calo a 57–58 solo per un istante al caricamento della mappa.
- **AC-13** (manuale) In una partita online con un ciclo, l'ora dell'ospite resta entro un minuto di gioco da quella di chi ospita.

## Open Questions

1. **L'interfaccia "auto" dovrebbe seguire la notte della partita?** Oggi il pulsante
   sole/luna decide sempre l'interfaccia. Seguire la partita sarebbe coerente, ma
   cambierebbe i colori mentre si legge una carta.
2. **Uno stato meteo** (pioggia, neve) legato al periodo: non previsto, e
   costerebbe draw call (GDD 27).
3. **Un evento del pack che cambia l'ora** (un effetto `time`): oggi l'ora la
   decide solo chi tiene l'orologio. Un effetto entrerebbe nel regista e
   cambierebbe l'orologio di tutti.
