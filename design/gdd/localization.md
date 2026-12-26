# Localizzazione dei testi

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-26
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 3 "Le regole vivono nei pack", 5 "Il motore serve ogni versione"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Ogni parola che il giocatore legge arriva da una tabella per lingua, mai dal
codice: le stringhe del gioco da `data/ui_strings_<lingua>.json` e
`data/pack_problems_<lingua>.json`, quelle di caselle ed eventi dal pack, nella
forma **Testo** definita dal GDD 2 (regole 3 e 3b). La lingua base è l'inglese;
l'italiano è una traduzione (decisione 2026-12-12). Il sistema sceglie la lingua, riempie i segnaposto,
gestisce singolare e plurale e garantisce che nessun testo (del pack o scritto da
un giocatore) venga mai interpretato come HTML.

> **Quick reference** — Layer: `Foundation` · Priority: `MVP` · Key deps: `2 Formato dei pack, 25 Impostazioni`

## Overview

Il gioco ha due fonti di testo. Le **stringhe del gioco** (pulsanti, messaggi
della partita, errori del pack) appartengono al motore: stanno in tabelle JSON per
lingua, con una chiave stabile e segnaposto `{nome}`. I **testi del pack** (nomi
delle caselle, titoli e testi degli eventi, etichette delle scelte, nomi dei
temi) appartengono a chi ha scritto il pack: sono una stringa nella lingua di
default del pack oppure un oggetto `{ "it": "…", "en": "…" }`. La Localizzazione
decide quale lingua mostrare, come cadere su un'altra quando una traduzione manca
e come trattare i valori inseriti nei testi. Il gioco è scritto in inglese e
l'MVP esce in inglese e in italiano (decisione 2026-12-12: si lavora in inglese,
l'italiano sta in file `_it` / `.it.json`); un'altra lingua è un file in più,
senza toccare il codice.

## Detailed Design

### Core Rules

**1. Lingua corrente.** All'avvio la lingua è, nell'ordine:
1. quella scelta nelle Impostazioni (GDD 25), se il gioco ha la sua tabella;
2. altrimenti la lingua del browser (le prime due lettere di
   `navigator.language`), se il gioco ha la sua tabella;
3. altrimenti la **lingua base del gioco**, `en` (fino al 2026-12-12 era `it`).

La lingua si legge in `ui/` o `main.ts` e si passa a `game/` come parametro:
`game/` non legge il browser (ADR-0003). Cambiarla in partita ridisegna i testi
ma non cambia il log né la partita.

