# Pipeline degli asset e licenze

> **Status**: In Design
> **Author**: utente + Claude
> **Last Updated**: 2026-12-20 (regola 13: `npm run chibi`)
> **Last Verified**: 2026-12-06
> **Implements Pillar**: 3 "Le regole vivono nei pack", 5 "Il motore serve ogni versione"
> **Creative Director Review (CD-GDD-ALIGN)**: SKIPPED 2026-12-06 — Lean mode

## Summary

Come un modello, un'immagine, un'icona o un font entra nel gioco: da dove viene,
in che formato e con che nome va salvato, dove sta, come se ne registra la
provenienza e con quale licenza può essere ridistribuito. Solo
`assets/openoca/` è pubblico e deve avere licenze libere; il resto di `assets/`
resta sul computer di chi lo crea. Un test controlla licenze e provenienza a ogni
esecuzione dei test, così un file senza origine nota non arriva mai in una build.

> **Quick reference** — Layer: `Foundation` · Priority: `MVP` · Key deps: `2 Formato dei pack, art bible §8`

## Overview

Il gioco è libero (codice AGPL-3.0) e il suo pack base `openoca` è scritto per
essere copiato, modificato e ridistribuito (Pilastro 5). Per questo ogni asset
del pack base deve avere una licenza che lo permetta e una storia verificabile:
chi l'ha fatto, con quale strumento, quando. Le versioni derivate (un tema
aziendale, un pack privato) vivono in altre cartelle di `assets/` che git ignora,
e possono usare asset proprietari. L'art bible (§8) fissa formati, nomi,
texture-palette e orientamento; questo GDD fissa il percorso dal file sorgente
alla build e i controlli automatici. I budget numerici (triangoli, peso) sono del
GDD 27; i limiti dei pack scaricati sono del GDD 3.

## Detailed Design

### Core Rules

**1. Due zone.**
- `assets/openoca/`: **pubblica**. È in git, finisce nelle build e ogni suo file
  ha una licenza libera della lista della regola 4.
- ogni altra cartella `assets/<nome>/`: **locale**. Git la ignora (`.gitignore`:
  `assets/*`, `!assets/openoca/`); serve alle versioni derivate e non entra mai
  nel repository. `assets/provenance.yaml` è l'unica eccezione tracciata fuori da
  `openoca/`.

**2. Struttura.** I pack stanno in `assets/<zona>/packs/<id>/` con la struttura
del GDD 2 (regola 1); gli asset di un tema in
`themes/<tema>/{pawns,markers,props,dice,ui}/` (art bible §8).

**3. Formati e nomi.** Quelli dell'art bible §8, che il validatore del GDD 2 fa
rispettare:

| Tipo | Formato | Nome |
|---|---|---|
| Modelli 3D | `.glb` (glTF 2.0 binario, tutto incorporato, nessun URI esterno) | `[categoria]_[nome]_[variante].glb` |
| Texture-palette | `.png`, 256×256, una per tema | `palette_<tema>_256.png` |
| Icone | `.svg`, griglia 24×24, senza script | `icon_<nome>.svg` |
| Font | `.woff2` | `font_<nome>.woff2` |
| Dati | `.json` | quelli del GDD 2 |

L'audio entra con il GDD 23, che aggiunge il suo formato a questa tabella e alla
lista del validatore insieme.

**4. Licenze ammesse in `assets/openoca/`.** Identificativi SPDX:
`CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`. Il `license` del `pack.json` di un pack in
`openoca/` deve essere uno di questi, e ogni file binario del pack deve avere una
licenza compatibile: un pack `CC-BY-4.0` può contenere file `CC0-1.0`,
`CC-BY-3.0` e `CC-BY-4.0`; un pack `CC-BY-SA-4.0` anche file `CC-BY-SA-4.0`; un
pack `CC0-1.0` solo file `CC0-1.0`. `CC-BY-3.0` vale solo per un file, non per un
pack: chiede solo l'attribuzione, come la 4.0 (traccia di Marina, 2026-12-21). Fuori da `openoca/` qualunque licenza è ammessa, compresa
`proprietary` (GDD 2).

