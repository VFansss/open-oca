# ADR-0015: Ghost challenge — idoneità calcolata dal gioco, sfida in un link, un solo tentativo

## Status
Accepted

## Date
2026-12-26

## Last Verified
2026-12-26: misure su `master` a 0041dfa, pack openoca, Node su PC. Non ancora misurato su un telefono.

## Decision Makers
Utente (2026-12-26: solo in singolo; parametro `ghost_challenge`; il gioco simula e decide se è idoneo; versione del gioco major.minor e versione del pack nel codice; link che può portare anche il pack; un tentativo per giocatore; ADR accettata lo stesso giorno), Claude (misure e stesura)

## Summary
Il sistema 33 diventa una **sfida a distanza in singolo**: stesso seed e stesso
regolamento della partita di un amico, contro il suo ghost. Un regolamento la chiede
con `ghost_challenge: true`, ma è **il gioco a decidere** con partite simulate; la
sfida viaggia intera in un link, senza server, e ogni dispositivo la gioca una volta.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Core |
| **Layer** | Feature (usa ADR-0001 e ADR-0004) |
| **Knowledge Risk** | LOW — TypeScript puro, `URLSearchParams`, `location.hash`, `localStorage` |
| **References Consulted** | `docs/engine-reference/web/VERSION.md` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | Stesso esito di idoneità in Node e nei tre browser; durata della simulazione sul OnePlus Nord 2 |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (seed e replay), ADR-0002 (validatore), ADR-0003 (confine headless), ADR-0004 (regolamenti, codice setup, impronta), ADR-0005 (caricamento dei pack), ADR-0014 (attori) — tutte Accepted |
| **Enables** | GDD 33 e la sua costruzione |
| **Blocks** | GDD 33 |
| **Ordering Note** | Il pack scaricato da un link (GDD 3 regola 11) è della Full Vision: qui si fissa solo il suo posto nell'URL |

## Context

### Problem Statement
Un ghost non reagisce, quindi in multiplayer non ha senso. In singolo ha senso solo se i
due giocatori affrontano la **stessa sorte** e se contano le **scelte**. Il regista ha un
solo generatore: se una scelta cambia quante estrazioni si fanno, da lì in poi cambiano
anche i dadi. Quali regolamenti reggono non si vede leggendo il pack, e chi lo scrive non
deve calcolarlo.

### Misure
200 seed, un giocatore, IA difficile contro IA facile, al massimo 60 tiri. "Stessa sorte":
coppie con dadi, eventi e domande uguali fino alla fine della più corta. "Peso delle
scelte": (vinte dalla difficile − vinte dalla facile) / 200.

| Regolamento | Stessa sorte | Peso delle scelte | Tempo (PC) |
|---|---|---|---|
| `den` | 200 | 0,59 | 0,2 s |
| `den-count` | 200 | 0,60 | 0,2 s |
| `quiz-risk` | 200 | 0,99 | 0,5 s |
| `quiz` | 44 | 0,96 | 0,5 s |
| `coop-all` | 2 | 0,60 | 0,3 s |
| `coop-one` | 6 | 0,33 | 0,2 s |
| `director` | 64 | −0,03 | 0,3 s |
| `original` | 70 | 0,05 | 0,3 s |
| `sprint`, `night-run` | 160 | 0,11 | 0,1 s |

`quiz-risk` non ha `max_rounds`: da soli e senza tetto, 120 partite su 400 non finivano
entro 9000 azioni. Con 60 tiri la finisce l'IA normale 53 volte su 200.

### Constraints
- Nessun server e nessun account: tutto sta nel link e nel dispositivo.
- Il link arriva da fuori: è un dato non fidato, come un pack.
- La composizione dei pack cambierà (subpack): il formato non deve dipenderne.

### Requirements
- Chi scrive un pack scrive una riga e non calcola niente.
- Lo stesso regolamento ha lo stesso esito su ogni dispositivo.
- Chi ha già visto dadi e domande non rigioca la stessa sfida.

## Decision

1. **`ghost_challenge` nel regolamento** (facoltativo, `false` se manca). `true` è una
   richiesta, non un permesso: la sfida c'è solo se il gioco trova idoneo il regolamento.
