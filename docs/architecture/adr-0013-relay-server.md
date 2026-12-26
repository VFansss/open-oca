# ADR-0013: Il server della stanza — relay WebSocket, poi collegamento diretto, con limiti e monitoraggio

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (adattatore di self-hosting passato da Node a Bun su richiesta dell'utente, 2026-12-13)

## Decision Makers
Utente (2026-12-13: "il p2p è bello, ma se non funziona… considererei di
abbandonarlo"; KISS; non legarsi a Cloudflare: "la storia degli adapter va
benissimo"; "privilegiare connessioni dirette è meglio… comunichiamo che la diretta
sta funzionando"; monitoraggio di 30 giorni, 7 giorni, oggi e live sia su CF sia
su un server nostro; il server in `server/`, il gioco resta dov'è), Claude (stesura)

## Summary
Una stanza online passa da un **server nostro**: chi ospita la crea e riceve un
**codice stanza**; gli ospiti entrano con il codice o con il link, senza codici
da rimandare. Ogni messaggio tra chi ospita e un ospite viaggia **subito sul
relay** (WebSocket su HTTPS 443, che passa da ogni NAT, VPN e 4G); in background
i due provano un **collegamento diretto** WebRTC, segnalato attraverso il relay,
e se si apre ci si spostano e lo dicono al server. Il server applica **limiti**
per IP, per connessione e per giorno, e tiene un **monitoraggio** (live, oggi, 7
e 30 giorni, ultimi eventi) servito da lui stesso. La logica (stanza, limiti,
monitor) è TypeScript puro; **due adattatori** la portano su Cloudflare
(Worker + Durable Objects, la produzione) e su Bun (sviluppo, e2e,
self-hosting). Lockstep, autorità di chi ospita e protocollo di gioco (ADR-0009,
protocollo 2) non cambiano: il relay trasporta i loro messaggi senza leggerli.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 (gioco); server: TypeScript su Cloudflare Workers e su Bun ≥ 1.4.5 (gli strumenti — Vitest, tsc, wrangler — su Node) |
| **Domain** | Networking / Infrastruttura |
| **Layer** | Gioco: `src/play/relay.ts` (client), `src/online.ts`, schermate. Server: `server/` (pacchetto a sé) |
| **Knowledge Risk** | MEDIUM — Durable Objects con SQLite e WebSocket Hibernation, binding `ratelimits`, `Bun.serve` e `bun:sqlite` sono recenti o post-cutoff: le firme si verificano sulla documentazione al momento di scrivere ciascun adattatore |
| **References Consulted** | ADR-0009, ADR-0012; docs Cloudflare: prezzi e limiti Durable Objects (Free: 100.000 richieste/giorno, messaggi WebSocket compresi, oltre il limite errore e nessun addebito), limiti Workers, binding rate limit; misura del protocollo 2 sul 2026-12-13 (130–240 messaggi e 11–21 kB per partita a 4 con 2 ospiti) |
| **Post-Cutoff APIs Used** | Durable Objects SQLite (`ctx.storage.sql`), WebSocket Hibernation (`ctx.acceptWebSocket`, `webSocketMessage`, attachment), RPC tra Worker e Durable Object, `Bun.serve` (WebSocket) e `bun:sqlite` — verificati con `wrangler dev` 4.169.0 (workerd 1.20261127) e Bun 1.4.5 il 2026-12-13 |
| **Verification Required** | Il gioco collegato al server da reti diverse (casa, 4G, VPN) su dispositivi veri; il conteggio di richieste del monitor confrontato con la dashboard di Cloudflare |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0009 (lockstep, autorità, protocollo di gioco 2: restano); ADR-0012 (ingresso in corsa: resta) |
| **Supersedes** | ADR-0009 decisione 4 (segnalazione a mano, WebRTC come unico trasporto) |
| **Enables** | Online da qualsiasi rete; un solo link per tutti (GDD 6 OQ4); in seguito stanze pubbliche |
| **Blocks** | Nessuno |
| **Ordering Note** | — |

## Context

### Problem Statement
Il P2P di ADR-0009 non si è collegato tra un portatile e un telefono, entrambi su
Tailscale (2026-12-13): i browser nascondono gli indirizzi locali (`.local`) e lo
STUN non ha risposto a nessuno dei due. Tra reti diverse servirebbe un TURN, che
inoltra traffico che non vediamo e che non si può limitare per volume. In più
ogni ospite deve rimandare a mano un codice di ~700 caratteri.

### Constraints
- **KISS**, e nessun legame con un fornitore: Cloudflare solo dietro un
  adattatore; domani un server dell'utente o una VPS.
- **Mai un conto a sorpresa:** sul piano Free di Cloudflare oltre i limiti le
  richieste falliscono, non si paga; il server si ferma da sé prima.
- Il regista resta puro (ADR-0001, ADR-0003); `src/game` non conosce la rete.
- La build del gioco resta un file HTML che si apre anche da `file://`.
- Nessun dato personale salvato: niente IP, nomi o contenuti nei log. *Eccezione dal 2026-12-26:
  le sfide di [ADR-0015](adr-0015-ghost-challenge.md) salvano nome, risposte e tempi, e del GUID solo l'impronta, per
  21 giorni; il monitor le mostra, con le stanze una per riga (ADR-0015, decisione 16).*

### Requirements
- Funziona su ogni rete che apre una pagina HTTPS.
- Un link (o un codice corto) per tutti gli ospiti di una stanza.
- Diretto quando si può, e il server sa quanti collegamenti sono diretti.
- Limiti che nessun IP possa aggirare per consumare la quota.
- Monitoraggio live, oggi, 7 e 30 giorni, uguale su Cloudflare e su Bun.

## Decision

1. **Stanza sul server, codice corto.** `POST /rooms` crea una stanza e
   risponde `{ code, hostKey }`. Il codice è di 6 caratteri da un alfabeto senza
   simboli ambigui (niente 0/O, 1/I/L), mostrato come `K7Q-2MF`; il link è
   `<pagina>#room=K7Q2MF`. `hostKey` è un segreto casuale: solo chi lo ha entra
   come chi ospita. La stanza vive finché chi ospita è collegato (il regista è
   nella sua pagina: se la chiude la partita è finita), al massimo `room_max_hours`.
2. **Relay prima di tutto.** Chi ospita e gli ospiti aprono un WebSocket a
   `/rooms/<code>` (chi ospita con `?key=`). Il server dà a ogni ospite un id di
   collegamento (`g1`, `g2`, …: sono gli id ospite di `HostSession`) e inoltra:
   ospite → chi ospita e chi ospita → un ospite. Gli ospiti non si vedono tra
   loro (stella, GDD 6 regola 1). I messaggi del gioco viaggiano dentro una
   busta e il server non li legge.
3. **Poi il diretto: rimandato, "nice to have"** *(decisione dell'utente del
   2026-12-13: serve solo se il traffico sul relay pesa sulla quota, e il monitor
   lo direbbe; per un gioco a turni il relay basta)*. Quando si farà: aperto il relay, chi
   ospita e l'ospite provano WebRTC con trickle ICE, scambiandosi offerta,
   risposta e candidati come buste `sig` sul relay; STUN da `config.json`,
   nessun TURN. Se il canale dati si apre entro `direct_seconds`, ciascun lato
   manda sul relay il segnale **"da qui in diretto"** e da lì scrive sul canale
   diretto; chi riceve consegna i messaggi del relay fino al segnale, tenendo in
   coda quelli diretti arrivati prima, e poi passa al diretto. Nessun messaggio
   perso o doppio, ordine rispettato. Chi ospita dice al server il percorso
   (`path: direct | relay`). Se il diretto cade, l'ospite rientra dal relay
   come un ospite caduto (GDD 6 regola 8: benvenuto con il record).
4. **Limiti** (in `server/config.json`, tutti dati):
   - stanze create per IP all'ora, stanze aperte per IP, collegamenti per IP;
   - ospiti per stanza; messaggi al secondo per collegamento (con un margine per
     i picchi); dimensione massima di un messaggio (il benvenuto porta il record);
   - stanza inattiva chiusa dopo `room_idle_minutes`, comunque dopo `room_max_hours`;
   - **tetto giornaliero:** quando le richieste stimate del giorno superano
     `daily_soft_limit` (una frazione del limite del fornitore), il server non
     crea più stanze ("server pieno, riprova domani"); le partite in corso
     continuano. Così il limite del fornitore non si tocca.
   Chi supera un limite riceve un motivo e, se insiste, viene chiuso. L'IP serve
   solo ai contatori, in memoria e per la loro finestra; non è mai salvato.
5. **Monitoraggio dentro il server.** Ogni parte emette eventi (stanza aperta e
   chiusa, ospite entrato e uscito, collegamento diretto, relay o tornato al
   relay, partita iniziata e finita come la segnala chi ospita, ingresso in
   corsa, limite scattato e quale, errore) e conta messaggi e byte inoltrati.
   Il monitor tiene:
   - **contatori per ora per 30 giorni** (da cui oggi, 7 e 30 giorni), nel suo
     SQLite;
   - **gli ultimi eventi** (`monitor.recent_events`), per l'auditing;
   - **il live:** stanze aperte, collegati, diretti e relay ora, messaggi
     nell'ultimo minuto, richieste stimate del giorno e la loro percentuale sul
     limite.
   `GET /monitor` serve una pagina con quattro schede (Live, Oggi, 7 giorni, 30
   giorni) e gli ultimi eventi; i dati sono su `/monitor/api/*` con un token
   (`MONITOR_TOKEN`, segreto del server). Su Cloudflare si può aggiungere
   Access solo su `/monitor`. Le stanze mandano i conteggi al monitor a
   pacchetti (ogni `report_seconds` e alla chiusura), non un messaggio per evento.
6. **Adattatori.** `server/src/core/` è puro (stanza, limiti, monitor, protocollo
   del relay) e riceve dall'esterno l'orologio, il caso, i socket e una porta SQL
   (`exec(sql, ...params) → rows`). Due adattatori:
   - **Cloudflare** (`server/src/cloudflare/`): un Worker per le rotte, un
     Durable Object per stanza (WebSocket Hibernation: una stanza ferma non
     consuma durata), un Durable Object "hub" con i limiti per IP e il monitor
     (SQLite). I limiti sono il nostro `Gate`, lo stesso di Bun: il binding
     `ratelimits` di Cloudflare ha finestre di 10 o 60 secondi, non di un'ora.
     *(2026-12-13)* Quel binding fa però da **primo filtro** nel Worker: oltre 60
     chiamate al minuto da una rete (approssimate, per località) si risponde 429
     prima di svegliare l'hub o una stanza; e il Worker risponde da solo alla
     pagina del monitor e ai 401. Un bot costa così una richiesta del Worker per
     chiamata, niente richieste ai Durable Objects né scritture. La quota del
     Worker resta esposta: la blocca solo una regola WAF su un dominio proprio.
   - **Bun** (`server/src/bun/`): un processo con `Bun.serve` (WebSocket nativi)
     e `bun:sqlite`, senza dipendenze né build (Bun esegue il TypeScript); è il
     server di sviluppo e delle e2e del gioco, e il self-hosting (oggi `bun
     src/bun/main.ts` su una macchina nostra; un Docker Compose è l'ultima tappa
     del lavoro, dopo il deploy su Cloudflare). I controlli, che girano su Node, lo avviano come processo figlio.
     Era Node (`ws`, `node:sqlite`, un bundle esbuild) fino al 2026-12-13:
     l'utente preferisce Bun, e toglie una dipendenza e il passo di build.
7. **Il gioco.** `data/config.json` `network.relay_url` (`https://…`, l'indirizzo del Worker); `?relay=`
   lo cambia per le prove. `src/play/relay.ts` dà a `OnlineHost` e
   `OnlineGuest` un `PeerLink` per ospite come oggi. WebRTC torna (in un
   `src/play/peer.ts` riscritto) solo per il passaggio al diretto. La segnalazione a mano
   (`#join=`, codice di risposta) è tolta.

8. **Stanze pubbliche** *(aggiunta del 2026-12-13, GDD 6 regola 3c)*. Chi ospita
   rende pubblica la stanza con la busta `list`; la stanza passa il riepilogo
   all'hub al più ogni `lobby.list_min_seconds`, l'hub lo tiene in una tabella
   SQLite (`lobby`, accanto al monitor) e lo toglie quando la stanza si chiude o
   torna privata. `GET /lobbies` dà le stanze pubbliche con un posto da prendere
   (al più `lobby.max_rooms`) e i totali di chi gioca adesso (`playing`: stanze e
   giocatori, dalla vista live del monitor; solo numeri). Ogni lettura conta una
   richiesta all'hub (più quella al Worker); il gioco legge una volta all'apertura
   di "Gioca online" e poi solo su richiesta. La versione del relay resta 1: la
   busta è nuova, un server vecchio la rifiuta chiudendo chi ospita, quindi il
   server va pubblicato prima del gioco. Una stanza manda anche il suo primo
   rapporto appena chi ospita entra, così i totali la contano subito.

### Protocollo del relay (versione 1)

Ogni frame è un oggetto JSON con il campo `r`. `m` è un messaggio del gioco
(protocollo 2, ADR-0009), opaco per il server.

| Da → a | Busta | Significato |
|---|---|---|
| server → tutti | `{r:'hello', v, role, link?}` | collegato; `link` per un ospite |
| server → tutti | `{r:'closed', reason}` | la stanza si chiude o il collegamento è rifiutato (`host_left`, `expired`, `idle`, `full`, `not_found`, `limit`, `busy`, `version`) |
| ospite → server | `{r:'m', m}` | per chi ospita |
| server → chi ospita | `{r:'join', link}` · `{r:'m', link, m}` · `{r:'gone', link}` | un ospite arriva, scrive, se ne va |
| chi ospita → server | `{r:'m', link, m}` · `{r:'drop', link}` | a un ospite; chiude il suo collegamento |
| server → ospite | `{r:'m', m}` | da chi ospita |
| entrambi | `{r:'sig', link?, s}` | segnalazione WebRTC verso l'altro lato |
| entrambi | `{r:'direct', link?}` | "da qui in diretto": l'ultimo messaggio del relay in quel verso |
| chi ospita → server | `{r:'path', link, path}` | il collegamento è `direct` o `relay` (per il monitor) |
| chi ospita → server | `{r:'note', kind, players?}` | `match_start`, `match_end`, `late_join` (per il monitor) |
| chi ospita → server | `{r:'list', listing}` | la stanza pubblica con il suo riepilogo (`host`, `ruleset`, `title`, `free`, `players`, `inMatch`), o privata (`null`) |

### Architecture Diagram

```
 chi ospita (browser)                server (Cloudflare o Bun)                ospite (browser)
 HostSession ─ PeerLink(g1) ─┐   ┌───────────────────────────────┐    ┌─ PeerLink ─ GuestSession
                             ├──▶│ Room  (core, puro)            │◀───┤
         relay WebSocket ────┘   │  limiti · inoltro · conteggi  │    └──── relay WebSocket
                                 │        │ a pacchetti          │
                                 │ Monitor (core, SQL)           │◀── GET /monitor (token)
                                 └───────────────────────────────┘
      ◀════════════ canale diretto WebRTC (se si apre; segnalato con `sig` sul relay) ════════════▶
```

### Key Interfaces

```ts
// server/src/core (puro)
interface Clock { now(): number }
interface Sql { exec(sql: string, ...params: unknown[]): Record<string, unknown>[] }
interface Socket { send(text: string): void; close(code: number, reason: string): void }
class Room { constructor(code, hostKey, limits, clock, report: (r: RoomReport) => void);
  connect(socket, key: string | null, ip: string): void; message(socket, text: string): void;
  disconnect(socket): void; tick(): void }
class Monitor { constructor(sql: Sql, clock, cfg); record(events: MonitorEvent[]); add(counts: Counts);
  live(): Live; summary(range: 'day' | '7d' | '30d'): Summary; recent(n): MonitorEvent[]; prune() }
class Gate { constructor(limits, clock); allow(ip: string, what: 'room' | 'connect'): LimitReason | null }
// src/play/relay.ts (gioco)
createRoom(url): Promise<{ code; hostKey } | RelayError>
class RelayHost { constructor(url, code, hostKey); onGuest(link: string, peer: PeerLink); note(kind, players?) }
class RelayGuest { constructor(url, code); readonly link: PeerLink }
```

### Implementation Guidelines
- Ogni frame in arrivo passa da un parser scritto a mano (nessuna dipendenza
  condivisa tra gioco e server): forma sbagliata = errore contato e collegamento chiuso.
- Il server non interpreta mai `m`.
- Il core non importa nulla di Cloudflare né di Bun; gli adattatori sono
  sottili e non decidono nulla.
- Niente IP, nomi o contenuti dei messaggi negli eventi o nei log.
- Le stringhe delle schermate in `ui_strings_en.json`, poi `_it`.

## Alternatives Considered

### Alternative 1: restare P2P e aggiungere un TURN (Cloudflare Realtime TURN)
1.000 GB al mese gratuiti, ma le credenziali vanno create da un servizio nostro,
il traffico che passa dal TURN non si vede né si limita per volume, e il codice
di risposta da incollare resta. Scartata.

### Alternative 2: solo relay, niente diretto
Più semplice. È quello che c'è oggi: il diretto, quando riesce, non consuma la
quota del server, ma serve solo con molto traffico. Il 2026-12-13 l'utente lo ha
messo tra i "nice to have" (decisione 3): il passaggio resta un'aggiunta sopra il
relay, da fare se il monitor mostra che la quota pesa.

### Alternative 3: prima il diretto, poi il relay se fallisce
Chi è su una rete difficile aspetterebbe il timeout a ogni ingresso. Scartata:
il relay subito e il diretto in background non fanno aspettare nessuno.

### Alternative 4: strumenti del fornitore (Analytics Engine, log di Cloudflare)
Comodi su Cloudflare, assenti su Bun. Scartata: il monitor è nostro e uguale ovunque.

### Alternative 5: monorepo `apps/` e `packages/` subito
Scartata per ora (decisione dell'utente): il server sta in `server/`; si
riorganizza quando arriva un terzo pezzo.

## Consequences

### Positive
- Si collega ovunque si apre una pagina web; un link per tutti; niente codici da rimandare.
- Il traffico che costa passa da noi: si limita e si misura.
- Cambiare fornitore è scrivere un adattatore; quello Bun c'è già.

### Negative
- L'online dipende dal server: senza internet o con il server giù non si gioca in rete.
- Se arriva il diretto: due trasporti (relay e diretto) da mantenere e provare.
- Il monitor stima le richieste: il conto ufficiale resta quello del fornitore.

### Risks
- **Firme recenti dei Durable Objects:** mitigazione, verifica sulla documentazione e test con `wrangler dev`.
- **Quota giornaliera:** mitigazione, `daily_soft_limit` e il passaggio al diretto.
- **Abuso del relay come canale generico:** mitigazione, limiti di frequenza e dimensione, stanze a vita breve.

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| network.md (GDD 6) | Regole 1, 3, 3b, 4, 12, 13; OQ1 (TURN) e OQ4 (un link per amico) chiuse | Decisioni 1–7 |
| milestone-2 | Online tra dispositivi su reti diverse (AC-10) | relay su HTTPS 443 |

## Performance Implications
- Rete: le misure del protocollo 2 (circa 200 messaggi e 15 kB per partita a
  4) restano; le buste aggiungono pochi byte. Sul piano Free di Cloudflare
  (100.000 richieste al giorno) sono qualche centinaio di partite al giorno
  tutte sul relay, di più con il diretto.
- Latenza: un passaggio in più sul relay, irrilevante per un gioco a turni.

## Migration Plan
Il protocollo di gioco 2 non cambia. Gli inviti `#join=` smettono di esistere:
un link vecchio dice che non è più valido.

## Validation Criteria
- `server/tests/` (Vitest): stanza, limiti, monitor, protocollo del relay; adattatore Bun avviato davvero, come processo.
- e2e del gioco contro l'adattatore Bun: stanza, codice, link, partita intera, ingresso in corsa, errori. Girano a parte (`npm run test:e2e:online`), solo quando cambia il codice online: durano minuti.
- Prove manuali tra reti diverse; il monitor confrontato con la dashboard di Cloudflare.

## Related Decisions
ADR-0009 (lockstep, decisione 4 sostituita), ADR-0012 (ingresso in corsa), ADR-0001, ADR-0003.
