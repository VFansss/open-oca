# Accessibilità

> **Status**: Approved (2026-12-13, scritto e costruito da Claude in autonomia sulla richiesta dell'utente del 2026-12-13: "Accessibilità: fai tutto tu, in autonomia"; approvato dall'utente il 2026-12-14)
> **Author**: Claude (stesura e decisioni), utente (delega)
> **Last Updated**: 2026-12-13
> **Last Verified**: 2026-12-13 (costruito sul branch `feature/vertical-slice`, test unitari ed e2e verdi)
> **Implements Pillar**: 1 "Si gioca in un attimo" (chiunque, con quello che ha in mano)
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-13 — Lean mode
> **Architettura**: nessun ADR nuovo: impostazioni (GDD 25, `src/play/settings.ts`), ritmo (ADR-0008, solo tempi dello schermo), input da tastiera esistente

## Summary

Cinque impostazioni nella sezione "Accessibilità" delle Opzioni (testo più grande,
tempo di lettura, movimento ridotto, colori per daltonici, contrasto alto), il
gamepad tradotto nei tasti che il gioco già legge, il focus sempre visibile e gli
annunci per i lettori di schermo. Niente cambia la partita: solo lo schermo di chi
la sceglie.

## Overview

L'oca deve potersi giocare da chi legge piano, da chi vede poco o confonde i
colori, da chi soffre il movimento e da chi ha in mano un gamepad invece di una
tastiera. Tutto ciò che questo sistema fa è **locale e di presentazione**: i tempi
di lettura passano per il `MatchController` (ADR-0008), i colori per la tavolozza
dei posti, il resto per l'HUD. La partita, il log e l'hash restano identici, quindi
online ogni giocatore sceglie le sue impostazioni senza toccare gli altri.

## Player Fantasy

"Il gioco si adatta a me, non io al gioco." Chi apre le Opzioni trova le cose
scritte in parole semplici, le vede cambiare subito e le ritrova alla visita
dopo. Chi gioca col gamepad dal divano non deve mai prendere il mouse.

## Detailed Design

1. **Dove.** Le Opzioni (GDD 22/23, dal menu principale o dalla pausa) hanno una
   terza sezione, "Accessibilità", sotto Audio e Grafica. Ogni cambiamento si
   salva subito (GDD 25 regola 2) e si vede subito (regola 8).
2. **Dimensione del testo** (`text_scale`): 100 %, 125 %, 150 % (scelte da
   `config.json` `accessibility.text_scales`). Ingrandisce ogni blocco
   dell'interfaccia (CSS `zoom` sui figli dell'HUD), non la scena 3D. Un pannello
   più alto dello schermo scorre al suo interno.
3. **Riduci il movimento** (`reduce_motion`): "Come il dispositivo" (`auto`,
   segue `prefers-reduced-motion`), "Sì", "No". Con il movimento ridotto: nessuna
   transizione né animazione CSS (timeline, banner, colori), il dado mostra
   subito la sua faccia senza rotolare, la luce del tavolo cambia di colpo
   invece di sfumare (GDD 19). I pedoni camminano ancora: il cammino è
   un'informazione, non decorazione.
   Il sistema chiede meno movimento anche quando il giocatore non lo sa (Desktop
   remoto, macchine virtuali, "prestazioni migliori" in Windows): il menu
   principale lo dice sotto "Opzioni" (GDD 22 regola 5e).
4. **Colori per daltonici** (`colorblind`): i colori dei giocatori del tema sono
   sostituiti dalla tavolozza Okabe–Ito (`accessibility.colorblind_players`, in
   ordine di posto), distinguibile con protanopia, deuteranopia e tritanopia. Le
   varianti scure si ricavano come quelle del tema (D4 del GDD 2). Vale per
   pedoni, righe, timeline e lobby. Cambiato durante una partita, vale dalla fine
   di quella partita, perché pedoni e righe non si contraddicano mai.
