# Temi e aspetto

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-19
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 3 "Le regole vivono nei pack"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Un tema è l'aspetto di un pack: colori dei giocatori, colori
del tavolo, del tabellone, dell'interfaccia e del regista, e più avanti modelli,
materiali e luci. Sta in `themes/<id>/theme.json` dentro il pack; un pack ne ha
almeno uno, la lobby sceglie quale. Le regole non cambiano mai con il tema. Il
validatore controlla i colori con i numeri dell'art bible, così ogni tema resta
leggibile.

> **Quick reference** — Layer: `Presentation` · Priority: `MVP` · Key deps: `2 Formato dei pack, 3 Caricamento pack, 25 Impostazioni, 26 Pipeline degli asset`

## Overview

L'art bible (§1, "Cosa può cambiare un tema") separa ciò che è identità del
gioco (la cornice del diorama, la priorità di lettura, il grigio del regista,
il contrasto minimo) da ciò che un tema può cambiare (palette, materiali,
modelli, luce, ambiente). Questo GDD trasforma quella separazione in un file:
ogni cosa che un tema può cambiare ha una chiave in `theme.json`, e ciò che non
può cambiare non ha chiave.

## Detailed Design

### Core Rules

**1. Dove sta.** `themes/<id>/theme.json`, con gli asset del tema nelle
sottocartelle (`models/`, `textures/`, GDD 26). L'id è il nome della cartella.
Il default della lobby è il tema con lo stesso id del pack; se non c'è, il
primo in ordine di id. In lobby il default viene primo, poi gli altri per id
(`themeOrder`, `src/play/match-setup.ts`; decisione 2026-12-07: aggiungere temi
non cambia il default). Prima di tutti c'è **Casuale**, che è la scelta di partenza
(2026-12-25): pesca uno di questi temi a ogni partita (GDD 31 regola 7).

**2. Schema MVP.** `{ name, colors }`, con `name` testo del pack (GDD 5) e
`colors`:

| Chiave | Che cosa colora | openoca |
|---|---|---|
| `players` | 12 `{ color }`, uno per posto (GDD 13) | art bible §4c |
| `variant_ink` | l'inchiostro della variante scura di ogni colore | `#2b2433` |
| `table_frame` | il tavolo-cornice del diorama | `#2d1c12` |
| `tile_plain` | tabellone e casella semplice | `#f3e7cf` |
| `panel_light` | pannelli chiari dell'interfaccia | art bible §4e |
| `background` | lo sfondo dietro il tavolo | art bible §4a |
| `director` | il grigio del regista (timeline, card) | art bible §4b |
| `forced_dark_sky` | il cielo di giorno con l'interfaccia scura forzata | art bible §4d |
| `dark` | `true` per un tema scuro (caselle scure) | assente |
| `ground` | il prato intorno al tavolo (facoltativo; assente = il prato dell'art bible `#b9d9a1`) | assente |
| `table` | il tavolo sotto il tabellone (facoltativo; assente = il legno `#dccaa6`) | assente |

Le chiavi sono quelle del GDD 2 (regola 9): questo GDD può aggiungerne, mai
rinominarle.

**2b. L'aspetto dei gruppi di eventi** (decisione dell'utente 2026-12-06,
cross-review C-3). Il pack **non deve** dichiarare nulla: il core ha un aspetto
di default per ogni gruppo (`config.json` `event_groups`: `default` stella,
`events` "?" `#7a55c8`, `director` stella, `bankruptcy` moneta rotta `#c8372d`;
il colore mancante è il `director` del tema; il nome viene dalle stringhe
`group_<id>`, poi `group_default`). Un tema **può** sostituire o aggiungere,
campo per campo, con `event_groups: { <gruppo>: { icon?, color?, label? } }`:

| Campo | Valore | Controllo del validatore |
|---|---|---|
| `icon` | un nome del catalogo del motore: `star`, `chance`, `bankrupt`, `fox` (GDD 36) | sconosciuto → errore `event_group_icon_unknown` |
| `color` | `#rrggbb` | contrasto ≥ 3 con `panel_light` |
| `label` | testo del pack (GDD 5) | come ogni testo |

Le icone sono **nomi**, mai SVG del pack: un pack non porta grafica eseguibile
(anti-pilastro "niente script nei pack"). Un gruppo che `events.json` non usa è
un avviso (`event_group_unknown`). L'ordine è: campo del tema → aspetto del core
per quel gruppo → `default` del core (`src/ui/group-look.ts`).

