// The main menu's styles (design/gdd/screens.md rule 5): a board-game box. The lid is a photograph
// of the theme's own table (BoardScene.photograph) with the title lettered over it, the buttons
// are beside it (under it on an upright phone), and the box's side says what is inside.

/** Nunito's address: a file of its own on the web, inside the page in the one-file build. */
const nunito = Object.values(import.meta.glob('../../assets/openoca/fonts/nunito-latin.woff2', {
  query: '?url', import: 'default', eager: true,
}) as Record<string, string>)[0];

/** How large a title is lettered on the lid: 0 as "Open Oca", 1 a longer one, 2 a very long one. */
export function titleLength(name: string): 0 | 1 | 2 {
  return name.length <= 10 ? 0 : name.length <= 22 ? 1 : 2;
}

/** CSS for the main menu, `Hud.showMainMenu`. */
export const MAIN_MENU_CSS = `
@font-face { font-family: "Nunito"; src: url("${nunito}") format("woff2"); font-weight: 200 1000; font-style: normal; font-display: swap; }

/* The art bible's family; a theme with a font of its own keeps it (theme-css.ts). The vertical
   room and the widths follow the larger text, which zooms the panel (GDD 24 rule 2). */
.hud .mainmenu { --font: var(--menu-font, "Nunito", system-ui, "Segoe UI", sans-serif); --vh: calc(100vh / var(--text-scale, 1));
  box-sizing: border-box; width: min(420px, calc(var(--vw) - 24px)); padding: 0; font: 400 15px/1.35 var(--font);
  display: grid; grid-template-columns: minmax(0, 1fr); border-radius: 16px;
  box-shadow: 0 5px 0 var(--accent-edge), 0 18px 44px rgba(50,38,45,.34); }

/* The lid. Its colour shows until the photograph is there. */
.mainmenu .lid { position: relative; container-type: inline-size; display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
  /* The lettering stays under the corner's switches, however long or large it is. */
  min-height: clamp(190px, calc(var(--vh) - 436px), 380px); padding: 68px 14px 16px; box-sizing: border-box;
  /* The picture is pasted on cardboard: its edge shows all around, and its thickness where the lid ends. */
  border-radius: 16px 16px 0 0; background: var(--accent); box-shadow: 0 3px 0 var(--accent-edge); z-index: 1; }
.mainmenu .lidphoto { position: absolute; inset: 7px; width: calc(100% - 14px); height: calc(100% - 14px); display: block; border-radius: 10px; }
.mainmenu .lid > :not(.lidphoto):not(.presents) { position: relative; }
/* The corner's switches lie over the lid; the switched-off music button stays solid there. */
.mainmenu > :is(.uitoggle, .fsbtn, .musicbtn) { z-index: 2; }
.mainmenu > .musicpop { z-index: 3; }
.hud .mainmenu .musicbtn.off { opacity: 1; }
/* The lettering: the accent and its ink are a pair the packs are checked for, so the outline
   keeps the title readable over any table, by day and by night. */
.hud .mainmenu h1 { --ch: 17; margin: 0; max-width: 100%; font: 900 clamp(26px, calc(var(--ch) * 1cqi), 84px)/.95 var(--font); letter-spacing: -.01em; text-wrap: balance; overflow-wrap: anywhere;
  color: var(--accent); -webkit-text-stroke: .2em var(--accent-ink); paint-order: stroke fill; stroke-linejoin: round; isolation: isolate; }
/* A second contour in the accent, as on a die-cut sticker: on a table as dark as the ink the title stays one piece. */
.hud .mainmenu h1::before { content: attr(data-text) / ""; position: absolute; inset: 0; z-index: -1; -webkit-text-stroke: .29em var(--accent); }
.hud .mainmenu h1[data-long="1"] { --ch: 12; }
.hud .mainmenu h1[data-long="2"] { --ch: 8.5; }
.hud .mainmenu h1[data-long="2"]::before { content: none; } /* small letters would only grow spikes */
.hud .mainmenu .presents, .hud .mainmenu .sub { margin: 0; border-radius: 8px; background: var(--accent-ink); color: var(--accent); font-weight: 800; text-wrap: balance; }
/* The publisher's mark, in the corner opposite the switches. */
.hud .mainmenu .presents { position: absolute; top: 12px; left: 12px; box-sizing: border-box; max-width: 78px; padding: 3px 6px 4px 7px; font-size: 13px; line-height: 1.15; text-align: left; }
.hud .mainmenu .sub { margin-top: 16px; padding: 3px 12px; font-size: 15px; }

/* The buttons. */
.mainmenu .menubody { display: flex; flex-direction: column; justify-content: center; padding: 18px 20px 16px; }
.hud .mainmenu .entries { width: 100%; max-width: 340px; margin: 0 auto; gap: 10px; }
.hud .mainmenu .primary, .hud .mainmenu .entry { font-family: var(--font); line-height: 1.15; transition: transform .09s ease-out, box-shadow .09s ease-out; }
.hud .mainmenu .primary { min-height: 58px; padding: 8px 20px; border-radius: 999px; font-size: 21px; font-weight: 800; }
.hud .mainmenu .toonline { margin-bottom: 6px; }
.hud .mainmenu .entry { min-height: 46px; padding: 6px 18px; border-radius: 999px; font-size: 17px; font-weight: 700; box-shadow: 0 3px 0 var(--line); }
.hud .mainmenu .primary:hover { filter: brightness(1.05); }
/* The ring is ink: the accent's own edge would melt into the button's thickness. */
.hud .mainmenu :is(button, select):focus-visible, .hud[data-pad] .mainmenu :is(button, select):focus { outline: 3px solid var(--ink); outline-offset: 3px; }
/* A cardboard piece goes down by its own thickness. */
.hud .mainmenu .primary:active { transform: translateY(4px); box-shadow: 0 0 0 var(--accent-edge); }
.hud .mainmenu .entry:active { transform: translateY(3px); box-shadow: 0 0 0 var(--line); }
.hud .mainmenu .menunotes { margin: 0; font: 600 13px/1.35 var(--font); }
.hud .mainmenu .packarea { width: 100%; max-width: 340px; }
.hud .mainmenu .packarea select { min-height: 44px; font: 700 16px var(--font); }
.hud .mainmenu .packproblems { flex-shrink: 0; }
.hud .mainmenu .help { margin: 12px 0 0; font-size: 13px; color: var(--muted); }
/* "Enter" says nothing to a finger; a controller's own buttons stay. */
@media (hover: none) and (pointer: coarse) { .mainmenu .help .bykeys { display: none; } .hud:not([data-pad]) .mainmenu .help { display: none; } }

/* The box's side: what is inside, and the edition. */
.mainmenu .boxside { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 16px; padding: 9px 20px; border-radius: 0 0 16px 16px;
  background: var(--accent); color: var(--accent-ink); font-size: 14px; font-weight: 800; text-align: left; }
.mainmenu .boxside p { margin: 0; }
.hud .mainmenu .version { margin: 0; font-size: 13px; font-weight: 700; color: inherit; }

/* Wider than tall: the buttons on the left, the lid on the right under the corner's switches. */
@media (min-width: 700px) and (min-aspect-ratio: 1/1) {
  .hud .mainmenu { width: min(920px, calc(var(--vw) - 32px)); grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); }
  .mainmenu .lid { grid-area: 1 / 2; min-height: min(480px, calc(var(--vh) - 90px)); border-radius: 0 16px 0 0; padding-bottom: 24px; box-shadow: -3px 0 0 var(--accent-edge); }
  .mainmenu .menubody { grid-area: 1 / 1; padding: 26px 30px; }
  .mainmenu .boxside { grid-area: 2 / 1 / 3 / 3; padding: 10px 30px; }
}
/* A handheld lying down: everything on one screen. */
@media (max-height: 480px) and (orientation: landscape) {
  .screen > .panel.mainmenu { margin: 8px 0 13px; }
  .mainmenu .menubody { padding: 14px 22px 12px; }
  .hud .mainmenu .entries { gap: 8px; }
  .hud .mainmenu .primary { min-height: 56px; font-size: 20px; }
  .hud .mainmenu .toonline { margin-bottom: 4px; }
  .hud .mainmenu .entry { min-height: 44px; padding: 4px 16px; font-size: 16px; }
  .hud .mainmenu .help { margin-top: 8px; }
  .mainmenu .boxside { padding: 6px 22px; }
}
@media (prefers-reduced-motion: reduce) { .hud .mainmenu .primary, .hud .mainmenu .entry { transition: none; } }
`;