2. **Il gioco deve calcolare l'idoneità**, sempre, anche per i pack inclusi:
   - **prima di simulare**: il regolamento ha `max_rounds` (altrimenti `no_round_limit`) e
     nessuna regola con `time_of_day` (altrimenti `uses_time_of_day`: l'orologio non è nella sfida);
   - **stessa sorte** in almeno il 95% delle coppie, altrimenti `luck_differs`;
   - **peso delle scelte** almeno 0,30, altrimenti `luck_decides`.

   200 coppie con seed fissi, un giocatore, IA difficile e facile. Coppie, soglie e tetto
   dei tiri stanno in `data/config.json`.
3. **Non idoneo = nessuna sfida**, più l'avviso `ghost_challenge_unsuitable` con motivo e
   numeri. Il resto del pack funziona. `npm run pack` usa la stessa funzione e lo dice
   all'autore prima di pubblicare.
4. **Il codice sfida contiene** versione del formato, versione del gioco `major.minor`,
   codice setup (id e versione del pack, modalità, regolamento, tema, giocatori, impronta),
   seed, nome e aspetto di chi sfida, le sue scelte in ordine e il suo risultato. Tiri e
   conferme non si scrivono: il replay li ricava.
5. **Quando una sfida è valida**: stesso `major.minor` del gioco e stessa **impronta**
   (ADR-0004, F2). L'impronta copre i file che la partita usa, comunque sia composto il
   pack; id e versione servono a dire quale pack manca. Prima di mostrarla il gioco rigioca
   le scelte: se il risultato non è quello scritto, la rifiuta.
6. **Una patch corregge solo bug**; funzioni nuove e cambi di regole alzano il `minor`
   (utente, 2026-12-26). Anche la correzione di un bug alza il `minor` se, a parità di pack,
   seed e azioni, cambia il log di una partita.
7. **L'URL** è `<pagina>?pack=<id o https://…>#ghost=<codice>`:
   - `pack` è il parametro del GDD 3 e si può **ripetere**, dal pack di base in su (posto
     per derivati e subpack). Oggi vale solo l'id di un pack incluso;
   - il codice sta dopo `#`, come `#room=`, e non arriva al server della pagina;
   - un pack caricato da file non ha indirizzo: il link porta la sfida e il gioco dice
     quale pack e quale versione servono.
8. **Un tentativo per dispositivo.** La chiave è versione del gioco, regolamento, tema,
   impronta e **seed**, non chi ha mandato il link:
   - si consuma premendo "Gioca", non alla fine;
   - se la pagina si chiude, il tentativo **riprende** da dov'era e non ricomincia;
   - ogni partita in singolo di un regolamento idoneo consuma la sua chiave, quindi chi
     crea una sfida non può rigiocarla;
   - riaprire una sfida già giocata mostra il confronto.
9. **Una partita con `?seed=`** non diventa una sfida.

### Architecture Diagram
```
regolamento (ghost_challenge) ─► suitability() ─► idoneo ─► "Sfida un amico"
                                 regista + IA                    │
                                                      encodeGhost() ─► ?pack=…#ghost=…
                                                                              │
tavolo ◄─ ghost round per round ◄─ replayGhost() ◄─ decodeGhost() ◄───────────┘
   └─► tentativo (localStorage) ─► confronto dei risultati
```

### Key Interfaces
```ts
// src/game/ghost — puro, senza DOM (ADR-0003)
type Unsuitable = 'no_round_limit' | 'uses_time_of_day' | 'luck_differs' | 'luck_decides';
interface Suitability { ok: boolean; reason?: Unsuitable; sameLuck: number; skill: number }
function suitability(pack: Pack, ruleset: string, tuning: AiTuning, limits: GhostLimits): Suitability;

interface GhostChallenge {
  format: 1; game: string /* "1.3" */; setup: string; seed: number;
  by: { name: string; figure?: string; color?: string };
  moves: string; /* un carattere per scelta, 't' se è scaduto il tempo */
  result: GhostResult;
}
function encodeGhost(c: GhostChallenge): string;        // base64url
function decodeGhost(text: string): GhostChallenge | null;
function replayGhost(pack: Pack, c: GhostChallenge): Director | null; // null: non valida

// src/play/ghost-store.ts — i tentativi, su localStorage
```

### Implementation Guidelines
- La simulazione must usare il regista e l'IA veri, mai una copia delle regole.
- La simulazione must never bloccare la pagina: a fette tra un frame e l'altro, solo per i
  regolamenti con `ghost_challenge: true`, con l'esito in memoria per hash del pack e
  versione del gioco.
- `decodeGhost` must limitare la lunghezza e controllare ogni campo; il nome must passare
  dal tag `html`, come ogni nome.
- Il ghost must never entrare nel regista della partita in corso: è solo presentazione.

## Alternatives Considered

### Alternative 1: Si fida del campo
- **Description**: `ghost_challenge: true` basta; lo strumento avvisa l'autore.
- **Pros**: nessuna simulazione nel gioco.
- **Cons**: un pack può offrire una sfida decisa dal dado.
- **Rejection Reason**: decisione dell'utente, 2026-12-26.

### Alternative 2: Nessun campo, decide solo la simulazione
- **Description**: il gioco prova tutti i regolamenti e offre la sfida dove regge.
- **Pros**: niente da scrivere nel pack.
- **Cons**: simula anche ciò che non serve; l'autore non può dire di no.
- **Rejection Reason**: decisione dell'utente, 2026-12-26 (il parametro c'è).

