# Architecture Review Report

Date: 2026-12-25
Mode: full
Workflow: standard (portata ridotta: architettura e ADR critici; focus su quiz, coop e attori, figure dei pack)
Engine: Web — Vite 8.3.4, TypeScript 7.0.2, three.js 0.186.1 (r186)
GDDs Reviewed: 13 (1, 2, 3, 4, 5, 6, 10, 14, 19, 27, 30, 34, 35) più i confini degli altri in `systems-index.md`
ADRs Reviewed: 14 (ADR-0001–ADR-0014)

Reviewed-Content-Hash: docs/architecture/adr-0001-deterministic-director.md adb6d86e06ad09ff4417f76e5fb6ef73a9516be4
Reviewed-Content-Hash: docs/architecture/adr-0002-pack-validator.md 42eb0dda8d5a89017d059e2b246cd3459747f08a
Reviewed-Content-Hash: docs/architecture/adr-0003-code-structure-headless-boundary.md b7bc10ad5e9fcdb10eceac631bdcc9184e858c83
Reviewed-Content-Hash: docs/architecture/adr-0004-pack-library-modes-rulesets.md 8a8b3b6e6f99f7975ac84224a0ce1839e060fe41
Reviewed-Content-Hash: docs/architecture/adr-0005-pack-loading.md 9f286f4aa8d15d8406af054ce27f6b502c616fab
Reviewed-Content-Hash: docs/architecture/adr-0006-mobile-rendering.md 6c822f0ece5d9da75027780b99c95c35bd86fcbe
Reviewed-Content-Hash: docs/architecture/adr-0007-localization-format.md aac290eb198cdfefea81184643d7e3aa52cdcc0d
Reviewed-Content-Hash: docs/architecture/adr-0008-log-bus-presentation-pacing.md ea0104fac48c4bff3b0ca90bf28440b8e3f71271
Reviewed-Content-Hash: docs/architecture/adr-0009-network-p2p-lockstep.md aca967c84e9a1ab9d0d607256ae8d185d3abb770
Reviewed-Content-Hash: docs/architecture/adr-0010-time-of-day-clock.md 3c139ec395777641ad1f8c35264fbc3b5fbb2da8
Reviewed-Content-Hash: docs/architecture/adr-0011-playlists.md d8fa8fca78b4d1ff339724409b0c73b322d0a01d
Reviewed-Content-Hash: docs/architecture/adr-0012-late-join.md b5ab5be4a5825e31db40334069d1eb3bdf79c3f9
Reviewed-Content-Hash: docs/architecture/adr-0013-relay-server.md 71b35f7421c59d2fd5db7540f1a881c678de51d4
Reviewed-Content-Hash: docs/architecture/adr-0014-actors.md 37fffafcb12457e789d6d2d7a7691aa2287f187f
Reviewed-Content-Hash: design/gdd/accessibility.md fd2ddf2a95ae40e473796f9fcc86368a42bef84c
Reviewed-Content-Hash: design/gdd/ai.md 78f73af69e0ef65d146733def63fd78971f76631
Reviewed-Content-Hash: design/gdd/asset-pipeline.md 63d537f83ce090c0b69008829ba0c14b5a72d0c3
Reviewed-Content-Hash: design/gdd/attributes.md c5f678e71fc0d0217a45c962d42deed2dbc8f2e0
Reviewed-Content-Hash: design/gdd/audio.md 3b069784c66fef214722626506a6cb12eb6b80cb
Reviewed-Content-Hash: design/gdd/board.md 1be4001fa078e0e418d3cce9fdf7c1aeef974435
Reviewed-Content-Hash: design/gdd/camera.md f3a51f2fe83a13cfffcac0beea9df528dac6cb0b
Reviewed-Content-Hash: design/gdd/coop-mode.md 1f354d35c509a5fc1d5eb0ef167829e87e040ab2
Reviewed-Content-Hash: design/gdd/dice-movement.md 6623ae2daaae9000324a5e303498aa996e06e035
Reviewed-Content-Hash: design/gdd/director.md 740f591c8c293d70a7e10dd52d7fec472c7c7518
Reviewed-Content-Hash: design/gdd/event-triggers.md f2e19c4617bc8da2cdb627d4f6284dadd9068a2e
Reviewed-Content-Hash: design/gdd/events-cards.md 8fab9ef1b6e218d58dea699ac44f57cf24eeb375
Reviewed-Content-Hash: design/gdd/game-concept.md fc19c717ea199718a9971833ee27fe20c7de4002
Reviewed-Content-Hash: design/gdd/gdd-cross-review-2026-12-05.md e900fc74428cd3c656a561f2c24555990551cb5e
Reviewed-Content-Hash: design/gdd/gdd-cross-review-2026-12-06.md 4b06d14906d21e49e6ecf5337a634ec9db424da2
Reviewed-Content-Hash: design/gdd/gdd-cross-review-2026-12-06b.md a073559f264d1bc4cea654ca08d85111008c7040
Reviewed-Content-Hash: design/gdd/hud.md 3b6c7f7a5cd9230c46e5ddbe6dcaefe09dd1b44c
Reviewed-Content-Hash: design/gdd/lighting-time-of-day.md 37c1f088b5c794918105be5b949830e65a0574a7
Reviewed-Content-Hash: design/gdd/lobby.md 2a2cd84f02d1a8fe052e44f6c0535a392dc43ab3
Reviewed-Content-Hash: design/gdd/localization.md cad33653a4910b9c3b40cf91c37ee3784cc4e759
Reviewed-Content-Hash: design/gdd/modes-rulesets.md 090e98c2fa4e3d391df6879efc2772471c9e41ef
Reviewed-Content-Hash: design/gdd/network.md 2fa4823dab6dd65853a6203933a1acc0ddabdbe7
Reviewed-Content-Hash: design/gdd/pack-format.md e5d3c75d63ffd0446d405b5ccb3a19f9fd87a4af
Reviewed-Content-Hash: design/gdd/pack-loading.md d3ae015de24b060c64ba00854d58414963a276af
Reviewed-Content-Hash: design/gdd/performance.md e90a75d55b624b8c788350cd007c485092151eb9
Reviewed-Content-Hash: design/gdd/players.md 19dc0d92becd818906e7fd2fd818a9da47eb874e
Reviewed-Content-Hash: design/gdd/presentation-pacing.md 4a7accfeab2d9a2946ae50b8ffc0a50af5330cd9
Reviewed-Content-Hash: design/gdd/quiz-mode.md 6d924fd99a34d236520b2ee42c211fd2f048ba1b
Reviewed-Content-Hash: design/gdd/rendering.md c2c3e13fd9711850b059e3b8af7d1b9f7fa52819
Reviewed-Content-Hash: design/gdd/screens.md cf8d0c5f795c9abd778daff0476abce3a59bed43
Reviewed-Content-Hash: design/gdd/settings.md 66ae378145caffeb7b8ba4e7cffda209f593bb7a
Reviewed-Content-Hash: design/gdd/systems-index.md ec449f85effa0b1809f9537bd95ed840ef0964ab
Reviewed-Content-Hash: design/gdd/themes.md 718eae56291fbdb88ba066490444cc2657cd69ca
Reviewed-Content-Hash: design/gdd/timeline.md 7de49f9da63bd20df5e2858bcbcf90cf2c840705
Reviewed-Content-Hash: design/gdd/victory.md 564b29c660bf9cc5ad13fadf449fed14f069e780
Reviewed-Content-Hash: docs/architecture/tr-registry.yaml a0b9b196a06b2c8f8eae2a8d0cf6edf3a1b85708
Reviewed-Content-Hash: docs/architecture/architecture.md 374b5be2aee6cd8360bb68aff47e2272ceeaba2d
Reviewed-Content-Hash: docs/engine-reference/web/VERSION.md 49796bf925772ab895f4a9b040a3e9edbe57a4f8
Reviewed-Content-Hash: docs/engine-reference/web/breaking-changes.md 0b9fe8a9f3edd92f2e48eb8956038366b4bb1d97
Reviewed-Content-Hash: docs/engine-reference/web/current-best-practices.md 24e89268200a118b8ec78ab2e31b7e9e2f8374ea
Reviewed-Content-Hash: docs/engine-reference/web/deprecated-apis.md 4811d5d832a2f70f755cc3724d7f32b386f11740
Reviewed-Content-Hash: docs/engine-reference/web/phaser.md 7b5a7e9ee74fdec8db14d195cdc2d0e298639d16
Reviewed-Content-Hash: docs/engine-reference/web/pixijs.md 3bca6bc9754c6dd9e3e078e775b951e2d61a17fa
Reviewed-Content-Hash: docs/engine-reference/web/threejs.md a0657198ca81ec6a97d0b5692e878256c2cce43e
review-receipts: matched no file: docs/engine-reference/web/modules/*.md
Reviewed-Content-Hash: project.yaml 234479b9af1d2dcc943df5241cd37fc527f3fbc0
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

---

### Traceability Summary
Total requirements: 54 (34 già registrati, 20 nuovi)
✅ Covered: 39
⚠️ Partial: 15
❌ Gaps: 0

Rispetto al 2026-12-05: le due lacune sono chiuse (TR-pack-format-004 da
ADR-0005; TR-attributes-005 è presentazione, costruita e descritta nel GDD 21).
Matrice completa: `requirements-traceability.md`.

### Coverage Gaps (no ADR exists)
Nessuna. Il parziale tecnico da seguire:
  ⚠️ TR-pack-format-010: pack-format.md → figure delle pedine → caricamento GLB
     Oggi: validatore (ADR-0002) e una nota in ADR-0006 decisione 6.
     ADR proprio solo se arrivano Draco/meshopt o modelli dei temi.
     Domain: Rendering · Engine Risk: MEDIUM (`GLTFLoader` r186)

### Cross-ADR Conflicts
Nessun conflitto bloccante. Tre affermazioni superate dal codice, corrette in
questa revisione:
- 🟡 ADR-0006 decisione 6 "Niente GLB per ora" contro le figure dei pack
  (2026-12-19). Aggiunto un aggiornamento datato con limiti e loader.
- 🟡 ADR-0008 decisione 6 "oggi nessuna regola usa `timeout`" contro il timer del
  quiz (GDD 34 regola 14). Aggiunto un aggiornamento datato; la decisione regge
  (il `timeout` arriva da chi tiene l'orologio).
- 🟡 ADR-0003 e `architecture.md`: le cartelle `movement/`, `players/`,
  `events/`, `triggers/`, `victory/`, `utils/` non sono nate; quelle regole
  stanno in `game/director/index.ts` (1.774 righe). Le regole di ADR-0003
  (confine headless, `index.ts` come porta, niente cicli) sono rispettate.
  `architecture.md` ora descrive la struttura reale; la dimensione del regista è
  QQ-09, debito tecnico.

Coerenze verificate: ADR-0009 dichiara la decisione 4 sostituita da ADR-0013;
ADR-0014 estende ADR-0001 e ADR-0001 rimanda ad ADR-0014; il protocollo 6 di
ADR-0014 è quello di `game/net/protocol.ts`.

### ADR Dependency Order
Dai campi "Depends On" degli ADR:
1. ADR-0001
2. ADR-0002, ADR-0003, ADR-0008 (solo da 0001 e 0003)
3. ADR-0004, ADR-0007, ADR-0006 (da 0003 e 0008)
4. ADR-0005, ADR-0011, ADR-0009, ADR-0010 (da 0001, 0006, 0008)
5. ADR-0012 → ADR-0013 → ADR-0014
Nessun ciclo, nessuna dipendenza da un ADR non Accepted.

### GDD Revision Flags
- GDD 2 `pack-format.md` AC (riga ~792): "elenca i 9 effetti noti". Gli effetti
  sono 12 (`question`, `flood`, `drain` aggiunti con quiz e coop); l'AC va letta
  come "elenca gli effetti noti". Correzione di testo, non di regola.

### Engine Compatibility Issues
- `GLTFLoader` di `three/addons/loaders/GLTFLoader.js` (r186) è usato ma non è in
  `docs/engine-reference/web/threejs.md` (QQ-11). Funziona: figure caricate negli
  e2e e provate a mano. Basso rischio; da aggiungere alla prossima verifica.
- Nessun'altra API nuova: quiz, coop e attori sono TypeScript puro nel confine
  headless (test d'architettura verde, unit 931/931).

### Architecture Document Coverage
`architecture.md` versione 4: aggiunti 34 e 35 nella mappa dei livelli, `game/net`,
`game/hash`, `server/`, le figure; tolte le cartelle mai nate; tabella ADR
0001–0014; prossimi ADR per l'Alpha (ghost, ruoli e server headless, Mode 3).
Restano fuori `control-manifest.md` (fermo ad ADR-0001–0003, QQ-10: senza
storie non blocca).

---

### Verdict: CONCERNS

Nessuna lacuna e nessun conflitto bloccante; tutti gli ADR Accepted. CONCERNS per:
15 requisiti coperti dai GDD e non da un ADR (regole di gioco, atteso), il
caricamento GLB senza ADR proprio, il regista monolitico (QQ-09), il control
manifest fermo, `GLTFLoader` fuori dalla reference.

### Required ADRs
1. Ghost e record condivisi (GDD 33) — prima del ghost, Alpha.
2. Ruoli, autorità e server headless (GDD 28; estende ADR-0009/0013) — Alpha.
3. Mode 3, carte in mano — solo se servono stato nascosto o azioni nuove.
4. Figure e modelli GLB oltre i limiti attuali (Draco/meshopt) — solo se servono.
