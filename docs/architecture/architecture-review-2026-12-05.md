## Architecture Review Report
Date: 2026-12-05
Mode: full
Workflow: standard
Engine: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 (r186)
GDDs Reviewed: 4 (director, pack-format, attributes, event-triggers; game-concept come contesto)
ADRs Reviewed: 3 (ADR-0001, ADR-0002, ADR-0003 — tutti Accepted)

Reviewed-Content-Hash: docs/architecture/adr-0001-deterministic-director.md e323ed6adb8ba417e799ebd49b8d0c4348153807
Reviewed-Content-Hash: docs/architecture/adr-0002-pack-validator.md 9c4e1529c651312f52bad2bdfa40c2950105ad3a
Reviewed-Content-Hash: docs/architecture/adr-0003-code-structure-headless-boundary.md f3d24b4a9b4561b8e557a7ac2e59e002bdf88203
Reviewed-Content-Hash: design/gdd/attributes.md b193253f1b956b825b5e7f54f0e21375e8e9c6c1
Reviewed-Content-Hash: design/gdd/director.md a6c4efaba6cbdd961ad561d66f42fe429bda6461
Reviewed-Content-Hash: design/gdd/event-triggers.md 68b216c6b66b57f4072e696716a62cf70aa60835
Reviewed-Content-Hash: design/gdd/game-concept.md b8a5b666f042e6287a49e6b57d8956de7049c9e4
Reviewed-Content-Hash: design/gdd/gdd-cross-review-2026-12-05.md 6511de1866e2d476dc8cdf996daa5bd52ae001fa
Reviewed-Content-Hash: design/gdd/pack-format.md 78ba16431a9f6902062d5be16e38a5af876ccec9
Reviewed-Content-Hash: design/gdd/systems-index.md e636c39c018d1065120517357fa5a66817ed14a9
Reviewed-Content-Hash: docs/architecture/tr-registry.yaml 821d8541560499edaa5a2c53e179ccf5561206f0
Reviewed-Content-Hash: docs/architecture/architecture.md 8c1891a2e835f96e215a6252f9d4a3e8c47a0aa6
Reviewed-Content-Hash: docs/engine-reference/web/VERSION.md b8d31bec4fcec09d67c8cd16d48c7defd76177d4
Reviewed-Content-Hash: docs/engine-reference/web/breaking-changes.md 0b9fe8a9f3edd92f2e48eb8956038366b4bb1d97
Reviewed-Content-Hash: docs/engine-reference/web/current-best-practices.md 24e89268200a118b8ec78ab2e31b7e9e2f8374ea
Reviewed-Content-Hash: docs/engine-reference/web/deprecated-apis.md 4811d5d832a2f70f755cc3724d7f32b386f11740
Reviewed-Content-Hash: docs/engine-reference/web/phaser.md 7b5a7e9ee74fdec8db14d195cdc2d0e298639d16
Reviewed-Content-Hash: docs/engine-reference/web/pixijs.md 3bca6bc9754c6dd9e3e078e775b951e2d61a17fa
Reviewed-Content-Hash: docs/engine-reference/web/threejs.md a0657198ca81ec6a97d0b5692e878256c2cce43e
Reviewed-Content-Hash: project.yaml f828b39c2b6c2a2a540881bfb41ecfe695a4a2d0
Reviewed-Content-Hash: .claude/docs/technical-preferences.md 94b658f829579758cfc7310a88a6caa1a522eb31
Reviewed-Content-Hash: .claude/skills/architecture-review/SKILL.md 8c1dd9d6f27f396e3b769b939de27d780d7c486a
Reviewed-Content-Hash: .claude/skills/architecture-review/references/1-load.md 9a65759ebdbb2cb1f9744775bfed18cb25e76347
Reviewed-Content-Hash: .claude/skills/architecture-review/references/2-extract-requirements.md d08ea0b0e9ab9760b0d8bfe0cd9115f0bc40f8e2
Reviewed-Content-Hash: .claude/skills/architecture-review/references/3-traceability.md bb7b6b65c5e5e5b8869fa692413aa831615dede7
Reviewed-Content-Hash: .claude/skills/architecture-review/references/4-conflicts.md 0d30f8173b23248a32523a365b606dd1ce9642ab
Reviewed-Content-Hash: .claude/skills/architecture-review/references/5-engine.md 9a0de3ccca214e473e9433450462e0c6e57f9de2
Reviewed-Content-Hash: .claude/skills/architecture-review/references/6-document-coverage.md dcce78482ec2ce60048989b6f9d1f797dd0a9a0e
Reviewed-Content-Hash: .claude/skills/architecture-review/references/7-report.md a43e17378df952791974dab5f10d7a98c16156fe
Reviewed-Content-Hash: .claude/skills/architecture-review/references/8-write.md bf6d8946fc7b9e19eda7f65503a5c8f593a0d2b1
Reviewed-Content-Hash: .claude/skills/architecture-review/references/9-handoff.md ade419da14b200ae3bc8d00ed3f2c04707a6275b
Reviewed-Content-Hash: .claude/skills/architecture-review/references/lens-engine.md d7770f2737d185cf51a338aaf550fa01b773fb07

Non timbrati: `docs/engine-reference/web/modules/*.md` (la cartella non esiste,
nessun ADR cita un modulo) e `docs/consistency-failures.md` (non esiste).

---

### Traceability Summary
Total requirements: 28
✅ Covered: 16
⚠️ Partial: 10
❌ Gaps: 2

