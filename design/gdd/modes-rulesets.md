# Mode, Ruleset e libreria del pack

> **Status**: In Design — decisioni raccolte il 2026-12-07; nodo temi/eventi chiuso il 2026-12-12
> **Author**: utente + Claude
> **Last Updated**: 2026-12-12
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

## Esempio di contenuto (bozza)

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

**Da scrivere dopo:** le sezioni del GDD (Detailed Design, Formulas, Edge Cases,
Dependencies, Tuning Knobs, Acceptance Criteria) e l'ADR-0004 per il nuovo
formato del pack (libreria, Setup risolto, codice setup).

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
| ~~Temi ed eventi: opzione 1, 2 o 3~~ Chiusa 2026-12-12: il tema porta i suoi eventi, con la radice comune (regole 12–18) | utente | — |
| Le stringhe inline `{ "it": …, "en": … }` restano per i campi corti o si passa solo ai file `.<lingua>.json`? | utente | con il GDD |
| Formato esatto del codice setup (separatori, scelte della lobby incluse) | utente + Claude | con l'ADR-0004 |