**5. Provenienza.** Ogni file non JSON sotto `assets/openoca/` ha una voce in
`assets/provenance.yaml` con almeno `path`, `origin`, `licence`, `date` e `ships`
(campi già descritti in testa al file). `origin: ai` richiede anche `tool` e
`model`; una voce con `placeholder: true` segna un file provvisorio, con `_ph`
prima dell'estensione. I file JSON dei pack sono scritti a mano o dal gioco e non
hanno bisogno di una voce.

**6. Asset generati con l'IA (Meshy).** Un modello generato entra in
`assets/openoca/` solo quando la licenza dello strumento per la ridistribuzione
libera è **verificata** e scritta nella voce di provenienza (`licence` con
l'identificativo e una nota sulla fonte della verifica). Finché non lo è, il file
resta in una cartella locale (`assets/meshy/`), oppure entra come segnaposto con
`placeholder: true` e `ships: false`, che il test della regola 8 non lascia
arrivare in una build.

**7. Dal sorgente al gioco.** I passi, sempre in quest'ordine:
1. **Sorgente**: Meshy, Blender o un disegno vettoriale. I file sorgente
   (`.blend`, `.fbx`) restano fuori da `assets/openoca/`.
2. **Pulizia** (art bible §8): triangoli fino al budget della categoria (GDD 27),
   texture realistiche tolte e rimappate alla palette del tema, un solo
   materiale, scala (1 unità = una casella), asse Y in alto, pedine verso +Z,
   origine al centro della base.
3. **Esportazione**: `.glb` senza compressione Draco (regola 9).
4. **Posa**: il file nella cartella del tema, con il nome della regola 3.
5. **Provenienza**: la voce in `assets/provenance.yaml`.
6. **Controllo**: `npm test` esegue il validatore sul pack (GDD 2) e il test della
   regola 8.

**8. Il controllo della pipeline** (un test Vitest, non il validatore). Il
validatore del GDD 2 controlla un pack qualsiasi, anche di terzi, e non conosce le
zone del repository. Il test della pipeline invece controlla il repository:
- ogni pack in `assets/openoca/packs/` ha una licenza della regola 4;
- ogni file non JSON sotto `assets/openoca/` ha una voce di provenienza con una
  licenza compatibile con quella del suo pack;
- nessuna voce con `ships: true` ha `licence` sconosciuta o `placeholder: true`;
- nessuna voce di provenienza punta a un file che non esiste.

È la risposta alla domanda 8 del GDD 2: il controllo sta nella pipeline.

**9. Niente Draco nell'MVP.** I decoder Draco sono un download in più e la sua
configurazione è deprecata dalla r185 (`docs/engine-reference/web/threejs.md`); la
build in un solo file li dovrebbe incorporare. Si riduce invece il numero di
triangoli alla fonte. Se il GDD 27 mostra che il peso dei modelli supera il budget,
si riapre la scelta con un ADR (per esempio meshopt).

**10. Come un asset entra nella build.** I file dei pack inclusi si leggono a
tempo di build (`src/play/bundled-pack.ts`, `import.meta.glob`): oggi `.json` e
`.svg` come testo; i binari si aggiungono con la stessa funzione come byte. Nella
build in un solo file (`npm run build:single`) diventano dati incorporati, quindi
il loro peso pesa sulla pagina: il budget è del GDD 27.

**11. Costruire un pack da distribuire** (`npm run pack`, 2026-12-19). Un pack
che non è incluso nel gioco, per esempio uno con figure proprie, si costruisce
con `npm run pack -- <cartella> --out <file.zip>`:
1. legge la cartella del pack, ovunque sia sul disco;
2. prepara le figure (GDD 2, regola 13): di ogni `.glb` tiene solo la texture
   del colore, ridotta a 1024 px per lato se è più grande, e toglie le altre
   (normali, metallo, rugosità); la media della texture metallo-rugosità passa
   nei fattori del materiale, che senza di lei farebbero di una stoffa un
   metallo (2026-12-20). Una PNG o una JPEG restano nel loro formato. Non
   semplifica la mesh: una figura oltre i
   3.000 triangoli è un errore, da ridurre alla fonte;
   - a una figura con `tint` e senza `tint_mask` fa la maschera dalla
     texture (GDD 2, regola 13): bianca dove il colore è vicino a `tint`
     entro `tint_tolerance`, contando la tinta più della luminosità, così la
     stessa stoffa in luce e in ombra entra tutta; la mette nello zip come
     `figures/<id>.tint.png` e la scrive in `figures.json`. Con
     `--masks <cartella>` scrive lì anche le maschere fatte, da ritoccare: una
     maschera ritoccata torna nella cartella del pack, nominata da
     `tint_mask`, e il comando la usa così com'è (decisione del 2026-12-20);
3. valida il risultato con il validatore del gioco (GDD 2), fuso con il suo base
   tra i pack inclusi (GDD 3);
4. scrive lo zip, entro i limiti del GDD 3 (regola 3), e stampa id, versione e
   hash del pack (GDD 6, regola 3d: lo stesso hash vuol dire lo stesso pack).

Con un errore lo zip non si scrive. Il comando non modifica la cartella di
partenza e non scrive niente nel repository: solo il file di `--out`, dove lo
chiede chi lo usa. La libreria che ridimensiona le immagini si sceglie quando
si costruisce il comando, con l'approvazione dell'utente.

**12. Test e prove di QA usano solo la figura di prova** (2026-12-19). La
figura dei test è un **omino stilizzato nero** (stick figure: testa, busto,
braccia e gambe da forme semplici), sotto i 3.000 triangoli. Nel repository c'è
solo lo **script che lo genera** (in `tests/`): il `.glb` e gli zip dei pack di
prova si creano quando servono, in una cartella temporanea, e non si salvano mai
nel repository (richiesta dell'utente). Per provare i controlli sulle immagini
lo script sa aggiungere una texture generata. Nessun altro modello, e nessun
pack caricato da file o costruito fuori dal repository, compare nei test o
negli screenshot di `production/qa/evidence/`.

**13. La testa grande, modello per modello** (`npm run chibi`, 2026-12-20).
Le figure fatte da foto hanno proporzioni realistiche; il gioco ha uno stile
*chibi*. Il comando `npm run chibi -- <in.glb> <out.glb> [--head 1.5]
[--neck 0.85] [--blend 0.02]` scrive una **copia** della figura con la testa
più grande, senza rifare il modello (richiesta dell'utente del 2026-12-20).
- È una scelta **per quel modello**, non una regola del gioco: il gioco e il
  formato dei pack non cambiano, e il pack usa la copia come qualsiasi figura.
  Il comando non sovrascrive mai il file che legge.
- Tutto ciò che sta sopra il collo (`--neck`, frazione dell'altezza dai piedi:
  il punto più stretto sopra le spalle, circa 0,85 per una persona) cresce di
  `--head` attorno alla base della testa, quindi la testa cresce verso l'alto e
  verso i lati e il corpo resta com'è. Sotto il collo una fascia alta `--blend`
  si allarga per gradi, così il collo non si strappa.
- Ogni vertice tiene le sue coordinate di texture: la texture, e la maschera
  del colore (regola 13 del GDD 2) fatta da essa, restano giuste.
- Rifiuta un modello con lo scheletro (le ossa resterebbero dov'erano) o con
  morph target, e valori fuori dai limiti (testa 1–3, collo 0,3–0,98, fascia
  0–0,3). Il gioco adatta poi la copia alla pedana come ogni figura: la testa
  diventa una parte più grande della pedina.

### States and Transitions

Un asset passa per questi stati; solo l'ultimo può finire in una build pubblica.

| Stato | Dove | Esce quando |
|---|---|---|
| **Sorgente** | fuori da `assets/` o in una zona locale | è pulito ed esportato → Locale |
| **Locale** | `assets/<zona locale>/` | ha licenza libera verificata e provenienza → Segnaposto o Pubblico |
| **Segnaposto** | `assets/openoca/`, `placeholder: true`, `ships: false` | è sostituito dal definitivo → Pubblico |
| **Pubblico** | `assets/openoca/`, voce completa, `ships: true` | — |

### Interactions with Other Systems

| Sistema | Riceve | Fornisce |
|---|---|---|
| 2 Formato dei pack | la lista dei formati e delle licenze; la risposta alla sua domanda 8 | il validatore (firme, SVG sicuri, percorsi, asset non usati) |
| 3 Caricamento e override | — | i limiti di dimensione dei pack scaricati |
| 17 Rendering, 32 Temi | modelli e palette nei formati della regola 3 | il modo di caricarli (loader glTF, da verificare: art bible §8) |
| 23 Audio | il posto nella tabella dei formati | il formato audio |
| 27 Prestazioni | — | i budget di triangoli, draw call e peso |

## Edge Cases

- **Se un file in `assets/openoca/` non ha una voce di provenienza**: il test
  della pipeline fallisce e nomina il file.
- **Se una voce di provenienza punta a un file cancellato**: il test fallisce e
  nomina la voce.
- **Se un pack `CC0-1.0` contiene un file `CC-BY-4.0`**: il test fallisce
  (licenza del file più restrittiva di quella del pack).
- **Se un file ha `licence: unknown` ma `ships: false`**: il test passa; il file
  non deve essere usato da un pack incluso nella build (se lo è, il validatore lo
  vede usato e il test della pipeline segnala `ships: false` su un file usato).
- **Se un modello Meshy ha una licenza ancora da verificare**: resta in una zona
  locale (regola 6); non si mette in `openoca/` "per provare".
- **Se un `.glb` ha texture proprie oltre alla palette**: è ammesso dal
  validatore, ma viola l'art bible; lo segnala la revisione dell'asset, non un
  test (i controlli sul contenuto dei `.glb` oltre la firma sono del GDD 27).
- **Se un pack di terzi scaricato da un URL ha `license: proprietary`**: si gioca;
  la regola 4 vale solo per `assets/openoca/`.
- **Se git riceve un file in `assets/altro/`** (forzato con `git add -f`): il test
  della pipeline lo ignora, ma la revisione del commit deve rifiutarlo; la build
  non lo include perché nessun pack incluso lo usa.

## Dependencies

**A monte:** 2 Formato dei pack (estensioni e firme ammesse, `license` nel
manifest), art bible §8 (formati, nomi, esportazione).

**A valle:** 3 Caricamento e override, 17 Rendering, 23 Audio, 27 Prestazioni,
32 Temi.

**Interfaccia:** il test `tests/unit/assets/provenance.test.ts` (con `pipeline.ts`) e il
formato di `assets/provenance.yaml`.

## Cross-References

| Questo documento | Riferimento | Cosa si usa |
|---|---|---|
| Regole 2–3 | art bible §8 "Asset Standards" | cartelle, formati, nomi, esportazione |
| Regola 4 | [pack-format.md](pack-format.md), manifest `license` | identificativo o `proprietary` |
| Regola 8 | [pack-format.md](pack-format.md), domanda aperta 8 | risposta: controllo nella pipeline |
| Regola 9 | art bible §8 "Vista tecnica", `threejs.md` | Draco deprecato dalla r185 |
| Regola 1 | game concept, "Struttura asset" | solo `assets/openoca/` è ridistribuito |

## Acceptance Criteria

- **AC-01** — **GIVEN** il repository attuale, **WHEN** si esegue `npm test`,
  **THEN** il test della pipeline passa: il pack `openoca` è `CC-BY-4.0` e non ha
  file binari senza voce.
- **AC-02** — **GIVEN** un `icon_coin.svg` aggiunto in
  `assets/openoca/packs/openoca/themes/openoca/ui/` senza voce di provenienza,
  **WHEN** si esegue il test, **THEN** fallisce e il messaggio contiene il percorso
  del file.
- **AC-03** — **GIVEN** una voce con `ships: true` e `placeholder: true`, **WHEN**
  si esegue il test, **THEN** fallisce.
- **AC-04** — **GIVEN** il `pack.json` di `openoca` con `license: "proprietary"`,
  **WHEN** si esegue il test, **THEN** fallisce; lo stesso pack copiato in
  `assets/privato/` non è controllato dal test.
- **AC-05** — **GIVEN** un pack `CC0-1.0` in `openoca/` con un file la cui voce ha
  `licence: CC-BY-4.0`, **WHEN** si esegue il test, **THEN** fallisce citando le
  due licenze.
- **AC-06** — **GIVEN** una voce `origin: ai` senza `model`, **WHEN** si esegue il
  test, **THEN** fallisce.
- **AC-07** — **GIVEN** `git status` dopo aver copiato un file in
  `assets/meshy/prova.glb`, **WHEN** si guarda l'elenco dei file nuovi, **THEN**
  il file non compare (ignorato).
- **AC-08** *(2026-12-19)* — **GIVEN** una cartella fuori dal repository con un
  derivato di `openoca` e una figura con tre texture da 2048 px, **WHEN** si
  esegue `npm run pack`, **THEN** lo zip ha la figura con una sola texture da
  1024 px, il gioco lo carica come valido con lo stesso hash stampato dal
  comando, la cartella di partenza non cambia e `git status` non mostra file
  nuovi.
- **AC-09** *(2026-12-19)* — **GIVEN** la stessa cartella con una figura da
  3.001 triangoli, **WHEN** si esegue `npm run pack`, **THEN** il comando dice
  l'errore con il percorso del `.glb` e lo zip non c'è.
- **AC-10** *(2026-12-20)* — **GIVEN** una figura con `tint` uguale al quadrato
  blu della sua texture e senza `tint_mask`, **WHEN** si esegue
  `npm run pack`, **THEN** lo zip ha `figures/<id>.tint.png`, in scala di
  grigi, bianco sul quadrato blu e nero sugli altri, e `figures.json` lo
  nomina; con una `tint_mask` già indicata il comando non ne fa un'altra.
- **AC-11** *(2026-12-20, regola 13)* — **GIVEN** l'omino di prova, **WHEN** si
  esegue `npm run chibi` con testa 1,5 e collo 0,8, **THEN** la parte sopra il
  collo è alta e larga 1,5 volte, i vertici sotto la fascia non si muovono e le
  coordinate di texture sono identiche (`tests/unit/tools/chibi.test.ts`).
- **AC-12** *(2026-12-20, regola 13)* — **GIVEN** la copia chibi, **WHEN** il
  gioco la carica, **THEN** sta sulla pedana alta come ogni figura; valori fuori
  dai limiti, un file che non è un modello o la stessa strada per ingresso e
  uscita sono rifiutati senza scrivere niente.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| La licenza di Meshy Pro permette di pubblicare i modelli come CC-BY-4.0? (game concept, Rischi) | utente | prima del primo modello in `openoca/` |
| Serve uno script di import (pulizia automatica: scala, origine, materiale unico) o basta la checklist della regola 7? Per le figure dei pack fa il lavoro `npm run pack` (regola 11) | technical-artist | al primo lotto di modelli |
| Quale loader glTF (non coperto da `docs/engine-reference/web/`): va verificato prima dell'uso | engine-programmer | prima delle figure nei pack |
