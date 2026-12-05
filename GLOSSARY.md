# Glossario

Le sigle e i termini che usiamo nel progetto, in breve.

## Documenti

| Termine | Cos'è | Dove sta |
|---|---|---|
| **GDD** (Game Design Document) | Spiega **cosa fa il gioco**: le regole di un sistema, dal punto di vista del giocatore. Uno per sistema. Non parla di codice. | `design/gdd/` (es. `director.md`, `attributes.md`) |
| **Indice dei sistemi** | Elenco di tutti i sistemi del gioco (33), con priorità, stato e dipendenze. | `design/gdd/systems-index.md` |
| **Game concept** | L'idea del gioco: pilastri, ciclo di gioco, cosa c'è nell'MVP. | `design/gdd/game-concept.md` |
| **Documento di architettura** | La **mappa d'insieme del codice**: cartelle, livelli, chi parla con chi, quali ADR servono. | `docs/architecture/architecture.md` |
| **ADR** (Architecture Decision Record) | Registra **una singola scelta tecnica**: cosa si è deciso, perché, quali alternative sono state scartate. Serve a non ridiscutere tutto tra sei mesi. | `docs/architecture/adr-NNNN-*.md` |
| **Cross-review** | Revisione di tutti i GDD insieme, per trovare contraddizioni tra un documento e l'altro. | `design/gdd/gdd-cross-review-<data>.md` |
| **Control manifest** | Foglio di regole per chi programma ("devi", "non devi"), ricavato dagli ADR accettati. | `docs/architecture/control-manifest.md` |

## Come si collegano

```
GDD (cosa fa il gioco)
  └─► Architettura (mappa del codice)
        └─► ADR (una scelta tecnica per volta)
              └─► Epiche e storie (i compiti da programmare)
                    rimandano al GDD (cosa fare) e all'ADR (come farlo)
```

## Stati

| Termine | Significato |
|---|---|
| **Proposed** | ADR scritto ma non ancora approvato. Le storie che dipendono da lui restano **bloccate**. |
| **Accepted** | ADR approvato: le storie possono partire. |
| **Superseded** | ADR sostituito da uno più nuovo. |
| **Needs Revision** | Nell'indice dei sistemi: il GDD ha problemi da sistemare. |
| **PASS / CONCERNS / FAIL** | Esito di una revisione: tutto ok / avvisi ma nessun blocco / problemi bloccanti. |

## Lavoro

| Termine | Cos'è |
|---|---|
| **Epica** | Un blocco grande di lavoro, di solito uno per modulo (es. "validatore dei pack"). |
| **Storia** | Un compito concreto dentro un'epica, con criteri di accettazione verificabili. |
| **TR** (Technical Requirement) | Un requisito tecnico estratto da un GDD, con un ID fisso (es. `TR-director-001`). Le storie lo citano. Registro: `docs/architecture/tr-registry.yaml`. |
| **AC** (Acceptance Criteria) | Criteri di accettazione: condizioni GIVEN / WHEN / THEN che un tester verifica. |
| **MVP** | La versione minima che serve a verificare se il gioco è divertente. |
| **Gate check** | Controllo prima di passare a una nuova fase del progetto (es. da design a pre-produzione). |

## Termini tecnici del progetto

| Termine | Cos'è |
|---|---|
| **Headless** | Codice senza grafica né browser: gira anche nei test e su un server. Tutta la logica di gioco sta in `src/game/` ed è headless. |
| **Regista** | Il motore della partita (GDD 1): fa avanzare turni ed eventi, uno alla volta. |
| **Loop** | Un'unità della partita: un turno, un evento o un comando. |
| **Log** | L'elenco numerato di tutto ciò che succede in partita. Non cambia mai; le viste lo leggono per mostrare la partita. |
| **Record di partita** | Pack, configurazione, seed e azioni accettate: basta per rigiocare una partita identica (ADR-0001). |
| **Seed** | Il numero che fa partire il generatore casuale: stesso seed, stessi tiri. |
| **Pack** | Cartella o zip di soli dati (regole, caselle, eventi, temi, testi) che definisce una partita. |
| **Validatore** | Controlla un pack prima di usarlo e ne elenca i problemi (ADR-0002). |
| **Ritmo (pacing)** | Mostra le voci del log con i tempi giusti, dopo che il regista le ha già calcolate. |
| **Rischio del motore** | Quanto le versioni usate (Vite 8, TypeScript 7, three.js r186…) sono più nuove di ciò che l'assistente conosce: ALTO = verificare sempre su `docs/engine-reference/web/`. |