### Alternative 3: Generatori separati per dadi, eventi e domande
- **Description**: ogni sorte ha la sua sequenza, così le scelte non la spostano.
- **Pros**: anche `quiz` avrebbe la stessa sorte.
- **Cons**: cambia i log di ogni partita e il cuore di ADR-0001.
- **Rejection Reason**: non serve a `den`, `den-count` e `quiz-risk`. Si può riaprire.

### Alternative 4: Il record intero di ADR-0001 nel link
- **Description**: `MatchRecord` compresso.
- **Pros**: `replay()` e `verify()` già pronti.
- **Cons**: 460–484 caratteri nella tana contro 73–77 delle sole scelte (prima della
  codifica, massimi su 50 partite); chiede l'hash dell'intero pack, quindi una musica
  cambiata annulla la sfida.
- **Rejection Reason**: più lungo e più fragile, senza vantaggi per la sfida.

## Consequences

### Positive
- Nessun server, nessun account, nessuna modifica al regista.
- Un pack custom ha la sfida con una riga.
- Il posto del pack nel link c'è già quando arriverà il caricamento da URL.

### Negative
- Una correzione ai testi dei file usati cambia l'impronta e fa scadere le sfide aperte.
- La regola 6 lega il numero di versione al comportamento del motore.
- "Un tentativo" vale per browser: una finestra anonima o un altro dispositivo lo aggirano.
  Senza account non si può impedire: rischio accettato dall'utente (2026-12-26).
- `quiz-risk` così com'è **non è idoneo**: serve un regolamento con un tetto di round.

## Risks
- **Simulazione lenta su un telefono**: non misurata. Mitigazione: a fette, in memoria, e
  meno coppie se serve.
- **L'IA non è una persona**: le soglie dicono se le scelte contano, non se la sfida
  diverte. Mitigazione: playtest nel GDD 33.
- **Link costruito a mano**: le scelte si leggono decodificandolo, risposte del quiz
  comprese. Accettato tra amici, come in ADR-0001.
- **Due motori con esito diverso**: mitigazione, lo stesso test in Node e nei tre browser.

## GDD Requirements Addressed

| GDD System | Requirement | How This ADR Addresses It |
|------------|-------------|--------------------------|
| systems-index.md, 33 | partita registrata, caricata e sfidata offline | link con seed, scelte e risultato (4, 7) |
| modes-rulesets.md, regola 27 | il codice setup dice "stesso gioco" | impronta come condizione di validità (5) |
| pack-loading.md, regole 5 e 11 | pack derivati e pack da URL | `pack` ripetibile nell'URL (7) |
| director.md, regola 17 | stesso pack, seed e azioni, stesso log | base della sfida e regola della patch (5, 6) |
| quiz-mode.md, regola 23 | `max_rounds` limita la durata | condizione di idoneità (2) |

## Performance Implications
- **CPU**: 0,2–0,5 s in tutto per regolamento su PC, a fette; telefono da misurare
- **Memory**: trascurabile; una partita simulata alla volta
- **Load Time**: nessuno; la simulazione parte dopo il caricamento
- **Network**: nessuno

## Migration Plan
Nessun pack cambia: il campo è facoltativo. `den` e `den-count` ricevono
`ghost_challenge: true`. Per il quiz si aggiunge un regolamento che estende `quiz-risk`
con `max_rounds`; numero e punteggio li decide il GDD 33. La lobby accetta un solo
giocatore quando il regolamento è idoneo, non più solo nelle modalità coop.

## Validation Criteria
- Unit: ogni regolamento di openoca dà l'esito della tabella; `quiz-risk` dà `no_round_limit`.
- Unit: codice → sfida → codice identico; codici troncati, alterati o troppo lunghi rifiutati.
- Unit: una partita di prova su un pack fisso con l'hash scritto nel test (regola 6).
- E2E: apro il link, gioco, ricarico a metà e riprendo; riapro e vedo solo il confronto.
- Dispositivo: durata della simulazione sul Nord 2 senza scatti visibili.

## Related
- [ADR-0001](adr-0001-deterministic-director.md): precisa "un record vale solo con la sua `gameVersion`" in `major.minor` per le sfide
- [ADR-0004](adr-0004-pack-library-modes-rulesets.md), [ADR-0005](adr-0005-pack-loading.md), [ADR-0014](adr-0014-actors.md)
- [systems-index.md](../../design/gdd/systems-index.md), sistema 33
