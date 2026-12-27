# Ghost challenge (PvP asincrono)

> **Status**: Designed — 2026-12-26
> **Author**: utente + Claude
> **Last Updated**: 2026-12-26
> **Sistema**: 33 "Ghost challenge" (systems-index); in openoca il regolamento "La sfida" dell'Oca sapiente
> **Priority**: Alpha

## Summary

Un quiz in singolo che diventa una sfida. Chi gioca per primo risponde a N domande e
riceve un codice; ogni amico che lo apre trova **le stesse domande, una volta sola**, con i
fantasmi degli altri che corrono sul tabellone. Vince chi ne indovina di più e, a pari
merito, chi ci mette meno. La classifica vive 21 giorni.

> **Quick reference** — Layer: `Feature` · Priority: Alpha · Key deps: 34 Quiz, 6 Rete (server), 14 Modalità, 17 Rendering, [ADR-0015](../../docs/architecture/adr-0015-ghost-challenge.md)

## Overview

La sfida riusa il quiz dell'Oca sapiente e toglie tutto ciò che è fortuna: niente dado,
niente imprevisti, le stesse domande per tutti. Il pack scrive solo quante domande;
tabellone e regole li costruisce il gioco, che prima controlla se il regolamento è idoneo
(ADR-0015). Il server delle stanze tiene codice, tempi e classifica per 21 giorni, senza
conoscere le regole. I fantasmi sono solo presentazione: il regista gioca una partita con
un giocatore.

## Decisioni prese (utente, 2026-12-26)

1. È per il singolo: un ghost non reagisce, in multi non ha senso.
2. Uno lancia, **tanti accettano**; ogni sfidante diventa un fantasma per i prossimi.
3. Un tentativo per browser (GUID). Una finestra anonima lo aggira: rischio accettato.
4. A pari punti vince chi ci ha messo meno.
5. I fantasmi sono pedine **semitrasparenti e senza colore**.
6. Il numero di domande lo decide il pack; il tabellone è lungo uguale.
7. Il tema è quello di chi lancia.
8. Tutto sparisce dopo 21 giorni.
9. L'etichetta in lobby è "PvP asincrono".
10. Il server si difende da abusi ed exploit, e il suo **monitor mostra tutto ciò che tiene**:
    sfide, ghost, stanze (ADR-0015, decisioni 15 e 16).
11. Dal monitor chi gestisce il server **cancella** una sfida, un ghost o una stanza aperta
    (ADR-0015, decisione 17). Chi perde il ghost così ha comunque usato il suo tentativo.

## Player Fantasy

*"Marco ne ha sbagliata una, io ancora nessuna. Ma lui è già tre caselle avanti."* Si gioca
da soli, quando si vuole, ma non ci si sente soli. Il momento da raccontare è l'ultima
domanda, con il fantasma di un amico già all'arrivo e una risposta di vantaggio.

## Detailed Design

### Core Rules

**Lanciare una sfida**

1. **In lobby** è un regolamento dell'Oca sapiente con l'etichetta "PvP asincrono". C'è un
   solo posto, il tuo: niente IA, stanza online o playlist. Sotto "Gioca" una riga dice:
   "Nome, risposte e tempi restano sul server per 21 giorni. Chi ha il codice vede la classifica."
   Per lanciare **serve un nome**: se manca, "Gioca" lo chiede. Un regolamento che il gioco
   trova non idoneo non compare, e il menu principale dice il motivo.
2. **Le domande** si estraggono all'inizio, una categoria dopo l'altra nell'ordine del pack,
   senza ripetizioni. La lista, con l'ordine delle risposte, è la sfida.
3. **Il tabellone** ha una casella per domanda, del colore della sua categoria.
4. **Il turno**: la pedina fa un passo da sola, senza dado; si apre la domanda; si risponde o
   scade il tempo (sbagliata); si vede la risposta giusta. Dopo l'ultima la partita finisce.
5. **L'orologio della domanda non si ferma mai**: né con la pausa, né con la scheda nascosta.
   Tra una domanda e l'altra il tempo non conta.
6. **Il codice** arriva da solo a fine partita: `K7Q-2MF`, con Copia link e Condividi.

**Accettarla**