5. **Tempo di lettura** (`reading_scale`): × 1, × 1,5, × 2
   (`accessibility.reading_scales`). Moltiplica il tempo di lettura delle carte e
   delle caselle speciali (GDD 30); i minimi fissi restano. Vale subito, anche a
   partita in corso.
6. **Contrasto alto** (`high_contrast`): i grigi tenui dei testi diventano
   inchiostro pieno, i bordi più scuri e spessi, pannelli e carte con un bordo;
   in chiaro e in scuro.
7. **Gamepad** (mappatura standard W3C). Ogni pulsante vale una volta, quando si
   preme:
   - **A**: con un controllo in focus lo clicca; altrimenti è Invio (tira il
     dado, avanza, Gioca nella lobby).
   - **B** e **Start**: Esc (pausa, indietro).
   - **X** e **Y**: le opzioni 1 e 2 di una carta.
   - **RB**: il turbo (T).
   - **Croce direzionale**: su e sinistra portano il focus al controllo
     visibile precedente, giù e destra al successivo, in giro.
   Collegare un gamepad mostra il messaggio "Gamepad collegato".
8. **Subito e salvato.** Ogni impostazione si applica al momento della scelta
   (tranne la regola 4 in partita) e si ritrova alla visita successiva.
9. **Lettori di schermo e focus.** I messaggi (toast) sono una regione
   `role=status`; la carta è `aria-live=polite`; quando tocca a un umano su
   questo dispositivo, una regione nascosta annuncia "Tocca a te, {nome}". Il
   controllo in focus da tastiera o gamepad ha sempre un anello visibile
   (`:focus-visible`), chiaro o scuro.

## Formulas

**F1 — Tempo di una carta da leggere** (estende GDD 30):
`tempo = max(base, (parole / reading_words_per_second + reading_extra_seconds) × reading_scale)`
con `reading_scale` ∈ [1, 2]. Esempio: 10 parole a 3 parole/s con 1,5 s di
margine → 4,83 s a × 1, 9,67 s a × 2.

**F2 — Casella speciale:**
`tempo = max(event_seconds, min(tile_max_seconds × reading_scale, parole / tile_words_per_second × reading_scale))`.

**F3 — Validazione di una scala:** `round(clamp(v, 1, max) / 0,25) × 0,25`,
`max` = 1,5 per il testo, 2 per la lettura; un valore non numerico dà 1.

**F4 — Movimento ridotto:** `ridotto = (reduce_motion = auto) ? prefers-reduced-motion : (reduce_motion = on)`.

## Edge Cases

- **Valore salvato fuori dalle scelte** (es. `text_scale` 1,3): si arrotonda al
  passo (1,25); un tipo sbagliato prende il default (GDD 25 regola 3).
- **Daltonici cambiato in pausa:** i colori restano quelli della partita fino a
  quando si lascia il tavolo; poi lobby e tavolo usano la tavolozza nuova.
- **Più di 8 posti:** la tavolozza Okabe–Ito ha 8 colori e la lobby ne offre 6;
  oltre l'ottavo i colori si ripeterebbero (oggi impossibile).
- **Gamepad e campo di testo:** A su un campo in focus lo "clicca" (resta in
  focus); Invio non viene generato, quindi non parte la partita per sbaglio.
- **Due gamepad:** ognuno legge i suoi pulsanti; entrambi comandano questo
  dispositivo (un solo umano locale per volta tira).
- **Gamepad senza mappatura standard:** gli indici possono non corrispondere;
  nessun supporto speciale.
- **Online:** ogni giocatore ha le sue impostazioni; tempi di lettura e colori
  sono dello schermo, l'hash della partita non cambia.
- **Testo al 150 % su telefono:** i pannelli scorrono al loro interno; la scena
  resta visibile.

## Dependencies

