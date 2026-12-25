# Media

Original visual material for **Open Oca**: the master logo, `README.md` header banner, GitHub social preview, and in-game screenshots. Every asset in this directory is 100% original Open Oca vector artwork or a direct capture of the game.

| File | Purpose |
| :--- | :--- |
| [`logo.svg`](logo.svg) | `256×256` master logo: an octagonal gold-rimmed game tile medallion with a stylized ivory goose, golden crown accent, and the four player-seat color pips. Also used as the browser SVG favicon in [`index.html`](../index.html). |
| [`banner.svg`](banner.svg) | `1280×440` `README.md` header banner framing the logo medallion, tabletop title card, four signature pawns, feature pills, and pastel octagonal spiral tiles inside a dark plum-and-brass game-box bezel. |
| [`social-preview.svg`](social-preview.svg) → [`social-preview.png`](social-preview.png) | `1280×640` GitHub social preview (exact 2:1 ratio; upload `social-preview.png` in **Settings → General → Social preview**). Same visual identity composed edge-to-edge for GitHub's social card dimensions. |
| [`screenshots/`](screenshots) | `README.md` gallery (`screenshot-1.png` … `screenshot-4.png`, `1280×720`): main menu, a match with a Director card, Neon cyberpunk by night, and the lobby. Captured from the single-file build (`npm run build:single`), English, seed 7, three AI players. |

## Regenerating `social-preview.png`

After editing `social-preview.svg`, re-render `social-preview.png` at an exact **`1280×640`** viewport with `1:1` device scale using a headless Chromium-based browser (Microsoft Edge or Chromium):

```powershell
# Windows (PowerShell + Microsoft Edge)
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
Start-Process -FilePath $edge -ArgumentList `
  "--headless=new","--disable-gpu","--no-first-run",`
  "--force-device-scale-factor=1","--hide-scrollbars",`
  "--window-size=1280,640",`
  "--screenshot=social-preview.png","social-preview.svg" -Wait
```

```sh
# Linux / macOS (Chromium)
chromium --headless=new --force-device-scale-factor=1 --hide-scrollbars --window-size=1280,640 --screenshot=social-preview.png social-preview.svg
```
