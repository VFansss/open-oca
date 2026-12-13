# ADR-0009: Rete P2P — lockstep con chi ospita come autorità, segnalazione a mano

## Status
Accepted — decisione 4 (segnalazione a mano, solo WebRTC) sostituita da [ADR-0013](adr-0013-relay-server.md) il 2026-12-13; lockstep, autorità e protocollo di gioco restano

## Date
2026-12-13

## Last Verified
2026-12-13 (POC costruita e verificata: commit bd30973, c16640c, 225a8e3 su `feature/vertical-slice`, dove l'ADR si chiamava ancora ADR-0005; accettato dall'utente il 2026-12-13)

## Decision Makers
Utente (P2P da link, 2026-12-12; segnalazione senza server e "Decidi tu, rivedo io", 2026-12-13), Claude (stesura e POC)

## Summary
Una partita online è una stella WebRTC: chi ospita esegue l'unico regista che
decide e le IA; ogni ospite ne tiene una replica costruita con `replay` dal
record (ADR-0001) e applica, a lotti, le azioni che chi ospita ha accettato,
controllando seq e hash di catena. Si scambiano azioni, mai stato. La
segnalazione non ha server: l'offerta SDP sta nel link d'invito, la risposta
torna come codice copiato a mano; ICE senza trickle. Le sessioni sono pure e
sincrone in `src/game/net/`; il trasporto WebRTC è in `src/play/`.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Networking |
| **Layer** | Core (`src/game/net`, headless) + Feature (`src/play/peer.ts`, `src/online.ts`, schermate) |
| **Knowledge Risk** | LOW — `RTCPeerConnection` e `RTCDataChannel` sono stabili da anni in Chromium, Firefox e WebKit; `zod/mini` 4.6.7 e `fflate` 0.8.2 già nel progetto |
| **References Consulted** | ADR-0001, ADR-0003, ADR-0004; spike WebRTC del 2026-12-13 (due pagine Chromium, offerta e risposta a mano, solo candidati host mDNS: collegate, SDP ~590 byte) |
| **Post-Cutoff APIs Used** | Nessuna |
| **Verification Required** | Collegamento tra reti diverse (casa ↔ 4G, NAT reali) su dispositivi veri; Safari/WebKit come ospite; ≥ 9/10 connessioni (quality gate della milestone) |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (log numerato, record, `replay`, hash di catena: sono il protocollo); ADR-0003 (confine headless di `src/game`, regole di import); ADR-0004 (codice setup nel record) |
| **Enables** | GDD 6 Rete e regia; playtest in multiplayer della Vertical Slice; in seguito spettatori (GDD 16) e ruoli della stanza (GDD 28) |
| **Blocks** | Le storie del GDD 6 oltre la POC |
| **Ordering Note** | Numero 0009: 0005–0008 erano prenotati in `architecture.md` (caricamento dei pack, rendering mobile, localizzazione, log bus). Nei commit della POC questo ADR compare come "ADR-0005" |

## Context

### Problem Statement
Il Vertical Slice chiede una partita online P2P aperta da un link, tra amici,
senza installazioni né account (Pilastro 1), con lo stesso log su ogni peer.

### Constraints
- Nessun server da pagare o mantenere per la POC (decisione dell'utente).
- Il regista è puro e deterministico (ADR-0001): niente rete, tempo o caso dentro.
- `src/game` non usa Promise, async, DOM (ADR-0003).
- La build è un solo file HTML aperto anche da `file://`.

### Requirements
- Stesso hash di catena su ogni peer a fine partita.
- Un ospite non può agire per un altro posto né mandare comandi.
- Chi esce e rientra ritrova la partita.
- Si accorge di una desincronizzazione appena accade.

## Decision

1. **Autorità a chi ospita, lockstep di azioni.** Solo chi ospita chiama
   `Director.act` con effetto deciso; le IA girano solo lì. Dopo ogni passo
   `HostSession.flush()` manda le voci `action` nuove come `{atSeq, action}` e
   l'hash dopo di esse. `GuestSession` applica ogni azione solo se
   `log.length === atSeq` e il regista la accetta, poi confronta l'hash.
2. **Benvenuto = record.** Chi entra (o rientra) riceve `director.record()`: la
   replica nasce da `replay(pack, record)`, che controlla pack, hash del pack e
   impronta del Setup. Riconnessione e primo ingresso sono lo stesso percorso.
3. **Input dell'ospite inoltrato.** Il `MatchController` prende dei `NetHooks`
   opzionali: `localSeats` (solo quei posti sono `humanTurn`), `ai: false` sugli
   ospiti, `act` che manda l'azione a chi ospita. Senza hook il gioco locale è
   identico a prima.
4. **Segnalazione a mano, senza trickle.** Una `RTCPeerConnection` per posto
   online. Ogni lato aspetta la fine della raccolta ICE (al massimo
   `gather_seconds`) e scrive un codice: SDP con prefisso di tipo, deflate
   (`fflate`), base64url. L'offerta va nel link `#join=`, la risposta torna a
   mano. Server ICE in `data/config.json` (STUN pubblico di Google), nessun TURN.
5. **Messaggi controllati.** Protocollo versionato (`PROTOCOL_VERSION = 1`),
   schemi `zod/mini`: quelli dell'ospite sono stretti (solo `roll`, `choose`,
   `ack`), quelli di chi ospita sono controllati nella forma e nel contenuto da
   `replay` e dall'hash.