7. **Aprire il link** mostra: chi sfida, tema, quante domande, classifica (nome, giuste,
   tempo), giorni rimasti, il campo del nome e "Gioca". Sotto: "Hai un solo tentativo: se
   chiudi la pagina è perso." Lo stesso fa **scrivere il codice** nel campo "Hai un codice?",
   nella lobby della sfida e in "Le tue sfide": vale il codice o tutto il link, anche minuscolo.
8. **Finito il conto alla rovescia di "Gioca" (GDD 22 regola 5g), il gioco dice al server "X ha iniziato la sfida"**: da lì il tentativo è usato.
   Chi chiude, ricarica o esce **non riprende** e non rigioca: in classifica resta in fondo
   come "Non finita", senza punti e senza fantasma. "Esci" dal menu di pausa chiede conferma
   e lo dice; chiudendo la pagina avvisa il browser, dove lo permette (utente, 2026-12-26).
9. **I fantasmi** sono chi ha lanciato la sfida e i migliori della classifica, al massimo 5.
   Ognuno ha sopra nome e giuste fino a lì. Corrono sul tuo tempo (G2): la carta della domanda
   copre il tabellone, quindi aspettano che si chiuda e poi saltano, così si vedono. Si vede se
   hanno risposto bene, **mai cosa**, finché non hai finito.

**La fine**

10. **I risultati** mostrano la classifica intera: posto, nome, giuste, tempo; la tua riga è
    evidenziata. Toccando una riga si aprono le sue risposte, domanda per domanda.
11. **Non si perde per sbaglio**: Invio non chiude i risultati. I pulsanti sono Condividi
    (principale), Nuova sfida e Torna alla lobby.
12. **"Le tue sfide"** nel menu principale c'è appena ne hai una: quelle lanciate e quelle
    giocate, con posto, giorni rimasti e quanti hanno giocato. Da lì si riaprono codice e
    classifica.
13. **Dopo 21 giorni dalla creazione** il server cancella tutto e il link dice "Questa sfida è scaduta".

### States and Transitions

| Stato di un tentativo | Passa a | Quando |
|---|---|---|
| Nessuno | In corso | "Gioca", confermato dal server |
| In corso | Non finita | pagina chiusa o ricaricata, uscita dalla partita |
| In corso | Da inviare | ultima domanda, server non raggiungibile |
| In corso, Da inviare | Finita | il server ha il risultato |
| Qualsiasi | Scaduto | 21 giorni dalla creazione |

### Interactions with Other Systems

| Sistema | Che cosa cambia |
|---|---|
| 1 Regista | `MatchConfig.questions`: la lista da giocare al posto dei mazzi; un passo senza dado |
| 2 Formato pack | `ghost_challenge` nel regolamento; errore se mancano domande |
| 6 Rete | rotte `/ghosts` sul server delle stanze; `#ghost=` accanto a `#room=`; schede Sfide e Stanze nel monitor |
| 17 Rendering | pedine fantasma |
| 22 Schermate | sfida ricevuta, risultati, "Le tue sfide" |
| 31 Lobby | un posto solo, etichetta, riga sulla privacy |
| 34 Quiz | domande, timer e rivelazione, uguali |

## Formulas

**G1 — Classifica.** Ordine per `giuste` decrescente, poi `tempo = Σ ms_i` crescente, poi chi
ha finito prima; le "Non finite" in fondo. `ms_i` va dalla comparsa della domanda alla scelta; scaduta = il limite intero.

**G2 — Casella di un fantasma.** Con `T` = il tuo tempo di risposta fino a ora, domanda aperta compresa:

`casella(g) = min(N, 1 + quante i hanno Σ(ms_1..ms_i di g) ≤ T)`

Esempio: g ha risposto in 4 s, 6 s e 5 s. A `T` = 11 s ne ha finite due (4 e 10 s), quindi è sulla casella 3.

**G3 — Idoneità** (ADR-0015): stessa sorte ≥ 95%, peso delle scelte ≥ 0,30 su 200 coppie. Il
quiz di prova con 12 domande: 100% e 0,99.

## Edge Cases

- **Server irraggiungibile su "Gioca"**: chi accetta non parte e lo sa; il tentativo resta.
  Chi lancia può giocare: il codice arriva quando il server risponde.
