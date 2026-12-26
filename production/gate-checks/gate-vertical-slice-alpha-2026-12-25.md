## Gate Check: Vertical Slice → Alpha (gate di milestone)

**Date**: 2026-12-25
**Checked by**: gate-check skill
**Tipo**: gate di milestone, scelto dall'utente il 2026-12-25. Lo stage del progetto resta
**Polish**: il gate di fase successivo (Polish → Release) chiede release checklist, security
audit e metadati dello store, che non riguardano il Vertical Slice.
**Config**: `workflow: standard`, `review_mode: lean`, `qa.level: standard`, `team.size: individual`.
**Build**: `feature/vertical-slice` a 4210a51 (codice); dopo, solo documenti.

### Criteri della milestone: tutti chiusi
`production/milestones/milestone-2-vertical-slice.md`: ogni casella è `[x]` o `[-]` con una
decisione scritta. Spostati all'Alpha: Pilastro 2 (le due domande per iscritto), Modalità 3,
BUG-005 / BUG-006 / M-08 (comandi fisici).

### Quality Checks: 9/11 verificati
- [x] `npm run test:unit`: 931/931
- [x] `npm run test:e2e`: 156 passati. Un test di determinismo su Firefox in timeout solo con
  tutta la suite sotto carico; da solo, determinismo Firefox + WebKit 6/6
- [x] `npm run test:e2e:online`: 16/16
- [x] Server: 63/63; adattatore Cloudflare: 5/5
- [x] Smoke (`@boot`, nel giro completo)
- [x] Nessun bug S1 o S2 aperto (`production/qa/bugs.md`; aperti solo S3, spostati all'Alpha)
- [x] Peso della build ≤ 25 MB gzip (`performance.spec.ts`)
- [x] Frame rate nei budget sul Nord 2 (M-06) e sul Retroid (M-11, utente)
- [x] Prove a mano del QA plan: passate, o tagliate/spostate con decisione
- [x] CI di `master` verde: NOT ASSESSED al gate; verde dopo le PR #6 e #7 (visto il 2026-12-26)
- [x] La pagina pubblicata su PC, telefono e Retroid: NOT ASSESSED al gate, provata dal server di
  casa; dopo il merge fatto (confermato dall'utente il 2026-12-26)

### Director Panel Assessment

Panel: 2 di 4 (`workflow: standard`). Le prospettive creativa e artistica non sono state
consultate; `modes.workflow: full` (o `modes.rigor: full`) dà il panel completo.

Technical Director: CONCERNS
  Architettura solida nella build. (1) Gli attori (GDD 35 regole 1–9, 28–33) cambiano il
  modello del regista senza ADR. (2) `architecture.md` e la tracciabilità sono ferme al
  2026-12-05. (3) La CI di `master` non ha girato. (4) Un controllo "mossa per mossa" delle
  modalità vecchie dopo i ri-fissaggi degli hash. (5) Il file dell'Alpha è in bozza.

Producer: CONCERNS
  Il Vertical Slice si chiude dopo la firma del QA. Il file dell'Alpha ha incoerenze
  (spettatore già fatto, sprint, "si resta P2P", ordine dei GDD 28 e 33). Il Pilastro 2 va
  come prima casella dell'Alpha. Rischio di scope ampio.

### Blockers
Nessuno. NOT ASSESSED: CI di `master` e pagina pubblicata (dipendono dal merge).

### Risposte ai concerns (2026-12-25)
- TD 1: scritta **ADR-0014** (`docs/architecture/adr-0014-actors.md`), con un rimando da ADR-0001.
- TD 2: `/architecture-review` lanciato subito dopo questo gate (prima casella tecnica dell'Alpha).
- TD 3: la CI gira sulla PR del Vertical Slice verso `master`; condizione del sign-off.
- TD 4: già fatto il 2026-12-22, quando sono arrivati gli attori: 1080 partite (seed 1–20,
  ogni Regolamento × tema) identiche mossa per mossa; ogni ri-fissaggio successivo è stato
  "solo contenuto del pack", con i log senza hash identici.
- TD 5 e Producer: `milestone-3-alpha.md` confermata e attiva; Pilastro 2 prima casella; GDD
  28 poi 33; spettatore segnato fatto; niente sprint; il relay al posto di "P2P"; Modalità 3
  dopo i Must Ship.
- Producer, rischio di scope: l'utente non lo prende in carico (2026-12-25).

### Verdict: CONCERNS

### Accepted Risks
- La CI di `master` e la pagina pubblicata si verificano dopo il merge — accettato dall'utente, 2026-12-25.
- La documentazione d'architettura si allinea all'inizio dell'Alpha (`/architecture-review`) — accettato dall'utente, 2026-12-25.
- Il rischio di scope ampio non entra nel registro dell'Alpha — decisione dell'utente, 2026-12-25.

### QA sign-off
`production/qa/qa-plan-vertical-slice-2026-12-13.md` sezione 5: **APPROVED WITH CONDITIONS**
(utente, 2026-12-25). Condizioni: la CI di `master` verde sulla PR e la pagina pubblicata
provata su PC, telefono e Retroid dopo il merge.

**Vertical Slice chiuso il 2026-12-25. Alpha aperta.**
