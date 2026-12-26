## Gate Check: Alpha → Full Vision (gate di milestone)

**Date**: 2026-12-26
**Checked by**: gate-check skill
**Tipo**: gate di milestone. Lo stage del progetto resta **Polish** (decisione dell'utente,
2026-12-25): release checklist, security audit e metadati dello store sono del gate di fase
Polish → Release.
**Config**: `workflow: standard`, `review_mode: lean`, `qa.level: standard`, `team.size: individual`.
**Build**: `master` a c8ddc60, versione 1.5.0, pagina e server pubblicati.

### Criteri della milestone: 11 su 13 chiusi
`production/milestones/milestone-3-alpha.md`: ogni casella è `[x]` o `[-]` con una decisione
scritta, tranne due.
- [?] Il gamepad del Retroid provato sul dispositivo (BUG-005): **MANUAL CHECK NEEDED**, utente
- [ ] Questo gate

### Quality Checks
- [x] Test unitari 1106/1106; tipi puliti
- [x] Browser: 187/187 offline, 28/28 online (il giro offline è sul commit prima delle cancellazioni
  dal monitor, che del gioco toccano solo un motivo di chiusura della stanza e la sua frase)
- [x] Server: 119/119 su Bun, 9/9 sul motore di Cloudflare in locale
- [x] Prestazioni automatiche 9/9
- [x] 0 desincronizzazioni in 20 partite online con spettatori ([rapporto](../qa/online-20-matches-2026-12-26.md))
- [x] Nessun bug S1 o S2 aperto; aperto BUG-005 (S3)
- [x] CI di `master` verde; prova dal vivo su pagina e server pubblicati passata ([smoke](../qa/smoke-2026-12-26.md))
- [x] GDD dell'Alpha (28, 33) con tutte le sezioni; ADR-0014 e ADR-0015 accettate
- [~] Frame rate sul Nord 2: "perfetto" secondo l'utente dopo coop e tana della volpe; nessun numero
  dopo l'arrivo dei fantasmi

### Director Panel Assessment
Panel: 2 di 4 (`workflow: standard`). Le prospettive creativa e artistica non sono state
consultate; `modes.workflow: full` (o `modes.rigor: full`) dà il panel completo.

**Technical Director: CONCERNS** — niente blocca la chiusura.
1. La CI prova solo test unitari, tipi e build; test del server e del browser girano a mano.
2. Endless (sistema 15): chi entra a metà riceve tutta la partita in un messaggio; oltre 256 kB il
   server chiude la stanza. Stima sua: circa 5000 azioni, lontano dalle partite di oggi. Serve una ADR prima.
3. Nessun numero sul telefono per i fantasmi e per il calcolo di idoneità delle sfide.
4. `architecture.md` indietro rispetto alla build; QQ-09 (dividere il regista) non decisa.
5. La prova dal vivo non era scritta nello smoke.
6. `GLTFLoader` e gli alarm dei Durable Objects mancano dalla reference del motore.

**Producer: CONCERNS** — si chiude quando il punto 1 è deciso.
1. La prova del gamepad sul Retroid: farla, o spostarla per iscritto alla Full Vision.
2. La Full Vision è ancora una bozza, con misure vecchie ("due tabelloni, sei temi") e senza una riga
   per il caricamento dei pack della community.
3. Il sistema 29 è Must Ship, ma l'utente ha detto di dubitarne.
4. Il Pilastro 2 (diverte?) non ha più un posto: si costruirebbe altro senza averlo provato con gli amici.
5. Frasi rimaste vecchie in architettura, indice dei sistemi e AC-23 della rete.
6. Il bando riconosce il browser: una finestra anonima o un altro dispositivo lo aggira.
7. Manca la `/milestone-review` prevista alla chiusura: farla o rinunciarci per iscritto.

### Blockers
Nessuno. **NOT ASSESSED** al momento del gate: il gamepad su un dispositivo vero; provato
dall'utente lo stesso giorno, vedi sotto.

### Risposte ai concerns (2026-12-26)
- TD 4 e 5, Producer 5: documenti corretti insieme a questo rapporto.
- TD 1, 2 e 3, Producer 4: scritti nella Full Vision, fra i rischi e i criteri.
- TD 6: resta, rischio basso.
- Producer 1: il gamepad provato dall'utente sul Retroid il 2026-12-26: "i comandi funzionano
  perfettamente". BUG-005 chiuso, M-08 fatta.
- Producer 3: il sistema 29 è annullato (utente, 2026-12-26).
- Producer 7: la `/milestone-review` è saltata per iscritto, perché ripeterebbe questo gate.
- Producer 2: la Full Vision si ripianifica con l'utente, come primo passo.
- Producer 6: accettato, vedi sotto.

### Verdict: CONCERNS

Chain-of-Verification: 5 domande — esito invariato. La più incerta è il gamepad: ogni prova
automatica usa un gamepad simulato, quindi BUG-005 può ancora esserci sul Retroid.

### Accepted Risks
Accettati dall'utente il 2026-12-26 ("accetto tutto ciò che c'è sopra"):
- Il divertimento (Pilastro 2) non è ancora provato con gli amici.
- Endless: il messaggio di chi entra a metà può superare 256 kB; una ADR prima del sistema 15.
- La CI non prova né il server né il gioco nel browser: quei test girano a mano.
- Nessuna misura di fluidità sul telefono con i fantasmi.
- Il bando si aggira con una finestra anonima o un altro dispositivo.

**Esito: Alpha chiusa il 2026-12-26.**