- **Server irraggiungibile alla fine**: il risultato resta nel browser e si rimanda da solo; "Le tue sfide" dice "Da inviare".
- **Due schede con la stessa sfida**: la seconda trova il tentativo già usato e vede la classifica.
- **Chi lancia chiude a metà**: non nasce nessuna sfida; può giocarne un'altra, con altre domande.
- **Il telefono ricarica la pagina da solo** mentre si è in un'altra app: vale come chiusa. L'avviso prima di "Gioca" serve anche a questo.
- **Scade mentre giochi**: finisci e vedi il tuo risultato, senza classifica.
- **Il pack ha cambiato una delle domande**: la classifica si legge, "Gioca" non c'è e una riga dice perché.
- **Manca il pack**: il gioco dice nome e versione.
- **Il pack non ha la figura di un fantasma**: usa la prima del pack. Una pedina del gioco (`arch-2`) resta quella.
- **Più fantasmi sulla stessa casella**: ognuno sul suo lato, i nomi in colonna; tu resti al centro.
- **Nomi uguali**: restano uguali; la tua riga è evidenziata.
- **Lingue diverse**: stesse domande tradotte; il tempo a disposizione segue le parole della lingua di chi gioca.
- **Sfida piena**: "Questa sfida è al completo"; la classifica si legge.
- **Link tagliato o codice inesistente**: "Questa sfida è scaduta, oppure il codice è sbagliato"; il server non dice quale dei due.
- **`?seed=` nell'indirizzo**: la partita è una prova e non diventa una sfida; i risultati lo dicono.
- **Si apre un link con la pagina già aperta**: la sfida si apre subito; durante una partita no.

## Dependencies

[ADR-0015](../../docs/architecture/adr-0015-ghost-challenge.md),
[ADR-0013](../../docs/architecture/adr-0013-relay-server.md), GDD
[quiz-mode.md](quiz-mode.md), [modes-rulesets.md](modes-rulesets.md),
[network.md](network.md), [screens.md](screens.md), [lobby.md](lobby.md),
[rendering.md](rendering.md), [victory.md](victory.md).

## Tuning Knobs

| Knob | Dove | Valore | Intervallo | Effetto |
|---|---|---|---|---|
| `ghost_challenge.questions` | regolamento | 12 (openoca) | 5–40 | durata; con poche domande più pareggi |
| `ghost.max_on_board` | `data/config.json` | 5 | 0–5 | affollamento del tabellone |
| `ghost.opacity` | `data/config.json` | 0,45 | 0,25–0,8 | quanto è solido un fantasma |
| `ghost.mark_seconds` | `data/config.json` | 1,2 | 0,4–3 | quanto resta il segno ✓ o ✗ accanto al nome |
| `ghost.pairs`, `same_luck_min`, `skill_min` | `data/config.json` | 200; 0,95; 0,30 | 50–500; 0–1; 0–1 | severità dell'idoneità |
| `ghost.request_seconds` | `data/config.json` | 10 | 3–30 | attesa prima di dire "il server non risponde" |
| `ghost.retry_seconds` | `data/config.json` | 30 | 10–300 | ogni quanto riparte un risultato da inviare; 20 volte più rado se il server è pieno |
| `ghost.fit_ms_per_frame` | `data/config.json` | 4 | 1–8 | fluidità dei menu mentre il gioco simula le partite dell'idoneità |
| `ghosts.days` | `server/config.json` | 21 | 1–60 | vita di una sfida |
| `ghosts.players_max` | `server/config.json` | 100 | 10–500 | spazio per sfida |
| `ghosts.per_ip_per_day` | `server/config.json` | 20 | 1–100 | abusi |
| `ghosts.starts_per_ip_per_day` | `server/config.json` | 50 | 5–500 | una sfida riempita da uno solo |
| `ghosts.calls_per_ip_per_minute` | `server/config.json` | 30 | 10–120 | codici indovinati a tentativi |
| `ghosts.body_max_kb`, `ghosts.name_max` | `server/config.json` | 8; 20 | 4–64; 8–24 | richieste enormi; nomi lunghi |
| `ghosts.max_total` | `server/config.json` | 5000 | 100–50000 | spazio di tutte le sfide |

## Visual/Audio Requirements

- **Fantasma**: la figura del giocatore, bianco pallido, circa 45% di opacità, senza anello
  colorato; non grigio, riservato al regista (art bible). Con il movimento ridotto si sposta senza salto.
- **Etichetta** sopra il fantasma: nome accorciato e giuste ("Marco 4"). Un segno verde o rosso quando risponde.
  Mai più bassa di 20 px sullo schermo, così si legge anche la casella più lontana su un telefono.
- Nessun suono per i fantasmi.

