# Media

Visual material for the repository: the README banner, the GitHub social preview and the README screenshots. Everything here is original Open Oca artwork or a capture of the game itself.

| File | Use |
| :--- | :--- |
| [`banner.svg`](banner.svg) | README header banner (`1280×320`): the four pawns of the main menu's logo, the title and a row of tiles. Text uses system fonts (`Segoe UI` / `Helvetica Neue` / Arial). |
| [`social-preview.svg`](social-preview.svg) → [`social-preview.png`](social-preview.png) | GitHub social preview (`1280×640`, 2:1; upload the PNG in **Settings → Social preview**). The banner's look with more room and one line on what the game offers. |
| [`screenshots/`](screenshots) | README gallery (`screenshot-1.png` … `screenshot-4.png`, `1280×720`): the main menu, a card in a match, Neon cyberpunk by night, the lobby. Captures of the single-file build (`npm run build:single`), English, seed 7, three AI players. |

## Regenerating `social-preview.png`

After editing `social-preview.svg`, render it again at exactly `1280×640` with a scale of 1, from the `media/` directory:

```sh
msedge --headless=new --force-device-scale-factor=1 --hide-scrollbars --window-size=1280,640 --screenshot=social-preview.png social-preview.svg
```
