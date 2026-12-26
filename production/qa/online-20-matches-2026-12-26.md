# 20 partite online con spettatori: 0 desincronizzazioni

> **Gate**: Milestone 3 (Alpha), "Desincronizzazione: 0 in 20 partite con spettatori".
> **Data**: 2026-12-26 · **Build**: `feature/room-pause` a d550f97 (codice della 1.5.0)
> **Come rifarla**: `npm run build:single`, poi `npm run test:soak` (serve `bun`; `SOAK_MATCHES` cambia quante).

**Esito: PASS.** 20 partite finite su 20, 16783 eventi in tutto. In ogni partita le quattro pagine
chiudono con lo stesso hash del log e la stessa lunghezza; nessuna è mai passata per lo stato
"desync" e nessuna ha dato un errore JavaScript.

## Che cosa si prova

Ogni partita è intera, dalla lobby ai risultati, con le pagine vere e il server delle stanze vero
(adattatore Bun, sulla stessa macchina). Quattro browser separati: chi ospita, un'ospite che gioca,
uno spettatore dall'inizio e uno che entra a partita in corso. Ai posti liberi giocano due IA. Le
cinque Modalità girano quattro volte ciascuna. In cinque partite chi ospita mette in pausa per tutti; in
altre cinque la pagina dell'ospite che gioca viene ricaricata a metà e lei rientra dal link.

Il log è sigillato a catena (ADR-0001): lo stesso hash finale vuol dire gli stessi eventi, nello
stesso ordine, dal primo all'ultimo.

## Che cosa non si prova

Reti lente o che cadono, telefoni veri e il server pubblicato su Cloudflare: tutto gira su un PC.

## Le partite

| # | Modalità | Seed | Nel mezzo | Eventi | Hash finale, uguale sulle quattro pagine |
|---|----------|------|-----------|--------|------------------------------------------|
| 1 | Classica | 100 | — | 801 | `cfafda679e1b064e` |
| 2 | Tutti contro la volpe | 101 | pausa per tutti | 1092 | `7c9cf7b9dda6bbd5` |
| 3 | L'oca sapiente | 102 | — | 1348 | `5ca8a07683580dd0` |
| 4 | La tana della volpe | 103 | pagina del giocatore riaperta | 800 | `ae5881c1f1494755` |
| 5 | Sprint | 104 | — | 190 | `2713b399e8c562b4` |
| 6 | Classica | 105 | pausa per tutti | 815 | `710e7e38eacf0f39` |
| 7 | Tutti contro la volpe | 106 | — | 1008 | `22a846fdbbb701e4` |
| 8 | L'oca sapiente | 107 | pagina del giocatore riaperta | 843 | `1460ad6bf4981d8a` |
| 9 | La tana della volpe | 108 | — | 692 | `e5aff98258e488cf` |
| 10 | Sprint | 109 | pausa per tutti | 356 | `8b1b537987dcfd92` |
| 11 | Classica | 110 | — | 826 | `2a4ccab8eb089526` |
| 12 | Tutti contro la volpe | 111 | pagina del giocatore riaperta | 1070 | `4ead94b216807727` |
| 13 | L'oca sapiente | 112 | — | 1623 | `4bd3bccf662ed30c` |
| 14 | La tana della volpe | 113 | pausa per tutti | 976 | `cfbcd67cd52b4e37` |
| 15 | Sprint | 114 | — | 415 | `6eab7cd098afc316` |
| 16 | Classica | 115 | pagina del giocatore riaperta | 592 | `b8456fe026a3b572` |
| 17 | Tutti contro la volpe | 116 | — | 1327 | `f385a8271ed28938` |
| 18 | L'oca sapiente | 117 | pausa per tutti | 870 | `a8198a950172b93a` |
| 19 | La tana della volpe | 118 | — | 929 | `7334ddcfc3e1caae` |
| 20 | Sprint | 119 | pagina del giocatore riaperta | 210 | `d3020a99f5f0a91a` |

Il seed non basta a rifare la stessa partita: le scelte dei giocatori dipendono da quanto sono
veloci le pagine, quindi hash ed eventi cambiano a ogni giro. Conta che siano uguali fra le pagine.

## Un difetto della prova, non del gioco

Nel primo giro le cinque partite con la pagina ricaricata si sono fermate: quando un giocatore esce, la
stanza si apre sopra il tavolo di chi ospita (GDD 6 regola 8) e la prova non premeva "Torna alla
partita". Corretta la prova, il giro è stato rifatto tutto.
