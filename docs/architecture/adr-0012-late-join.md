# ADR-0012: Chi entra a partita in corsa è un comando `join` del regista

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (scritto con il codice, su richiesta dell'utente del 2026-12-13)

## Decision Makers
Utente ("chi joina dopo può giocare ma avrà una label late join… non possiamo
penalizzarlo solo perché entrato tardi"; risposte: "pedina nuova dal via", la
label si azzera alla prossima partita), Claude (stesura)

## Summary
Un ospite che a partita in corso si siede su un posto libero entra come un
**giocatore nuovo**: chi ospita registra il comando `join` con il suo
`PlayerSetup`; il regista gli dà una pedina sulla casella 0 con gli attributi
iniziali, ultimo nell'ordine di turno, e lo fa giocare dal round successivo
(i round sono pianificati da `racing()` quando iniziano). Il comando è
un'azione del log come le altre: viaggia agli ospiti nei batch, il record lo
rigioca, l'hash di catena lo sigilla. L'etichetta "Entrato in corsa" è della
pagina (letta dalle voci `joined` del log), non del regista.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — TypeScript 7.0.2 |
| **Domain** | Core (regista) / Network / UI |
| **Layer** | `src/game/director` (comando e voce `joined`), `src/game/net/host.ts` (posto preso a partita in corso), `src/main.ts` (limiti del Ruleset, posti, pedina, etichetta) |
| **Knowledge Risk** | LOW |
| **References Consulted** | `design/gdd/director.md`, `design/gdd/network.md`, ADR-0001, ADR-0009 |
| **Post-Cutoff APIs Used** | Nessuna |
| **Verification Required** | `tests/unit/game/director/late-join.test.ts`, `tests/unit/game/net/session.test.ts`, e2e `tests/integration/online.spec.ts` |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (regista deterministico, record), ADR-0009 (lockstep con autorità di chi ospita) |
| **Enables** | Stanze aperte dove gli amici arrivano quando possono |
| **Blocks** | Nessuno |
| **Ordering Note** | — |

## Context

### Problem Statement
Con la stanza online (GDD 6 regola 4b) chi arriva dopo l'avvio poteva solo
guardare, o riprendere un posto lasciato da un altro. L'utente vuole che possa
giocare, senza penalità, distinguibile in classifica.

## Decision

1. **Un comando, non un nuovo record.** `{ kind: 'join', player }` è un comando
   di chi ospita (come `kick`, `time`): accettato solo a partita avviata e non
   finita, con un id nuovo, valido e diverso da `director`. Il regista emette
   `joined` con id, nome, controller e attributi iniziali.
2. **Pedina nuova dal via.** Casella 0, attributi iniziali, nessun salto né
   trappola; le soglie (GDD 4) sono osservate anche per lui. Ultimo nell'ordine
   dei turni, dal round successivo: il round in corso non cambia.
3. **Il record resta quello dell'avvio.** `config.players` elenca i giocatori
   iniziali; chi è entrato dopo arriva dal comando nel log. Il codice setup
   (GDD 14) resta quello dell'avvio.
4. **Limiti del Ruleset.** È la pagina di chi ospita a decidere se un posto
   libero si può prendere: giocatori in partita sotto il massimo del Ruleset
   (GDD 14 regola 28) e umani sotto il loro massimo. Il regista non conosce i
   posti né i limiti della lobby.
5. **Ordine dei messaggi.** Prima del benvenuto di un nuovo arrivato, chi ospita
   manda agli altri il batch in sospeso (`flush`): nessun batch ripete
   un'azione che il record del nuovo arrivato ha già.
6. **Etichetta fuori dal regista.** "Entrato in corsa" si legge dalle voci
   `joined` della partita in corso: una nuova partita non ne ha, quindi
   l'etichetta sparisce da sola.

## Alternatives Considered
- **Ricominciare la partita con un giocatore in più:** gli altri perdono la
  partita in corso.
- **Il nuovo arrivato prende la posizione media o dell'ultimo:** l'utente ha
  scelto la pedina nuova dal via.
- **Un campo `late` nello stato del regista:** inutile per le regole; la pagina
  lo ricava dal log.

## Consequences

### Positive
- Determinismo intatto: replay e ospiti già collegati arrivano allo stesso hash.
- Nessun formato nuovo di record.

### Negative
- Il nuovo arrivato parte svantaggiato in una gara (accettato: "drama over
  balance"); l'etichetta lo spiega in classifica.

### Risks
- Una regola del pack che conta i giocatori all'avvio (es. eventi `all`) vede
  il nuovo arrivato solo dai loop successivi al suo ingresso.

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| director.md (GDD 1) | Regola 18, AC-34 | Decisioni 1–3 |
| network.md (GDD 6) | Regola 8b, AC-17 | Decisioni 4–5 |
| lobby.md (GDD 31) | Regola 12, AC-26 | Decisione 6 |

## Performance Implications
Nessuna: un comando e una voce di log.

## Migration Plan
Nessuna: i record senza `join` si rigiocano come prima.

## Validation Criteria
I test elencati sopra.

## Related Decisions
ADR-0001, ADR-0009, ADR-0004.
