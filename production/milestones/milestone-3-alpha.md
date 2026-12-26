# Milestone: 3 — Alpha

> **Stato**: **CHIUSA il 2026-12-26** — ogni casella è spuntata o tagliata con una decisione scritta, e il gate è passato con CONCERNS accettati dall'utente ([rapporto](../gate-checks/gate-alpha-full-vision-2026-12-26.md)). Prossima: [Full Vision](milestone-4-full-vision.md). Era attiva (aperta il 2026-12-25, alla chiusura del Vertical Slice; bozza del 2026-12-06, criteri come checklist dal 2026-12-13, confermata dall'utente il 2026-12-25). Senza date: si chiude quando ogni casella è spuntata, o tagliata con una decisione scritta, e `/gate-check` passa. Lo stage del progetto resta Polish (gate di milestone, decisione dell'utente 2026-12-25).

## Overview

- **Target Date**: nessuna — il traguardo si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa (decisione dell'utente 2026-12-06: con l'AI il codice non è il collo di bottiglia; lo sono decisioni, playtest, misure sul dispositivo, servizi esterni e arte)
- **Type**: Alpha
- **Lavoro**: per caselle, senza sprint né storie ("build over ceremony", decisione dell'utente 2026-12-07)

## Milestone Goal

Tutte le funzioni della v1 presenti, anche in forma grezza: l'amministrazione della stanza e le partite registrate da sfidare offline
(ghost). Lo spettatore c'è già dal Vertical Slice, e **le modalità ci sono tutte**:
Classica, La tana della volpe, L'oca sapiente, Tutti contro la volpe, Sprint
(decisione dell'utente 2026-12-25). Alla fine non manca nessuna funzione: resta da lucidare. *La domanda del concept, **il gioco
diverte?** (Pilastro 2), non è più un criterio: la serata con gli amici l'utente la fa quando può
(decisione del 2026-12-26). L'oca master
che lancia eventi in diretta (29) e passa il ruolo è annullata (decisione dell'utente
2026-12-26; dal 2026-12-14 era nella Full Vision).*

## Success Criteria

Checklist (decisione dell'utente 2026-12-13). `[x]` fatto · `[~]` in parte · `[ ]` da fare · `[-]` tagliato o spostato.
**(tu)** = serve l'utente; **(Claude)** = codice o documenti.

- [-] **(tu)** Nei playtest la maggioranza rigiocherebbe e sa raccontare un imprevisto (Pilastro 2): le due domande per iscritto ("lo rigiocheresti?", "racconta un imprevisto che ti è rimasto"). *Tolta dalla milestone (decisione dell'utente 2026-12-26): "la farò quando potrò". Le due domande valgono ancora quando la serata ci sarà.*
- [x] **(Claude)** `/architecture-review` dopo quiz, coop, attori e figure (gate del Vertical Slice, 2026-12-25): `architecture.md` e la tracciabilità aggiornate. Fatto il 2026-12-25: CONCERNS senza bloccanti, 54 requisiti (39 coperti, 15 dai GDD, 0 lacune), [report](../../docs/architecture/architecture-review-2026-12-25.md).
- [x] **(Claude)** ADR-0014, gli attori (2026-12-25).
- [x] **(Claude)** Ogni sistema Alpha (28, 33) ha il suo GDD ed è costruito, in quest'ordine: prima 33 (il ghost, GDD scritto il 2026-12-26), poi 28 (la stanza: la pausa per tutti); ordine invertito dall'utente il 2026-12-26. *Niente epic né storie: "build over ceremony", decisione 2026-12-07.*
- [x] Uno spettatore entra in una partita in corso da un link e la segue senza poter agire *(fatto nel Vertical Slice: chi entra senza posto guarda, "Spettatori: N"; GDD 6 AC-24)*
- [x] Chi ospita gestisce la stanza: espelle ✅ e fa giocare l'IA al posto di chi è uscito ✅ (GDD 6 regola 8d); mette in pausa per tutti ✅; bandisce, e chi è bandito non rientra ✅ (GDD 28, 2026-12-26)
- [-] L'oca master lancia un evento durante la partita (sistema 29) e passa il ruolo. *Spostati alla Full Vision (2026-12-14), poi annullati (decisione dell'utente 2026-12-26).*
- [x] **(Claude)** Ghost challenge (sistema 33): un quiz in singolo con le stesse domande per tutti; a fine partita un codice da condividere, un tentativo per browser e la classifica sul server per 21 giorni. Solo dove il gioco trova idoneo il regolamento ([ADR-0015](../../docs/architecture/adr-0015-ghost-challenge.md); decisione dell'utente 2026-12-26: è per il singolo, non per il multi). Server e pagina pubblicati il 2026-12-26 (1.4.0)
- [x] **(Claude)** I comandi fisici (GDD 24 regola 7, 2026-12-26): ogni Modalità si gioca dal menu ai risultati con il solo gamepad; mentre lo si usa, gli aiuti mostrano i suoi simboli e non i tasti; le frecce della tastiera muovono il focus come la croce; BUG-006 chiuso.
- [x] **(tu)** Il gamepad del Retroid provato sul dispositivo (BUG-005, M-08): *"i comandi funzionano perfettamente" (utente, 2026-12-26, pagina pubblicata 1.5.0)*
- [x] **(Claude)** 20 partite online con spettatori senza desincronizzazioni: 20 su 20, tutte le Modalità, con pausa per tutti e pagina ricaricata ([rapporto](../qa/online-20-matches-2026-12-26.md), 2026-12-26)
- [x] Nessun bug S1 aperto; i bug S2 hanno un piano *(2026-12-26: nessun bug aperto; BUG-005 chiuso dopo la prova sul Retroid)*
- [x] `/gate-check` Alpha con esito PASS o CONCERNS accettati *(2026-12-26: CONCERNS senza blocchi, accettati dall'utente lo stesso giorno, [rapporto](../gate-checks/gate-alpha-full-vision-2026-12-26.md))*

## Feature List

### Must Ship (Milestone Fails Without These)

| Feature | Design Doc | Owner | Ordine | Status |
|---------|-----------|-------|--------------|--------|
| 28 Ruoli e amministrazione della stanza | [GDD 28](../../design/gdd/room-roles.md) | utente + Claude | 2° | Fatta (2026-12-26): espulsione, bando, IA al posto di chi esce, pausa per tutti. Il passaggio del ruolo è fuori |
| 16 Modalità spettatore | GDD 6 (AC-24) | utente + Claude | — | Fatta nel Vertical Slice ("Spettatori: N") |
| 33 Ghost challenge: quiz in singolo con codice e classifica | [GDD 33](../../design/gdd/ghost-challenge.md), ADR-0015 | utente + Claude | 1° (utente, 2026-12-26: prima della pausa) | Fatta e pubblicata (2026-12-26, versione 1.4.0) |

### Should Ship (Planned but Cuttable)

| Feature | Design Doc | Owner | Ordine | Cut Impact | Status |
|---------|-----------|-------|--------------|-----------|--------|
| ~~Server dedicato headless~~ | GDD 6, ADR-0013 | — | — | resta il relay di ADR-0013 (con il self-hosting su Bun) | **Annullato** (utente, 2026-12-26): visione a lungo termine, non serve per dire "finito" |
| Temi aggiuntivi | themes.md | utente | — | — | Chiusa (utente, 2026-12-26): i temi sono già tanti |
| La tana della volpe: carte in mano, tutti contro la volpe | GDD 36 | utente + Claude | — | — | Fatta e provata dall'utente (2026-12-25) |
| ~~Modalità 3~~: carte in mano, PvP (3 carte, una prima del tiro: spingi, scambia, scudo, dado doppio, ruba) | — (da scrivere; la base delle carte è nel GDD 36) | utente + Claude | dopo i Must Ship | restano classica, sprint, quiz e coop | **Tagliata** (utente, 2026-12-25): la sostituisce la tana della volpe |

### Stretch Goals (Only if Ahead of Schedule)

| Feature | Design Doc | Owner | Value Add |
|---------|-----------|-------|----------|
| — | — | — | gli stacchi di camera sono passati alla [Full Vision](milestone-4-full-vision.md) (utente, 2026-12-26) |

## Quality Gates

| Gate | Threshold | Measurement Method |
|------|-----------|-------------------|
| Desincronizzazione | 0 in 20 partite con spettatori | hash finale del log. *0 in 20 (2026-12-26, `npm run test:soak`)* |
| Frame rate | p95 < 16,7 ms sul OnePlus Nord 2 | misura sul dispositivo. *Provato dall'utente dopo la coop e la tana della volpe: "perfetto" (2026-12-26)* |
| Critical bugs | 0 open S1 | `production/qa/` |

## Risk Register

| Risk | Probability | Impact | Mitigation | Owner | Status |
|------|------------|--------|-----------|-------|--------|
| Ruoli complicano la rete | Media | Alto | lo spettatore c'è già senza problemi; la pausa per tutti passa dal regista come un'azione: nessun messaggio nuovo | Claude | chiuso (2026-12-26) |

## Dependencies

### Internal Dependencies

| Feature | Depends On | Owner of Dependency | Status |
|---------|-----------|-------------------|--------|
| Spettatore (16) | Rete (6), Timeline (20), Ruoli (28) | Claude | fatto (VS) |
| Ghost (33) | Regista (1), Pack (2), Vittoria (11), Attori (ADR-0014), ADR-0015 | Claude | pronte |

### External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|-----------|---------|--------|----------------|
| Milestone 2 (Vertical Slice) chiusa | — | chiusa il 2026-12-25 (gate di milestone, CONCERNS accettati) | — |

## Review Schedule

| Quando | Review Type | Attendees |
|------|-----------|-----------|
| quando metà dei sistemi Alpha è completa | Revisione di avanzamento | utente, Claude |
| alla chiusura | `/gate-check` *(fatto il 2026-12-26)*; `/milestone-review` *saltata: ripeterebbe il gate dello stesso giorno (accettato dall'utente)* | utente, Claude |
