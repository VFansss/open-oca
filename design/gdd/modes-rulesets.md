# Mode, Ruleset e libreria del pack

> **Status**: Designed — decisioni raccolte il 2026-12-07; nodo temi/eventi chiuso e sezioni scritte il 2026-12-12 (ADR-0004)
> **Author**: utente + Claude
> **Last Updated**: 2026-12-27 (regola 30: temi a caso, quattro playlist); 2026-12-13 (regola 30, playlist; seconda mappa `sprint`; chiave `time` del GDD 19)
> **Sistema**: 14 "Oca master: regole di partita e map rotation" (systems-index)
> **Priority**: da chiudere **prima della fine dell'MVP** (decisione dell'utente 2026-12-07: le milestone successive, online comprese, hanno bisogno di sapere che cosa è un gamemode e che cosa no)

## Summary

Un pack diventa una **libreria di risorse** (tabelloni, eventi, attributi, musica,
temi…) più pochi file corti che dicono che cosa si usa: il **Mode** (che cosa si
gioca) e il **Ruleset** (con quali regole). Prima della partita la ricetta si
risolve in un **Setup** concreto, salvato nel record con un **codice setup**
leggibile e reversibile.

> **Quick reference** — Layer: `Core` · Priority: `MVP` (decisione 2026-12-07) · Key deps: 2 Formato dei pack, 3 Caricamento pack, 1 Regista (ADR-0001), 31 Lobby, 32 Temi, 33 Ghost

## Overview

Oggi un pack ha un solo modo di giocare: il gioco dell'oca classico. Una
modalità GDR (più attributi, tabellone più lungo, scelte più pesanti) e varianti
come "senza regista", "tour dei temi" o "1 contro 1" non devono sporcare la
classica né costringere chi scrive un pack a ridichiarare colori, stringhe e
liste da capo.

## Decisioni prese (2026-12-07)

1. **Nomi**: **Mode** (il contenuto: che cosa si gioca) e **Ruleset** (le regole:
   come si gioca, sopra un Mode, cambiando solo alcuni parametri). Nell'interfaccia
   italiana: "Modalità" e "Regolamento".
2. **Libreria di risorse**: ogni tipo di risorsa ha la sua cartella (`boards/`,
   `tiles/`, `attributes/`, `events/`, `rules/`, `themes/`, `music/` per le
   tracce, `sfx/` per gli effetti). Un file è un insieme di risorse; indicare una
   **cartella** vuol dire "tutto ciò che c'è dentro", indicare un **file** vuol dire
   "solo quello". Niente glob.
3. **Mode e Ruleset sono file separati** (`modes/<id>.json`, `rulesets/<id>.json`)
   e **riferiscono soltanto** ciò che usano. Un Mode può estendere un Mode, un
   Ruleset un Ruleset (`extends`, con un limite di profondità; un ciclo è un
   errore).
4. **Fusione**: valori singoli e oggetti si sovrascrivono; una lista di risorse si
   sostituisce con un valore secco, si modifica con `{ "add": […], "remove": […] }`,
   si toglie con `null`.
5. **Un Ruleset cambia solo una lista chiusa di regole** (`director`,
   `max_rounds`, `exact_finish`, `dice`, `win`, `players`, …). I `triggers` restano
   del Mode: un Ruleset che riscrive i trigger è un altro gioco.
6. **Id duplicati**: due insiemi usati insieme che hanno lo stesso id di evento (o
   di casella, attributo…) sono un **errore** del validatore, non "vince l'ultimo".
7. **Ripetibilità (ADR-0001)**: Mode e Ruleset sono **ricette** (scelte casuali,
   rotazioni, cartelle). Prima della partita la lobby le **risolve** in un
   **Setup** concreto (tabellone, file di eventi esatti, attributi, tema, valori
   delle regole); le scelte casuali della ricetta si tirano col seed della
   partita. Il record salva il Setup, non la ricetta.
8. **Codice setup reversibile**, non un hash: una parte leggibile da cui si
   ricostruisce il Setup, più un'impronta corta dei soli file usati che serve
   solo a verificare che il pack sia lo stesso. Esempio:
   `openoca@1.0.0:classic:tour:japan:p4~5e3d07c2`. Serve a decidere "chi e
   come sfidare" (Ghost, sistema 33) leggendo il prefisso.
9. **Traduzioni accanto al file**: `pack.json` dichiara la lingua base;
   `events.es.json` accanto a `events.json` porta solo i testi degli stessi id
   (nessun effetto). Un id che il file base non ha, o un numero di scelte diverso,
   è un errore; una traduzione che manca cade sulla lingua base.