**1b. La scelta** (richiesta dell'utente 2026-12-26: "il browser ce l'ho in inglese, ma
magari voglio giocare in altro"). In cima alle Opzioni (GDD 22 regola 5d) la sezione
"Lingua", con un mappamondo per chi non legge la lingua a schermo, ha un elenco:
- **"Come il browser (Italiano)"**, il default: vale la regola 1 senza lingua scelta, e tra
  parentesi c'è la lingua che ne esce;
- una voce per ogni lingua che ha una tabella, **con il nome che la lingua dà a sé stessa**
  ("English", "Italiano"): sta nella tabella, chiave `language_name`, così una lingua nuova
  porta anche la sua voce.

La scelta vale **subito**, senza ricaricare la pagina, anche dalle Opzioni aperte in pausa
su una partita: si riscrivono i pulsanti, i pannelli, la carta o la mano sul tavolo, la
timeline e tutto il registro eventi, dalla prima riga. La partita va avanti com'era. Un
messaggio di passaggio in alto in quel momento si toglie, non si traduce. In rete ognuno ha
la sua lingua: la scelta non passa agli altri.

I **nomi dati dal gioco** seguono la lingua: il posto "Tu" (che resta riconosciuto anche se
fu salvato in un'altra lingua) e i nomi dei personaggi (GDD 31 regola 3b), dalla lobby in
poi. I giocatori di una partita già iniziata tengono il nome con cui sono partiti, uguale su
tutti gli schermi (regola 9); un nome scritto da qualcuno non cambia mai.

**2. Tabelle del gioco.** Una tabella è un file `data/ui_strings_<lingua>.json`
(chiave → testo) più `data/pack_problems_<lingua>.json`. La tabella **base**
(`en`) contiene ogni chiave che il codice usa: un test lo verifica. La tabella
italiana (`it`) ha le stesse chiavi e gli stessi segnaposto della base: un test
lo verifica; una lingua futura può essere parziale. Una stringa nuova si scrive
prima in inglese, poi in italiano.

**3. Ricerca di una stringa del gioco.** `t(chiave, valori)` cerca la chiave
nella tabella corrente; se manca, nella tabella base. Se manca anche lì è un
errore di programmazione: in sviluppo e nei test il traduttore solleva un errore
(un buco deve essere rumoroso), in produzione mostra la chiave stessa e
continua.

**4. Segnaposto.** Un segnaposto è `{nome}` con `nome` fatto di lettere, cifre e
`_`. Ogni segnaposto di una stringa del gioco deve avere un valore: un valore
mancante è un errore di programmazione (come la regola 3). I valori si
inseriscono come **testo semplice**, mai come HTML (regola 7).

**5. Singolare e plurale.** Una stringa che dipende da un numero ha due chiavi,
`<chiave>_one` e `<chiave>_many`, e il codice sceglie con la regola del plurale
della lingua (Formule). Esempio: `event_skip_next_one` "{name} salterà un turno",
`event_skip_next_many` "{name} salterà {turns} turni".

**6. Testi del pack.** Un Testo del pack (GDD 2, regola 3) si legge così:
- una stringa: è nella lingua di default del pack e si mostra com'è;
- un oggetto: si mostra la lingua corrente se c'è, altrimenti la lingua di
  default del pack (che il validatore garantisce presente).

Nell'MVP i testi del pack **non hanno segnaposto**: `{` e `}` si mostrano come
sono. Il validatore segnala con un **avviso** `text_braces` un testo che contiene
`{parola}`, perché probabilmente l'autore si aspettava una sostituzione che non
avviene. Il motore compone i testi del pack dentro le proprie frasi (per esempio
`event_tile` "{name} — {title}: {text}"): è il gioco a dire chi, il pack dice
cosa.

**7. Mai HTML.** I testi del pack, i nomi dei giocatori e ogni valore inserito in
un segnaposto si mostrano come testo semplice: l'interfaccia li inserisce con
`textContent` o li fa passare per `esc()` prima di comporre HTML. Un nome come
`<b>Ugo</b>` si legge tale e quale.

**8. Messaggi d'errore del pack.** Il validatore restituisce problemi con `code`
e `params` stabili; il `message` si costruisce da `data/pack_problems.json` nella
lingua del giocatore, con ricaduta sulla base `en`, poi sul codice stesso (ADR-0002).
Nessun messaggio di una libreria (Zod, il browser) arriva a schermo.

**9. Cosa non si traduce.** I nomi dei giocatori, gli id (di pack, caselle,
eventi, attributi) e i codici dei problemi. I numeri si mostrano come cifre
arabe senza separatore delle migliaia (nell'MVP sono interi piccoli: caselle,
soldi, round).

### States and Transitions

Il sistema non ha stati di partita. Ha un solo valore, la lingua corrente, che
cambia solo:

| Da | Evento | A |
|---|---|---|
| (avvio) | regola 1 | lingua scelta, del browser o `en` |
| lingua A | il giocatore sceglie B nelle Opzioni | lingua B; HUD e schermate si ridisegnano (regola 1b) |
| lingua scelta | il giocatore sceglie "Come il browser" | lingua del browser, o `en` |
| lingua A | si sceglie B senza tabella | resta A (l'opzione non viene offerta) |

### Interactions with Other Systems

| Sistema | Riceve da questo sistema | Gli fornisce |
|---|---|---|
| 2 Formato dei pack | regola dei segnaposto (nessuno nell'MVP) e l'avviso `text_braces` | il tipo Testo, `default_language`, la regola "la lingua di default c'è sempre" |
| 3 Caricamento e override | — | i pack derivati che portano solo traduzioni (sovrascrivono i Testi) |
| 20 Timeline, 21 HUD, 22 Schermate, 31 Lobby | `t()`, la lingua corrente, `textIn()` per i testi del pack | le chiavi che usano |
| 25 Impostazioni | l'elenco delle lingue disponibili | la lingua scelta dal giocatore |
| 1 Regista | — | nulla: il log contiene id e numeri, mai frasi; la frase la compone `ui/describe.ts` |

## Formulas

**Regola del plurale.** Per una stringa con conteggio `n`:

`forma(n, lingua) = "one" se n = 1, altrimenti "many"` — per `it` e `en`.

| Variabile | Significato | Valori |
|---|---|---|
| `n` | il numero che la frase conta (turni, caselle, valori nascosti) | intero ≥ 0 |
| `lingua` | lingua corrente | codice di due lettere con una tabella |

Esempi: `n = 1` → `_one`; `n = 0` → `_many` ("salterà 0 turni" non si mostra mai:
il motore non emette un salto di 0 turni); `n = 3` → `_many`. Una lingua con
regole diverse (per esempio il polacco) aggiunge le sue forme quando arriva la
sua tabella; la regola si sceglie per lingua, non per chiave.

## Edge Cases

- **Se la tabella corrente non ha una chiave**: si usa quella della base `en`;
  il test delle tabelle elenca le chiavi mancanti di ogni lingua come avviso.
- **Se la base `en` non ha una chiave usata dal codice**: il test delle tabelle
  fallisce; in produzione si mostra la chiave.
- **Se un segnaposto di una stringa del gioco non ha valore**: errore in sviluppo
  e nei test; in produzione resta `{nome}` com'è.
- **Se un valore contiene `{altro}`** (per esempio un giocatore si chiama
  `{name}`): si inserisce com'è, senza una seconda sostituzione.
- **Se un testo del pack ha `{parola}`**: si mostra com'è, avviso `text_braces`
  al caricamento.
- **Se un Testo in forma oggetto ha la lingua corrente vuota** (`"en": ""`) e il
  campo è obbligatorio: è il validatore a rifiutarlo (GDD 2, `blank_text`); se il
  campo è facoltativo si mostra il testo vuoto, cioè niente.
- **Se il browser chiede una lingua che il gioco non ha** (`de`): si usa `en`;
  i testi del pack seguono la stessa lingua corrente e cadono sulla lingua di
  default del pack.
- **Se il pack ha una lingua di default che il gioco non ha** (un pack tutto in
  tedesco): il pack si gioca; i suoi testi si mostrano in tedesco dentro le frasi
  italiane del gioco. È accettato.
- **Se un nome di giocatore o un testo del pack contiene `<`, `&` o `"`**: si
  vede il carattere, nessun elemento HTML nasce (regola 7).
- **Se un testo è molto lungo**: la localizzazione non taglia; tagliano i
  componenti (HUD, timeline) con ellissi, e il validatore limita i parametri dei
  problemi a 80 caratteri (GDD 2).

## Dependencies

**A monte**
- **2 Formato dei pack** (forte): il tipo Testo e `default_language`.
- **25 Impostazioni e profilo locale** (debole): la lingua scelta; senza, quella del
  browser o `en`.

**A valle** (usano questo sistema): 3 Caricamento e override (pack di sole
traduzioni), 20 Timeline, 21 HUD, 22 Schermate e menu, 30 Ritmo di presentazione
(il tempo di lettura conta le parole del testo **nella lingua mostrata**), 31
Lobby, 32 Temi (nomi dei temi).

**Interfacce**
- `Translator.t(key, vars)`, `Translator.has(key)` e `Translator.speak(tabella)`, che cambia
  la lingua da lì in poi, in `src/game/i18n`; `languageName(lingua)` per l'elenco.
- `textIn(text, lingua, linguaDefault)` in `src/game/pack`.
- `problemMessage(code, params, lingua)` in `src/game/pack/problems.ts`.

## UI Requirements

Nessuna schermata propria: l'elenco delle lingue è la prima sezione delle Opzioni (regola
1b, GDD 22 regola 5d). Si usa con dito, mouse, tastiera e gamepad come gli altri elenchi; su
un telefono stretto, o con il testo al 150 %, va sotto la sua etichetta.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 6 | [pack-format.md](pack-format.md), regola 3 "Testo" | tipo Testo, lingua di default, `blank_text` |
| Regola 8 | [pack-format.md](pack-format.md), regola 10; ADR-0002 | `code`, `params`, limite di 80 caratteri |
| Regola 1 | ADR-0003 | `game/` non legge il browser |
| Dipendenze | GDD 30 ([presentation-pacing.md](presentation-pacing.md)) | tempo di lettura = parole del testo mostrato |

## Acceptance Criteria

- **AC-01** — **GIVEN** nessuna lingua nelle Impostazioni e il browser in `de`,
  **WHEN** il gioco si avvia, **THEN** i pulsanti sono in inglese ("Roll the
  die").
- **AC-02** — **GIVEN** la tabella base `en`, **WHEN** il test delle tabelle
  cerca ogni chiave usata dal codice (`t('…')`), **THEN** tutte esistono; una
  chiave tolta dalla tabella fa fallire il test.
- **AC-03** — **GIVEN** una tabella `it` senza la chiave `roll`, **WHEN** la
  lingua è `it` e si chiede `t('roll')`, **THEN** si ottiene "Roll the die"
  (base `en`; fino al 2026-12-12 l'esempio era rovesciato, con base `it`).
- **AC-04** — **GIVEN** la stringa "{name} tira {total}", **WHEN** si chiede con
  `name = "Bruna"` e senza `total`, **THEN** nei test il traduttore solleva un
  errore che nomina la chiave e `{total}`.
- **AC-05** — **GIVEN** `event_skip_next_one` e `event_skip_next_many`, **WHEN** un
  effetto fa saltare 1 turno e poi 3 turni, **THEN** si leggono "Bruna salterà un
  turno" e "Bruna salterà 3 turni".
- **AC-06** — **GIVEN** un titolo `{ "it": "Temporale", "en": "Storm" }` con lingua
  di default `it`, **WHEN** la lingua corrente è `de`, **THEN** si legge
  "Temporale"; con `en` si legge "Storm".
- **AC-07** — **GIVEN** un giocatore di nome `<b>Ugo</b>`, **WHEN** tira il dado,
  **THEN** il messaggio mostra `<b>Ugo</b> tira 4` come testo, e nel DOM non c'è
  alcun elemento `<b>` dentro il messaggio, la riga del giocatore o la timeline.
- **AC-08** — **GIVEN** un evento il cui testo contiene `{name}`, **WHEN** il pack
  si valida, **THEN** c'è un avviso `text_braces` con file e percorso, il pack si
  gioca e il testo mostra `{name}` com'è.
- **AC-09** — **GIVEN** un pack con un errore, **WHEN** si apre la schermata
  d'errore, **THEN** ogni riga è il messaggio di `pack_problems_<lingua>.json`
  nella lingua corrente, e nessuna contiene testo inglese di Zod.
- **AC-11** (2026-12-12) — **GIVEN** un browser in italiano e nessuna lingua
  salvata, **WHEN** si apre la lobby, **THEN** pulsanti, Regolamento e temi sono
  in italiano (tabelle `_it` e file `.it.json` del pack); **GIVEN** un browser in
  tedesco, **THEN** tutto è in inglese.
- **AC-12** (2026-12-26) — **GIVEN** un browser in inglese e nessuna lingua salvata, **WHEN**
  si aprono le Opzioni, **THEN** l'elenco della lingua è su "Like the browser (English)" e
  offre "English" e "Italiano"; tornando a quella voce dopo una scelta, la lingua salvata è
  `null` e i testi sono di nuovo in inglese. *(e2e `language.spec.ts`)*
- **AC-13** (2026-12-26) — **GIVEN** una partita (Classica, quiz, La tana della volpe, coop) con
  una carta, una domanda o una mano sul tavolo, **WHEN** in pausa si sceglie "Italiano",
  **THEN** ogni testo a schermo, letto o annunciato, registro compreso, è identico a quello
  della stessa partita giocata in italiano dall'inizio, e il log della partita è lo stesso.
  *(e2e `language.spec.ts`, screenshot `language-*-2026-12-26.png`)*
- **AC-14** (2026-12-26) — **GIVEN** la lobby con "You", un'IA col nome del suo personaggio e
  una chiamata "Zia Carla", **WHEN** si sceglie "Italiano", **THEN** la lobby mostra "Tu", il
  nome del personaggio in italiano e "Zia Carla". *(e2e `language.spec.ts`)*
- **AC-10** — **GIVEN** un giocatore chiamato `{total}`, **WHEN** tira 4, **THEN**
  il messaggio è "{total} tira 4" (nessuna seconda sostituzione).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Quale seconda lingua dopo l'italiano (inglese?) e chi la traduce | utente | prima della Vertical Slice |
| ADR-0007 (formato delle tabelle) serve ancora, o basta questo GDD? Le tabelle sono JSON piatti già in uso | technical-director | alla prossima `/architecture-review` |
| Segnaposto nei testi del pack (per esempio `{player}` per il giocatore colpito): utili per gli eventi "a tutti"? | game-designer | dopo un playtest con eventi scritti da terzi |