### Architecture Diagram

```
 chi ospita                                       ospite
 ┌───────────────────────────┐                    ┌───────────────────────────┐
 │ Director (decide) + IA    │                    │ Director (replica)        │
 │ MatchController(localSeats)│                   │ MatchController(ai:false, │
 │ HostSession ── flush() ───┼── actions+hash ──▶ │   act → GuestSession)     │
 │      ▲                    │                    │ GuestSession (seq, hash)  │
 │      └── receive(seat) ◀──┼──── act/hello ─────┼──                         │
 │ OnlineHost: PeerLink/posto│   RTCDataChannel   │ OnlineGuest: PeerLink     │
 └───────────────────────────┘                    └───────────────────────────┘
      offerta ──(link #join=)──▶        ◀──(codice di risposta, a mano)── risposta
```

### Key Interfaces

```ts
// src/game/net (puro, sincrono)
class HostSession { constructor(gameVersion, seats, out: HostOutbox); receive(seat, data: unknown); left(seat);
  start(d: Director); flush(); close(); readonly ready: boolean; room(): RoomSeat[] }
class GuestSession { constructor(gameVersion, replay: (r: MatchRecord) => Director, out: GuestOutbox, onMatch);
  hello(name); act(a: Action): boolean; receive(data: unknown); state: GuestState }
// src/play
hostOffer(ice): Promise<{ code; link: PeerLink; accept(reply): Promise<boolean> }>
guestAnswer(invite, ice): Promise<{ code; link: PeerLink } | null>
encodeSignal / decodeSignal / inviteLink / joinCode
// src/play/match-controller.ts
interface NetHooks { localSeats?; ai?: boolean; act?: (a: Action) => boolean }
```

### Implementation Guidelines
- Nessun codice di rete in `src/game/director`: il regista non sa di essere online.
- Ogni messaggio in arrivo passa dal parser prima di toccare qualcosa.
- Chi ospita inoltra subito dopo ogni messaggio di un ospite (la sua scheda può
  essere in background e non fare frame).
- Le stringhe delle schermate sono in `ui_strings_en.json` e tradotte in `_it`.

## Alternatives Considered

### Alternative 1: server di segnalazione (WebSocket) con codice stanza corto
Un link solo per tutti, nessun copia-incolla della risposta. Scartata per la POC:
serve un server sempre acceso (costo, manutenzione) e l'utente ha scelto
"senza server". Resta l'evoluzione naturale (Open Question 4 del GDD 6).

### Alternative 2: sincronizzare lo stato invece delle azioni
Mandare lo snapshot dopo ogni passo. Scartata: più banda, e perde il controllo
gratuito dell'hash di catena; il determinismo di ADR-0001 rende le azioni sufficienti.

### Alternative 3: lockstep simmetrico (ogni peer esegue e conferma)
Senza autorità chi decide l'ordine delle azioni e dei timeout servirebbe un
consenso. Scartata: tra amici l'host fidato è accettato (systems-index) ed è molto
più semplice.

### Alternative 4: trickle ICE
Collegamento più rapido, ma richiede più scambi di candidati: impossibile senza
server. Scartata.

## Consequences

### Positive
- Il regista e il gioco locale non cambiano; la rete è ~600 righe isolate.
- Desincronizzazioni rilevate all'azione esatta in cui accadono.
- La riconnessione è gratis: è un benvenuto.
- Verificato Chromium↔Firefox su connessione reale (e2e).

### Negative
- Un copia-incolla di andata e uno di ritorno per ogni ospite.
- Se chi ospita cade la partita finisce; chi ospita può barare (accettato).
- Con solo STUN alcune reti non si collegano.
- La scheda di chi ospita in background ferma IA e ritmo.

### Risks
- **NAT simmetrici / 4G:** senza TURN la connessione fallisce. Mitigazione: prove
  manuali AC-10; se < 9/10, ADR successivo sul TURN.
- **Codice troppo lungo per alcune app di chat:** ~600–900 caratteri. Mitigazione:
  QR code o server di segnalazione.

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| network.md (GDD 6) | Regole 1–11 | Decisioni 1–5 |
| milestone-2 | Stesso log su ogni peer | lockstep con hash di catena |
| milestone-2 | Chi esce e rientra ritrova la partita | benvenuto con record |

## Performance Implications
- Rete: un messaggio di poche centinaia di byte per passo con azioni nuove.
- CPU: il `replay` del benvenuto è nel budget di ADR-0001 (replay della partita più lunga dei semi 1–100 sotto i 100 ms con CPU rallentata 4×, `performance.spec.ts`).

## Migration Plan
Nessuna: funzione nuova. Il ciclo dei posti della lobby ha un passo in più (Online).

## Validation Criteria
- `tests/unit/game/net/session.test.ts`, `tests/unit/play/signal-code.test.ts`,
  `tests/unit/play/match-controller.test.ts` (NetHooks), `tests/integration/online.spec.ts`.
- Prove manuali su dispositivi e reti diverse (GDD 6, AC-10 e AC-11).

## Related Decisions
ADR-0001 (determinismo e record), ADR-0003 (confine headless), ADR-0004 (codice setup).
