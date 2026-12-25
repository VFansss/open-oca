# Milestone: 2 — Vertical Slice

> **Stato**: **Chiusa il 2026-12-25** (gate di milestone, CONCERNS accettati: `production/gate-checks/gate-vertical-slice-alpha-2026-12-25.md`). Aperta il 2026-12-12; riscritta come checklist il 2026-12-13. Senza date: si chiude quando ogni casella è spuntata, o tagliata con una decisione scritta, e `/gate-check` passa. Si lavora per caselle (decisione dell'utente 2026-12-13: "da ora in poi ragioniamo in checkbox").

## Obiettivo

Una partita **online tra amici, aperta da un link**, giocata da persone vere: il
playtest che verifica l'ipotesi del concept (gli imprevisti e gli attributi
rendono divertente il gioco dell'oca) e il rischio "il dado resta noioso".

Legenda: `[x]` fatto · `[ ]` da fare · `[-]` tagliato o spostato, con la decisione.
**(tu)** = serve l'utente (persone, dispositivi, decisioni); **(Claude)** = codice o documenti.

## Criteri di chiusura

### Gioco online
- [x] Partita online tra 2–6 persone su dispositivi diversi, dall'invito alla classifica, senza installazioni né account. *Con il server delle stanze (ADR-0013, relay) al posto del P2P puro: decisione 2026-12-13.*
- [x] Il gioco si apre da un link: https://vfansss.github.io/open-oca/ (GitHub Pages da `master`, 2026-12-13); la stanza da un link o da un codice.
- [x] Chi apre la stanza la guida; chi esce e rientra ritrova il suo posto (rientro automatico, l'IA al suo posto, espulsione: GDD 6 regola 8d).
- [x] Stanze pubbliche ("Pubblica", "Stanze pubbliche", stato dei servizi: GDD 6 regola 3c).
- [x] Lo stesso record dà lo stesso log in Chromium, Firefox e WebKit (`determinism.spec.ts` sui tre browser).
- [-] Il pack dal link (pack-loading AC-11, `?pack=…zip`). *Spostato alla Full Vision con i pack della community (decisione dell'utente 2026-12-14).*
- [x] La migrazione di chi ospita (GDD 6 OQ3): non c'è; se chi ospita cade, la partita finisce. *Va bene così (decisione dell'utente 2026-12-14).*

### Sistemi del Vertical Slice
- [x] Rete e regia (GDD 6): progettato, approvato, costruito.
- [x] Illuminazione e ciclo giorno/notte (GDD 19): progettato e costruito.
- [x] Accessibilità (GDD 24): progettato e costruito.
- [x] Rotazione delle mappe: playlist (ADR-0011) su due tabelloni (`classic-63`, `sprint-40`), la partita dopo parte senza ricaricare.
- [x] GDD 19 e 24 approvati dall'utente (2026-12-14).

### Criteri di accettazione dei GDD nuovi
Gli AC automatici sono verdi. Restano le prove a mano del
[QA plan](../qa/qa-plan-vertical-slice-2026-12-13.md):
- [x] Rete AC-10: entrare da reti diverse (M-01, 2026-12-14). *Rete mobile, e tre amici ognuno da casa sua.*
- [x] Rete AC-11: partite online su dispositivi veri senza desincronizzazione (M-02, 2026-12-14). *Ne chiedevamo 5: fatte molte di più, tutto ok.*
- [-] Rete AC-21: il passaggio al collegamento diretto. *Rinviato dopo il Vertical Slice: il diretto è un di più (decisione dell'utente 2026-12-13).*
- [x] Rete AC-22: i limiti del server (test del server, 2026-12-13).
- [x] Rete AC-23: il monitor sul server pubblicato, confrontato con la dashboard di Cloudflare (M-05, 2026-12-14). *I numeri differiscono, ma in modo sano.*
- [x] Luci AC-12: il ciclo giorno/notte sul Nord 2 (M-06, 2026-12-14). *Chrome, ciclo di 3 minuti: 65–90 fps, un calo a 57–58 per un istante solo al caricamento della mappa.*
- [x] Luci AC-13: l'orologio dell'ospite entro un minuto da quello di chi ospita (M-07, 2026-12-14).
- [-] Accessibilità: un gamepad vero e un lettore di schermo (M-08, M-09). *M-08 rinviata a dopo la revisione dei comandi fisici (BUG-005, BUG-006); M-09 non pianificata (utente, 2026-12-14).*
- [x] **(tu)** M-10 testo grande e contrasto sul telefono (2026-12-25).
- [x] **(tu)** M-13 schermi bassi e larghi sul Retroid (2026-12-25). *Ok, con tre correzioni: BUG-012, BUG-013, BUG-014.*

### Playtest
- [x] Tre playtest online con persone vere (P-01…P-03, 2026-12-14): [playtest-2026-12-14-online.md](../qa/playtests/playtest-2026-12-14-online.md).
- [-] **(tu)** Nei playtest la maggioranza rigiocherebbe e sa raccontare un imprevisto (Pilastro 2). *Spostato all'Alpha (decisione dell'utente 2026-12-25): le due domande per iscritto si fanno lì.*

### Dal playtest del 2026-12-14
- [x] **(Claude)** Diario degli eventi a destra, con quattro livelli (spento, forte, leggero, quasi trasparente) e ridimensionabile (2026-12-14). *Tasto `L`; sul telefono restano i messaggi in alto.*
- [x] **(Claude)** "TU" e il gettone "ORA" accanto alle righe dei giocatori; più contrasto sul giocatore di turno col tema chiaro.
- [x] **(Claude)** Online: una carta sparisce da sola dopo 7 secondi, uguale per tutti (2026-12-14). *(tu) da riprovare: se non va, `card_seconds_online` a 0 la toglie.*
- [x] **(Claude)** Conto alla rovescia prima di una partita online, con Modalità e Ruleset spiegati (2026-12-14). *`start_countdown_seconds` a 0 lo toglie.*
- [x] **(Claude)** La "i" spiega Modalità e Ruleset e dice da quanto dura la partita.
- [x] **(Claude)** La lobby di chi ospita su due colonne (Pubblica e Nella stanza; codice, oppure copia link).
- [x] **(Claude)** "Torna al focus" sul desktop in alto a sinistra della timeline; "Turbo ⚡⚡" leggibile; Crediti su due colonne.
- [x] **(Claude)** BUG-008…011: la carta di un altro che risponde in fretta, la lobby di un ospite, i pulsanti della carta sul desktop.
- [x] **(tu)** Riprovare su Edge la musica (BUG-007). *Non riproducibile: chiuso (utente, 2026-12-25).*

### Dal playtest del 2026-12-15
- [x] **(Claude)** Il registro: la riga di ogni carta pescata (bancarotta compresa), "X tira Y" solo a dado fermo, la maniglia per spostarlo in verticale, l'angolo squadrato; il bordo del dado nel colore di chi tira.
- [x] **(Claude)** Il registro della partita nel riepilogo, con Copia: solo in debug, dietro il pulsante "Log eventi" (2026-12-15).
- [x] **(Claude)** Righe corte fatte dal gioco: sempre sul telefono, su desktop con il pulsantino accanto a quello del registro (2026-12-15).
- [x] **(Claude)** "Fai partecipare i tuoi amici con…": Pubblica, codice e link diretto affiancati (tre pill in riga sul telefono), copia a icona e condividi; "Nella stanza" sopra i giocatori.
- [x] **(Claude)** Nella stanza online l'angolo del menu: musica, sole/luna, schermo intero.
- [x] **(tu)** Provare sul telefono vero "Condividi" (il menu di condivisione). *Funziona (2026-12-25).*

### Dal playtest della modalità quiz (2026-12-21/22)
- [x] **(Claude)** L'avatar sopra la card della domanda non è più tagliato (a3732c0).
- [x] **(Claude)** Giusta su una piuma già presa: si ritira, una volta per turno (095b902, GDD 34 regola 17b).
- [x] **(Claude)** Il Regolamento "Piume in bilico": sbagliata su una piuma già presa, la perdi (095b902, GDD 34 regola 15b).
- [x] **(Claude)** Niente domanda quando non c'è niente in gioco (6ee13b2, GDD 34 regola 17d).

### Dal playtest della modalità cooperativa e dei dispositivi (2026-12-25)
- [x] **(Claude)** La volpe trascina indietro, l'acqua rallenta, le caselle a rischio cedono, la sconfitta dice perché (e4695a7).
- [x] **(tu)** Durata di una partita coop tra 3 e 7 minuti (GDD 35 AC-17): 3–4 minuti.
- [x] **(tu)** Taratura coop (GDD 35 AC-12): le vittorie simulate in parte fuori dal 40–70% vanno bene così (decisione dell'utente 2026-12-25: il dramma conta più del bilanciamento).
- [x] **(Claude)** BUG-012: la card copre il "TU", non il contrario.
- [x] **(Claude)** BUG-013: su uno schermo basso e largo (Retroid) la card lascia libere le scelte a destra.
- [x] **(Claude)** BUG-014: su uno schermo basso e largo c'è il registro degli eventi, che si fa da parte quando ci sono due scelte o più.
- [x] **(Claude)** BUG-015: sul telefono "Fatto" nella scelta della pedina resta in vista, con spazio sotto.

### Qualità
- [x] Nessun bug S1 o S2 aperto (`production/qa/bugs.md`, 2026-12-13).
- [-] **(Claude)** BUG-005, il gamepad sul Retroid Pocket 6 (S3, bassa priorità; serve per M-08). *Spostato all'Alpha con M-08 e BUG-006 (decisione dell'utente 2026-12-25).*
- [x] Peso della build ≤ 25 MB gzip (`performance.spec.ts` AC-01). *Alzato da 15 a 25 MB dall'utente il 2026-12-21.*
- [x] **(tu)** Frame rate nei budget sul Nord 2 e sul Retroid, luci comprese (M-11). *Nord 2 con M-06 (2026-12-14); Retroid "eccellente" (utente, 2026-12-25).*

### Non funzionali spostati dall'MVP
- [x] ADR chieste dalla review di architettura: 0005–0009 (2026-12-13), più 0010–0013.
- [x] Budget di prestazione in `project.yaml` (blocco `performance`, 2026-12-13).
- [x] QA plan: [qa-plan-vertical-slice-2026-12-13.md](../qa/qa-plan-vertical-slice-2026-12-13.md) (2026-12-13).
- [x] Le impostazioni restano dopo un ricaricamento (M-12, 2026-12-14). *Le prestazioni sono la casella M-11 sopra.*
- [x] **(tu)** QA sign-off: la sezione 5 del QA plan, dopo le prove a mano e i playtest. *APPROVED WITH CONDITIONS (2026-12-25): la CI di `master` alla PR e la pagina pubblicata dopo il merge.*

### Chiusura
- [x] **(Claude)** `/gate-check` del Vertical Slice, dopo tutte le caselle sopra. *CONCERNS accettati dall'utente (2026-12-25); ADR-0014 scritta, `/architecture-review` e la bozza dell'Alpha sistemati subito dopo.*

## Facoltativi (non bloccano la chiusura)

- [ ] Terza mappa del pack openoca *(la rotazione gira già su due)*
- [-] Asset 3D definitivi (Meshy) con licenza verificata. *Spostati alla Full Vision ("pack base completo, con asset a licenza verificata"): oggi nel gioco non c'è nessun asset Meshy.*
- [-] Chat vocale. *Tagliata il 2026-12-13 (GDD 6 OQ7): Jitsi incorporato non va più sul server pubblico, e JaaS ha 25 utenti al mese.*
- [-] Collegamento diretto tra browser (ADR-0013 passo 6). *Dopo il Vertical Slice.*
- [-] Docker Compose per il server (passo 8). *Dopo il Vertical Slice: serve per chi ospita il server da sé.*

## Già fatto oltre il piano

Spettatori ("Spettatori: N"), ingresso in corsa ("Entrato in corsa"), "Vai avanti
al posto suo", modalità debug con il diario della connessione, schermo intero,
menu sugli schermi bassi e larghi, versione 1.1.0 pubblicata.

Dopo il 2026-12-19, sempre oltre il piano:
- **La modalità quiz "L'oca sapiente"** (GDD 34): tabellone che gira, 6 categorie
  con le piume, 240 domande EN+IT, timer, IA che risponde; i Regolamenti "L'oca
  sapiente" e "Piume in bilico".
- **La modalità cooperativa "Tutti contro la volpe"** (GDD 35): caselle a rischio
  e sparite, la piena con le sue tacche, la volpe al centro del tavolo, aiuti a un
  compagno, risultato di squadra; i Regolamenti "Tutti per oca" e "Oca per tutti".
  Ogni Modalità è marcata PvP o Coop.
- **Gli attori** al posto del blocco `director` (GDD 35 regole 1–9): il regista
  della classica è l'attore "Il regista".
- **Le figure nei pack** (GDD 13 regola 7), con le foto nella scelta della pedina;
  i temi Marina, Downtown e Montagna con le loro musiche.
- **"Come si gioca"** per ogni Modalità (GDD 14 regola 20b), in lobby e nella "i".
- **Il menu principale dice sotto "Opzioni"** ciò che non è come al solito (GDD 22
  regola 5e).
- La versione 1.2.0.

## Quality gate

| Gate | Soglia | Come si misura | Stato |
|---|---|---|---|
| Connessione | entra da reti diverse | M-01 | [x] |
| Desincronizzazione | 0 in 5 partite | M-02, hash finale | [x] |
| Frame rate | p95 < 16,7 ms sul Nord 2, luci comprese | M-06, M-11 | [x] Nord 2 (2026-12-14), Retroid (2026-12-25) |
| Peso della build | ≤ 25 MB gzip | `performance.spec.ts` AC-01 | [x] |
| Bug | 0 S1, 0 S2 | `production/qa/bugs.md` | [x] |

## Rischi

| Rischio | Stato |
|---|---|
| Il dado resta noioso anche con gli imprevisti | aperto: lo dicono i playtest |
| Alcune reti non si connettono | mitigato: il relay non ha bisogno di STUN/TURN; lo conferma M-01 |
| Chi ospita bara | accettato: tra amici va bene, il log ha un hash |
| La riconnessione ricostruisce lo stato | chiuso: il rientro c'è (GDD 6 regola 8d) |
| Il server costa | mitigato: limiti, tetto giornaliero e monitor (ADR-0013) |
| Le luci superano il budget mobile | chiuso: 65–90 fps sul Nord 2 (M-06, 2026-12-14) |
| Licenza degli asset Meshy | spostato alla Full Vision con gli asset |
| Primo gioco, scope ampio | aperto: si taglia con `/cut` |
