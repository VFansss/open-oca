# Ruoli e pausa della stanza

> **Sistema**: 28 — Ruoli e amministrazione della stanza
> **Stato**: Costruito (`src/play/match-hold.ts`, `src/main.ts`)
> **Autore**: utente + Claude
> **Ultimo aggiornamento**: 2026-12-26
> **Pilastro**: la serata tra amici: qualcuno si alza, la partita aspetta

## Overview

In una stanza online chi ospita è l'amministratore: sceglie la partita, dà i posti, toglie chi
non gioca più. Questo documento mette in fila chi può fare cosa e aggiunge due cose: la
**pausa per tutti**, con cui chi ospita ferma la partita su ogni schermo e la fa ripartire con
tre secondi di conto alla rovescia, e il **bando**, con cui chi disturba non rientra. Le altre
regole della stanza restano in [network.md](network.md) (GDD 6).

## Player Fantasy

Suona il citofono, è arrivata la pizza. Chi ospita preme un pulsante e nessuno perde il turno,
né la domanda che stava leggendo. Si torna, "3, 2, 1", e si riparte da dov'era.

## Detailed Rules

**I ruoli**

1. In una stanza ci sono tre ruoli. Il ruolo non si sceglie: chi apre la stanza la ospita, chi
   ha un posto gioca, chi non ce l'ha guarda.

   | Può | Chi ospita | Giocatore | Spettatore |
   |---|---|---|---|
   | Scegliere partita, tema e orologio, avviare | sì | no | no |
   | Rendere la stanza pubblica | sì | no | no |
   | Tirare e scegliere per il proprio posto | sì | sì | no |
   | Sedersi su un posto libero o lasciato | — | — | sì (GDD 6, 8 e 8b) |
   | Dare un posto, espellere, far giocare l'IA | sì (GDD 6, 8 e 8d) | no | no |
   | **Bandire dalla stanza** | **sì** (regola 11) | no | no |
   | "Vai avanti al posto suo" | sì (GDD 6, 8c) | no | no |
   | **Pausa per tutti e ripresa** | **sì** | no | no |
   | Aprire il proprio menu, le opzioni, uscire | sì | sì | sì |

   Solo chi ospita ferma la partita, perché in una stanza pubblica uno sconosciuto potrebbe
   bloccarla. Non ci sono votazioni.

**La pausa**

2. **Si mette dal menu di pausa.** Online quel menu non ferma la partita (GDD 6, regola 9).
   Chi ospita ci trova in più **"Pausa per tutti"**. In locale il pulsante non c'è: lì il
   menu ferma già tutto.
3. **Si ferma tutto, su ogni schermo, appena arriva il comando**, anche a metà di un salto o di
   una carta: pedine, dado, barra di lettura, orologio di una domanda, ora del giorno, IA,
   avviso "non va avanti", durata della partita.
4. **Tutti vedono "Partita in pausa"** nel pannello del menu. Chi ospita ha "Riprendi per
   tutti". Gli altri leggono che riparte quando vuole chi ospita e non hanno il pulsante. A
   tutti restano Opzioni, Stanza online ed "Esci".
5. **Le carte spariscono finché dura**, compresa la domanda di un quiz con le sue risposte, e
   anche il registro degli eventi, che riporta il testo della domanda: la pausa non è tempo in più per pensarci o per cercarla.
6. **In pausa la stanza vive.** Si entra, ci si siede, si esce; chi ospita dà posti, espelle e
   fa giocare l'IA. Nessuno tira e nessuno sceglie: il regista accetta solo comandi (GDD 1,
   regola 12). Chi arriva vede il tavolo com'è, con la pausa sopra.
7. **La ripresa** è di chi ospita, dal pulsante o con `Esc`/`P`. Ogni schermo conta 3, 2, 1 e
   riparte da dove si era fermato, con gli stessi secondi sull'orologio della domanda. Durante
   il conto le carte sono ancora nascoste e nessuno può agire. Durante il conto chi ospita ha
   ancora "Pausa per tutti" (o `Esc`/`P`): lo annulla.