## UI Requirements

- **Desktop e orizzontale**: classifica in una card a destra. **Telefono in verticale**
  (360–390 px, italiano): sotto il risultato, con la tua riga sempre in vista.
- Durante la partita: "Domanda 5 di 12", giuste e tempo.
- Testi in inglese in `ui_strings_en.json`, poi in italiano.

## Acceptance Criteria

- **AC-01** — **GIVEN** `questions: 12`, **WHEN** si gioca, **THEN** il tabellone ha 12 caselle, si fanno 12 domande e la partita finisce dopo la dodicesima, senza dado.
- **AC-02** — **GIVEN** la stessa sfida, **WHEN** due giocatori rispondono in modo diverso, **THEN** vedono le stesse domande con le risposte nello stesso ordine.
- **AC-03** — **GIVEN** una sfida aperta, **WHEN** il pack riceve una domanda nuova o una traduzione corretta, **THEN** si gioca ancora, uguale; **WHEN** cambia una delle sue domande, **THEN** si legge soltanto.
- **AC-04** — **GIVEN** una domanda aperta, **WHEN** si mette in pausa o si nasconde la scheda per 5 s, **THEN** il tempo conta quei 5 s e può scadere.
- **AC-05** — **GIVEN** un GUID che ha premuto "Gioca", **WHEN** riapre il link, **THEN** vede la classifica, e il server rifiuta un secondo inizio.
- **AC-06** — **GIVEN** un tentativo a metà della domanda 5, **WHEN** si ricarica la pagina, **THEN** non si riprende e in classifica si è in fondo come "Non finita".
- **AC-07** — **GIVEN** pari risposte giuste, **WHEN** si ordina la classifica, **THEN** è prima chi ha il tempo più basso.
- **AC-08** — **GIVEN** l'esempio di G2, **WHEN** `T` è 11 s, **THEN** il fantasma è sulla casella 3.
- **AC-09** — **GIVEN** chi non ha finito, **WHEN** chiede la sfida al server, **THEN** nessuna risposta contiene scelte, GUID o IP degli altri.
- **AC-10** — **GIVEN** i risultati di una sfida, **WHEN** si preme Invio, **THEN** restano aperti.
- **AC-11** — **GIVEN** il server spento a fine partita, **WHEN** torna, **THEN** il risultato arriva senza rigiocare.
- **AC-12** — **GIVEN** una sfida di 21 giorni, **WHEN** scade, **THEN** sul server non resta niente e il link lo dice, su Cloudflare e su Bun.
- **AC-13** — **GIVEN** il regolamento della sfida, **WHEN** si apre la lobby, **THEN** c'è un posto solo; in una stanza online e nelle playlist non si può scegliere.
- **AC-14** — **GIVEN** un regolamento non idoneo con `ghost_challenge`, **WHEN** il pack si carica, **THEN** non c'è sfida e l'avviso dice il motivo.
- **AC-15** — **GIVEN** 390×844 in italiano, **WHEN** ci sono 6 righe in classifica, **THEN** niente scorre di lato e la tua riga si vede (screenshot).
- **AC-16** — **GIVEN** ogni attacco della tabella di ADR-0015 (decisione 15), **WHEN** arriva al server, **THEN** è rifiutato e non cambia niente di salvato, su Cloudflare e su Bun.
- **AC-17** — **GIVEN** un nome come `<img src=x onerror=…>`, **WHEN** compare nel gioco o nel monitor, **THEN** si legge come testo e non esegue niente.
- **AC-18** — **GIVEN** una sfida con tre giocatori, uno a metà, **WHEN** si apre il monitor con il token, **THEN** si vedono la sfida e i tre ghost con stato, risposte e tempi, senza GUID né IP; senza token, niente.
- **AC-19** — **GIVEN** il monitor con il token, **WHEN** si cancella un ghost, una sfida o una stanza e si conferma, **THEN** il ghost sparisce dalla classifica e il suo giocatore non può rigiocare, il link della sfida dice che è scaduta, chi è nella stanza legge perché si è chiusa; senza token non si cancella niente, su Cloudflare e su Bun.

## Open Questions

- **Safari su iPhone** può cancellare i dati dopo 7 giorni senza visite, GUID e "Le tue sfide"
  compresi: da provare su un dispositivo vero.
- **Nuove domande**: 240 bastano per 20 sfide da 12 senza ripetizioni.
