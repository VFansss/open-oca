# Mode, Ruleset e libreria del pack

> **Status**: In Design — decisioni raccolte il 2026-12-07; un nodo aperto (temi ed eventi)
> **Author**: utente + Claude
> **Last Updated**: 2026-12-07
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
   `openoca@1.0.0:classica:tour:giappone:p4~5e3d07c2`. Serve a decidere "chi e
   come sfidare" (Ghost, sistema 33) leggendo il prefisso.
9. **Traduzioni accanto al file**: `pack.json` dichiara la lingua base;
   `events.es.json` accanto a `events.json` porta solo i testi degli stessi id
   (nessun effetto). Un id che il file base non ha, o un numero di scelte diverso,
   è un errore; una traduzione che manca cade sulla lingua base.
10. **Niente variabili nei file del pack** (nessun segnaposto come `{theme}` nei
    percorsi): troppo facile sbagliare, e apre troppa variabilità.
11. **La modalità classica resta com'è oggi**: una partita da 5–10 minuti,
    rotazione di una mappa sola (finita una partita, riparte uguale).

## Esempio di contenuto (bozza, da confermare col nodo aperto)

```json
// modes/classica.json — che cosa si gioca
{
  "id": "classica",
  "name": "Classica",
  "board": "boards/classic-63.json",
  "tiles": "tiles/classic.json",
  "attributes": ["attributes/base.json"],
  "rules": "rules/classic.json",
  "events": { "events": "events/classic/", "director": "events/director/", "bankruptcy": "events/bankruptcy/" },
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
  "events": { "director": null },
  "rules": { "director": null },
  "theme": { "default": "openoca" }
}
```

```json
// rulesets/1vs1.json
{ "id": "1vs1", "extends": "regista", "players": { "total": [2, 2] }, "rules": { "exact_finish": false, "max_rounds": 30 } }
```

## Nodo aperto: temi ed eventi

**Il problema.** L'utente vuole che un tema possa portare i suoi eventi (giappone
con eventi giapponesi), ma senza che il tema *contenga* il contenuto: la
libreria deve restare agnostica. E la partita deve restare ripetibile: dal
codice setup si deve sapere quali eventi c'erano.

**Già escluso:**
- **B**: il tema contiene i suoi eventi (lega aspetto e contenuto);
- **C**: il tema è solo aspetto e gli eventi non cambiano mai per tema (si
  perdono gli eventi a tema);
- ogni tappa di una rotazione ripete il suo abbinamento tema-eventi (troppa
  ripetizione);
- un segnaposto `{theme}` nei percorsi (variabili nei file, decisione 10).

**Opzioni ancora in piedi:**

1. **Il tema punta al suo contenuto** (raccomandata da Claude): `theme.json` ha un
   riferimento esplicito, `"events": "events/giappone/"`; il Mode decide con un
   booleano (`theme_events`) se quel riferimento conta. Una riga per tema, nessuna
   variabile, percorso controllato dal validatore.
2. **Convenzione fissa nel motore**: gli eventi di un tema stanno sempre in
   `events/<id del tema>/`; il Mode ha `theme_events: true`. Nessuna riga nel
   tema, ma è una regola invisibile e un nome sbagliato non si carica.
3. **Sono gli eventi a dichiarare il tema**: `events/giappone/events.json` ha
   `"themes": ["giappone"]`. Esplicito, ma il legame è sparso nei file di
   contenuto.

**Da decidere con l'utente**, poi si scrivono le sezioni del GDD (Detailed
Design, Formulas, Edge Cases, Dependencies, Tuning Knobs, Acceptance Criteria) e
un ADR-0004 per il nuovo formato del pack (libreria, Setup risolto, codice
setup).

## Dependencies

**A monte:** 2 Formato dei pack (la struttura cambia), 3 Caricamento pack (i pack
derivati aggiungono risorse, Mode e Ruleset), 1 Regista (il record della partita
salva il Setup; ADR-0001).

**A valle:** 31 Lobby (Modalità → Regolamento → opzioni), 32 Temi, 23 Audio
(la musica come risorsa), 5 Localizzazione (`<file>.<lingua>.json`), 33 Ghost
(sfide per codice setup), 6 Rete.

## Open Questions

| Domanda | Chi | Entro |
|---|---|---|
| Temi ed eventi: opzione 1, 2 o 3 (sopra) | utente | prima di scrivere le sezioni del GDD |
| Le stringhe inline `{ "it": …, "en": … }` restano per i campi corti o si passa solo ai file `.<lingua>.json`? | utente | con il GDD |
| Formato esatto del codice setup (separatori, scelte della lobby incluse) | utente + Claude | con l'ADR-0004 |