8. **Il menu che uno aveva già aperto** diventa quello della pausa; alla ripresa torna il suo.
9. **Nel log** la pausa è un comando, come l'espulsione: `pause` e `resume` sono uguali su ogni
   replica, e non cambiano dadi, carte né risultato. Il protocollo resta lo stesso.
10. **La stanza non scade per una pausa.** Il server chiude una stanza muta da 30 minuti. In
    pausa chi ospita si fa vivo ogni `pause_alive_minutes`, finché la sua pagina è aperta e
    in vista. Resta il limite di durata della stanza.

**Il bando** *(utente, 2026-12-26: "se è stato bannato, impedisci di rientrare")*

11. **Espellere toglie il posto, bandire toglie dalla stanza.** Chi è espulso resta a guardare
    o rientra col link. Chi è bandito esce subito, legge "Chi ospita ti ha bandito da questa
    stanza" e finché la stanza è aperta non ci rientra: né col link, né col codice, né
    dall'elenco delle stanze pubbliche.
12. **Dove si fa.** Accanto al nome di ogni ospite nella stanza c'è una ✕: la prima pressione
    chiede "Bandire Carlo?", la seconda bandisce. In partita sta anche sulla riga del posto:
    dopo "Espelli", accanto alla conferma compare "Bandisci dalla stanza".
13. **In partita il posto di chi è bandito** diventa quello di un espulso (GDD 6, regola 8d): la
    partita va avanti senza di lui, e il posto si può ridare dalla partita dopo.
14. **Come lo si riconosce.** Il bando vale per il browser, col segno che la stanza usa già per
    ridare il posto a chi rientra (GDD 6, regola 8). Senza account non si può fare di più: una
    finestra anonima o un altro telefono lo aggirano, e chi ospita può bandire di nuovo. Il
    bando finisce con la stanza e non resta scritto da nessuna parte.

**Fuori da questa versione**

15. **Passare ad altri la gestione** non c'è e non è previsto: andava con l'oca master
    (sistema 29), annullato dall'utente il 2026-12-26.

## Formulas

**R1 — Ripresa.** `riparte(schermo) = arrivo(resume, schermo) + resume_seconds`. Gli schermi
ripartono sfasati quanto la rete: con 80 ms di ritardo e 3 s, chi ospita a 3,00 s e l'ospite a
3,08 s. L'orologio che decide è quello di chi ospita (GDD 1, regola 11).

**R2 — Stanza viva.** Serve `pause_alive_minutes < room_idle_minutes`: 10 < 30.

## Edge Cases

- **Una mossa parte mentre arriva la pausa**: chi ospita la rifiuta e non cambia niente. Dopo
  la ripresa si rifà; l'OK e il dado automatici ripartono da soli.
- **Il tempo della domanda scade mentre si preme**: vale l'ordine di chi ospita. Se il tempo è
  scaduto prima, la pausa arriva sulla risposta sbagliata.
- **Un ospite cade in pausa**: il posto lo aspetta, e a chi ospita si apre la stanza come
  sempre. "Torna alla partita" riporta alla pausa.
- **Chi ospita esce o perde la rete**: la stanza si chiude, come senza pausa (GDD 6, regola 11).
- **La pagina di chi ospita resta nascosta**, o il telefono si blocca: non può farsi viva e
  dopo 30 minuti la stanza si chiude.
- **La partita è già finita** mentre si vede l'ultima mossa: "Pausa per tutti" non c'è.
- **Si bandisce in pausa o durante il conto alla rovescia**: vale subito, come l'espulsione; la
  pausa resta com'era.
- **Si bandisce chi ha appena perso la rete**: quando il suo browser prova a rientrare trova
  il rifiuto, non il posto.
- **Il nome del bandito è uguale a quello di un altro**: si bandisce la persona della riga
  premuta, non il nome.
- **Movimento ridotto**: il conto alla rovescia è un numero che cambia, senza animazione.

## Dependencies

