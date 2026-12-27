# Smoke check: versione 1.5.2

> **Data**: 2026-12-27 · **Build**: `feature/full-vision`, versione 1.5.2 (inquadrature, conto alla rovescia, playlist, suoni, coop più svelta)
> **Esito: PASS** per la parte automatica. La prova sul telefono resta all'utente.

## Controlli automatici

| Controllo | Risultato |
|-----------|-----------|
| Tipi (`npm run typecheck`, dentro la build) | puliti |
| Test unitari | 1154 su 1154 |
| Browser, offline (Chromium, più determinismo su Firefox e WebKit) | 216 su 216 |
| Browser, online (compresa la pagina del monitor) | 30 su 30 |
| Prestazioni, da sole a macchina libera | 9 su 9 |
| Server: nucleo e Bun 119, Cloudflare 9 | 128 su 128 |
| GitHub, sulla pull request #12: build, server, browser | verdi |

La prima esecuzione su GitHub dei test Cloudflare è fallita: uno dei due `wrangler dev` avviati insieme
non ha mai risposto. La causa precisa non è nota (sul computer di sviluppo non si riproduce); ora partono
uno alla volta, ciascuno con la sua porta di debug, e se uno non parte l'errore dice perché.

Il codice del server delle stanze non cambia: non va ripubblicato.

## Non provato

- Inquadrature, suoni e conto alla rovescia su un telefono vero.
- Una playlist intera online: provati online il conto alla rovescia e le partite singole.
