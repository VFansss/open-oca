# Accessibilità

> **Status**: Approved (2026-12-13, scritto e costruito da Claude in autonomia sulla richiesta dell'utente del 2026-12-13: "Accessibilità: fai tutto tu, in autonomia"; approvato dall'utente il 2026-12-14)
> **Author**: Claude (stesura e decisioni), utente (delega)
> **Last Updated**: 2026-12-26 (regola 7: il gamepad completo, richiesta dell'utente)
> **Last Verified**: 2026-12-13 (costruito sul branch `feature/vertical-slice`, test unitari ed e2e verdi)
> **Implements Pillar**: 1 "Si gioca in un attimo" (chiunque, con quello che ha in mano)
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-13 — Lean mode
> **Architettura**: nessun ADR nuovo: impostazioni (GDD 25, `src/play/settings.ts`), ritmo (ADR-0008, solo tempi dello schermo), input da tastiera esistente

## Summary

Cinque impostazioni nella sezione "Accessibilità" delle Opzioni (testo più grande,
tempo di lettura, movimento ridotto, colori per daltonici, contrasto alto), il
gamepad con cui si gioca tutto, coi suoi simboli sullo schermo, il focus sempre visibile e gli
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
   più alto dello schermo scorre al suo interno. Nulla esce dai lati di un
   pannello, fino a 307 px di larghezza: è un telefono vero con le dimensioni
   dello schermo ingrandite nelle impostazioni del sistema (BUG-018).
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
7. **Gamepad** *(utente, 2026-12-26: "Se manca qualcosa all'implementazione gamepad,
   inseriscilo e testalo")*. Ogni schermata e ogni modalità si giocano col solo
   gamepad. L'unica cosa che chiede una tastiera, vera o dello schermo, è scrivere
   un nome o un codice.

   | Pulsante (posto) | Xbox | PlayStation | Nintendo | Fa |
   |---|---|---|---|---|
   | in basso | A | ✕ | B | **conferma** (Nintendo: indietro) |
   | a destra | B | ○ | A | **indietro**, come Esc (Nintendo: conferma) |
   | a sinistra, in alto | X, Y | □, △ | Y, X | risposte 1 e 2 |
   | dorsali | LB, RB | L1, R1 | L, R | risposte 3 e 4 |
   | grilletto destro | RT | R2 | ZR | turbo (T) |
   | grilletto sinistro | LT | L2 | ZL | registro degli eventi (L) |
   | centrale sinistro | Vista | Create | − | impostazioni della partita (I) |
   | centrale destro | Menu | Options | + | l'azione principale della schermata; al tavolo la pausa |
   | croce, levetta sinistra | | | | muove il focus |
   | levetta destra | | | | gira e ingrandisce la vista; in un pannello lo scorre |
   | levetta destra premuta | RS | R3 | RS | torna al focus |

   - **7a. Una pressione, un'azione.** Un pulsante vale quando va giù. Una direzione
     tenuta si ripete, prima dopo `repeat_after_seconds`, poi ogni
     `repeat_every_seconds`. Il browser mostra un gamepad solo dopo la prima
     pressione: quella lo sveglia, fa comparire i suoi simboli e non fa altro.
   - **7b. La conferma** preme il controllo in focus. Al tavolo, senza focus, tira il
     dado o manda avanti la carta. Su una carta con delle risposte la prima
     pressione **evidenzia** la prima risposta e la seconda la dà, come nel ventaglio
     (GDD 36 regola 9): chi preme per andare avanti non risponde per sbaglio. Con i
     pulsanti 1–4 si risponde subito. Invio e Spazio sulla tastiera fanno lo stesso.
   - **7c. Il focus** va al controllo più vicino da quella parte; in fondo, su e giù
     fanno il giro. Resta dentro ciò che è aperto: il pannello in cima, o le
     risposte della carta. Un pannello con altro da leggere e nessun controllo da quella
     parte scorre. Le frecce della tastiera fanno lo stesso.
   - **7d. Sinistra e destra** cambiano il cursore, l'elenco o il numero in focus. La
     conferma su un elenco passa alla voce dopo.
   - **7e. I simboli.** Mentre si usa il gamepad ogni suggerimento mostra il suo
     pulsante al posto del tasto, e così le frasi che nominano i tasti. Al primo tasto
     o clic del mouse tornano i tasti; con un tocco no, perché una console portatile non ha
     la tastiera. I simboli sono della marca del gamepad, letta dal
     nome che dà il browser; un nome sconosciuto ha quelli Xbox. Nelle Opzioni si può
     scegliere sempre Xbox, PlayStation o Nintendo (`pad_style`).
   - **7f. Le Opzioni** dicono quale gamepad vede il browser, quali pulsanti sono
     premuti adesso (i numeri del browser) e che cosa fa ognuno. Se non ne vede,
     dicono perché può succedere.
   - **7g. Il focus si vede sempre.** Un pannello aperto ce l'ha sul suo pulsante
     principale. Al tavolo una nuova richiesta (il tiro, una carta) lo toglie da
     dov'era rimasto: la conferma risponde, non ripreme il turbo.

   Collegare o scollegare un gamepad mostra un messaggio.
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
  focus); Invio non viene generato, quindi non parte la partita per sbaglio. Il pulsante
  centrale prima salva ciò che è scritto, poi agisce.
- **Due gamepad:** ognuno legge i suoi pulsanti; entrambi comandano questo
  dispositivo (un solo umano locale per volta tira).
- **Gamepad senza mappatura standard:** la croce si legge anche dagli assi, come la
  danno alcuni controlli integrati; la levetta destra non gira la vista, perché al suo
  posto può esserci un grilletto; le Opzioni avvisano che qualche pulsante può fare altro.
- **Console Android con i pulsanti disposti alla Nintendo** (Retroid): Android dà al browser
  la lettera scritta sul pulsante, quindi i simboli Xbox sono quelli giusti. "Nintendo" serve
  ai gamepad Nintendo veri.
- **Pagina in http** (la rete di casa): alcuni browser, come Firefox, non danno i gamepad
  a una pagina non sicura. Le Opzioni lo dicono.
- **Finisce una sfida mentre si preme per rispondere:** i risultati non si chiudono con la
  conferma né col pulsante centrale (GDD 33 regola 11).
- **Più di quattro scelte** (i compagni di una carta): dalla quinta non c'è un pulsante; si
  va con la croce.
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
| 18 Telecamera / input | i tasti esistenti (Invio, Esc, 1–4, T, L, I, P), la vista che gira | 24 → 18 |
| 36 Modalità a carte, 34 Quiz, 35 Coop | il ventaglio e le risposte col gamepad | 24 → 34, 35, 36 |

## Tuning Knobs

| Knob | Dove | Default | Intervallo sicuro | Effetto |
|---|---|---|---|---|
| `text_scales` | `config.json` `accessibility` | [1, 1,25, 1,5] | 1–1,5 (la validazione taglia sopra) | le scelte della dimensione del testo |
| `reading_scales` | idem | [1, 1,5, 2] | 1–2 | le scelte del tempo di lettura |
| `colorblind_players` | idem | Okabe–Ito, 8 colori | ≥ posti della lobby, ΔE > 20 tra loro | i colori dei posti per daltonici |
| `colorblind_variant_ink` | idem | `#2b2433` | un inchiostro scuro | le varianti scure di quei colori |
| `stick_press` | `config.json` `gamepad` | 0,5 | 0,2–0,9 | quanto si piega una levetta prima di valere come la croce |
| `stick_rest` | idem | 0,2 | 0,05–0,5 | sotto questo la levetta destra è ferma; alzarlo se una levetta consumata gira la vista da sola |
| `repeat_after_seconds` | idem | 0,4 s | 0,2–1 | l'attesa prima che una direzione tenuta si ripeta |
| `repeat_every_seconds` | idem | 0,12 s | 0,05–0,5 | il passo della ripetizione |
| `turn_pixels` | idem | 300 al secondo | 50–1000 | quanto in fretta gira la vista |
| `scroll_pixels` | idem | 900 al secondo | 200–3000 | quanto in fretta scorre un pannello |
| `zoom_rate` | idem | 1,2 al secondo | 0,2–4 | quanto in fretta si ingrandisce |

## Acceptance Criteria

- **AC-01** Le Opzioni hanno la sezione "Accessibilità" con cinque controlli; ogni cambiamento è salvato subito. *(e2e `accessibility.spec.ts`)*
- **AC-02** Testo al 150 %: l'HUD è ingrandito e il pannello delle Opzioni scorre, il pulsante Indietro si raggiunge. *(e2e + screenshot `options-accessibility-2026-12-13.png`, `match-big-text-2026-12-13.png`)*
- **AC-03** Movimento ridotto su "Come il dispositivo" segue `prefers-reduced-motion`; "Sì" e "No" lo scavalcano. *(unit `settings.test.ts`, e2e)*
- **AC-04** Con i colori per daltonici la lobby mostra la tavolozza Okabe–Ito, anche alla visita dopo. *(e2e + screenshot `lobby-colorblind-2026-12-13.png`)*
- **AC-05** Tempo di lettura × 2 raddoppia il tempo di una carta dopo la scelta di un'IA; arriva alla partita. *(unit `match-controller.test.ts`, e2e)*
- **AC-06** Contrasto alto mette l'attributo sull'HUD e i testi tenui diventano inchiostro pieno (il contrasto solo sale rispetto al controllo ≥ 4,5:1 del GDD 32). *(e2e: attributo; screenshot `options-accessibility-2026-12-13.png`)*
- **AC-07** Ogni pulsante della regola 7 fa la sua azione, una volta per pressione; una direzione tenuta si ripete. *(unit `gamepad.test.ts`, e2e `gamepad.spec.ts`)*
- **AC-08** La croce sposta il focus al controllo più vicino da quella parte, con l'anello visibile. *(unit `gamepad.test.ts`, e2e)*
- **AC-09** Lo stesso seed dà lo stesso hash con qualunque impostazione di accessibilità (sono solo dello schermo). *(per costruzione: `readingScale` non entra nel regista; test del ritmo con turbo)*
- **AC-10** In italiano, su un telefono da 360 px col testo al 100 % e al 150 % e su uno da 307 px, nessun pannello e nessuna carta escono dai lati dello schermo, e nulla esce dai lati di un pannello: menu, Opzioni, "Carica un pack", Crediti, scelta della modalità, lobby, pausa, carta, e online l'ingresso, le stanze pubbliche, la stanza e il conto alla rovescia. *(e2e `accessibility.spec.ts`, `online.spec.ts` "on a narrow phone in Italian…"; screenshot `online-entry-narrow-phone-2026-12-26.png`, `online-room-narrow-phone-2026-12-26.png`)*

- **AC-11** Una partita intera di ogni modalità (Classica, Sprint, L'oca sapiente, Tutti contro la volpe, La tana della volpe) e una sfida si giocano col solo gamepad, dal menu ai risultati e ritorno. *(e2e `gamepad.spec.ts`)*
- **AC-12** Col gamepad in uso nessun suggerimento mostra un tasto e tutti mostrano il pulsante della sua marca; al primo tasto o clic del mouse tornano i tasti, con un tocco no. *(e2e, screenshot `pad-*-2026-12-26.png`)*
- **AC-13** Le Opzioni si cambiano col gamepad (cursori, elenchi, interruttori) e dicono quale gamepad è e che cosa è premuto. *(e2e, screenshot `pad-options-2026-12-26.png`)*
- **AC-14** Su una carta con risposte la prima conferma evidenzia e la seconda risponde; un pulsante 1–4 risponde subito; "indietro" dai compagni torna alle risposte. *(e2e)*
- **AC-15** Turbo, registro, impostazioni, pausa e levetta destra fanno ciò che dice la regola 7, anche a 853×480. *(e2e)*
- **AC-16** Con la tastiera Invio e Spazio agiscono su ogni carta (BUG-006), e le frecce muovono il focus. *(e2e)*
- **AC-17** In ogni schermata (menu, opzioni, scelta della modalità, lobby, scelta della pedina, pausa, impostazioni) la croce raggiunge ogni controllo, a 1280×720, 853×480 e 390×844. *(e2e)*

## Open Questions

1. ~~Un simbolo per giocatore sui pedoni.~~ Chiusa il 2026-12-19: i simboli sono
   stati tolti e l'identità è solo il colore (decisione dell'utente del 2026-12-19: "solo colore"); per i daltonici resta la
   tavolozza dell'accessibilità.
2. Rimappatura dei tasti e dei pulsanti del gamepad.
3. Verifica manuale con NVDA/VoiceOver e con un gamepad vero (i controlli del Retroid Pocket 6,
   un pad Xbox o DualSense): i test usano un gamepad finto.