| Sistema | Cosa serve |
|---|---|
| 1 [Regista](director.md) | comandi `pause` e `resume`, regola 12 |
| 6 [Rete](network.md) | il comando agli ospiti, le regole 8–9 e la stanza |
| 13 [Configurazione della partita](lobby.md) | chi ospita la stanza |
| 22 [Schermate](screens.md) | il menu di pausa (7) |
| 30 [Ritmo](presentation-pacing.md) | il tavolo che si ferma, regola 7 |
| 34 [Quiz](quiz-mode.md) | l'orologio della domanda |
| 16 Spettatore | usa i ruoli |

## Tuning Knobs

| Knob | Dove | Valore | Intervallo | Effetto |
|---|---|---|---|---|
| `network.resume_seconds` | `data/config.json` | 3 | 0–10 | tempo per rimettersi davanti allo schermo; 0 riparte subito |
| `network.pause_alive_minutes` | `data/config.json` | 10 | 1–25 | ogni quanto una stanza in pausa si fa viva col server; deve stare sotto `room_idle_minutes` |

## Acceptance Criteria

- **AC-01** — **GIVEN** una stanza con chi ospita e un ospite, **WHEN** chi ospita preme "Pausa per tutti", **THEN** entrambi leggono "Partita in pausa" e per 10 s nessuno dei due schermi va avanti di un evento.
- **AC-02** — **GIVEN** un ospite, **WHEN** apre il suo menu, **THEN** "Pausa per tutti" non c'è; **WHEN** il suo programma manda `pause` o `resume` lo stesso, **THEN** chi ospita lo rifiuta.
- **AC-03** — **GIVEN** una domanda aperta con 6 s, **WHEN** la pausa dura 60 s, **THEN** domanda e risposte non si vedono, e alla ripresa mancano ancora 6 s.
- **AC-04** — **GIVEN** la pausa, **WHEN** chi ospita riprende, **THEN** tutti vedono 3, 2, 1, poi la partita riparte e finisce con lo stesso hash su ogni schermo.
- **AC-05** — **GIVEN** il conto alla rovescia, **WHEN** chi ospita rimette in pausa, **THEN** il conto sparisce e torna "Partita in pausa".
- **AC-06** — **GIVEN** la pausa, **WHEN** qualcuno entra nella stanza, **THEN** vede il tavolo com'è e la pausa sopra; alla ripresa va avanti con gli altri.
- **AC-07** — **GIVEN** una mossa rifiutata per la pausa, **WHEN** si riprende, **THEN** il giocatore può rifarla, e l'OK automatico riparte da solo.
- **AC-08** — **GIVEN** una pausa di 31 minuti, **WHEN** la pagina di chi ospita è in vista, **THEN** la stanza è ancora aperta.
- **AC-09** — **GIVEN** una partita locale, **WHEN** si apre il menu, **THEN** "Pausa per tutti" non c'è e "Riprendi" riparte subito.
- **AC-10** — **GIVEN** 360 e 390 px in italiano, **WHEN** c'è la pausa, **THEN** niente esce dallo schermo (screenshot).
- **AC-11** — **GIVEN** un ospite nella stanza, **WHEN** chi ospita preme due volte la ✕ accanto al suo nome, **THEN** l'ospite legge che è stato bandito e il link, dallo stesso browser, non lo fa rientrare.
- **AC-12** — **GIVEN** una partita in corso, **WHEN** chi ospita bandisce chi ha un posto, **THEN** la partita va avanti senza di lui fino alla fine e lui non rientra.
- **AC-13** — **GIVEN** un ospite espulso ma non bandito, **WHEN** riapre il link, **THEN** rientra.

*Prove: unit `match-hold.test.ts` (AC-03, 05, 08) e `session.test.ts` (AC-02, 04, 06, 07, 11–13); e2e
`online.spec.ts` (AC-01–06, 08, 10–12) e `boot.spec.ts` (AC-09); screenshot `online-pause-*-2026-12-26.png` e
`ban-*-2026-12-26.png`.*
