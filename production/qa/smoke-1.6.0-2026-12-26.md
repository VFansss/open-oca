# Smoke check: versione 1.6.0

> **Data**: 2026-12-26 · **Build**: `feature/language-picker`, versione 1.6.0 (selettore lingua, schermate su telefoni stretti)
> **Esito: PASS** per la parte automatica. La prova sul telefono resta all'utente.

## Controlli automatici

| Controllo | Risultato |
|-----------|-----------|
| Tipi (`npm run typecheck`, dentro la build) | puliti |
| Test unitari | 1110 su 1110 |
| Browser, offline (Chromium, più determinismo su Firefox e WebKit) | 191 su 191 |
| Browser, online (compresa la pagina del monitor) | 29 su 29 |
| Prestazioni, da sole a macchina libera | 9 su 9 |

Il codice del server delle stanze non cambia: non va ripubblicato.

## Non provato

- Il OnePlus che ha mostrato BUG-018: provato in Chromium a 307 px, la larghezza ricavata dal suo screenshot; la schermata "Gioca online" misurata anche in Firefox desktop a 307, 320 e 340 px, prima della correzione (usciva di 9 px, 25 con un carattere largo) e dopo (non esce nulla).
- Safari su iPhone.
- La CI: gira con la pull request.
