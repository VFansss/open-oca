# Milestone: 2 — Vertical Slice

> **Stato**: Attiva (aperta il 2026-12-12, dopo la chiusura dell'MVP; riscrive la bozza del 2026-12-06, da cui riprende criteri, quality gate, rischi e dipendenze ancora validi). Senza date, come l'MVP (decisione 2026-12-06): si chiude quando i Success Criteria sono soddisfatti e `/gate-check` passa. Si lavora come nell'MVP ("build over ceremony", 2026-12-07): design dei sistemi nuovi, poi costruzione e verifica pezzo per pezzo.

## Overview

- **Target Date**: nessuna
- **Type**: Vertical Slice — "una partita completa e bella" (`design/gdd/systems-index.md`)
- **Viene da**: `milestone-1-mvp.md` (chiusa 2026-12-12) e la sua sezione "Spostato al Vertical Slice"

## Milestone Goal

Una partita **online tra amici, in P2P, aperta da un link**, giocata da persone
vere. È il playtest che verifica l'ipotesi del concept (gli imprevisti e gli
attributi rendono divertente il gioco dell'oca) e il rischio "il dado resta
noioso": nell'MVP c'era solo il playtest dello sviluppatore (decisione
dell'utente 2026-12-12: il test in multiplayer è quello indicativo).

## Success Criteria

- [ ] Una partita online P2P (WebRTC) tra 2–6 persone su dispositivi diversi, dall'invito alla classifica, senza installazioni né account
- [ ] La partita si apre da un link (pack-loading AC-11, rinviato dall'MVP)
- [ ] Chi apre la stanza fa da regista; chi esce e rientra ritrova la partita (GDD 6)
- [ ] Lo stesso registro di partita dà lo stesso log su ogni peer (determinismo, ADR-0001), verificato in Chromium, Firefox e WebKit
- [ ] Rotazione delle mappe (GDD 14, domanda aperta "rotazioni" rinviata al VS): almeno 2 mappe, la partita successiva parte senza ricaricare
- [ ] Luci e ciclo giorno/notte nei budget di `performance.md` sul OnePlus Nord 2 (o spenti in modalità performance)
- [ ] Almeno 3 playtest con persone vere, in multiplayer, documentati in `production/qa/playtests/`
- [ ] Nei playtest la maggioranza dice che rigiocherebbe e sa raccontare almeno un imprevisto (Pilastro 2)
- [ ] I sistemi Vertical Slice di `design/gdd/systems-index.md` progettati e costruiti: Rete e regia (6), Illuminazione e ciclo giorno/notte (19), Accessibilità (24); Mode e Ruleset (14) e Audio (23) sono già fatti nell'MVP
- [ ] Tutti i criteri di accettazione dei GDD nuovi verificati (test, screenshot o playtest), o tagliati con una decisione scritta
- [ ] I criteri non funzionali spostati dall'MVP (sotto) chiusi
- [ ] Nessun bug S1 o S2 aperto (`production/qa/bugs.md`)
- [ ] `/gate-check` con esito PASS o CONCERNS accettati

## Feature List

### Must Ship

| Feature | Design Doc | Status |
|---|---|---|
| Spike tecnico P2P: WebRTC, STUN, quando serve TURN, NAT reali (systems-index, rischio del sistema 6) | ADR-0009 (Accepted) | spike e POC fatti 2026-12-13 (in locale, Chromium e Firefox); **NAT reali da provare sui dispositivi** |
| Rete e regia: stanza P2P, regista interim, log numerato condiviso, riconnessione | GDD 6 [network.md](../../design/gdd/network.md) (Approved 2026-12-13) | POC costruita 2026-12-13 |
| Ingresso da link: invito alla stanza, pack e Setup dal link | pack-loading.md (AC-11), GDD 6 | da costruire |
| Illuminazione e ciclo giorno/notte | GDD 19 (da scrivere) | da progettare |
| Accessibilità | GDD 24 (da scrivere) | da progettare |
| Rotazione delle mappe (Mode/Ruleset) | modes-rulesets.md (domanda aperta) | da decidere e costruire |

### Should Ship (dalla bozza del 2026-12-06)

| Feature | Design Doc | Cut Impact | Status |
|---|---|---|---|
| Seconda e terza mappa del pack openoca | pack-format.md | la rotazione gira su 2 mappe | da fare |
| Asset 3D definitivi (Meshy) con licenza verificata | asset-pipeline.md | si resta sui placeholder | licenza da verificare |

### Stretch

| Feature | Value Add |
|---|---|
| 16 Modalità spettatore | anticipa l'Alpha |

### Non funzionali spostati dall'MVP (decisione dell'utente 2026-12-12)

| Voce | Status |
|---|---|
| Controllo manuale delle prestazioni e delle impostazioni salvate dopo un ricaricamento (avviso dello smoke 2026-12-12) | da fare |
| QA plan (`/qa-plan`) e QA sign-off (`/team-qa`) | da fare |
| ADR chieste da `docs/architecture/architecture-review-2026-12-05.md`: log bus, rendering mobile, formato della localizzazione; più l'ADR della rete (dallo spike) | fatto 2026-12-13: ADR-0005 (caricamento), 0006 (rendering mobile), 0007 (localizzazione), 0008 (log bus), 0009 (rete) |
| Budget di prestazione in `project.yaml` (oggi solo nel GDD 27) | da fare |

### Dopo il Vertical Slice (già deciso)

- Validazione del pack sul Nord 2 (pack-format AC-28) e misura sul Retroid Pocket 6 (performance AC-06): con la creazione dei pack
- Caricamento di un pack da file (screens AC-10, sospeso)

## Quality Gates

| Gate | Threshold | Measurement Method |
|---|---|---|
| Connessione | ≥ 9 su 10 tentativi tra reti diverse riescono (con TURN se serve) | prove manuali documentate |
| Desincronizzazione | 0 log diversi tra i peer in 10 partite | hash finale del log confrontato |
| Frame rate | p95 < 16,7 ms sul OnePlus Nord 2, luci comprese | misura sul dispositivo |
| Peso della build | ≤ 15 MB gzip (budget dell'MVP, colonna sonora compresa) | `npm run build:single`, `performance.spec.ts` AC-01 |
| Critical / high bugs | 0 S1, 0 S2 aperti | `production/qa/bugs.md` |

## Risk Register

| Risk | Probability | Impact | Mitigation | Owner | Status |
|---|---|---|---|---|---|
| Il dado resta noioso anche con gli imprevisti | Media | Alto | playtest in multiplayer appena una partita online gira; tarare frequenza e varietà degli eventi nel pack | utente | aperto |
| Con solo STUN alcune reti non si connettono (serve TURN) | Media | Alto | spike tecnico per primo; decidere TURN in un'ADR | Claude | aperto |
| Un regista interim non fidato può barare | Bassa | Basso | tra amici è accettabile (systems-index); il log numerato con hash (ADR-0001) rende visibile una manomissione | Claude | accettato |
| La riconnessione deve ricostruire lo stato | Media | Medio | replay dal record (ADR-0001, già sotto budget) | Claude | aperto |
| Un server di segnalazione serve comunque (e costa) | Alta | Medio | scelta nel GDD 6; il Pilastro 1 vieta account, non server | utente | aperto |
| La rete richiede modifiche al regista | Media | Alto | GDD 6 prima del codice; il regista è già senza rete con log numerato (GDD 1) | Claude | aperto |
| Luci giorno/notte oltre il budget mobile | Media | Medio | modalità performance; spegnere su mobile (Pilastro 4) | Claude | aperto |
| Licenza degli asset Meshy | Media | Alto | verificare prima di pubblicare asset | utente | aperto |
| Primo gioco, scope ampio | Alta | Alto | tagli con `/cut` se il lavoro cresce oltre l'obiettivo | utente | aperto |

## Internal Dependencies

| Feature | Depends On | Status |
|---|---|---|
| Rete (6) | Regista (1), Giocatori (13) | fatti nell'MVP |
| Rotazione (14) | Regista (1), Caricamento (3), Vittoria (11) | fatti nell'MVP |
| Luci (19) | Mode/Ruleset (14), Rendering (17), Impostazioni (25) | fatti nell'MVP |

## External Dependencies

| Dependency | Provider | Status | Risk if Delayed |
|---|---|---|---|
| Persone per i playtest in multiplayer | utente | da organizzare | l'ipotesi non si verifica |
| Un server STUN (pubblico) ed eventualmente TURN | da scegliere nello spike | — | alcune reti non si connettono |
| Pubblicazione su GitHub Pages | `.github/workflows/build.yml` | c'è; pubblica da `master` | il link non esiste finché il branch non entra in `master` |

## Review Schedule

| Quando | Review Type | Attendees |
|---|---|---|
| dopo lo spike P2P | ADR della rete e revisione dello scope | utente, Claude |
| quando una partita online gira | primo playtest in multiplayer | utente, persone invitate |
| alla chiusura | `/gate-check` e `/milestone-review` | utente, Claude |