10. **Niente variabili nei file del pack** (nessun segnaposto come `{theme}` nei
    percorsi): troppo facile sbagliare, e apre troppa variabilità.
11. **La modalità classica resta com'è oggi**: una partita da 5–10 minuti,
    rotazione di una mappa sola (finita una partita, riparte uguale).

## Esempio di contenuto

(Allineato alle regole 19–29.)

```json
// modes/classica.json — che cosa si gioca
{
  "id": "classica",
  "name": "Classica",
  "board": "boards/classic-63.json",
  "tiles": "tiles/classic.json",
  "attributes": ["attributes/base.json"],
  "rules": "rules/classic.json",
  "events": "events/",
  "themes": "themes/"
}
```

```json
// rulesets/originale.json — con quali regole
{
  "id": "originale",
  "mode": "classica",
  "name": "Originale",
  "players": { "total": [2, 6], "humans": [1, 6], "ai": [0, 5] },
  "director": null,
  "theme": { "default": "openoca" }
}
```

```json
// rulesets/1vs1.json
{ "id": "1vs1", "name": "1 contro 1", "extends": "regista", "players": { "total": [2, 2] }, "exact_finish": false, "max_rounds": 30 }
```

## Temi ed eventi (decisione 2026-12-12)

**L'idea.** Un tema è un episodio di una serie: porta il suo aspetto, la sua
musica **e i suoi eventi** (decisione dell'utente: "ogni tema è per dire un
gioco di una serie, o un episodio di qualcosa"). La libreria resta gerarchica:
gli eventi che valgono per tutti stanno nella radice, e ogni tema dichiara che
cosa contiene.

```text
events/events.json              ← eventi comuni: id, effetti, testi base
events/events.es.json           ← traduzione: stessi id, solo testi
themes/giappone/theme.json      ← aspetto, musica
themes/giappone/events.json     ← il contenuto dell'episodio
themes/giappone/events.es.json  ← traduzione, stesso percorso
```

12. **Il tema dichiara il suo contenuto.** `themes/<id>/events.json` ha due
    tipi di voce:
    - **un evento comune, per chiave**: l'id di un evento della radice, con i
      testi del tema (titolo, testo, etichette delle scelte). Gli effetti sono
      quelli della radice;
    - **un evento del tema**: id ed effetti propri, solo in quel tema.

    Un evento comune che il tema non dichiara non esce nelle sue partite.
13. **Nessun evento si modifica.** Un tema non cambia mai gli effetti di un
    evento comune: una voce del tema con l'id di un evento della radice e con
    degli effetti è un **errore** del validatore. Un evento comune si richiama,
    non si ritocca; un evento diverso ha un id diverso (decisione 6).
14. **Ogni gruppo che la partita usa ha almeno un evento.** Vale per i gruppi
    che il Mode e il Ruleset scelti usano davvero (le caselle del tabellone, i
    trigger, il regista se c'è): per ognuno, ogni tema della partita deve avere
    almeno un evento, altrimenti è un errore. **Non è una lista fissa**: un Mode
    o un pack senza bancarotta (o senza regista) non chiede nulla per quel
    gruppo (decisione dell'utente 2026-12-12).
15. **JSON, non YAML.** Tutti i file del pack restano JSON con il parser
    rigoroso del GDD 2: un secondo formato aprirebbe altri casi d'errore.
16. **Traduzioni con lo stesso percorso** (decisione 9): `events.es.json` accanto
    a `events.json`, nella radice come nel tema; solo testi, stessi id.
17. **Il numero di eventi si vede.** Nella scelta del tema la lobby mostra quanti
    eventi ha quell'episodio (comuni dichiarati più propri), per esempio
    "Carta di riso · 25 eventi".
18. **Ripetibilità (ADR-0001).** Tema e impronta del pack bastano a sapere quali
    eventi c'erano: il codice setup contiene già il tema (decisione 8).

**Che cosa cambia rispetto al 2026-12-07.** L'opzione B ("il tema contiene i
suoi eventi"), esclusa allora perché legava aspetto e contenuto, torna con la
radice comune: il legame tra aspetto e contenuto è voluto (l'episodio), e gli
eventi comuni non si duplicano. Le opzioni 1–3 di allora decadono. Oggi i temi
di openoca riscrivono già i testi degli eventi comuni nel loro `theme.json`
(`texts.events`): con questo formato quei testi passano in
`themes/<id>/events.json`.

## Contenuto per modalità (decisione 2026-12-19, GDD 34)

19. **Il contenuto sta sotto la modalità.** Cambia la regola 12: eventi e
    domande di un tema non stanno più in `themes/<t>/`, ma in
    `modes/<mode>/<t>/` (per esempio `modes/classic/japan/events.json`,
    `modes/quiz/japan/questions.json`). `themes/<t>/` tiene aspetto e musica,
    comuni a tutte le modalità. Le regole 12–18 valgono uguali, lette con il
    nuovo percorso.
20. **Ritocchi del tema per una modalità.** `modes/<mode>/<t>/` può avere un
    `theme.json` parziale e una cartella `music/`, che si fondono sopra
    `themes/<t>/` solo in quella modalità (fusione della decisione 4): musiche
    esclusive di una modalità o di un tema senza copiare il resto.
21. **Un tema senza contenuto** per una modalità non si propone in quella
    modalità (regola 14).
22. **Migrazione.** Gli eventi di openoca passano da `themes/<t>/events.json` a
    `modes/classic/<t>/events.json`: primo passo dell'implementazione del GDD
    34, con i test verdi prima e dopo. ADR-0004 aggiornato.

## Player Fantasy

Chi gioca sceglie **che gioco** fare e **con quali regole** in due tocchi, e sa
prima di cominciare che cosa lo aspetta: "Carta di riso · 25 eventi", con il
regista o all'antica. Chi scrive un pack sente di comporre, non di ricopiare:
un Regolamento nuovo sono tre righe, un episodio nuovo è una cartella con
l'aspetto, la musica e i testi dei suoi eventi. Chi sfida un amico (Ghost,
online) legge nel codice setup che cosa si è giocato, e sa se la sfida è alla
pari.

## Detailed Design

### Core Rules

Le regole 1–18 sopra restano valide; qui diventano un formato preciso.

**19. La libreria.** Un pack (GDD 2) può avere, oltre a `pack.json`, queste
cartelle; ogni file dentro è un insieme di risorse dello stesso tipo:

| Cartella | Contiene | Forma di un file |
|---|---|---|
| `boards/` | tabelloni | come `board.json` oggi |
| `tiles/` | tipi di casella | come `tile_types.json` oggi |
| `attributes/` | attributi | come `attributes.json` oggi |
| `rules/` | regole di base | come `rules.json` oggi |
| `events/` | eventi comuni, per gruppo | come `events.json` oggi: `{ "<gruppo>": [eventi] }` |
| `themes/<id>/` | un episodio | `theme.json`, `events.json`, `music/` |
| `modes/` | Modalità | un file per Mode (regola 20) |
| `rulesets/` | Regolamenti | un file per Ruleset (regola 21) |

Un riferimento a una risorsa è un percorso relativo alla radice del pack: un
percorso che finisce con `/` è una **cartella** (tutti i `.json` dentro, non
le sottocartelle, in ordine di nome), altrimenti è un **file**. Un riferimento
può essere una stringa o una lista di stringhe. Niente glob, niente variabili
(decisioni 2 e 10).

**20. Il Mode** (`modes/<id>.json`). Campi:

| Campo | Obbligatorio | Che cosa |
|---|---|---|
| `id` | sì | uguale al nome del file |
| `name`, `description` | `name` sì | testi nella lingua base |
| `extends` | no | l'id di un altro Mode, da cui eredita i campi che non dichiara |
| `board` | sì | un file di `boards/` |
| `tiles`, `attributes`, `rules` | sì | riferimenti (regola 19) |
| `events` | sì | riferimenti a file di `events/` |
| `themes` | sì | riferimenti a cartelle di `themes/` (`"themes/"` vuol dire tutti) |

**21. Il Ruleset** (`rulesets/<id>.json`). Campi: `id`, `name`,
`description`, e **uno solo** tra `mode` (il Mode su cui gioca) e `extends`
(un altro Ruleset, di cui prende anche il Mode). Poi solo queste chiavi, la
lista chiusa della decisione 5:

| Chiave | Che cosa cambia | Vincolo |
|---|---|---|
| `players` | `{ "total": [min, max], "humans": [min, max] }` | dentro i limiti del gioco (`config.json`, `seats`), può solo stringere |
| `director` | l'oggetto `director` delle regole, oppure `null` (senza regista) | forma del GDD 10 |
| `dice`, `win`, `max_rounds`, `exact_finish`, `max_chain`, `min_lead_loops` | il valore omonimo di `rules` | forma del GDD 2 |
| `theme` | `{ "default": "<id>", "allowed": ["<id>", …] }` | solo temi del Mode |
| `time` | l'orologio della partita (GDD 19 regola 2), oppure `null` (sceglie la lobby) | forma del GDD 19; anche il Mode può avere `time` (2026-12-13) |
| `how_to_play` | un "Come si gioca" suo al posto di quello del Mode (2026-12-26) | GDD 2 regole 20b–20c |
| `ghost_challenge` | chiede una sfida a distanza: `{ "questions": N }` (5–40) oppure `true`; `null` toglie quella del padre (2026-12-26) | GDD 33, ADR-0015: con `questions` le altre chiavi di regole e `players` le decide il gioco, tranne `answer_think_seconds` |

`triggers`, `board`, `events` e gli altri campi del Mode **non** sono nel
Ruleset: una chiave fuori lista è un errore (`ruleset_key_not_allowed`).

**22. `extends`.** Un figlio eredita dal padre ciò che non dichiara, con la
fusione della decisione 4 (valori e oggetti si sovrascrivono; una lista di
riferimenti si sostituisce, si modifica con `{ "add", "remove" }`, si toglie
con `null`). Al massimo `max_extends_depth` livelli; un ciclo è un errore
(`extends_cycle`).

**23. Il Regolamento predefinito.** `pack.json` dichiara
`"play": { "ruleset": "<id>" }`: è quello che la lobby propone la prima volta.
Senza `play`, il primo Ruleset in ordine di nome.

**23b. L'ordine delle Modalità** (2026-12-25). `pack.json` può dichiarare
`"play": { "modes": ["<id>", …] }`: le Modalità si propongono in quest'ordine;
quelle non nominate seguono, per id. Un id che non c'è è l'errore `unknown_mode`
con percorso `play.modes[i]`. openoca: `classic`, `den`, `quiz`, `coop`, `sprint`,
così PvP e PvE si alternano (richiesta dell'utente).

**24. Il Mode implicito.** Un pack **senza** `modes/` (i pack piccoli e i
derivati di oggi) ha un Mode `default` e un Ruleset `default` fatti dai suoi
file in radice (`board.json`, `tile_types.json`, `attributes.json`,
`rules.json`, `events.json`, `themes/`). Così un pack di un solo gioco resta di
pochi file; un pack con `modes/` non usa più i file in radice (se ci sono, è
un avviso `root_file_unused`). Un pack con `modes/` ma senza `rulesets/` ha
un Ruleset implicito per ogni Mode, con l'id del Mode (implementazione,
2026-12-12).

**25. Il tema dichiara i suoi eventi** (regole 12–13).
`themes/<id>/events.json` ha la forma `{ "<gruppo>": [voci] }`. Una voce è:
- **un richiamo**: `{ "id": "<evento comune>" }`, con facoltativi `title`,
  `text` e `options` come **lista di etichette** (stringhe), una per scelta
  dell'evento comune. Effetti, bersaglio e numero di scelte sono quelli della
  radice; un testo che manca è quello della radice;
- **un evento proprio**: un evento completo del GDD 7 (`options` con
  `effects`), con un id che non è di nessun evento comune.

Un tema **senza** `events.json` richiama tutti gli eventi comuni del Mode con
i testi della radice (comodo per un pack piccolo e per il tema base).
Nel formato con libreria `texts.events` in `theme.json` non si scrive più:
il suo posto è `events.json`. Un tema **senza** `events.json` che ha ancora
`texts.events` (i pack di prima) è letto come prima: tutti gli eventi comuni,
con quelle parole. Avere entrambi è l'errore `theme_events_twice`
(implementazione, 2026-12-12).

**26. La risoluzione.** Prima della partita, dalla scelta della lobby
(Ruleset, tema, giocatori) si calcola il **Setup**: una funzione pura del
pack e della scelta, senza caso nell'MVP. Il Setup contiene:
- Mode e Ruleset con `extends` già applicati;
- il tabellone, i tipi di casella, gli attributi;
- le regole: quelle del Mode, sovrascritte dalle chiavi del Ruleset;
- per ogni **gruppo usato** (formula F1) gli eventi del tema scelto,
  nell'ordine in cui sono scritti nel suo `events.json` (l'ordine conta: il
  regista pesca per indice, GDD 10), con i testi già scelti;
- il tema, la sua musica, il codice setup (regola 27) e l'impronta (F2).

Il regista (GDD 1, ADR-0001) gioca il Setup, non il pack intero. Una scelta
casuale futura di una ricetta (un tema a sorte, un tour) si tira con un flusso
del seed separato da quello della partita, prima di cominciare; finisce nel
codice setup come scelta fatta.

**27. Il codice setup.** Una riga leggibile da cui il Setup si ricostruisce:

```text
<pack>@<versione>:<mode>:<ruleset>:<tema>:p<giocatori>~<impronta>
openoca@1.0.0:classica:regista:giappone:p4~5e3d07c2
```

Gli id non contengono `:`, `@` né `~` (GDD 2: `[a-z0-9_-]`), e la versione è
semver: la riga si spezza senza ambiguità. La parte prima di `~` dice **che
gioco**; l'impronta dice **con quali file**. Il record di partita (ADR-0001)
salva il codice al posto della configurazione del pack; il replay risolve di
nuovo il Setup dal pack e lo confronta con l'impronta.

**28. La lobby** (GDD 31). Sopra i giocatori: **Modalità** e **Regolamento**,
ognuno solo se c'è più di una scelta (come il menu dei pack); poi il tema, con
il numero di eventi (regola 17, formula F1). Cambiare Modalità porta al suo
Regolamento predefinito (il primo: quello del pack se è di questa Modalità,
altrimenti quello con lo stesso id della Modalità, poi gli altri per id; 2026-12-13); un tema non permesso dal Regolamento non si
vede; i limiti dei giocatori sono quelli del Regolamento.

**29. openoca nell'MVP.** Il pack del gioco passa al formato con libreria:
un Mode `classic` (il gioco di oggi) e due Ruleset, **`director`**
("Con il regista", predefinito: le regole di oggi) e **`original`**
("Originale": `director: null`). I sei temi hanno il loro `events.json` con i
testi che oggi stanno in `texts.events`. Il gioco con il Ruleset `director`
deve dare **lo stesso log di oggi** a parità di seed (prova di non
regressione, AC-01).

**30. Playlist** (2026-12-13, richiesta dell'utente: "come le playlist di un gioco
come COD"). La seconda mappa è un altro Mode con i suoi Ruleset; una **playlist**
mette in fila più partite. File `playlists/<id>.json`:

```json
{ "id": "grand-tour", "name": "Grand tour", "description": "…", "order": "sequence",
  "entries": [ { "ruleset": "sprint" }, { "ruleset": "director", "theme": "openoca" } ] }
```

- `order`: `sequence` (predefinito, l'ordine del file) o `shuffle` (in ordine
  sparso: ogni giro mescola di nuovo e non ripete per prima la partita appena
  giocata).
- `entries` (1–50): un Ruleset del pack e, se si vuole, il tema. **Senza tema la
  partita ne riceve uno a caso** (utente, 2026-12-27) tra quelli che il Ruleset
  permette: nessuno torna prima che si siano visti tutti, e mai due volte di
  fila quello sul tavolo.
- Errori: `unknown_ruleset`, `playlist_theme_not_allowed` (tema che il Ruleset
  non permette), `playlist_players_disjoint` (nessun numero di giocatori va bene
  per tutte le partite), `id_not_file_name`. I testi si traducono con
  `<file>.it.json` come gli altri.
- **Lobby:** la riga "Partita" offre "Partita singola" e le playlist del pack
  (solo se ce ne sono). Con una playlist, Modalità, Regolamento e tema spariscono
  e al loro posto c'è l'elenco delle partite ("Modalità · Regolamento", più il tema
  se il pack lo fissa) sotto "In quest'ordine, temi a caso"; i limiti dei giocatori sono quelli
  comuni a tutte. La scelta si salva con la lobby.
- **Tra una partita e l'altra:** i risultati dicono "Partita 1 di 5 · Giro completo"
  e il pulsante principale diventa "Prossima: Classica · Con il regista". Dopo
  l'ultima si ricomincia. "Torna alla lobby" chiude la playlist.
- **Online** (GDD 6): chi ospita tiene la stanza; la partita dopo (o "Nuova
  partita" senza playlist) riparte con gli stessi ospiti, che ricevono il nuovo
  record. Se un ospite manca si torna alla stanza.
- Ogni partita della playlist è una partita normale, con il suo record e il suo
  codice setup: la playlist non entra nel regista né nell'hash.

**openoca** ha la seconda mappa: il Mode **`sprint`** (`boards/sprint-40.json`,
40 caselle, `exact_finish: false`, una regola che di notte, a round alterni, può
svegliare il regista) con i Ruleset **`sprint`** e **`night-run`** ("Corsa
notturna": `extends: sprint` con l'orologio dalle 17:00 alle 23:30 in 4 minuti,
GDD 19: comincia di giorno e finisce di notte. Erano 12 minuti dalle 19:00, troppi
per una corsa breve: prova dell'utente del 2026-12-28).

Le **quattro playlist** di openoca (utente, 2026-12-27), tutte con temi a caso:

| Id | Nome | Ordine | Partite |
|---|---|---|---|
| `grand-tour` | Giro completo | in ordine | ogni Modalità una volta: `sprint`, `director`, `quiz`, `coop-all`, `den` |
| `coop-bonanza` | Coop bonanza | in ordine | solo squadra: `coop-all`, `den`, `coop-one`, `den-count` |
| `quick-mix` | Partite brevi | sparsa | `sprint`, `den`, `night-run`, `den-count` |
| `rivals` | Amici mai | in ordine | ognuno per sé: `night-run`, `quiz`, `original`, `director` |

Una Modalità nuova entra anche in `grand-tour`: un test lo ricorda
(`match-playlist.test.ts`).

### States and Transitions

| Stato | Entra quando | Esce verso |
|---|---|---|
| Libreria valida | il pack passa il GDD 2 e le regole 19–25 | Scelta |
| Scelta | la lobby ha Ruleset, tema e giocatori | Setup risolto |
| Setup risolto | la regola 26 produce il Setup e il codice | Partita (GDD 1) |
| Replay | un record arriva con un codice setup | Setup risolto, oppure rifiuto se impronta o pack non tornano |

### Interactions with Other Systems

| Sistema | Riceve da GDD 14 | Dà a GDD 14 |
|---|---|---|
| 2 Formato dei pack | le cartelle e le regole nuove del validatore | il parser, gli schemi, l'hash |
| 3 Caricamento pack | — | i derivati, che aggiungono o sostituiscono file della libreria per percorso |
| 1 Regista | il Setup | il record, che salva il codice setup |
| 31 Lobby | Modalità, Regolamenti, temi con il numero di eventi, limiti | la scelta |
| 32 Temi | gli eventi dell'episodio | aspetto e musica |
| 33 Ghost | il codice setup, per decidere chi sfidare | — |

## Formulas

### F1. Gruppi usati e numero di eventi di un tema

```text
G_used = { g | g compare in un effetto `event` di un tipo di casella del Setup }
       ∪ { t.group | t ∈ rules.triggers }
       ∪ { director.group | director ≠ null }

N(T) = Σ_{g ∈ G_used} |E_T(g)|
```

- `E_T(g)`: le voci del gruppo `g` nel tema `T` (richiami più propri; con un
  tema senza `events.json`, gli eventi comuni del gruppo).
- Intervallo: `N(T) ≥ |G_used|` per un pack valido (regola 14: almeno uno per
  gruppo); nessun massimo, oltre ai limiti di peso del GDD 3.
- Esempio, openoca con `director`: `G_used = {events, director, bankruptcy}`,
  Giappone 16 + 8 + 1 → "Carta di riso · 25 eventi". Con `original` il regista
  è `null`: `G_used = {events, bankruptcy}`, 16 + 1 → "17 eventi".

### F2. Impronta del codice setup

```text
U  = i file del pack che il Setup usa (Mode e Ruleset con i loro padri, board,
     tiles, attributes, rules, file di eventi, theme.json ed events.json del
     tema, le sue tracce; le traduzioni nella lingua del record), in ordine di
     percorso
fp = i primi `setup_fingerprint_hex` caratteri esadecimali di
     FNV-1a 64( per ogni f ∈ U: percorso(f) ‖ 0x00 ‖ byte(f) ‖ 0x00 )
```

- Byte dei testi come nell'hash del pack (ADR-0001: NFC, LF); un file audio
  conta con la sua lunghezza, come in `packHash`.
- Con 8 caratteri (32 bit) la probabilità che due insiemi diversi diano la
  stessa impronta è 2⁻³² ≈ 2,3·10⁻¹⁰ per coppia: serve a riconoscere un pack
  cambiato, non a difendersi da chi bara (lo fa l'hash completo nel record).
- Esempio: cambiare un file di un tema che non si gioca **non** cambia
  l'impronta; cambiare un testo del tema giocato sì.

## Edge Cases

- **Un Ruleset nomina un Mode che non c'è**: errore `unknown_mode`, con il file.
- **`mode` ed `extends` insieme, o nessuno dei due**: errore `ruleset_needs_one_parent`.
- **`extends` oltre `max_extends_depth` o in ciclo**: errore `extends_too_deep`
  o `extends_cycle`, con la catena.
- **Un riferimento a una cartella vuota o a un file che non c'è**: errore
  `missing_resource` (una cartella vuota non dà "niente", è quasi sempre uno sbaglio).
- **Due file di eventi usati insieme con lo stesso id**, anche in gruppi
  diversi: errore `duplicate_id` (decisione 6).
- **Un richiamo a un id che non è tra gli eventi comuni del Mode**: errore
  `unknown_common_event`. Il richiamo sta in un gruppo diverso da quello
  dell'evento comune: errore `common_event_wrong_group`.
- **Un richiamo con `effects`, o con `options` fatte di oggetti**: errore
  `theme_event_changes_common` (regola 13).
- **Un richiamo con un numero di etichette diverso dal numero di scelte**:
  errore `option_count_mismatch`, come per le traduzioni.
- **Un gruppo usato senza eventi in un tema** (F1): errore `empty_group` con
  tema e gruppo. Un gruppo che nessuno usa può mancare: nessun errore
  (decisione dell'utente 2026-12-12: un pack senza bancarotta non chiede nulla).
- **Un tema ha eventi per un gruppo non usato**: avviso `unused_group`; si
  contano solo i gruppi usati.
- **`theme.allowed` vuoto, o con un tema che il Mode non ha**: errore
  `theme_not_in_mode`. `theme.default` fuori da `allowed`: stesso errore.
- **`players` del Ruleset fuori dai limiti del gioco, o con min > max**:
  errore `players_out_of_range`; l'intervallo umani dentro quello totale.
- **Il Regolamento salvato nella lobby non c'è più** (pack cambiato): la
  lobby torna al predefinito, come per un tema sparito (GDD 31, regola 11).
- **Un record con un codice setup di un pack che non c'è, o di un'altra
  versione**: il replay rifiuta e nomina pack e versione (come AC-10 del GDD 3).
  Stessa versione ma impronta diversa: rifiuta con `setup_fingerprint_mismatch`.
- **Un pack con `modes/` e anche i file in radice**: i file in radice non
  entrano in nessun Setup; avviso `root_file_unused` (regola 24).
- **Un derivato** (GDD 3) che aggiunge un Ruleset a un base con libreria: il
  Ruleset nuovo vede i Mode del base; i file si fondono per percorso come oggi.

## Dependencies

**A monte:** 2 Formato dei pack (la struttura cambia), 3 Caricamento pack (i pack
derivati aggiungono risorse, Mode e Ruleset), 1 Regista (il record della partita
salva il Setup; ADR-0001), 7 Eventi e carte (forma di un evento), 10 Trigger
(gruppi usati).

**A valle:** 31 Lobby (Modalità → Regolamento → opzioni), 32 Temi (gli eventi
dell'episodio), 23 Audio (la musica come risorsa), 5 Localizzazione
(`<file>.<lingua>.json`), 33 Ghost (sfide per codice setup), 6 Rete.

**Architettura:** [ADR-0004](../../docs/architecture/adr-0004-pack-library-modes-rulesets.md).

## Tuning Knobs

| Knob | Dove | Valore | Intervallo sicuro | Che cosa cambia |
|---|---|---|---|---|
| `max_extends_depth` | costante del validatore (come `MAX_DERIVED_LEVELS`) | 3 | 1–5 | quanto si può stratificare un Mode o un Ruleset; più alto = errori più difficili da leggere |
| `setup_fingerprint_hex` | costante del codice setup | 8 | 8–16 | lunghezza dell'impronta; più corta di 8 confonde pack diversi, più lunga allunga il codice senza vantaggio per il Ghost |
| `play.ruleset` | `pack.json` | `director` per openoca | un Ruleset del pack | il Regolamento proposto la prima volta |
| `play.modes` | `pack.json` | `classic, den, quiz, coop, sprint` per openoca | Mode del pack | l'ordine nel primo passo della lobby (regola 23b) |
| `players`, `theme` di un Ruleset | `rulesets/<id>.json` | — | dentro i limiti del gioco e i temi del Mode | per chi scrive un pack, non per il giocatore |

## Acceptance Criteria

- **AC-01** — **GIVEN** openoca nel formato con libreria e il Ruleset
  `director`, **WHEN** si gioca il record fisso con seed 7, **THEN** il log è
  identico a quello del formato di oggi (stesso hash finale; l'hash del pack
  cambia e si fissa di nuovo).
- **AC-02** — **GIVEN** il Ruleset `original`, **WHEN** si gioca una partita,
  **THEN** nessuna voce del log ha gruppo `director` e la lobby mostra per
  Giappone "17 eventi".
- **AC-03** — **GIVEN** la lobby di openoca, **WHEN** si apre, **THEN** c'è il
  Regolamento con "Con il regista" scelto e "Originale" disponibile, e il tema
  mostra "· 25 eventi". Dal 2026-12-13 c'è anche la Modalità (Classica e Sprint,
  con Classica scelta); prima, con una Modalità sola, non si vedeva.
  Dal 2026-12-13 (GDD 31 regola 1b) Modalità e Regolamento si scelgono nel primo
  passo, come pillole con i Regolamenti per figli; la lobby mostra la scelta con
  "Cambia".
- **AC-04** — **GIVEN** un tema con un richiamo che porta `effects`, **WHEN** si
  valida, **THEN** errore `theme_event_changes_common` con file e percorso.
- **AC-05** — **GIVEN** un pack senza gruppo `bankruptcy` e senza trigger che
  lo usano, **WHEN** si valida, **THEN** nessun errore per quel gruppo;
  **GIVEN** un trigger che lo usa e un tema senza eventi lì, **THEN** errore
  `empty_group` con tema e gruppo.
- **AC-06** — **GIVEN** un Ruleset con `triggers`, **WHEN** si valida, **THEN**
  errore `ruleset_key_not_allowed`.
- **AC-07** — **GIVEN** Ruleset A `extends` B e B `extends` A, **WHEN** si
  valida, **THEN** errore `extends_cycle` con la catena; quattro livelli
  danno `extends_too_deep`.
- **AC-08** — **GIVEN** un Setup, **WHEN** si scrive il codice e lo si rilegge,
  **THEN** si ottiene la stessa scelta (round trip per ogni combinazione di
  openoca: 2 Ruleset × 6 temi × 2–6 giocatori).
- **AC-09** — **GIVEN** openoca, **WHEN** cambia `theme.json` di Spazio,
  **THEN** l'impronta di un Setup con Giappone non cambia e quella con Spazio
  sì.
- **AC-10** — **GIVEN** un record con impronta diversa da quella del pack
  caricato, **WHEN** si fa il replay, **THEN** rifiuta con
  `setup_fingerprint_mismatch`.
- **AC-11** — **GIVEN** un pack senza `modes/` (i fixture dei test di oggi),
  **WHEN** si valida e si gioca, **THEN** ha il Mode e il Ruleset `default` e
  si gioca come prima.
- **AC-12** — **GIVEN** un tema senza `events.json`, **WHEN** si risolve il
  Setup, **THEN** ha tutti gli eventi comuni del Mode con i testi della radice.
- **AC-13** — **GIVEN** la validazione di openoca nel formato nuovo, **WHEN** si
  misura, **THEN** resta sotto `pack_validation_budget_ms` (100 ms, GDD 2).
- **AC-14** — **GIVEN** una playlist con un Ruleset che non c'è, un tema non
  permesso, giocatori senza intersezione o un id sbagliato, **WHEN** si valida,
  **THEN** un errore per ciascuno al suo percorso (`playlists.test.ts`).
- **AC-15** — **GIVEN** la lobby di openoca, **WHEN** si sceglie "Grand tour",
  **THEN** compaiono le cinque partite in ordine e spariscono Regolamento e
  tema; Gioca avvia la prima (`playlist.spec.ts`).
- **AC-16** — **GIVEN** la fine della prima partita della playlist, **WHEN**
  si preme "Prossima: Classica · Con il regista", **THEN** parte la classica su 63
  caselle con un altro tema; "Torna alla lobby" chiude la playlist
  (`playlist.spec.ts`).
- **AC-17** — **GIVEN** una playlist sparsa e un seed fisso, **WHEN** si gioca
  più giri, **THEN** ogni giro ha tutte le partite e mai la stessa due volte di
  fila (`match-playlist.test.ts`).
- **AC-17b** — **GIVEN** una playlist senza temi, **WHEN** si gioca più giri,
  **THEN** ogni tema esce una volta prima che uno torni, mai due volte di fila; un
  tema fissato dal pack resta quello (`match-playlist.test.ts`).
- **AC-18** — **GIVEN** openoca con la seconda mappa, **WHEN** si giocano le
  partite di controllo con seed 1–20, **THEN** le voci del log (senza hash) sono
  identiche a prima; cambia solo l'hash del pack, fissato di nuovo.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| ~~Temi ed eventi: opzione 1, 2 o 3~~ Chiusa 2026-12-12: il tema porta i suoi eventi, con la radice comune (regole 12–18) | utente | — |
| ~~Formato esatto del codice setup~~ Chiusa con l'ADR-0004: regola 27 (le scelte della lobby nel codice sono solo Ruleset, tema e numero di giocatori; nomi, livelli dell'IA e turbo no, perché non cambiano che gioco si fa) | utente + Claude | — |
| Le stringhe inline `{ "it": …, "en": … }` restano per i campi corti o si passa solo ai file `.<lingua>.json`? **Proposta**: restano, solo nella radice e in `pack.json`, finché la localizzazione (GDD 5) non sceglie; i file del tema e le traduzioni usano solo `.<lingua>.json` | utente | con il GDD 5 |
| ~~Rotazioni ("tour dei temi", map rotation): campo del Mode o del Ruleset?~~ Chiusa 2026-12-13: né l'uno né l'altro, un file a parte, la playlist (regola 30) | utente + Claude | — |
