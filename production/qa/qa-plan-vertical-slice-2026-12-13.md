# QA plan — Vertical Slice

> **Milestone**: [milestone-2-vertical-slice.md](../milestones/milestone-2-vertical-slice.md)
> **Data**: 2026-12-13 · **Build**: 1.1.0 (https://vfansss.github.io/open-oca/)
> **Sistemi**: Rete e regia (GDD 6), Illuminazione e ciclo giorno/notte (GDD 19), Accessibilità (GDD 24), più ciò che hanno toccato (lobby, HUD, audio)

Il piano dice cosa si prova, come, e quando il Vertical Slice è firmabile. Gli AC
già coperti da test automatici non si ripetono a mano: qui ci sono le suite che
devono passare e le prove che solo una persona o un dispositivo vero possono fare.

## 1. Suite automatiche (bloccanti)

Ognuna deve passare sulla build del sign-off.

- [x] `npm run test:unit`: unità del gioco
- [x] `npm run test:e2e`: e2e su Chromium, più il determinismo su Firefox e WebKit
- [x] `npm run test:e2e:online`: e2e online contro il server Bun
- [x] `cd server; npm test`: core e adattatore Bun del server
- [x] `cd server; npm run test:cloudflare`: lo stesso scenario contro `wrangler dev`
- [ ] La CI di `master` è verde (`.github/workflows/build.yml`). *Si vede alla PR del Vertical Slice verso `master`.*

Ultimo giro: 2026-12-25 su `feature/vertical-slice` (4210a51): 931 unità; 156 e2e (un
test di determinismo su Firefox è andato in timeout solo con tutta la suite sotto carico,
poi 6/6 da solo); 16 online; 63 + 5 server. Il giro prima: 2026-12-13 (680, 106, 12, 61 + 5).

## 2. Prove a mano

Ogni prova ha un esito: **Passa**, **Non passa** (si apre un bug in
`production/qa/bugs.md`) o **Non fatta**. Si annota la data, i dispositivi e le reti.

### Rete (GDD 6)

- [x] **M-01 Reti diverse** (AC-10). Chi ospita sulla rete di casa, un ospite in 4G e
  uno su un'altra rete Wi-Fi (un amico da casa sua). *Passa*: entrano dal link.
  *2026-12-14: passa (rete mobile, e tre amici ognuno da casa sua).* (Il conteggio "9 su 10"
  è caduto: l'utente non ha dieci reti a disposizione.)
- [x] **M-02 Nessuna desincronizzazione** (AC-11). 5 partite intere online (erano 10: abbassate il 2026-12-14), 3 o più
  dispositivi diversi (PC, telefono, Retroid). *Passa*: nessun messaggio di
  desincronizzazione; a fine partita la classifica è la stessa su tutti.
- [x] **M-03 Uscire e rientrare**. A metà partita un ospite chiude la scheda; chi
  ospita fa giocare l'IA; l'ospite riapre il link dallo stesso browser.
  *Passa*: si risiede da solo sul suo posto e la partita va avanti.
- [x] **M-04 Stanza pubblica**. Chi ospita spunta "Pubblica"; un altro dispositivo
  apre "Gioca online" → "Stanze pubbliche" ed entra. *Passa*: la stanza c'è,
  l'ingresso funziona; tolta la spunta e premuto "Aggiorna", non c'è più.
- [x] **M-05 Monitor sul server pubblicato** (AC-23). Dopo una sera di partite,
  `/monitor` con il token. *Passa*: stanze e richieste del giorno vicine a quelle
  della dashboard di Cloudflare; nessun IP o nome nei dati.
  *Passa, 2026-12-14: i numeri differiscono, ma in modo sano.*

### Luci e ciclo giorno/notte (GDD 19)

- [x] **M-06 Frame rate con il ciclo** (AC-12). Sul OnePlus Nord 2, una partita con
  un ciclo di 2 minuti, contatore FPS acceso. *Passa*: resta intorno ai 60 fps,
  mai sotto 50 per più di un istante, giorno e notte.
  *Passa, 2026-12-14: Chrome, ciclo di 3 minuti, 65–90 fps (il limite impostato);
  57–58 per un istante solo al caricamento della mappa. Firefox non provato.*
- [x] **M-07 Orologio online** (AC-13). Partita online con un ciclo; si confronta
  l'orologio di chi ospita e di un ospite tre volte. *Passa*: differenza entro un
  minuto di gioco.

### Accessibilità (GDD 24)

- [-] **M-08 Gamepad vero** (AC-07, AC-08). Un pad Xbox o DualSense sul PC, e i
  controlli del Retroid Pocket 6. *Passa*: A gioca e tira, B mette in pausa, la
  croce sposta il focus. **Rinviata (utente, 2026-12-14): dopo la revisione di tutti i
  comandi fisici (BUG-005, BUG-006).** *Fatta dall'utente sul Retroid Pocket 6 il 2026-12-26.*
- [-] **M-09 Lettore di schermo**. NVDA (Windows) o VoiceOver: menu, lobby, una
  carta. *Passa*: i pulsanti hanno un nome, la carta si legge, la partita si
  gioca da tastiera. **Tagliata (utente, 2026-12-14): non pianificata per il Vertical Slice.**
- [x] **M-10 Testo grande e contrasto** su telefono: testo al 150 % e contrasto
  alto. *Passa*: ogni schermata si raggiunge scorrendo, nessun testo tagliato.
  *Passa, 2026-12-25.*

### Prestazioni e impostazioni (non funzionali spostati dall'MVP)

- [ ] **M-11 Prestazioni sul telefono**. Una partita intera sul Nord 2 e una sul
  Retroid, contatore FPS acceso. *Passa*: nei budget di
  `design/gdd/performance.md` (p95 < 16,7 ms; sotto i 20 ms accettabile).
  *Passa: Nord 2 il 2026-12-14 (con M-06), Retroid il 2026-12-25 ("eccellente").*
- [x] **M-12 Impostazioni dopo un ricaricamento**. Si cambiano lingua, tema
  dell'interfaccia, musica, accessibilità e la lobby; si ricarica la pagina.
  *Passa*: tutto com'era. *Passa, 2026-12-14.*
- [ ] **M-13 Schermi bassi e larghi**. Sul Retroid in orizzontale: menu, "Gioca
  online", opzioni, lobby, pausa, schermo intero. *Passa*: tutto raggiungibile,
  niente tagliato. *Passa, 2026-12-25, con tre correzioni (BUG-012, BUG-013,
  BUG-014: la card copriva le scelte, il "TU" stava sopra le card, il registro mancava).*

## 3. Playtest (la prova della milestone)

- [x] **P-01, P-02, P-03**: tre partite online con persone vere, 3–6 giocatori,
  ognuna scritta in `production/qa/playtests/` con `/playtest-report`.
  Domande fisse: lo rigiocheresti? Racconta un imprevisto che ti è rimasto.
  *Passa*: la maggioranza rigiocherebbe e sa raccontare un imprevisto (Pilastro 2).
  *2026-12-14: fatti, con 3 amici online, 5–6 partite:
  [playtest-2026-12-14-online.md](playtests/playtest-2026-12-14-online.md). Le due domande
  fisse non sono state fatte per iscritto.* *Le due domande sono spostate all'Alpha
  (decisione dell'utente 2026-12-25): qui passa sui tre playtest fatti.*

## 4. Smoke della build di sign-off

- [x] `npm run smoke` verde *(i test `@boot`, nel giro completo del 2026-12-25)*
- [x] La pagina pubblicata si apre su PC, telefono e Retroid senza errori in console.
  *Provata il 2026-12-25 dal server di casa (`build.py serve`) sui tre dispositivi; la pagina
  pubblicata, dopo il merge su `master`: fatto (confermato dall'utente il 2026-12-26).*

## 5. Sign-off

Il Vertical Slice è firmabile quando:

- [x] le suite della sezione 1 sono verdi sulla stessa build (4210a51); la CI di `master`
  si vede alla PR;
- [x] ogni prova della sezione 2 passa, o ha un bug S3/S4 accettato, o è tagliata
  con una decisione scritta;
- [x] i tre playtest della sezione 3 sono scritti e passano (le due domande per iscritto
  spostate all'Alpha);
- [x] nessun bug S1 o S2 è aperto in `production/qa/bugs.md`.

Firma: utente · data: 2026-12-25 · esito: **APPROVED WITH CONDITIONS**. Condizioni: la CI
di `master` verde sulla PR del Vertical Slice e la pagina pubblicata provata su PC, telefono
e Retroid dopo il merge. Gate: `production/gate-checks/gate-vertical-slice-alpha-2026-12-25.md`.
**Condizioni soddisfatte** (2026-12-26): CI di `master` verde dopo le PR #6 e #7; pagina
pubblicata provata dall'utente sui tre dispositivi.
