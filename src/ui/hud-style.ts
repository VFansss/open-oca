// The HUD's styles: pastel panels over the 3D view. Phone layout (narrow screens):
// the timeline moves to the left edge, compact, and the panels shrink.

/** CSS for src/ui/hud.ts. */
export const HUD_CSS = `
/* The interface's light (GDD 32, rule 8): light by default, dark with ui_theme dark or auto at night. */
.hud { --ink: #3f3647; --ink2: #4a4458; --muted: #6f6474; --faint: #766b7b; --kbd-ink: #6b5844;
  --panel: #fffaf2; --surface: #fff; --field: #fffdf8; --hover: #fdf3e2; --chip: #efe5d3; --kbd: #f1e7d6; --glass: rgba(255,251,243,.92);
  --line: #d7c9ad; --line2: #e3d8c3;
  --accent: #e8838f; --accent-ink: #2b2433; --accent-edge: #a9505c; --roll: #f7d98a; --roll-ink: #4a3f2e; --roll-edge: #c9a54f;
  --veil: rgba(207,230,242,.55); --strong: #4a4458; --font: system-ui, "Segoe UI", sans-serif; }
.hud[data-ui="dark"] { --ink: #f3ecf7; --ink2: #ebe2f2; --muted: #cfc4d6; --faint: #c2b6ca; --kbd-ink: #e8dccb;
  --panel: #2b2433; --surface: #352d3f; --field: #3a3145; --hover: #433852; --chip: #463b52; --kbd: #3a3145; --glass: rgba(43,36,51,.92);
  --line: #5e5169; --line2: #4f4459; }
.hud[data-ui="dark"] .turbo.on { border-color: var(--ink); }
.hud[data-ui="dark"] .creditspanel a.source { color: #c3adf0; }
.hud .panel, .hud .card, .hud .player, .hud .timeline .loop, .hud .lobby .seat, .hud .lobby > .pinned { transition: background-color .4s, color .4s; }

/* The online room over the match: no pause button or clock behind it (no pause → room → pause loop). */
.hud:has(> .screen:not(.hidden) .panel.overmatch) .pausebtn, .hud:has(> .screen:not(.hidden) .panel.overmatch) .topinfo { display: none; }
/* The screen's width as a block of the interface sees it: the larger text (GDD 24 rule 2) zooms the blocks, and the plain screen width does not know. */
.hud { --vw: calc(100vw / var(--text-scale, 1)); }
.hud { position: fixed; inset: 0 0 var(--game-safe-bottom, 0px); pointer-events: none; font: 15px/1.3 var(--font); color: var(--ink); }
.hud .hidden { display: none !important; }
.hud button { pointer-events: auto; font: inherit; cursor: pointer; }
/* A button's text is the interface's ink, light or dark, not the browser's black: any rule that
   gives a button its own colour still wins (:where adds no weight). */
.hud :where(button) { color: var(--ink); }
.hud kbd { font: 11px/1 var(--font); background: var(--kbd); border: 1px solid var(--line); border-radius: 4px; padding: 2px 5px; margin-right: 6px; color: var(--kbd-ink); }
.hud svg.pawn, .hud .ic svg { width: 28px; height: 28px; flex: none; }

.pausebtn { position: absolute; top: 10px; left: 10px; display: inline-flex; align-items: center; gap: 4px; min-width: 44px; height: 44px;
  padding: 0 6px 0 4px; border: 2px solid var(--line); border-radius: 12px; background: var(--panel); color: var(--ink2); box-shadow: 0 2px 6px rgba(70,55,60,.15); }
.pausebtn svg { width: 28px; height: 28px; }
/* GDD 19 rule 9: the match's hour, beside the pause button. */
.topinfo { position: absolute; top: 18px; left: 92px; display: flex; align-items: center; gap: 6px; }
.infobtn { width: 30px; height: 30px; padding: 0; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 999px; background: var(--panel); color: var(--ink2); pointer-events: auto; cursor: pointer; box-shadow: 0 2px 6px rgba(70,55,60,.15); }
.infobtn svg { width: 20px; height: 20px; }
.infobtn:hover, .infobtn:focus-visible { color: var(--ink); border-color: var(--line2); }
.matchinfo dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; margin: 4px 0 6px; text-align: left; }
.matchinfo dt { color: var(--muted); font-size: 13px; align-self: center; }
.matchinfo dd { margin: 0; font-weight: 600; }
/* A portrait screen: each value under its label, the rows one after the other (GDD 22 rule 10b). */
@media (orientation: portrait) {
  .matchinfo dl { grid-template-columns: 1fr; gap: 0; }
  .matchinfo dt { font-size: 12px; margin-top: 10px; }
  .matchinfo dt:first-child { margin-top: 0; }
}
.clockchip { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 8px 0 4px;
  border: 1px solid var(--line); border-radius: 999px; background: var(--panel); color: var(--ink2); font: 700 13px/1 var(--font); font-variant-numeric: tabular-nums; pointer-events: none; }
.clockchip svg { width: 18px; height: 18px; }
.teamchip { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 9px 0 4px;
  border: 1px solid var(--line); border-radius: 999px; background: var(--panel); color: var(--ink2); font: 700 13px/1 var(--font); font-variant-numeric: tabular-nums; pointer-events: none; }
.teamchip svg { width: 18px; height: 18px; }
.teamchip .steps { display: inline-flex; gap: 2px; }
.teamchip .steps i { width: 6px; height: 14px; border-radius: 2px; border: 1px solid var(--line2); background: transparent; }
.teamchip .steps i.on { background: #4a90d9; border-color: #1f4f86; }
.teamchip.danger { border-color: #ffd000; box-shadow: 0 0 0 2px #141414 inset; }
.teamchip.danger .steps i.on { background: #e0503a; border-color: #8a2a1c; }
@media (max-width: 600px) { .teamchip .lb, .teamchip .steps { display: none; } }
.lobby .clockfields { flex-direction: row !important; flex-wrap: wrap; gap: 8px !important; }
.lobby .clockfield { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--muted); }
.lobby .clockfield input { min-height: 36px; border: 1px solid var(--line2); border-radius: 8px; padding: 0 6px; font: 600 15px var(--font); color: var(--ink); background: var(--field); }
.lobby .clockfield .clock-minutes { width: 5.5em; }
.lobby .options-col .clockkind, .lobby .options-col .playlist { width: 100%; }
.lobby .matches { margin: 0; padding-left: 22px; font-weight: 600; color: var(--ink); }
.lobby .matches li { margin: 2px 0; }
.results .playlistpos { margin: 0 0 4px; font-weight: 700; color: var(--ink2); }
.pausebtn kbd { margin-right: 0; }
.menu, .sheet { z-index: 5; background: rgba(60,52,70,.45); }
.menu .panel, .sheet .panel { display: flex; flex-direction: column; align-items: stretch; gap: 12px; }
.menu .panel h2, .sheet .panel h2 { margin: 0; }
/* "Pause" at the top left, on the line of the corner's buttons: centred, it went under them on a phone (2026-12-25). */
.menu .panel h2 { display: flex; flex-wrap: wrap-reverse; white-space: nowrap; line-height: 44px; margin: -14px 0 0 -12px; }
/* The room of the corner's three buttons: a title too long for what is left goes on the line below them. */
.menu .panel h2::after { content: ''; margin-left: auto; width: 136px; height: 40px; }
.menu .panel .sub { margin: 0 0 4px; }
.menu .quit, .menu .options, .menu .openroom, .menu .pauseall, .resuming .pauseall { border: 2px solid var(--line); border-radius: 16px; background: var(--panel); color: var(--ink2); font-size: 17px; font-weight: 600; padding: 10px 20px; }
.nudge { position: absolute; left: 50%; bottom: 120px; transform: translateX(-50%); z-index: 4; pointer-events: auto; background: var(--panel); border: 2px solid var(--line2); border-radius: 16px; box-shadow: 0 10px 30px rgba(70,55,60,.3); padding: 12px 16px; display: flex; align-items: center; gap: 14px; max-width: calc(var(--vw) - 24px); }
.nudge p { margin: 0; font-weight: 600; }
/* The match paused for everyone (GDD 28 rules 5 and 7): the question is not there to think about, nor in the log. */
[data-held] :is(.card, .detail, .actions, .hand, .played, .eventlog, .focus, .nudge) { visibility: hidden; }
.resuming { z-index: 50; }
.resuming .panel { display: flex; flex-direction: column; align-items: center; gap: 10px; }
.resuming small { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.resuming .num { font: 800 96px/1 var(--font); color: var(--ink); font-variant-numeric: tabular-nums; }
.nudge .primary { white-space: nowrap; font-size: 15px; padding: 8px 16px; }
@media (max-width: 560px) { .nudge { flex-direction: column; gap: 8px; bottom: 150px; text-align: center; } }
.card .who.waiting { font-style: italic; }
.side .watchers, .lobby .watchers { font-size: 12px; color: var(--muted); margin: 0; padding-left: 4px; }
.lobby .watchers { text-align: left; margin-top: 4px; }
/* Isolated: the YOU and NOW tags stack over the rows only, never over the die, the messages or the cards (playtest of 2026-12-28). */
.side { position: absolute; isolation: isolate; top: 64px; left: 10px; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.players { display: flex; flex-direction: column; gap: 6px; }
.side .turbo[hidden] { display: none; }
.side .turbo { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border: 2px solid var(--line);
  border-radius: 999px; background: var(--glass); color: var(--ink); font-weight: 700; box-shadow: 0 2px 6px rgba(70,55,60,.15); }
/* Off reads as off (muted, see-through) but stays a button you can press (decision 2026-12-07). */
.side .turbo[data-speed="off"] { color: var(--muted); opacity: .72; box-shadow: none; }
.side .turbo[data-speed="off"]:hover { opacity: 1; }
.turbo .bolts { display: inline-flex; gap: 1px; color: var(--strong); }
.turbo .bolt { width: 11px; height: 15px; }
.side .turbo.on, .lobby .turbo.on { border-color: var(--strong); }
/* Hyperturbo reads like turbo, a second bolt more (playtest 2026-12-14: the white one did not read). */
.side .turbo kbd { font: 700 12px system-ui, sans-serif; font-variant: small-caps; opacity: .7; }
.player { display: flex; align-items: center; gap: 8px; background: var(--glass); border-radius: 12px; padding: 5px 10px 5px 6px;
  border-left: 5px solid var(--c); box-shadow: 0 2px 6px rgba(70,55,60,.15); min-width: 190px; transition: transform .2s; }
.player.turn { transform: translateX(6px); box-shadow: 0 0 0 3px var(--d), 0 3px 10px rgba(70,55,60,.3); }
/* "YOU" and "NOW" beside the rows (playtest of 2026-12-14): strong contrast in every theme. NOW
   slides from row to row; on your row it sits over YOU. */
.mark { position: absolute; top: 0; left: 0; z-index: 1; padding: 2px 8px; border-radius: 999px; font: 800 12px/18px var(--font); letter-spacing: 1px;
  text-transform: uppercase; white-space: nowrap; pointer-events: none; box-shadow: 0 2px 6px rgba(40,35,50,.3); }
.mark.hidden { display: none; }
.mark.you { background: var(--panel); color: var(--ink); border: 2px solid var(--ink); }
.mark.now { background: var(--ink); color: var(--panel); border: 2px solid var(--panel); transition: transform .35s ease; z-index: 2; }
.mark.now.onyou { margin: -15px 0 0 30px; }
/* On a phone the marks are left of the rows: NOW goes up and to the left, off the row. */
@media (max-width: 700px) { .mark.now.onyou { margin: -15px 0 0 -30px; } }
.player .who { display: flex; flex-direction: column; flex: 1; }
/* Players the panel has no room for (GDD 21, rule 2b): a quiet marker between the leader and the next in turn. */
.playersgap { align-self: center; padding: 0 10px; border-radius: 999px; background: var(--glass); color: var(--muted); font-size: 12px; font-weight: 700; line-height: 18px; }
.player .who i { font-style: normal; color: var(--faint); font-size: 12px; }
.player .who .late { align-self: flex-start; }
.player small { color: var(--muted); font-size: 12px; }
.player .attrs { font-size: 12px; text-align: right; display: flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap; }
.player .attrs .attr { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
.player .attrs b { font-size: 16px; color: var(--ink); }
.player .attrs .aicon { width: 18px; height: 18px; }
/* The quiz's tokens (GDD 34 rule 7): one per category, coloured when held. */
.tokens { display: inline-flex; gap: 1px; align-items: center; }
.tokens .aicon { width: 16px; height: 16px; }
.tokens .aicon:not(.held) { opacity: .35; }
.results em .tokens { vertical-align: middle; }
.results em .tokens .aicon { width: 20px; height: 20px; }
.results .collection img { display: block; width: clamp(20px, 5vw, 28px); height: 20px; object-fit: contain; }
.player .attrs .more { pointer-events: auto; border: 0; border-radius: 999px; background: var(--chip); color: var(--ink); font: 600 14px system-ui, sans-serif;
  min-width: 32px; min-height: 28px; padding: 0 8px; cursor: pointer; }

/* The timeline is a roller (systems-index, request 17): a fixed window centred on the
   screen, and a track that slides so the current loop is always in the middle. */
.timeline { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); width: min(calc(var(--vw) - 24px), 980px);
  overflow: hidden; padding: 26px 0 6px; background: var(--glass); border-radius: 16px; pointer-events: auto;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent); }
.timeline .track { position: relative; display: flex; gap: 6px; align-items: flex-end; width: max-content; will-change: transform; }
.timeline .track.slide { transition: transform var(--slide, .45s) cubic-bezier(.3,.7,.3,1); }
/* Reduced motion (GDD 24 rule 3) is data-still on the root: the setting, or the device's on 'auto'. */
.timeline .loop .no { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
.timeline .loop .no svg { width: 34px; height: 34px; filter: drop-shadow(0 1px 1px rgba(255,255,255,.9)); }
.timeline .loop.skipped .ic, .timeline .loop.skipped .lb { opacity: .45; }
.timeline .loop { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; border: 2px solid var(--c); background: var(--panel);
  border-radius: 10px; padding: 4px 6px; min-width: 58px; color: var(--ink); }
.timeline .loop .tag { position: absolute; bottom: calc(100% + 3px); left: 50%; transform: translateX(-50%); font-size: 12px; font-weight: 700;
  font-variant: small-caps; letter-spacing: .5px; text-transform: lowercase; color: var(--ink2); white-space: nowrap; }
.timeline .loop .lb { font-size: 11px; max-width: 64px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.timeline .loop.past { opacity: .45; transform: scale(.9); }
.timeline .loop.current { border-width: 4px; transform: scale(1.15); margin: 0 8px;
  box-shadow: 0 0 0 2px var(--ink2), 0 3px 10px rgba(70,55,60,.3); font-weight: 700; }
.timeline .loop.projected { border-style: dashed; opacity: .7; }
.timeline .loop.end { border-style: dotted; }
.timeline .loop.open { outline: 3px solid var(--ink2); }

.detail { position: absolute; left: 50%; bottom: 96px; transform: translateX(-50%); width: min(360px, calc(var(--vw) - 32px));
  background: var(--panel); border-top: 6px solid var(--c); border-radius: 14px; padding: 12px 16px; box-shadow: 0 6px 18px rgba(70,55,60,.25); pointer-events: auto; }
.detail .ic { float: right; }
.detail h3 { margin: 0 0 6px; font-size: 17px; }
.detail p { margin: 0; }

/* The action zone (art bible, Zona azioni): the main button at the bottom right, the others stacked above it, bottom up. */
.actions { position: absolute; right: 18px; bottom: 96px; display: flex; flex-direction: column-reverse; align-items: flex-end; gap: 8px;
  max-width: min(380px, calc(var(--vw) - 36px)); pointer-events: auto; }
.actions .act { display: flex; align-items: center; gap: 10px; border: 0; border-radius: 999px; min-height: 44px; padding: 7px 20px;
  background: var(--panel); color: var(--ink); font: 700 16px system-ui, sans-serif; text-align: left; cursor: pointer;
  box-shadow: inset 0 0 0 3px var(--c), 0 4px 0 rgba(70,55,60,.25), 0 8px 18px rgba(70,55,60,.2); }
.actions .act.main { min-height: 56px; font-size: 18px; background: var(--c); color: #fff; text-shadow: 0 1px 2px rgba(40,35,50,.45);
  box-shadow: 0 4px 0 rgba(70,55,60,.35), 0 8px 18px rgba(70,55,60,.25); }
.actions .act:active { transform: translateY(2px); }
/* An option nobody can take now: it stays in its place, for its number, and looks off as on the card. */
.actions .act:disabled { cursor: default; transform: none; color: color-mix(in srgb, var(--ink) 55%, var(--panel));
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--ink) 25%, var(--panel)); }
.actions .act kbd { font: 700 12px system-ui, sans-serif; font-variant: small-caps; opacity: .85; }
.roll { display: flex; align-items: center; gap: 10px; border: 0; border-radius: 999px; min-height: 56px;
  background: var(--roll); color: var(--roll-ink); font-size: 20px; font-weight: 700; padding: 0 24px; box-shadow: 0 4px 0 var(--roll-edge), 0 8px 18px rgba(70,55,60,.25); }
.roll:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--roll-edge); }
.roll svg { width: 34px; height: 34px; }

.die { position: absolute; left: 50%; top: 14%; transform: translateX(-50%); width: 84px; height: 84px; filter: drop-shadow(0 6px 10px rgba(70,55,60,.3)); }
.die svg { width: 100%; height: 100%; }
.die.rolling:not(.physical) { animation: shake .12s infinite alternate; }
.die.physical { --die-half: 27px; perspective: 320px; filter: none; }
.die.physical::before { content: ''; position: absolute; inset: 62% 7% 0;
  background: radial-gradient(ellipse, #32233b66, transparent 70%); }
.die-cube { position: absolute; width: calc(2 * var(--die-half)); height: calc(2 * var(--die-half));
  left: calc(50% - var(--die-half)); top: calc(47% - var(--die-half)); transform-style: preserve-3d; }
/* The coloured shell stays solid at the corners; only the inset face is rounded. */
.die-side { position: absolute; inset: -.25px; backface-visibility: hidden;
  background: var(--die-seat); border: 5px solid var(--die-seat); }
.die-side::before { content: ''; position: absolute; inset: 0; border-radius: 3px;
  background: linear-gradient(135deg, color-mix(in srgb, var(--die-seat) 19%, #fffdf5), #e5dbc6);
  box-shadow: inset 0 1px 2px #4c353764, inset 0 -1px 1px #fff9,
    inset 0 0 0 1px color-mix(in srgb, var(--die-seat) 55%, #222); }
.die-side i { position: absolute; width: 16%; aspect-ratio: 1; transform: translate(-50%, -50%);
  border-radius: 50%; background: #302836; box-shadow: inset 0 1px 1px #160f18, 0 1px 0 #fff8; }
.die-value { position: absolute; bottom: 1px; right: 3px; min-width: 22px; padding: 1px 3px;
  border: 2px solid var(--die-seat); border-radius: 8px; background: #fffaf0; color: #302836;
  font: 800 15px/1.1 system-ui, sans-serif; text-align: center; }
.die.rolling .die-value { display: none; }
@keyframes shake { from { transform: translateX(-50%) rotate(-12deg); } to { transform: translateX(-50%) rotate(12deg); } }

.card { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -55%); width: min(420px, calc(var(--vw) - 56px));
  background: var(--panel); border-radius: 18px; padding: 18px 20px; border-top: 10px solid var(--c); box-shadow: 0 12px 30px rgba(70,55,60,.35); pointer-events: auto;
  /* Over the player rows and their YOU and NOW tags, under the log and the menus (playtest of 2026-12-25). */
  z-index: 3; }
.card h3 { margin: 0 0 8px; font-size: 21px; }
.card p { margin: 0 0 12px; }
.card .opts { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-top: 12px; }
.card .opts button { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 700; }
.card .opts .skip { border: 0; border-radius: 999px; padding: 0 16px; background: var(--c); color: #fff; text-shadow: 0 1px 2px rgba(40,35,50,.45); }
.card .opt { text-align: left; border: 2px solid var(--c); background: var(--surface); border-radius: 12px; padding: 10px 12px; color: var(--ink); }
.card .opt:hover { background: var(--hover); }
/* The face of the player the card is for, over its top edge (request of 2026-12-20); not on a phone. */
.card .face { position: absolute; left: 50%; top: -10px; transform: translate(-50%, -58%); width: 76px; height: 76px; padding: 4px; box-sizing: border-box; border-radius: 50%; background: var(--panel); box-shadow: 0 4px 12px rgba(40,35,50,.3); line-height: 0; }
.card .face svg { width: 100%; height: 100%; }
.card.withface { padding-top: 38px; }
@media (max-width: 700px), (max-height: 480px) { .card .face { display: none; } .card.withface { padding-top: 18px; } }
/* A phone, or a short landscape screen: the answers only in the action zone (GDD 22 rule 5, 2026-12-14). */
@media (max-width: 700px), (max-height: 480px) { .card .opts { display: none; } }
/* A short wide screen (a handheld, M-13): the answers are only in the action zone, on the right; the card
   goes in the room on its left instead of covering them (playtest of 2026-12-25). 400px: the zone and its margin;
   480px: those, the card's paddings and a margin on each side. */
@media (min-width: 701px) and (max-height: 480px) {
  .hud:has(.actions .act) .card { left: calc((var(--vw) - 400px) / 2); width: min(420px, calc(var(--vw) - 480px)); }
}
.card .opts kbd, .card .choices kbd { font: 700 12px system-ui, sans-serif; font-variant: small-caps; opacity: .8; }
.card .choices { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.card .choices li { display: flex; align-items: center; gap: 8px; border: 2px dashed var(--line); border-radius: 12px; padding: 8px 12px; color: var(--muted); }
.card .choices li.picked { border: 3px solid var(--c); color: var(--ink); font-weight: 700; background: var(--surface); }
.hud .warn { display: inline-block; margin-left: 8px; padding: 1px 7px; border-radius: 999px; background: var(--w); color: #fff; font: 700 12px/1.5 system-ui, sans-serif; white-space: nowrap; }
.card .who { font-style: italic; color: var(--muted); margin: 0; }
/* GDD 35 rule 7b: what the card did, in numbers; near the team's defeat the line warns, red one step away. */
.card .outcome { list-style: none; margin: 8px 0 10px; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.card .outcome li { font-weight: 700; font-size: 15px; line-height: 1.35; color: var(--ink); }
.card .outcome li.near { align-self: flex-start; padding: 2px 9px; border-radius: 8px; background: #f2c14e; color: #2a2230; }
.card .outcome li.last, .card .outcome li.lost { align-self: flex-start; padding: 2px 9px; border-radius: 8px; background: #b23a48; color: #fff; }
.card .bar { height: 6px; margin: 12px -20px -18px; background: rgba(74,68,88,.12); border-radius: 0 0 18px 18px; overflow: hidden; }
.card .bar span { display: block; height: 100%; width: 0; background: var(--c); }
/* The quiz's question (GDD 34 rules 13–16): the answers in the card, one under the other, full width, also on a
   phone; the countdown drains; the right answer green, a wrong pick red. */
/* Its body scrolls on a short screen, edge to edge of the card; the card itself does not, or it would cut the
   face over its top edge (playtest of 2026-12-21). 66px: the card's top border and paddings. */
.card.question .body { max-height: calc(100vh - 32px - 66px); overflow-y: auto; margin: 0 -20px -18px; padding: 0 20px 18px; border-radius: 0 0 18px 18px; }
.card.question.withface .body { max-height: calc(100vh - 32px - 86px); }
.card.question h3 { display: flex; align-items: center; gap: 10px; color: var(--c); }
.card.question .secs { margin-left: auto; min-width: 2ch; text-align: right; font: 700 18px system-ui, sans-serif; color: var(--muted); font-variant-numeric: tabular-nums; }
.card.question.hurry .secs { color: #c0392b; }
.card.question p { font-size: 18px; font-weight: 600; }
.card.question p.note { display: inline-block; margin: 0 0 10px; padding: 3px 10px; border-radius: 999px; background: var(--c); color: #fff; font: 700 13px/1.4 system-ui, sans-serif; text-shadow: 0 1px 2px rgba(40,35,50,.45); }
.card.question .opts { display: flex; align-items: stretch; }
.card.question .opts button { width: 100%; }
.card.question .bar.timer { position: sticky; bottom: -18px; }
.card .opt.right, .card .choices li.right { border: 3px solid #2e8b57; background: #e3f4ea; color: #1d5e3a; font-weight: 700; }
.card .opt.wrong, .card .choices li.wrong { border: 3px solid #c0392b; background: #fbe4e1; color: #8e2a1f; font-weight: 700; }
.card .opt:disabled { cursor: default; }
.card .opt:disabled:not(.right):not(.wrong) { opacity: .6; }

.toast { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); background: rgba(63,54,71,.88); color: #fff;
  border-radius: 12px; padding: 8px 16px; max-width: min(560px, calc(var(--vw) - 260px)); text-align: center; }
.toast .effect { display: block; margin-top: 2px; text-wrap: balance; }

.perfhint { position: absolute; left: 50%; top: 60px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; max-width: calc(var(--vw) - 32px);
  background: var(--panel); color: var(--ink); border: 2px solid var(--line); border-radius: 14px; padding: 8px 10px 8px 14px; box-shadow: 0 6px 18px rgba(70,55,60,.25); pointer-events: auto; z-index: 3; }
.perfhint .on { min-height: 40px; border: 0; border-radius: 10px; background: var(--ink2); color: var(--panel); font-weight: 700; padding: 0 14px; }
.perfhint .no { min-width: 40px; min-height: 40px; border: 0; background: none; color: var(--muted); }
/* Above the timeline, at its left end (playtest of 2026-12-14: top right was out of the way). */
.focus { position: absolute; left: max(12px, calc(50% - 490px)); bottom: calc(12px + var(--tlh, 98px) + 10px); border: 0; border-radius: 12px; background: var(--strong); color: var(--panel); padding: 10px 14px;
  box-shadow: 0 4px 12px rgba(70,55,60,.3); }

.screen { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: var(--veil); pointer-events: auto; }
/* A panel taller than the screen (a short, wide handheld) scrolls with the screen, from its top. */
.screen { overflow-y: auto; align-items: safe center; overscroll-behavior: contain; }
.screen > .panel { flex-shrink: 0; margin: 12px 0; }
/* The room and the options over the match cover the YOU and NOW tags and the event log too, as the menus do. */
.screen:has(> .panel.overmatch), .screen:has(> .optionspanel) { z-index: 5; }
.panel { background: var(--panel); border-radius: 22px; padding: 26px 32px; text-align: center; box-shadow: 0 14px 40px rgba(70,55,60,.3); width: min(440px, calc(var(--vw) - 32px)); }
.panel h1 { margin: 4px 0 0; font-size: 46px; letter-spacing: 1px; color: var(--ink2); }
/* The pack corner sits apart from the menu entries, at least one button's height below them. */
.mainmenu .packarea { display: flex; flex-direction: column; align-items: stretch; gap: 10px; margin: 58px auto 0; width: min(300px, 100%); }
.mainmenu .packarea select { min-height: 40px; border: 1px solid var(--line2); border-radius: 10px; background: var(--surface); font: 15px var(--font); color: var(--ink); padding: 0 10px; }
.mainmenu .packproblems { text-align: left; font-size: 13px; color: var(--ink); border: 2px solid #b23a48; border-radius: 10px; padding: 6px 10px; margin: 10px 0 0; max-height: 140px; overflow: auto; }
.panel h2 { margin: 0 0 12px; }
.panel .sub { margin: 4px 0 18px; color: var(--muted); }
.panel .help { font-size: 12px; color: var(--faint); margin: 14px 0 0; }
.lobby { max-height: calc(100vh / var(--text-scale, 1) - 24px); max-height: calc(100dvh / var(--text-scale, 1) - 24px); overflow-y: auto; width: min(880px, calc(var(--vw) - 24px)); }
.lobby { padding: 16px 24px; box-sizing: border-box; }
/* A framed screen that is no lobby: the same measures, and words that start at the left. */
.framed:not(.lobby) { max-height: calc(100vh / var(--text-scale, 1) - 24px); max-height: calc(100dvh / var(--text-scale, 1) - 24px); overflow-y: auto; width: min(880px, calc(var(--vw) - 24px)); padding: 16px 24px; box-sizing: border-box; font-size: 15px; text-align: left; }
.framed:not(.lobby) h2 { margin: 0 0 6px; font-size: 18px; font-weight: 800; }
.framed:is(:not(.lobby), .ghost) :is(.entry, .primary) { font: 700 16px/1.15 var(--font); border-radius: 999px; }
.framed:is(:not(.lobby), .ghost) .primary { font-weight: 800; }
.framed:not(.lobby) .sub { margin: 2px 0 12px; color: var(--ink2); line-height: 1.4; }
.framed:not(.lobby) > .help { margin: 12px 0 0; text-align: left; }
.lobby h1 { font-size: 28px; margin: 0 0 12px; }
/* Two columns on a wide screen: players left, match options right; stacked on a phone (request of 2026-12-06). */
.lobby .cols { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 20px; align-items: start; text-align: left; }
/* GDD 31 rule 1c (2026-12-25): the Mode's "How to play" always in view where it fits: a third column
   on the right from 1000 px, under the two columns on a tablet held upright, behind a button on a phone. */
.lobby:has(.cols.withhow) { width: min(1240px, calc(var(--vw) - 24px)); }
.lobby .cols.withhow { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr) minmax(0, 2.2fr); }
.lobby .howto-col .howto { gap: 0; }
/* Its own box, scrolling inside (request of 2026-12-25): a shadow at the top or bottom edge says there is more
   to read that way, and goes once the end is reached (the covers scroll with the text, the shadows stay). */
.lobby .howtobox { border: 2px solid var(--line2); border-radius: 14px; padding: 4px 12px; overflow-y: auto;
  background:
    linear-gradient(var(--field) 30%, transparent) center top / 100% 28px no-repeat local,
    linear-gradient(transparent, var(--field) 70%) center bottom / 100% 28px no-repeat local,
    radial-gradient(farthest-side at 50% 0, color-mix(in srgb, var(--ink) 35%, transparent), transparent) center top / 100% 14px no-repeat scroll,
    radial-gradient(farthest-side at 50% 100%, color-mix(in srgb, var(--ink) 35%, transparent), transparent) center bottom / 100% 14px no-repeat scroll,
    var(--field); }
.lobby .howtobox:focus-visible { outline: 2px solid var(--line); outline-offset: 2px; }
.lobby .howto-col .howto section { padding: 6px 0; border: none; border-radius: 0; background: none; border-bottom: 1px solid var(--line2); }
.lobby .howto-col .howto section:last-child { border-bottom: none; }
.lobby .howto-col .howto h3 { font-size: 14px; }
.lobby .howto-col .howto p { font-size: 13px; line-height: 1.35; margin-top: 2px; }
.lobby .chosenrow .howtobtn { display: none; }
@media (min-width: 1000px) {
  .lobby .howtobox { max-height: calc(100dvh / var(--text-scale, 1) - 290px); }
}
@media (min-width: 701px) and (max-width: 999px) {
  .lobby:has(.cols.withhow) { width: min(880px, calc(var(--vw) - 24px)); }
  .lobby .cols.withhow { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
  .lobby .howto-col { grid-column: 1 / -1; }
  .lobby .howto-col .howto { display: grid; grid-template-columns: 1fr 1fr; column-gap: 20px; }
  .lobby .howto-col .howto section:nth-last-child(2):nth-child(odd) { border-bottom: none; }
}
@media (max-width: 700px) {
  .lobby .cols.withhow { grid-template-columns: minmax(0, 1fr); }
  .lobby .howto-col { display: none; }
  .lobby .chosenrow .howtobtn { display: inline-flex; }
}
.lobby .options-col .row { flex-direction: column; align-items: flex-start; gap: 6px; }
.lobby .startrow, .results .startrow { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 14px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line2); }
/* The frame of every menu but the main one (GDD 22 rule 5h): "Back" at the top left and, where the screen has a
   step forward, its button at the bottom right, in two bars that stay while the middle scrolls. A control the focus reaches stops clear of them. */
.framed:has(> .pinned) { padding-top: 0; padding-bottom: 0; scroll-padding: 72px 0 84px; }
/* With no bar at the bottom (the online room, for a guest or over the match) the panel keeps its foot. */
.framed:has(> .pinned):not(:has(> .startrow.pinned)) { padding-bottom: 20px; scroll-padding-bottom: 12px; }
.framed > .pinned { position: sticky; z-index: 2; display: flex; align-items: center; margin: 0 -24px; padding: 10px 24px; background: var(--panel); }
.framed > .topbar { top: 0; gap: 8px 14px; margin-bottom: 4px; }
.framed > .topbar h1 { flex: 1; min-width: 0; margin: 0; font-size: 26px; line-height: 1.15; text-align: left; text-wrap: balance; }
.framed > .startrow.pinned { bottom: 0; flex-wrap: nowrap; justify-content: flex-end; gap: 18px; margin-top: 10px; }
.framed > .startrow.pinned .help { flex: 1; margin: 0; text-align: left; }
.framed > .startrow.pinned .need { color: var(--ink); font-weight: 600; }
.framed > .startrow.pinned .primary { flex: none; max-width: 100%; min-width: 150px; min-height: 48px; font-size: 20px; font-weight: 700; }
.backbtn { flex: none; display: inline-flex; align-items: center; gap: 8px; padding: 6px 16px 6px 10px; }
.topbar .backbtn { font-size: 16px; font-weight: 700; }
.backbtn svg { width: 22px; height: 22px; display: block; flex: none; }
/* The online room's corner lies in the bar, right of the title. */
.topbar > :is(.uitoggle, .fsbtn.corner, .musicbtn) { position: static; flex: none; }
.topbar > .musicbtn { order: 1; } .topbar > .uitoggle { order: 2; } .topbar > .fsbtn { order: 3; }
@media (max-width: 640px) {
  .framed > .pinned { margin: 0 -16px; padding: 8px 16px; }
  .framed:has(> .pinned) { padding-left: 16px; padding-right: 16px; }
  .framed > .topbar h1 { font-size: 21px; }
  /* A round arrow, as the corner's buttons; its word stays as the button's name. */
  .topbar .backbtn { width: 44px; height: 44px; padding: 0; justify-content: center; border-radius: 50%; }
  .topbar .backbtn span { display: none; }
  .framed > .topbar:has(> .uitoggle) { flex-wrap: wrap; }
  .topbar:has(> .uitoggle) > .musicbtn { margin-left: auto; }
  .topbar:has(> .uitoggle) > h1 { order: 4; flex-basis: 100%; }
  /* The keys' line would take the room of the button: only a controller's shows, over it. */
  .hud:not([data-pad]) .startrow.pinned .help:not(.need) { display: none; }
  .hud[data-pad] .framed > .startrow.pinned:has(.help:not(.need)) { flex-direction: column; align-items: stretch; gap: 6px; }
  .framed > .startrow.pinned .primary { align-self: flex-end; }
}
/* A finger has no keys: the lines that name them go, and the key's name on a button. */
@media (hover: none) and (pointer: coarse) {
  .hud:not([data-pad]) .help:has(> .bykeys) { display: none; }
  .hud :is(.ok, .skip, .optionspanel .mute) kbd { display: none; }
}
@media (max-height: 480px) and (orientation: landscape) {
  .framed > .pinned { margin: 0 -22px; padding: 6px 22px; }
  .framed:has(> .pinned) { padding-left: 22px; padding-right: 22px; scroll-padding: 60px 0 66px; }
  .framed > .topbar h1 { font-size: 22px; }
}
/* The sun/moon switch, top right of the main and pause menus (GDD 32 rule 8). */
.panel { position: relative; }
.uitoggle { position: absolute; top: 12px; right: 12px; width: 44px; height: 44px; border-radius: 50%; border: 2px solid var(--line); background: var(--surface); color: var(--ink2); padding: 9px; cursor: pointer; }
.uitoggle:hover { background: var(--hover); }
/* The full-screen switch (rule 10e): at the corner, the sun/moon and the note one step left. */
.fsbtn.corner { position: absolute; top: 12px; right: 12px; width: 44px; height: 44px; border-radius: 50%; border: 2px solid var(--line); background: var(--surface); color: var(--ink2); padding: 9px; cursor: pointer; }
.fsbtn.corner:hover { background: var(--hover); }
.fsbtn svg { width: 100%; height: 100%; display: block; }
.panel:has(> .fsbtn.corner) > .uitoggle { right: 64px; }
.panel:has(> .fsbtn.corner) > .musicbtn { right: 116px; }
/* A narrow screen: the panel's width holds its padding, so it never runs past the screen's sides. */
@media (max-width: 520px) { .panel { box-sizing: border-box; } }
.fsbtn:not(.corner) { width: 30px; height: 30px; padding: 4px; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 999px; background: var(--panel); color: var(--ink2); pointer-events: auto; cursor: pointer; box-shadow: 0 2px 6px rgba(70,55,60,.15); }
.fsbtn:not(.corner):hover, .fsbtn:not(.corner):focus-visible { color: var(--ink); border-color: var(--line2); }
.uitoggle svg { width: 100%; height: 100%; display: block; }
.panel .duration { margin: 0 0 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
.panel.results .why { margin: -4px 0 8px; font-weight: 600; color: var(--ink); }
.menu .panel .duration { margin: 0; }
.entry { min-height: 44px; border: 2px solid var(--line); border-radius: 14px; background: var(--surface); color: var(--ink); font-size: 17px; font-weight: 700; padding: 8px 22px; cursor: pointer; }
.entry:hover { background: var(--hover); }
.mainmenu .entries { display: flex; flex-direction: column; align-items: stretch; gap: 10px; margin: 6px auto 0; width: min(300px, 100%); }
/* GDD 22 rule 5e: what is not as usual, right under "Options"; a tap opens the options. */
.mainmenu .menunotes { margin: -4px 0 0; padding: 2px 6px; border: 0; background: none; font: 12px/1.35 var(--font); color: var(--muted); cursor: pointer; text-align: center; }
.mainmenu .menunotes:hover, .mainmenu .menunotes:focus-visible { color: var(--ink); text-decoration: underline; }
.mainmenu .menunotes.hidden { display: none; }
.panel .version { font-size: 12px; color: var(--faint); margin: 8px 0 0; }
.mainmenu .version { user-select: none; -webkit-user-select: none; touch-action: manipulation; }
.creditspanel .sounds a { color: inherit; }
.creditspanel a { overflow-wrap: anywhere; } /* a long address stays in its column (BUG-018) */
.creditspanel .creditcols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px 24px; align-items: start; }
.creditspanel section { min-width: 0; }
.creditspanel section.pack { border-left: 1px solid var(--line2); padding-left: 24px; }
.creditspanel .packname small, .creditspanel .license, .creditspanel .authors { color: var(--ink2); font-size: 14px; }
.creditspanel .about { line-height: 1.5; color: var(--ink); }
.creditspanel section.soundtrack { grid-column: 1 / -1; border-top: 1px solid var(--line2); padding-top: 12px; }
.creditspanel section.soundtrack ul.music { columns: 2; column-gap: 32px; }
.creditspanel section.soundtrack li { break-inside: avoid; margin-bottom: 3px; }
@media (max-width: 700px) {
  .creditspanel .creditcols { grid-template-columns: minmax(0, 1fr); }
  .creditspanel section.soundtrack ul.music { columns: 1; }
  .creditspanel section.pack { border-left: 0; padding-left: 0; border-top: 1px solid var(--line2); padding-top: 12px; }
}
.creditspanel .readme { line-height: 1.5; color: var(--ink); }
.creditspanel a.source { font-weight: 700; color: #7a55c8; font-size: 17px; }
.creditspanel small { color: var(--faint); word-break: break-all; }
.loadpackpanel .ways { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; margin: 4px 0; }
.loadpackpanel section { border: 2px solid var(--line2); border-radius: 14px; padding: 12px 14px; background: var(--field); }
.loadpackpanel .soon { font-size: 12px; font-weight: 600; color: var(--faint); white-space: nowrap; }
.loadpackpanel p { line-height: 1.45; color: var(--ink2); margin: 0 0 8px; }
.loadpackpanel code { display: block; font-size: 12px; color: var(--ink); word-break: break-all; }
/* GDD 31 rule 6b: the seat's pawn opens the look panel; colours and figures another seat holds are greyed out. */
.lobby .seat .look { position: relative; padding: 0; border: 0; background: none; cursor: pointer; border-radius: 12px; line-height: 0; pointer-events: auto; }
.lobby .seat .look .pencil { position: absolute; right: -5px; bottom: -5px; width: 19px; height: 19px; border: 2px solid var(--surface); border-radius: 50%; }
.lobby .seat .look:hover, .lobby .seat .look:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
.lookpanel { position: fixed; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center; background: var(--veil); padding: 12px; }
.lookcard { background: var(--panel, #fffaf0); border-radius: 16px; padding: 14px 16px 0; width: min(560px, calc(var(--vw) - 24px)); max-height: calc(100vh - 24px); max-height: calc(100dvh - 24px); overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,.25); text-align: center; }
.lookcard h3 { margin: 0 0 8px; }
/* "Done" stays in sight at the card's foot, with room under it, however many figures a pack has; dvh: a phone's
   browser bars do not hide it (playtest of 2026-12-25). */
.lookcard .lookdone { position: sticky; bottom: 12px; margin: 12px 0 14px; }
.lookcard h4 { margin: 8px 0 6px; font-size: 13px; text-align: left; color: var(--ink2); display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.lookloading { font-size: 11px; font-weight: 600; color: var(--faint); animation: lookpulse 1.1s ease-in-out infinite; }
@keyframes lookpulse { 0%, 100% { opacity: .45; } 50% { opacity: 1; } }
.lookbody { display: flex; gap: 14px; align-items: flex-start; }
.lookstage { display: flex; flex-direction: column; align-items: center; gap: 6px; flex-shrink: 0; }
.lookpreview { width: 180px; height: 180px; flex-shrink: 0; border-radius: 12px; background: var(--surface); touch-action: none; }
.lookzoom { display: flex; gap: 8px; }
.lookzoom button { width: 32px; height: 28px; padding: 0; border-radius: 8px; border: 1.5px solid var(--line2); background: var(--surface); color: var(--ink); font-size: 16px; font-weight: 700; line-height: 1; cursor: pointer; }
.lookzoom button:disabled { opacity: .35; cursor: not-allowed; }
.lookgrids { flex: 1; min-width: 0; }
.swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
.swatch { aspect-ratio: 1; min-width: 28px; border-radius: 50%; border: 3px solid var(--d); background: var(--c); cursor: pointer; padding: 0; }
.swatch.on { box-shadow: 0 0 0 3px var(--panel, #fff), 0 0 0 6px var(--ink); }
.figs { display: grid; grid-template-columns: repeat(auto-fill, minmax(86px, 1fr)); gap: 6px; }
.fig { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 4px; border: 2px solid var(--line2); border-radius: 10px; background: var(--surface); cursor: pointer; font-size: 12px; }
.fig svg { width: 30px; height: 30px; }
.fig .packfig { font-size: 22px; line-height: 30px; color: var(--ink); }
.fig.on { border-color: var(--ink); font-weight: 700; }
.swatch[disabled], .fig[disabled] { opacity: .28; filter: grayscale(1); cursor: not-allowed; }
.lookdone { margin-top: 12px; }
@media (max-width: 600px) { .lookbody { flex-direction: column; align-items: center; } .lookpreview { width: 140px; height: 140px; } }
.loadpackpanel .fromdisk.over { outline: 3px dashed var(--accent, #c9806a); outline-offset: 2px; }
.loadpackpanel .fromdisk input[type=file] { display: none; }
.loadpackpanel .opening { font-weight: 600; color: var(--ink); }
@media (max-width: 600px) { .loadpackpanel .ways { grid-template-columns: minmax(0, 1fr); } }
.lobby .sub { margin: 2px 0 10px; }
.lobby .logo svg { width: 34px; height: 34px; }
.lobby .help { margin-top: 8px; }
.lobby h2 { font-size: 18px; font-weight: 800; text-align: left; margin: 0 0 6px; }
.lobby .seats { list-style: none; margin: 0 0 10px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.lobby .players-col .seats { container: seats / inline-size; }
.lobby .speedhint { color: var(--muted); font-size: 12px; line-height: 1.35; }
.lobby .seat { display: flex; align-items: center; gap: 10px; border: 2px solid var(--line2); background: var(--surface); border-radius: 14px; padding: 6px 8px; }
/* The pawn stands on a tile of its seat's colour: whose row it is, at a glance. */
.lobby .seat svg.pawn { box-sizing: border-box; width: 44px; height: 44px; padding: 3px; flex: none; border-radius: 12px; background: color-mix(in srgb, var(--c) 38%, var(--surface)); }
.lobby .seat .name { flex: 1; min-width: 0; min-height: 40px; border: 2px solid var(--line2); border-radius: 10px; padding: 0 10px; font: 700 16px var(--font); color: var(--ink); background: var(--field); }
.lobby .seat .kind { flex: none; box-sizing: border-box; min-height: 40px; width: 84px; padding: 0 6px; border: 2px solid var(--line); border-radius: 999px; background: var(--surface); font: 700 15px var(--font); color: var(--ink); }
.lobby .seat.k-human .kind { border-color: var(--c); }
.lobby .seat .kind.online { display: inline-flex; align-items: center; justify-content: center; }
/* GDD 31 rule 3 (2026-12-20): every row keeps the same places: the level's slot, the pill, the ✕. */
.lobby .seat .levelslot { flex: none; width: 7.2em; display: flex; justify-content: flex-end; }
.lobby .seat .levelslot .level { width: 100%; }
.lobby .seat .clear { flex: none; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 50%; border: 1px solid transparent; background: none; color: var(--ink2); font-size: 15px; cursor: pointer; padding: 0; }
.lobby .seat button.clear:hover, .lobby .seat button.clear:focus-visible { border-color: var(--line2); background: var(--field); color: var(--ink); }
/* GDD 31 rule 3 (playtest of 2026-12-25): a list too narrow for one line gives every seat a second one,
   lower than the first. Above, who sits there: the pawn, the name, the cross. Below, small, how it is
   played: the pill, the AI's level, the wins. Every thing has its place, also when its neighbour is missing. */
@container seats (max-width: 460px) {
  .lobby .seat { display: grid; grid-template: "pawn name name name clear" 38px "pawn kind level wins wins" 32px / auto 78px minmax(0, 1fr) auto 32px; gap: 6px 8px; padding: 8px; }
  .lobby .seat > .look, .lobby .seat > svg.pawn { grid-area: pawn; align-self: center; }
  .lobby .seat .look svg.pawn, .lobby .seat > svg.pawn { width: 52px; height: 52px; }
  .lobby .seat .name { min-height: 38px; }
  .lobby .seat .name { grid-area: name; }
  .lobby .seat .clear { grid-area: clear; }
  .lobby .seat .kind { grid-area: kind; width: 100%; min-height: 32px; height: 32px; padding: 0 4px; font-size: 14px; }
  .lobby .seat .levelslot { grid-area: level; width: 100%; max-width: 8em; }
  .lobby .seat:not(:has(> .wins)) .levelslot { grid-column: 3 / -1; }
  .lobby .seat .levelslot .level { min-height: 32px; height: 32px; font-size: 14px; }
  .lobby .seat .wins { grid-area: wins; justify-self: end; align-self: center; font-size: 13px; }
}
@container seats (max-width: 280px) {
  .lobby .seat { grid-template-columns: auto 66px minmax(0, 1fr) auto 32px; gap: 6px; }
  .lobby .seat .look svg.pawn, .lobby .seat > svg.pawn { width: 44px; height: 44px; }
}
.lobby .lookhint { margin: -2px 0 10px; font-size: 14px; color: var(--ink2); text-align: left; }
.lobby .addrow { display: flex; gap: 8px; align-items: center; margin: 0 0 10px; }
.lobby .addrow .addseat { flex: 1; min-height: 48px; border-style: dashed; border-radius: 14px; font: 700 16px var(--font); }
.lobby .addrow .assign { flex: 1; min-width: 0; text-overflow: ellipsis; min-height: 44px; border: 2px solid var(--line2); border-radius: 12px; padding: 0 8px; background: var(--surface); font: 600 15px var(--font); color: var(--ink); }
.lobby .seat .level { box-sizing: border-box; min-height: 40px; border: 2px solid var(--line2); border-radius: 10px; padding: 0 6px; background: var(--field); font: 600 15px var(--font); color: var(--ink); }
.lobby .theme, .lobby .clockkind { box-sizing: border-box; width: 100%; min-height: 44px; border: 2px solid var(--line); border-radius: 12px; padding: 0 10px; background: var(--surface); font: 600 16px var(--font); color: var(--ink); }
.lobby .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 10px; text-align: left; }
.lobby .packproblems { text-align: left; font-size: 13px; color: var(--ink); border: 2px solid #b23a48; border-radius: 10px; padding: 6px 10px; margin: 6px 0; max-height: 140px; overflow: auto; }
.lobby .packproblems ul { margin: 4px 0 0; padding-left: 18px; }
.lobby .turbo { box-sizing: border-box; width: 100%; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; justify-content: center; padding: 0 12px; border: 2px solid var(--line); border-radius: 999px; background: var(--surface); font: 700 16px var(--font); color: var(--ink); }
.lobby .options-col .row > span:first-child { font-weight: 700; }

.primary:disabled { opacity: .45; cursor: not-allowed; }
.primary { border: 0; border-radius: 16px; background: var(--accent); color: var(--accent-ink); font-size: 22px; font-weight: 700; padding: 12px 40px;
  box-shadow: 0 4px 0 var(--accent-edge); }
.results ol { list-style: none; padding: 0; margin: 0 0 16px; text-align: left; }
.results li { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-left: 5px solid var(--c); margin-bottom: 6px; background: var(--surface); border-radius: 10px; }
.results li span { flex: 1; font-weight: 600; }
.results li em { font-size: 12px; color: var(--muted); font-style: normal; }
/* GDD 35 rule 25: a team's result, no places; who got home is marked. */
.results.team.won h2 { color: #2f7d4a; }
.results.team.lost h2 { color: #b03a2e; }
.hud[data-ui="dark"] .results.team.won h2 { color: #7fd39c; }
.hud[data-ui="dark"] .results.team.lost h2 { color: #f09a8a; }
.results.team li.home em { color: var(--ink); font-weight: 700; }

@media (max-width: 700px) {
  .hud { font-size: 13px; }
  .lobby .cols { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .pausebtn { top: 6px; left: 6px; }
  .topinfo { top: 14px; left: 58px; }
  .pausebtn kbd, .menu .help { display: none; }
  /* Under the pause button's row: at the top the players' "NOW" and "YOU" covered the hour, info
     and full screen on a narrow phone (request of 2026-12-21). */
  .side { top: 56px; left: auto; right: 6px; align-items: flex-end; gap: 4px; }
  .players { gap: 3px; }
  .side .turbo kbd { display: none; }
  .player { min-width: 0; padding: 3px 8px 3px 4px; }
  .player .who small, .player.turn { transform: none; }
  .hud svg.pawn { width: 22px; height: 22px; }
  .timeline { left: 4px; top: 50%; bottom: auto; transform: translateY(-50%); width: auto; height: 70vh; padding: 0 4px;
    -webkit-mask-image: linear-gradient(180deg, transparent, #000 9%, #000 91%, transparent);
    mask-image: linear-gradient(180deg, transparent, #000 9%, #000 91%, transparent); }
  .timeline .track { flex-direction: column; align-items: center; width: auto; }
  .timeline .loop .no svg { width: 26px; height: 26px; }
  .timeline .loop { min-width: 0; padding: 3px; }
  .timeline .loop .lb { display: none; }
  /* In the vertical timeline the tag sits inside its box: above it would cover the item before. */
  .timeline .loop .tag { position: static; transform: none; font-size: 9px; letter-spacing: 0; }
  .timeline .loop.current { margin: 6px 0; }
  .detail { bottom: auto; top: 50%; left: 56px; transform: translateY(-50%); width: min(280px, calc(var(--vw) - 72px)); }
  .actions { right: 10px; bottom: 14px; }
  .roll { padding: 0 16px; font-size: 17px; }
  .toast { max-width: calc(var(--vw) - 120px); font-size: 12px; top: auto; bottom: 80px; }
  /* At the left edge, under the timeline: further right it met the roll button (request of 2026-12-21). */
  .focus { bottom: 14px; left: 6px; }
  /* Two answers or more fill the bottom right, often the whole width: the message and
     "Back to focus" go above them (GDD 22 rule 5, request of 2026-12-14). */
  .hud:has(.actions .act + .act) .focus { bottom: calc(14px + var(--zone, 108px) + 10px); }
  .hud:has(.actions .act + .act) .toast { bottom: calc(14px + var(--zone, 108px) + 64px); }
}

/* The soundtrack banner (GDD 23 rule 5, after the "TRAX" banners): a round badge with the
   theme's accent ring and a note, then title, artist and album. It slides in from the left
   above the timeline, stays, and slides back out; on a phone it comes from the right under
   the turbo switch, title only. Reduced motion: it fades instead. */
.trackbanner { position: absolute; left: 16px; bottom: 132px; z-index: 6; display: flex; align-items: center; gap: 12px;
  max-width: min(460px, calc(var(--vw) - 32px)); padding: 6px 30px 6px 6px; border: 2px solid var(--accent); border-radius: 999px 14px 14px 999px;
  background: linear-gradient(100deg, #17121d 0%, #2a2133 70%, #3a2e46 100%); color: #fbf6ff; box-shadow: 0 8px 24px rgba(20,14,28,.45);
  transform: translateX(calc(-100% - 24px)); visibility: hidden; transition: transform var(--slide) cubic-bezier(.2,.8,.25,1), visibility 0s linear var(--slide); }
.trackbanner.in { transform: none; visibility: visible; transition: transform var(--slide) cubic-bezier(.2,.8,.25,1), visibility 0s; }
.trackbanner .tb-badge { flex: none; width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center;
  border: 4px solid var(--accent); background: radial-gradient(circle at 35% 30%, #4a3d57, #120e17 70%); color: #fff; box-shadow: inset 0 0 0 2px rgba(255,255,255,.12); }
.trackbanner .tb-badge svg { width: 26px; height: 26px; }
.trackbanner .tb-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
.trackbanner .tb-text > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.trackbanner .tb-title { font-size: 17px; font-style: italic; letter-spacing: .5px; }
.trackbanner .tb-artist { font-size: 14px; font-style: italic; color: #e6dcef; }
.trackbanner .tb-album { font-size: 12px; font-style: italic; color: #cbbfd6; }
.trackbanner.noalbum .tb-album { display: none; }
.trackbanner .tb-tag { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); writing-mode: vertical-rl; font-size: 10px; font-weight: 800;
  letter-spacing: 2px; padding: 5px 2px; border-radius: 4px; background: var(--accent); color: var(--accent-ink); }
/* A short landscape screen (a handheld such as a 16:9 console): tighter panels, so most fit whole. */
@media (max-height: 480px) and (orientation: landscape) {
  .panel { padding: 14px 22px; }
  .panel h1 { font-size: 32px; }
  .mainmenu .packarea { margin-top: 14px; }
  .panel .help { margin: 6px 0 0; }
  .panel .sub { margin: 2px 0; }
  .primary { font-size: 18px; padding: 8px 32px; }
  .entry { padding: 6px 18px; font-size: 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .trackbanner, .trackbanner.in { transform: none; opacity: 0; transition: opacity var(--slide), visibility 0s linear var(--slide); }
  .trackbanner.in { opacity: 1; transition: opacity var(--slide), visibility 0s; }
}

/* The music button of the main and pause menus, left of the sun/moon switch, and its slider (GDD 23 rule 7). */
.musicbtn { position: absolute; top: 12px; right: 64px; width: 44px; height: 44px; border-radius: 50%; border: 2px solid var(--line);
  background: var(--surface); color: var(--ink2); padding: 9px; cursor: pointer; }
.musicbtn svg { width: 100%; height: 100%; display: block; }
.musicbtn:hover { background: var(--hover); }
.musicbtn.off { opacity: .6; background: linear-gradient(135deg, transparent 46%, var(--ink2) 46%, var(--ink2) 54%, transparent 54%), var(--surface); }
.musicpop { position: absolute; top: 62px; right: 12px; z-index: 1; display: flex; align-items: center; gap: 10px; padding: 10px 14px;
  background: var(--surface); border: 2px solid var(--line); border-radius: 14px; box-shadow: 0 8px 20px rgba(70,55,60,.25); }
.musicpop input { width: 150px; accent-color: var(--accent-edge); }
.musicpop output { min-width: 7.5em; text-align: left; font-size: 14px; color: var(--ink2); font-variant-numeric: tabular-nums; }
.musicmute { width: 36px; height: 36px; flex: none; border-radius: 50%; border: 2px solid var(--line); background: var(--surface); color: var(--ink2); padding: 6px; cursor: pointer; }
.musicmute svg { width: 100%; height: 100%; display: block; }
.musicmute:hover { background: var(--hover); }
.musicmute[aria-pressed="true"] { opacity: .7; }

/* "Opzioni" (GDD 23 rule 6): one row per volume, the mute under them; two columns where they fit. */
.optionspanel .optcols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 28px; align-items: start; }
.optionspanel section { padding: 0 0 12px; }
.optionspanel section + section { border-top: 1px solid var(--line2); padding-top: 12px; }
@media (max-width: 700px) {
  .optionspanel .optcols { grid-template-columns: minmax(0, 1fr); }
  .optionspanel .optcol + .optcol { border-top: 1px solid var(--line2); padding-top: 12px; }
}
/* With a pad left and right change a value, so nothing lies beside anything: one column, all of it reached going down. */
.hud[data-pad] .optionspanel { width: min(560px, calc(var(--vw) - 24px)); }
.hud[data-pad] .optionspanel .optcols { grid-template-columns: minmax(0, 1fr); }
.hud[data-pad] .optionspanel .optcol + .optcol { border-top: 1px solid var(--line2); padding-top: 12px; }
.optionspanel h2.lang { display: flex; align-items: center; gap: 7px; }
.optionspanel h2.lang svg { flex: none; width: 20px; height: 20px; }
.optionspanel .vol { display: grid; grid-template-columns: 9.5em 1fr 3.5em; align-items: center; gap: 10px; min-height: 44px; }
.optionspanel .vol input { width: 100%; accent-color: var(--accent-edge); pointer-events: auto; }
.optionspanel .vol output { text-align: right; font-variant-numeric: tabular-nums; color: var(--ink2); }
.optionspanel .mute { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 4px 0 0; }
.optionspanel .mute input { width: 20px; height: 20px; accent-color: var(--accent-edge); }
.optionspanel .mute kbd { margin-left: auto; }
.optionspanel .toggle { display: flex; align-items: center; gap: 10px; min-height: 44px; margin-bottom: 6px; }
.optionspanel .toggle input { flex: none; width: 20px; height: 20px; accent-color: var(--accent-edge); }
.optionspanel .toggle small { display: block; font-size: 12px; color: var(--muted); }

/* The frame-rate display (GDD 27 rule 12): top right on a wide screen (nothing is there),
   under the pause button on a phone; small, never in the way of a tap. */
.fps { position: absolute; right: 10px; top: 10px; z-index: 7; pointer-events: none; padding: 3px 8px; border-radius: 8px;
  background: rgba(20,16,26,.72); color: #f4f0fa; font: 600 12px/1.3 ui-monospace, Consolas, monospace; font-variant-numeric: tabular-nums; }
.creditspanel ul.music { margin: 0 0 8px; padding-left: 18px; font-size: 13px; color: var(--ink2); }
.creditspanel ul.music a { color: inherit; }

@media (max-width: 700px) {
  .trackbanner { left: auto; right: 0; bottom: auto; top: 210px; gap: 8px; padding: 4px 14px 4px 4px; border-right: 0; border-radius: 999px 0 0 999px;
    max-width: calc(var(--vw) - 72px); transform: translateX(calc(100% + 24px)); }
  .trackbanner .tb-badge { width: 36px; height: 36px; border-width: 3px; }
  .trackbanner .tb-badge svg { width: 18px; height: 18px; }
  .trackbanner .tb-title { font-size: 14px; }
  .trackbanner .tb-artist, .trackbanner .tb-album, .trackbanner .tb-tag { display: none; }
  .fps { right: auto; left: 8px; top: 62px; font-size: 11px; }
  .optionspanel .vol { grid-template-columns: 1fr 3em; }
  .optionspanel .vol span { grid-column: 1 / -1; }
}

/* Accessibility (GDD 24). Rule 2: the text size scales every block of the interface. */
.hud[data-big] > * { zoom: var(--text-scale, 1); }
/* Rule 3: reduced motion, nothing slides, fades or shakes. */
.hud[data-still] *, .hud[data-still] *::before, .hud[data-still] *::after { transition: none !important; animation: none !important; }
/* Rule 6: high contrast, the soft greys become ink and the borders darker and thicker. */
.hud[data-contrast] { --muted: var(--ink); --faint: var(--ink2); --line: #6f5f48; --line2: #8a7a62; --glass: var(--panel); --veil: rgba(40,35,50,.55); }
.hud[data-contrast][data-ui="dark"] { --line: #c9bcd2; --line2: #a99cb4; }
.hud[data-contrast] .panel, .hud[data-contrast] .card { border: 3px solid var(--line); }
.hud[data-contrast] .player, .hud[data-contrast] .entry { border-width: 3px; }
.hud[data-contrast] small, .hud[data-contrast] em { color: var(--ink); }
/* Rule 9: the keyboard's and the gamepad's focus is always visible. */
.hud :focus-visible { outline: 3px solid var(--accent-edge); outline-offset: 3px; }
.hud[data-ui="dark"] :focus-visible { outline-color: var(--ink); }
.srlive { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; color: var(--ink); background: var(--panel); }
/* A list that does not fit beside its label goes under it: a phone with the text at 150%. */
.optionspanel .pick { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; min-height: 44px; }
.optionspanel .pick span { flex: 1 1 7em; }
.optionspanel .pick small { display: block; font-size: 12px; color: var(--muted); }
.optionspanel .pick select { min-width: 0; max-width: 100%; text-overflow: ellipsis; min-height: 36px; border: 2px solid var(--line); border-radius: 10px; background: var(--field); color: var(--ink); font: inherit; padding: 2px 8px; pointer-events: auto; }
.optionspanel .padseen { font-size: 13px; color: var(--muted); }
.optionspanel .padseen p { margin: 0 0 4px; overflow-wrap: anywhere; }
.optionspanel .padseen .padwarn { color: var(--ink); font-weight: 600; }
.optionspanel .padlegend { list-style: none; margin: 10px 0 0; padding: 0; }
.hud[data-pad] .optionspanel .padlegend { display: grid; gap: 6px; }
.optionspanel .padlegend .pad { margin-right: 6px; }
`;
