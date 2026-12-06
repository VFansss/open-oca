# Evidenza: code-structure story 006 — `render/` → `world/`

**Story**: `production/epics/code-structure/story-006-world-migration-and-build-check.md`
**Tipo**: Visual/Feel — **Data**: 2026-12-05

## Procedura

Build in un file (`npm run build:single`), aperta da disco con
`?manual=1&cheap=1&seed=7&ai=1`, finestra 1280×720, browser di
`.claude/scripts/page-shot.sh --which` (Edge). Lo script
`tools/qa/same-match-shot.cjs` avvia la partita, gioca 5 turni del giocatore
umano (tira, prima opzione, ok), fa 90 passi e disegna; salva lo screenshot e
lo stato della partita (`.json`) accanto.

- **Prima**: catturato su `9b44a15`, prima di toccare `render/`.
- **Dopo**: catturato a migrazione finita.

## Risultato

| | Prima | Dopo |
|---|---|---|
| Screenshot | `code-structure-world-before.png` | `code-structure-world-after.png` |
| MD5 | `fafa4c2e73b5fea5498e38749f41e7aa` | `fafa4c2e73b5fea5498e38749f41e7aa` |
| Stato della partita | `code-structure-world-before.json` | `code-structure-world-after.json` (identico byte per byte) |
| Errori di pagina | nessuno | nessuno |

Gli screenshot sono identici pixel per pixel. Due catture "prima" consecutive
erano già identiche tra loro, quindi il confronto esatto è significativo.

## Sign-off

- [x] Approved — il lead ha guardato i due screenshot: tabellone, pedine, testi
      del HUD e timeline coincidono (utente, 2026-12-06)