**3. Controlli.** Il validatore del pack (GDD 2, Formulas D2–D6) applica a ogni
tema: luminosità e saturazione dei colori dei giocatori, distanza tra due
colori dei giocatori, contrasto della variante scura con caselle e pannelli,
contrasto del tavolo con tabellone e sfondo, il grigio del regista, la
luminosità delle caselle (chiare ≥ 75 o scure ≤ 30), il tetto del cielo. Un
tema che non passa è un errore del pack.

**4. Simboli.** Tolti (decisione dell'utente del 2026-12-19: "solo colore"): un giocatore si riconosce solo dal colore. Una
chiave `symbol` in `players` è un errore di chiave sconosciuta (GDD 2, regola 3).

**4b. Le pedine di openoca sono sempre le stesse** (decisione dell'utente
2026-12-07). Nel pack `openoca` ogni tema ha i 12 colori e
`variant_ink` del Diorama pastello, nello stesso ordine: Tu è sempre rossa
col cuore, Bruna blu, Ottavio oliva, Gemma verde, e così via. Un personaggio
si riconosce da una partita all'altra qualunque sia il tema. Il formato lo
permette ancora a un pack custom (un tema può dare altri colori). Dal
2026-12-19 un pack può portare figure proprie (GDD 2, regola 13; GDD 13,
regola 7); la scelta del proprio colore arriverà con la nuova scelta dei
personaggi (Open Questions). In un tema scuro (`dark: true`) il colore di ogni pedina si
misura contro le caselle scure (`tile_plain`, ≥ 3:1), su cui la pedina sta; la
cornice chiara e la variante scura contro le caselle si misurano solo nei temi
chiari (GDD 2, D2).

**5. Variante scura.** Ogni colore di giocatore ha una variante scura calcolata
(GDD 2, D4), usata per testi e bordi su fondo chiaro. Non si scrive nel tema.

**6. Un tema cambia tutto tranne i personaggi** (richiesta dell'utente
2026-12-07: "deve sembrare quasi un gioco nuovo"). Cambia il paesaggio, il
tavolo e le caselle, le luci di giorno e di notte, i bagliori (regola 10),
l'interfaccia (regola 11) e le parole del gioco: eventi, caselle, valuta, nomi
dei gruppi di eventi (regola 12, regola 2b). Non cambia le sagome delle pedine
né le figure di un pack (GDD 13, regola 7), né le regole. Senza `scene`, `ui` e `texts` un tema è il diorama
pastello dell'art bible con i suoi colori dei giocatori.

**7. Cambio di tema.** In lobby cambia subito il tavolo e l'interfaccia; i
colori dei posti cambiano solo con un tema che ha colori propri (un pack custom:
regola 4b; GDD 31). In
partita il tema non cambia.

**8. Interfaccia chiara e scura.** L'impostazione `ui_theme` (GDD 25) è `auto`,
`light` o `dark`. `auto` segue l'ora della scena (art bible §2; nell'MVP, senza
ciclo giorno/notte, segue `prefers-color-scheme`). Il passaggio dura almeno 400
ms. Si sceglie con l'interruttore sole/luna nel menu principale e nel menu di
pausa (richiesta dell'utente 2026-12-07; non in lobby): il sole dice chiaro, la
luna scuro, e premerlo passa all'altro e lo salva. Finché non lo si preme vale
`auto`. **La luna porta la scena alla notte** (decisione 2026-12-07): cielo,
nebbia, luci e bagliori passano alla `scene.night` del tema in
`night_fade_seconds` (0,6 s; `config_timing.json`), subito con
`prefers-reduced-motion`. Un tema senza `night` ha una notte di luna con il
cielo `forced_dark_sky`.

**9. Che cosa un tema non può cambiare.** Le regole e gli effetti (un testo
cambia le parole, mai i numeri: chi scrive il tema tiene gli stessi numeri del
pack), le sagome delle pedine, i tempi (GDD 30), la cornice del diorama su superficie opaca, la
priorità di lettura (percorso, pedine, colori dei giocatori), il primo piano
riservato agli eventi, il grigio del regista come solo colore neutro della
timeline, il budget di prestazioni (GDD 27).

**10. Scena** (`scene`, facoltativa). `decor`: il paesaggio, un nome del
catalogo del motore (`meadow` prato, `city` città al neon, `deadwood` bosco
morto, `sakura` ciliegi e lanterne, `asteroids` campo di asteroidi con stelle e
pianeta, `christmas` abeti innevati con le lucine e la stella in cima, regali e
pupazzi di neve, 2026-12-12; dal 2026-12-21 `marina` il mare con pontili, barche a vela e
yacht, salvagenti, boe e un faro (barche all'ancora e boe solo sull'acqua libera, mai
sopra un pontile o un'altra barca, 2026-12-28), `downtown` una città d'affari con la circonvallazione,
semafori, lampioni, parcheggi con le auto (mai una dentro l'altra o dentro un palazzo) e grattacieli sempre più alti verso l'esterno,
`mountains` una città d'inverno senza neve, con palazzi signorili di pietra e tetti di
coppi, la strada con le rotonde, pini e alberi spogli e le montagne che chiudono
l'orizzonte), mai modelli del pack. La telecamera sta circa 8,5 fuori dal bordo del tavolo
e guarda verso il centro: ciò che sta tra lei e il tavolo resta basso, ciò che è alto
(grattacieli, montagne, il faro) sta più in là e si vede di là dal tavolo o allontanando
la vista; `decor_colors`: tre colori (principale,
secondo, accento); `ground` e `table`; `tiles`: colori delle caselle per
`start`, `finish`, aspetto (`goose`, `well`, …), `aspetto_rilievo` o rilievo;
`day` e `night`: cielo (anche nebbia), luce del cielo e del suolo con
intensità, sole con intensità; `neon`: colori (1–6), opacità degli aloni di
giorno e di notte, luci colorate (0–6, nessuna con `?cheap=1`), contorni
luminosi delle caselle (`tile_rims`), anello del tavolo (`table_rim`, acceso se
non `false`). I numeri delle caselle diventano chiari sulle caselle scure.
I modelli del tabellone e del dado (richiesta 8) restano per il Vertical Slice.

**11. Interfaccia** (`ui`, facoltativa). `font`: una pila di font di sistema
(`rounded`, `serif`, `mincho`, `mono`, `condensed`; nulla si scarica); `light` e
`dark`: la palette dell'interfaccia chiara e scura (`panel`, `surface`, `ink`,
`muted`, `line`, `accent` con `accent_ink`, `roll` con `roll_ink`, `veil`). Il
validatore chiede 4,5:1 a ogni coppia di testo (`ink` e `muted` su `panel` e
`surface`, `accent_ink` su `accent`, `roll_ink` su `roll`). Le sfumature
intermedie si mescolano dalla palette (`src/ui/theme-css.ts`).

**12. Parole** (`texts`, facoltativa). `events.<id>`: `title`, `text`, `options`
(tante quante le scelte dell'evento); `tile_types.<id>` e `tiles.<indice>`:
`name`, `text`; `attributes.<id>`: `label` (anche `position`). Un id che il pack
non ha è un errore `theme_text_unknown`; un numero di scelte diverso,
`theme_text_options`. La partita gioca il pack "raccontato" dal tema
(`themedPack`): stessi effetti, id e hash, quindi lo stesso seed dà la stessa
partita con ogni tema.

**12b. Parole per tabellone** (2026-12-13, con la seconda mappa del GDD 14).
I numeri di `tiles.<indice>` valgono per un tabellone: la casella 8 del classico
non è la casella 8 dello sprint. `boards.<id del tabellone>` (il nome del file in
`boards/`, per esempio `sprint-40`) dà i nomi delle caselle di quel tabellone e,
se c'è, prende il posto di `tiles` su quel tabellone; `"boards": { "sprint-40": {} }`
vuol dire "su questo tabellone nessun nome per numero, solo quelli per tipo".
Un tabellone che il pack non ha è `theme_text_unknown`; ogni numero si controlla
sul tabellone a cui appartiene. **Un pack con più tabelloni non usa `tiles`**, ma
`boards`: `tiles` vale su ogni tabellone senza una voce sua, anche su quelli
aggiunti dopo. I temi di openoca hanno solo `boards.classic-63` (fino al 2026-12-28
usavano `tiles`, e nel quiz e nella tana la casella 22 diceva "Paghi il pedaggio");
sugli altri tabelloni cambia solo il nome del tipo di casella.

**13. Musica** (`music`, facoltativa, 2026-12-07). La colonna sonora del tema:
tracce in `themes/<id>/music/`, ordine `sequence` o `shuffle`, e i crediti di
ogni traccia. Schema, controlli (`theme_music_missing`, `theme_music_format`) e
comportamento nel GDD 23 ([audio.md](audio.md)). Nel pack openoca ogni tema ha
una traccia CC0 (`CREDITS.md`).

### States and Transitions

Nessuno: il tema è dati, scelto in lobby e fisso per la partita.

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 2 Formato | — | schema e controlli dei colori |
| 3 Caricamento | — | i temi del pack e dei pack derivati |
| 13 Giocatori | — | colore per posto |
| 17 Rendering | — | colori, più avanti modelli e luci |
| 20, 21 Timeline e HUD | — | colori dei giocatori e del regista |
| 25 Impostazioni | — | `ui_theme` |
| 31 Lobby | il tema scelto | l'elenco dei temi |

## Formulas

I controlli numerici sono del GDD 2 (D2–D6) con le soglie di `COLOR_RULES` in
`src/game/pack/color.ts`:

| Controllo | Soglia |
|---|---|
| contrasto grafico (D2) | ≥ 3:1 |
| luminosità L* di un colore di giocatore (D3) | 45–70 |
| croma C* di un colore di giocatore (D3) | ≥ 35 |
| croma del grigio del regista (D3) | ≤ 8 |
| L* della casella semplice (D3) | ≥ 75 (chiaro), ≤ 30 (scuro) |
| quota d'inchiostro della variante scura (D4) | 0,35 |
| distanza ΔE tra due colori di giocatori (D5) | ≥ 20 |
| luminanza del cielo scuro forzato (D6) | ≤ 0,35 |

**Colore di un posto:** `colore(i) = players[i].color`; i posti sono al massimo
6 (oggi), i colori 12, quindi non si ripetono.

## Edge Cases

- **Se un pack non ha temi**: errore del pack (un tema è obbligatorio).
- **Se un tema ha 11 colori di giocatori**: errore (servono esattamente 12).
- **Se due colori sono troppo vicini** (ΔE < 20): errore con i due colori
  nominati.
- **Se un pack derivato aggiunge un tema**: compare in lobby accanto a quelli
  del pack base (GDD 3, unione).
- **Se un pack derivato cambia un colore del tema base**: il tema unito si
  ricontrolla per intero.
- **Se la lobby salvata nomina un tema che non c'è più**: si usa il primo (GDD
  25).
- **Se un tema scuro ha caselle chiare**: errore D3 (`color_tile_lightness`).

## Dependencies

**A monte:** 2 Formato dei pack, 3 Caricamento pack, 25 Impostazioni, 26
Pipeline degli asset.

**Insieme a:** 14 Mode e Ruleset — un tema porta i suoi eventi in
`themes/<id>/events.json` e `texts.events` passa lì ([modes-rulesets.md](modes-rulesets.md),
regole 12–13 e 25; ADR-0004).

**A valle:** 13 Giocatori, 17 Rendering, 19 Illuminazione (VS), 20 Timeline, 21
HUD, 22 Schermate, 23 Audio (la musica del tema), 24 Accessibilità (VS), 31 Lobby.

## Visual/Audio Requirements

Tutte nell'art bible (§1, §2, §4). Questo GDD non aggiunge colori: li mette in
un file.

## Game Feel

Cambiare tema deve sembrare cambiare scatola del gioco: stesso gioco, altro
mondo. Nessun tema rende difficile riconoscere la propria pedina.

## UI Requirements

Menu "Tema" in lobby quando il pack ne ha più di uno (GDD 31); l'interruttore
sole/luna nel menu principale e nel menu di pausa (regola 8, GDD 22).

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regola 2 | [pack-format.md](pack-format.md), regola 9 | chiavi colore |
| Regola 3, Formulas | [pack-format.md](pack-format.md), D2–D6 | controlli |
| Regola 5 | art bible §4c, §5 | variante scura |
| Regola 8 | [settings.md](settings.md), `ui_theme`; art bible §2 | chiaro e scuro |
| Regola 9 | art bible §1 "Cosa può cambiare un tema" | limiti |

## Acceptance Criteria

- **AC-01** — **GIVEN** il pack openoca, **WHEN** si valida, **THEN** il tema
  `openoca` passa tutti i controlli D2–D6.
- **AC-02** — **GIVEN** un tema con due colori a ΔE 10, **WHEN** si valida,
  **THEN** c'è un errore che nomina i due colori.
- **AC-03** — **GIVEN** un pack con due temi, **WHEN** si sceglie il secondo in
  lobby, **THEN** i colori dei posti sono quelli del secondo tema.
- **AC-04** — **GIVEN** il tema scelto, **WHEN** parte la partita, **THEN** le
  pedine, la timeline e la lista giocatori usano gli stessi colori.
- **AC-05** — **GIVEN** `ui_theme: dark`, **WHEN** si apre il gioco, **THEN**
  l'interfaccia è scura e ogni testo ha contrasto ≥ 4,5:1.
- **AC-06** — **GIVEN** un tema che cambia `tile_plain`, **WHEN** si gioca,
  **THEN** le caselle semplici hanno quel colore (`tests/unit/world/tile-color.test.ts`;
  anche `background` colora il cielo).
- **AC-07** — **GIVEN** il pack openoca, **WHEN** si apre la lobby, **THEN** il
  tema scelto è "Diorama pastello" (id `openoca`) e il menu offre anche
  `cyberpunk`, `fantasy`, `japan`, `christmas` ("Natale sulla neve", 2026-12-12),
  `space`, e dal 2026-12-21 `marina` ("Marina": un porticciolo), `downtown`
  ("Downtown": il centro d'affari di una grande città) e `mountain` ("Città di
  montagna": una città d'inverno tra i monti, fredda ma senza neve), tutti validi
  D2–D6, ognuno con la sua traccia (GDD 23); su un tema
  `dark` i numeri delle caselle sono chiari.
- **AC-08** — **GIVEN** il menu principale o la pausa, **WHEN** si preme il
  sole/luna, **THEN** l'interfaccia passa all'altra luce, la scena va alla notte
  (`night` 1) e la scelta resta dopo un ricaricamento.
- **AC-09** — **GIVEN** il tema `cyberpunk`, **WHEN** si gioca, **THEN** la riga
  del giocatore dice "Crediti" e l'evento `lost-purse` si chiama "Chiavetta
  smarrita", con gli stessi effetti e lo stesso hash del pack
  (`tests/unit/game/pack/theme-rich.test.ts`; e2e per ogni tema).
- **AC-10** — **GIVEN** una palette `ui` con `muted` sotto 4,5:1 su `panel`,
  **WHEN** si valida, **THEN** errore `color_contrast` su `ui.<modo>.muted`; con
  ognuno dei temi, di giorno e di notte, ogni testo a schermo ha
  contrasto ≥ 4,5:1 (e2e).
- **AC-11** — **GIVEN** un tema che rinomina un evento che il pack non ha, o dà
  una scelta in meno, **WHEN** si valida, **THEN** errore `theme_text_unknown` o
  `theme_text_options`. Screenshot di giorno e di notte:
  `production/qa/evidence/theme-<id>-{day,night}-2026-12-07.png` (`christmas`, `japan`, `space`: 2026-12-12, after the ids moved to English; `marina`, `downtown`, `mountain`: 2026-12-21).
- **AC-12** — **GIVEN** il pack `openoca`, **WHEN** si confrontano i suoi temi,
  **THEN** ognuno ha i colori e `variant_ink` del Diorama pastello
  nello stesso ordine; **GIVEN** un tema scuro con caselle `#3a3446`, **WHEN** si
  valida, **THEN** errore `color_contrast` di ogni pedina troppo scura contro
  `tile_plain` (`tests/unit/game/pack/theme-rich.test.ts`).

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Scelta del proprio colore quando un pack porta personaggi propri (regola 4b) | utente | con la nuova scelta dei personaggi (lavoro a parte, 2026-12-19; GDD 13) |
| Portare tavolo, caselle, sfondo e interfaccia sui colori del tema (oggi sono nel codice di `board-scene.ts`) | technical-artist | prima storia di questo sistema |
| Chiavi per modelli (tabellone, dado), materiali, luci e ambiente | technical-artist, art-director | con il GDD 17 e il GDD 19 |
| Interfaccia scura (`ui_theme`) non ancora fatta | ui-programmer | MVP, con il GDD 25 |