| Sistema | Cosa usa | Direzione |
|---|---|---|
| 25 Impostazioni | i cinque campi nuovi, validati e salvati | 24 → 25 |
| 30 Ritmo (ADR-0008) | `MatchController.readingScale` | 24 → 30 |
| 22 Schermate e menu | la sezione nelle Opzioni | 24 → 22 |
| 21 HUD | `setAccess`, la regione annunci, il focus | 24 → 21 |
| 32 Temi | la tavolozza dei posti sostituita | 24 → 32 |
| 19 Illuminazione | la notte senza dissolvenza | 24 → 19 |
| 18 Telecamera / input | i tasti esistenti (Invio, Esc, 1, 2, T) | 24 → 18 |

## Tuning Knobs

| Knob | Dove | Default | Intervallo sicuro | Effetto |
|---|---|---|---|---|
| `text_scales` | `config.json` `accessibility` | [1, 1,25, 1,5] | 1–1,5 (la validazione taglia sopra) | le scelte della dimensione del testo |
| `reading_scales` | idem | [1, 1,5, 2] | 1–2 | le scelte del tempo di lettura |
| `colorblind_players` | idem | Okabe–Ito, 8 colori | ≥ posti della lobby, ΔE > 20 tra loro | i colori dei posti per daltonici |
| `colorblind_variant_ink` | idem | `#2b2433` | un inchiostro scuro | le varianti scure di quei colori |

## Acceptance Criteria

- **AC-01** Le Opzioni hanno la sezione "Accessibilità" con cinque controlli; ogni cambiamento è salvato subito. *(e2e `accessibility.spec.ts`)*
- **AC-02** Testo al 150 %: l'HUD è ingrandito e il pannello delle Opzioni scorre, il pulsante Indietro si raggiunge. *(e2e + screenshot `options-accessibility-2026-12-13.png`, `match-big-text-2026-12-13.png`)*
- **AC-03** Movimento ridotto su "Come il dispositivo" segue `prefers-reduced-motion`; "Sì" e "No" lo scavalcano. *(unit `settings.test.ts`, e2e)*
- **AC-04** Con i colori per daltonici la lobby mostra la tavolozza Okabe–Ito, anche alla visita dopo. *(e2e + screenshot `lobby-colorblind-2026-12-13.png`)*
- **AC-05** Tempo di lettura × 2 raddoppia il tempo di una carta dopo la scelta di un'IA; arriva alla partita. *(unit `match-controller.test.ts`, e2e)*
- **AC-06** Contrasto alto mette l'attributo sull'HUD e i testi tenui diventano inchiostro pieno (il contrasto solo sale rispetto al controllo ≥ 4,5:1 del GDD 32). *(e2e: attributo; screenshot `options-accessibility-2026-12-13.png`)*
- **AC-07** Gamepad: A con niente in focus è Invio (Gioca, tira il dado); B è Esc (pausa); X/Y le opzioni; RB il turbo; un pulsante tenuto agisce una volta. *(unit `accessibility.test.ts`, e2e)*
- **AC-08** La croce direzionale sposta il focus fra i controlli visibili, con l'anello visibile. *(e2e + screenshot `pause-pad-focus-2026-12-13.png`)*
- **AC-09** Lo stesso seed dà lo stesso hash con qualunque impostazione di accessibilità (sono solo dello schermo). *(per costruzione: `readingScale` non entra nel regista; test del ritmo con turbo)*
- **AC-10** Su un telefono da 360 px, col testo al 100 % e al 150 %, nessun pannello e nessuna carta escono dai lati dello schermo. *(e2e `accessibility.spec.ts`)*

## Open Questions

1. ~~Un simbolo per giocatore sui pedoni.~~ Chiusa il 2026-12-19: i simboli sono
   stati tolti e l'identità è solo il colore (decisione dell'utente del 2026-12-19: "solo colore"); per i daltonici resta la
   tavolozza dell'accessibilità.
2. Rimappatura dei tasti e dei pulsanti del gamepad.
3. Verifica manuale con NVDA/VoiceOver e con un gamepad vero (Xbox, DualSense).