I 10 parziali sono regole di gioco specificate nei GDD 1, 4 e 10 (coda,
catene, soglie, soggetti, ricarica, anticipo) dentro la cornice di ADR-0001,
più lo zip di TR-pack-format-001 (ADR-0005) e la presentazione di
TR-event-triggers-005 (ADR-0004). Matrice completa:
`docs/architecture/requirements-traceability.md`.

Rispetto alla base provvisoria di `architecture.md`: 27 ID registrati senza
cambi; nuovo TR-pack-format-009 (validazione < 100 ms, AC-28); i "✅ GDD"
contati come ⚠️ (nessun ADR li copre direttamente); TR-pack-format-001 da ✅ a
⚠️ (lo zip non è coperto).

### Coverage Gaps (no ADR exists)
  ❌ TR-pack-format-004: pack-format.md → Formato pack → pack completi e derivati, fusione
     Suggested ADR: "/architecture-decision ADR-0005 caricamento dei pack e override"
     Domain: Core (dati) · Engine Risk: MEDIUM (libreria zip post-cutoff, QQ-01)
  ❌ TR-attributes-005: attributes.md → Attributi → pillole HUD, forma lunga e corta
     Suggested: `/ux-design` (presentazione, non un ADR)
     Domain: UI · Engine Risk: LOW

### Cross-ADR Conflicts
Nessun conflitto 🔴. Incoerenze di testo da correggere:
- **ADR-0002 vs ADR-0001 (integrazione, hash del pack):** la riga *Depends On*
  di ADR-0002 dice "`pack.hash` FNV-1a 64 su forma canonica"; ADR-0001 e la
  Decisione 6 di ADR-0002 dicono byte dei file in ordine di percorso, testi NFC
  e LF, senza ricanonicalizzare il JSON. Correggere la riga *Depends On*.
- **ADR-0001 (interno):** "con `BigInt` o due interi a 32 bit" contro "niente
  `BigInt` sul percorso caldo". Togliere "`BigInt` o".

### ADR Dependency Order
Foundation (no dependencies):
  1. ADR-0001: Regista headless, azioni come fonte di verità e log sigillato
Depends on Foundation:
  2. ADR-0002: Validatore dei pack (requires ADR-0001)
  3. ADR-0003: Struttura del codice, confine headless e toolchain (requires ADR-0001)
Nessun ciclo; tutte le dipendenze sono Accepted; nessuna sezione mancante.

### GDD Revision Flags
None — all GDD assumptions consistent with verified engine behaviour.

### Engine Compatibility Issues
Engine: Web — Vite 8.3.4, TypeScript 7.0.2
ADRs with Engine Compatibility section: 3 / 3

Deprecated API References: nessuno (`rollupOptions`, `manualChunks` & co.
compaiono in ADR-0003 solo come divieti).
Stale Version References: nessuno.
Post-Cutoff API Conflicts: nessuno tra ADR. Da chiudere:
- ⚠️ **Zod 4.6.7** (ADR-0002, Accepted) non è in `package.json` né nella
  tabella delle versioni fissate di `VERSION.md` (QQ-02 ancora aperta).
- ⚠️ **`import.meta.glob` `?raw` sotto Vitest 5** (ADR-0003, test
  d'architettura): non coperto dal riferimento del motore — `unverified`
  (QQ-08).

Verificati su `breaking-changes.md`: `types: []` di default, `baseUrl` rimosso,
`clearMocks` attivo, Vitest in progetto singolo; su `threejs.md`: `THREE.Timer`.

### Engine Specialist Findings
- 🔶 **`architecture.md` contro ADR-0003 (`THREE.Timer`):** Module Ownership e
  Data Flow mettono `THREE.Timer` in `play/`; ADR-0003 vieta `three` in `play/`
  e mette il loop con `Timer` in `world/systems/`. Correzione consigliata:
  `world/systems/loop` tiene il `Timer` (`connect(document)`, delta limitato a
  0,1 s) e chiama `pacing.tick(dt)`, collegati da `main.ts`; `play/` tiene solo
  i timer di `timeout`. Da fissare in ADR-0004. (`threejs.md`, ADR-0003)
- Minore: `architecture.md` dà i test in `tests/unit/<sistema>/`, ADR-0003 in
  `tests/unit/game/<sistema>/`. Allineare `architecture.md`.
- Costi: hash FNV per voce (~5 000 voci) e validazione (47 ms per 2 000 schemi
  in Node) restano nel budget; da misurare su telefono come dicono gli ADR.

### Architecture Document Coverage
- Tutti e 33 i sistemi di `systems-index.md` sono nei livelli; nessuna
  architettura orfana.
- La tabella delle cartelle non assegna ancora 14, 15, 16, 24, 29, 33: previsto
  da ADR-0003 (si aggiungono con il loro GDD).
- Incoerenza `Timer` / `play/` sopra.

---

### Verdict: CONCERNS

Nessun conflitto bloccante e nessun requisito Foundation/Core senza cornice.
Restano 2 lacune, 10 coperture parziali, Zod non fissato e l'incoerenza tra
`architecture.md` e ADR-0003 sul `Timer`.

### Blocking Issues (must resolve before PASS)
Nessuno (verdetto non FAIL).

### Required ADRs
1. ADR-0004 — Log come bus e ritmo di presentazione (dove sta il `Timer`, chi manda `timeout`, ritardo IA; QQ-04)
2. ADR-0005 — Caricamento dei pack e override (zip, URL, fusione; TR-pack-format-004, QQ-01)
3. ADR-0006 — Rendering mobile con three.js r186 (budget 60 fps; QQ-06)
4. ADR-0007 — Formato delle tabelle di localizzazione (GDD 5)
