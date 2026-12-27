// The first step of a new match (design/gdd/lobby.md, rule 1b; look chosen by the user on 2026-12-27):
// a list of the pack's Modes, each with the photo of its table, and the playlists last. The chosen
// one opens, in place on a phone and beside the list on a wider screen, with its words and its
// Rulesets, one of them always chosen. Display only: main.ts keeps the choice and takes the photos.

import type { Translator } from '../game/i18n';
import { backButton } from './icons';
import { keyText } from './pad-glyphs';
import { html, setHtml, type SafeHtml } from './safe-html';

/** An item of the picker, with its words. */
export interface PickItem {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

/** A Ruleset; `challenge`, a ghost challenge, has its own tag: "Async PvP" (GDD 33 rule 1). */
export type PickRuleset = PickItem & { readonly challenge: boolean };

/** How a Mode is played: against each other or as one team (GDD 35 rule 26). */
export type ModeKind = 'pvp' | 'coop';

/** What the picker shows: the Modes with their Rulesets, the playlists, and the choice so far. */
export interface PickerView {
  readonly modes: readonly (PickItem & { readonly kind: ModeKind; readonly rulesets: readonly PickRuleset[] })[];
  /** `tables`: a Ruleset of each different table the playlist goes to, for its picture. */
  readonly playlists: readonly (PickItem & { readonly matches: readonly string[]; readonly how: string; readonly tables: readonly string[] })[];
  /** The choice: a Mode with its Ruleset; or a playlist. */
  readonly mode: string | null;
  readonly ruleset: string | null;
  readonly playlist: string | null;
  /** True when the room is online: the title says so. */
  readonly online: boolean;
  /** The photo of a Ruleset's table, if it is ready; `setTablePhotos` brings the ones that come later. */
  readonly photo: PhotoOf;
}

/** The photo of the table of a Ruleset, or undefined while there is none. */
export type PhotoOf = (ruleset: string) => string | undefined;

/** What the picker asks for. */
export interface PickerHandlers {
  onMode(id: string): void;
  onRuleset(id: string): void;
  onPlaylist(id: string): void;
  onNext(): void;
  onBack(): void;
}

/** How many tables a playlist's picture shows at most. */
const MONTAGE = 4;

/** The picture of one table, or of a few together: decoration, the words beside it say what it is. */
export function tablePicture(rulesets: readonly string[], photo: PhotoOf): SafeHtml {
  const shown = rulesets.slice(0, MONTAGE);
  return html`<span class="tablepic n${shown.length}" aria-hidden="true">${shown.map(id => { const url = photo(id); return html`<img alt="" decoding="sync" data-table="${id}"${url ? html` src="${url}"` : ''}>`; })}</span>`;
}

/** Puts the photos that are ready now in the pictures on screen. */
export function setTablePhotos(screen: HTMLElement, photo: PhotoOf): void {
  screen.querySelectorAll<HTMLImageElement>('.tablepic img').forEach(img => {
    const url = photo(img.dataset.table!);
    if (url && img.getAttribute('src') !== url) img.src = url;
  });
}

/** The tag of how a Mode is played, or of a ghost challenge. */
export const kindTag = (kind: ModeKind | 'async', t: Translator['t']): SafeHtml => html`<span class="kindtag ${kind}">${t(`mode_kind_${kind}`)}</span>`;

/** Draws the picker into `screen`. */
export function showPicker(screen: HTMLElement, tr: Translator, view: PickerView, on: PickerHandlers): void {
  const t = tr.t.bind(tr);
  const before = screen.querySelector<HTMLElement>('.picker');
  // The control that had the focus (keyboard, gamepad) keeps it across the redraw, and the row pressed its place under the finger.
  const had = before?.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
  const openBefore = before?.querySelector<HTMLElement>('.pick-row[aria-expanded="true"]')?.dataset.key;
  const tops = new Map([...before?.querySelectorAll<HTMLElement>('.pick-row') ?? []].map(e => [e.dataset.key!, e.getBoundingClientRect().top]));
  const scrolled = before?.scrollTop ?? 0;

  const row = (cls: string, key: string, id: string, open: boolean, tables: readonly string[], name: string, tag: SafeHtml | ''): SafeHtml =>
    html`<button class="pick-row ${cls}${open ? ' chosen' : ''}" data-key="${key}" data-id="${id}" aria-expanded="${open ? 'true' : 'false'}">${tablePicture(tables, view.photo)}<span class="nm"><b>${name}</b>${tag}</span></button>`;
  const way = (cls: string, item: PickItem, chosen: boolean, tag: SafeHtml | '', more: SafeHtml | '' = ''): SafeHtml =>
    html`<li><button class="pick-way ${cls}${chosen ? ' chosen' : ''}" role="radio" aria-checked="${chosen ? 'true' : 'false'}" data-key="${cls}-${item.id}" data-id="${item.id}"><b>${item.name}</b>${tag}${item.description ? html`<span class="words">${item.description}</span>` : ''}${more}</button></li>`;
  const sheet = (tables: readonly string[], words: string, label: string, ways: readonly SafeHtml[]): SafeHtml =>
    html`<section class="pick-sheet" aria-label="${label}">${tablePicture(tables, view.photo)}${words ? html`<p>${words}</p>` : ''}<ul role="radiogroup" aria-label="${label}">${ways}</ul></section>`;

  const modes = view.modes.map(m => {
    const open = !view.playlist && view.mode === m.id;
    return html`<li>${row('pick-mode', `mode-${m.id}`, m.id, open, [m.rulesets[0].id], m.name, kindTag(m.kind, t))}
      ${open ? sheet([view.ruleset ?? m.rulesets[0].id], m.description, m.name, m.rulesets.map(r => way('pick-ruleset', r, view.ruleset === r.id, r.challenge ? kindTag('async', t) : ''))) : ''}</li>`;
  });
  const list = view.playlists.find(p => p.id === view.playlist);
  const lists = view.playlists.length
    ? html`<li>${row('pick-lists', 'lists', '', list !== undefined, view.modes.map(m => m.rulesets[0].id), t('pick_playlists'), '')}
      ${list ? sheet(list.tables, t('pick_playlists_desc'), t('pick_playlists'), view.playlists.map(p => way('pick-playlist', p, p === list, '', p === list
    ? html`<span class="matches"><small>${p.how}</small>${p.matches.map(m => html`<span class="match">${m}</span>`)}</span>` : ''))) : ''}</li>`
    : '';
  setHtml(screen, html`
    <div class="panel lobby picker">
      <header class="topbar pinned">${backButton(t('back'))}<h1>${t(view.online ? 'pick_title_online' : 'pick_title')}</h1></header>
      <ul class="pick-list" style="--rows:${view.modes.length + (view.playlists.length ? 1 : 0)}" aria-label="${t('pick_choose')}">${modes}${lists}</ul>
      <footer class="startrow pinned">
        <p class="help">${keyText(t('pick_help'), t('pick_help_pad'))}</p>
        <button class="primary next"${view.playlist !== null || view.mode !== null ? '' : ' disabled'}>${t('pick_next')}</button>
      </footer>
    </div>`);

  const panel = screen.querySelector<HTMLElement>('.picker')!;
  panel.querySelectorAll<HTMLElement>('.pick-mode').forEach(b => b.addEventListener('click', () => on.onMode(b.dataset.id!)));
  panel.querySelector('.pick-lists')?.addEventListener('click', () => on.onPlaylist(view.playlist ?? view.playlists[0].id));
  panel.querySelectorAll<HTMLElement>('.pick-ruleset').forEach(b => b.addEventListener('click', () => on.onRuleset(b.dataset.id!)));
  panel.querySelectorAll<HTMLElement>('.pick-playlist').forEach(b => b.addEventListener('click', () => on.onPlaylist(b.dataset.id!)));
  // The lobby can take a moment to draw (a pack's figures): "Next" says so at once, and stays pressed.
  const next = panel.querySelector<HTMLButtonElement>('.next')!;
  next.addEventListener('click', () => {
    next.disabled = true;
    next.textContent = t('pick_loading');
    next.setAttribute('aria-busy', 'true');
    on.onNext();
  });
  panel.querySelector('.back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');

  const opened = panel.querySelector<HTMLElement>('.pick-row.chosen'), key = opened?.dataset.key ?? '';
  panel.scrollTop = scrolled;
  if (before && opened && openBefore !== key) {
    // The sheet above that closed would have moved the row away: it stays where it was pressed, then its own sheet comes into view.
    opened.parentElement!.classList.add('opening');
    panel.scrollTop += opened.getBoundingClientRect().top - (tops.get(key) ?? 0);
    opened.nextElementSibling?.scrollIntoView({ block: 'nearest' });
    opened.scrollIntoView({ block: 'nearest' });
  }
  // With no focus, Enter (A on a gamepad) is "Next".
  if (had) [...panel.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === had)?.focus({ preventScroll: true });
}

/** The picker's styles. */
export const PICKER_CSS = `
/* The look of the first step and of the lobby: Nunito, as the main menu, unless the pack's theme brings its own font. */
.panel.lobby { --font: var(--menu-font, "Nunito", system-ui, "Segoe UI", sans-serif); font-family: var(--font); }
.lobby .topbar h1 { font-weight: 800; }
.lobby .topbar .backbtn, .lobby .startrow .primary { font-family: var(--font); font-weight: 800; border-radius: 999px; }
.kindtag { flex: none; font-size: 11px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; padding: 2px 7px; border-radius: 999px; border: 1.5px solid currentColor; }
.lobby .kindtag.coop { color: #2b7244; }
.lobby .kindtag.pvp { color: #9a3b2e; }
.kindtag.async { color: #6a4bb5; }
.hud[data-ui="dark"] .lobby .kindtag.coop { color: #7fd39c; }
.hud[data-ui="dark"] .lobby .kindtag.pvp { color: #f09a8a; }
.hud[data-ui="dark"] .kindtag.async { color: #c3aef5; }
/* A table's picture: one photo, or up to four in a square; plain until the game has taken them. */
.tablepic { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); gap: 2px; overflow: hidden; background: var(--line2); }
.tablepic img { display: block; width: 100%; height: 100%; min-width: 0; min-height: 0; object-fit: cover; }
/* The picture takes the room its box has and never makes it taller. */
:is(.pick-row, .chosenrow) .tablepic { position: relative; contain: size; }
.tablepic img:not([src]) { visibility: hidden; }
.tablepic:is(.n2, .n3, .n4) { grid-template-columns: 1fr 1fr; }
.tablepic:is(.n3, .n4) { grid-template-rows: 1fr 1fr; }
.tablepic.n3 img:first-child { grid-row: span 2; }

.picker .pick-list, .picker .pick-sheet ul { list-style: none; margin: 0; padding: 0; }
.picker .pick-list { display: flex; flex-direction: column; gap: 8px; padding: 4px 0 8px; text-align: left; }
.picker .pick-row { width: 100%; box-sizing: border-box; display: flex; align-items: center; min-height: 54px; padding: 0; border: 3px solid var(--line); border-radius: 14px; overflow: hidden; background: var(--surface); color: var(--ink); font: 800 17px/1.15 var(--font); text-align: left; cursor: pointer; pointer-events: auto; }
.picker .pick-row .tablepic { flex: none; align-self: stretch; width: 64px; min-height: 48px; }
.picker .pick-row .nm { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 3px 8px; padding: 6px 12px; }
.picker .pick-row:hover { background: var(--hover); }
.picker .pick-row.chosen { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
.hud .picker .pick-row.chosen .kindtag.kindtag { color: inherit; }
.picker :is(.pick-row, .pick-way):focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
.picker .pick-sheet { padding: 10px 2px 8px; }
.picker .pick-sheet > .tablepic { display: none; }
.picker .pick-sheet p { margin: 0 0 10px; font-size: 16px; line-height: 1.35; text-wrap: pretty; }
.picker .pick-sheet ul { display: grid; gap: 8px; }
.picker .pick-way { width: 100%; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; min-height: 48px; padding: 8px 12px 9px 40px; position: relative; border: 2px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--ink); font: 400 15px/1.3 var(--font); text-align: left; cursor: pointer; pointer-events: auto; }
.picker .pick-way::before { content: ""; position: absolute; left: 12px; top: 11px; width: 16px; height: 16px; box-sizing: border-box; border: 2px solid var(--muted); border-radius: 50%; background: var(--surface); }
.picker .pick-way:hover { background: var(--hover); }
.picker .pick-way.chosen { border-color: var(--accent-edge); background: color-mix(in srgb, var(--accent) 16%, var(--surface)); }
.picker .pick-way.chosen::before { border: 5px solid var(--accent-edge); }
.picker .pick-way b { font-weight: 800; font-size: 16px; }
.picker .pick-way .words { flex-basis: 100%; color: var(--ink2); }
.picker .pick-way .matches { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 5px; margin: 6px 0 0; padding: 0; }
.picker .pick-way .matches small { flex-basis: 100%; font-size: 13px; font-weight: 700; }
.picker .pick-way .match { padding: 2px 9px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); font-size: 13px; font-weight: 600; }
.picker .opening .pick-sheet { animation: pick-open .22s cubic-bezier(.16, 1, .3, 1); }
@keyframes pick-open { from { opacity: .35; transform: translateY(-8px); } }
@media (prefers-reduced-motion: reduce) { .picker .opening .pick-sheet { animation: none; } }
/* Where there is room the sheet lies beside the list, the table's photo on top of it. */
@media (min-width: 700px) {
  .picker .pick-list { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); grid-template-rows: repeat(var(--rows), min-content) 1fr; column-gap: 22px; }
  .picker .pick-list > li { display: contents; }
  .picker .pick-row { grid-column: 1; }
  .picker .pick-sheet { grid-column: 2; grid-row: 1 / -1; padding: 0; }
  .picker .pick-sheet > .tablepic { display: grid; height: clamp(96px, 26vh, 250px); border-radius: 14px; margin-bottom: 10px; }
  .picker .pick-sheet > .tablepic.n1 img { object-position: 50% 14%; }
  .picker .pick-sheet > .tablepic:not(.n1) { grid-template: 1fr / none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
  .picker .pick-sheet > .tablepic.n3 img:first-child { grid-row: auto; }
}
@media (min-width: 700px) and (max-height: 480px) {
  .picker .pick-list { row-gap: 6px; }
  .picker .pick-row { min-height: 46px; }
  .picker .pick-row .tablepic { width: 58px; min-height: 40px; }
  .lobby .chosenrow > .tablepic { width: 96px; min-height: 60px; }
  .lobby .chosenrow { margin-bottom: 10px; }
  .picker .pick-sheet > .tablepic { height: 92px; margin-bottom: 8px; }
}
/* minmax(0, …): a plain 1fr is never narrower than the code field, and on a narrow phone the boxes left the panel (BUG-018). */
.online-entry .ways { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; margin: 14px 0; text-align: left; }
.online-entry .ways section { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
.online-entry .ways h3 { margin: 0; font-size: 17px; }
.online-entry .ways p { margin: 0; color: var(--ink2); font-size: 14px; }
.online-entry input { font: 600 16px system-ui, sans-serif; border: 2px solid var(--line2); border-radius: 10px; background: var(--surface); color: var(--ink); padding: 8px 10px; min-width: 0; box-sizing: border-box; pointer-events: auto; }
.online-entry input::placeholder { color: var(--muted); font-weight: 400; }
.online-entry input:focus-visible { outline: 3px solid var(--accent-edge); outline-offset: 1px; }
.online-entry .invite { font-family: ui-monospace, monospace; letter-spacing: 1px; }
.online-entry .netstatus { margin: 4px 0 0; font-size: 14px; font-weight: 600; color: var(--ink2); }
.online-entry .netstatus.up::before, .online-entry .netstatus.down::before { content: ''; display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 7px; vertical-align: 1px; }
.online-entry .netstatus.up::before { background: #3f9b5a; }
.online-entry .netstatus.down { color: #b23a48; }
.online-entry .netstatus.down::before { background: #b23a48; }
.online-entry .namerow { display: flex; align-items: center; gap: 10px; margin-top: 12px; text-align: left; }
.online-entry .namerow span { font-weight: 700; white-space: nowrap; }
.online-entry .namerow input { flex: 1; }
.online-entry .ways .soon { opacity: .6; }
.online-entry .ways section .entry, .online-entry .ways section .primary { margin-top: auto; }
.online-entry .or { display: flex; align-items: center; gap: 12px; color: var(--muted); font-size: 14px; text-transform: uppercase; letter-spacing: 1px; margin: 4px 0 12px; }
.online-entry .or::before, .online-entry .or::after { content: ''; flex: 1; border-top: 2px solid var(--line2); }
.online-entry .createrow { display: flex; flex-direction: column; align-items: center; gap: 6px; margin-bottom: 14px; }
.online-entry .createrow p { margin: 0; color: var(--ink2); font-size: 14px; }
.online-entry .bad { color: #b23a48; font-weight: 700; margin: 0; }
/* What is about to be played (GDD 31 rule 1b): its table's photo, its name, the pack; "Change" beside it. */
.lobby .chosenrow { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 8px 12px; margin-bottom: 14px; text-align: left; }
.lobby .chosenrow:has(> .tablepic) { padding: 0 12px 0 0; overflow: hidden; }
.lobby .chosenrow > .tablepic { flex: none; align-self: stretch; width: 128px; min-height: 84px; }
.lobby .chosenrow > div:not(.chosenbtns) { flex: 1; min-width: 0; }
.lobby .chosenrow b { font-size: 19px; font-weight: 800; }
.lobby .chosenrow small { display: block; color: var(--muted); font-size: 12px; }
.lobby .chosenrow .chosenwords { padding: 8px 0; overflow-wrap: break-word; }
.lobby .chosenrow .chosenwords > span { font-size: 17px; font-weight: 600; }
.lobby .chosenrow .chosenwords > .kindtag { display: inline-block; font-size: 11px; font-weight: 800; margin-left: 4px; vertical-align: 2px; }
.lobby .chosenrow .packrow { display: block; margin: 3px 0 0; font-size: 14px; color: var(--ink2); }
.lobby .chosenrow .packrow b { font-size: inherit; font-weight: 700; }
.lobby .chosenrow .chosenbtns { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.lobby .chosenrow .change, .lobby .chosenrow .howtobtn { min-height: 44px; padding: 4px 18px; align-items: center; border-radius: 999px; font: 700 15px/1.15 var(--font); }
@media (max-width: 560px) {
  .lobby .chosenrow > .tablepic { width: 96px; }
  .lobby .chosenrow:has(> .tablepic) { gap: 0 12px; }
  .lobby .chosenrow .chosenbtns { flex-basis: 100%; justify-content: stretch; border-top: 2px solid var(--line2); padding: 8px 0 8px 12px; }
  .lobby .chosenrow .chosenbtns > * { flex: 1 0 auto; justify-content: center; padding: 4px 12px; }
}
@media (max-width: 700px) {
  .online-entry .ways { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 700px) and (min-width: 560px) and (max-height: 480px) and (orientation: landscape) {
  .online-entry .ways { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); margin: 8px 0; }
}
`;

/** What the "Play online" screen asks for: the player's name, then join a room or create one. */
export interface OnlineEntryHandlers {
  /** Creates a room with the name typed; false when there is no name (the screen asks for it). */
  onCreate(name: string): boolean;
  /** The room code or link typed or pasted; false when it is not one. */
  onJoin(invite: string, name: string): boolean;
  /** The name changed: kept for next time. */
  onName(name: string): void;
  /** "See the public rooms" (GDD 6 rule 3c). */
  onLobbies(): void;
  onBack(): void;
}

/**
 * "Play online" (GDD 6 rule 3b): the player's name (kept, so asked once), then the open rooms
 * (coming with the lobbies) beside joining with a code or link, and under them, creating a room.
 */
/** The line under "Play online": checking, up with how many play, or down (GDD 6 rule 3c). */
export type NetStatusView =
  | { readonly state: 'checking' }
  | { readonly state: 'up'; readonly players: number; readonly rooms: number; readonly publicRooms: number }
  | { readonly state: 'down'; readonly error: string };

/** Writes the status line of the "Play online" screen in `screen`, if it is shown. */
export function setNetStatus(screen: HTMLElement, tr: Translator, v: NetStatusView): void {
  const line = screen.querySelector<HTMLElement>('.online-entry .netstatus');
  if (!line) return;
  line.className = `netstatus ${v.state}`;
  line.textContent = v.state === 'checking' ? tr.t('online_checking')
    : v.state === 'up' ? tr.t('online_up', {
      players: tr.t(v.players === 1 ? 'online_players_one' : 'online_players', { n: v.players }),
      rooms: tr.t(v.rooms === 1 ? 'online_rooms_one' : 'online_rooms', { n: v.rooms }),
    })
    : tr.t('online_down');
  const count = screen.querySelector<HTMLElement>('.online-entry .open-lobbies');
  if (count) count.textContent = v.state === 'up' ? tr.t('online_lobbies_count', { n: v.publicRooms }) : tr.t('online_lobbies_open');
}

export function showOnlineEntry(screen: HTMLElement, tr: Translator, name: string, on: OnlineEntryHandlers): void {
  const t = tr.t.bind(tr);
  setHtml(screen, html`
    <div class="panel online-entry">
      <h2>${t('online_title')}</h2>
      <p class="netstatus checking" role="status" aria-live="polite">${t('online_checking')}</p>
      <label class="namerow"><span>${t('join_name')}</span>
        <input class="myname" maxlength="16" autocomplete="nickname" value="${name}" placeholder="${t('join_name_hint')}"></label>
      <p class="bad noname hidden" role="alert">${t('online_name_needed')}</p>
      <div class="ways">
        <section class="lobbies">
          <h3>${t('online_lobbies')}</h3>
          <p>${t('online_lobbies_desc')}</p>
          <button class="entry open-lobbies">${t('online_lobbies_open')}</button>
        </section>
        <section class="join">
          <h3>${t('online_join')}</h3>
          <p>${t('online_join_desc')}</p>
          <input class="invite" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${t('online_invite')}" aria-label="${t('online_invite')}">
          <p class="bad badcode hidden" role="alert">${t('join_bad_invite')}</p>
          <button class="entry join-room">${t('join_go')}</button>
        </section>
      </div>
      <div class="or">${t('online_or')}</div>
      <div class="createrow">
        <button class="primary create-room">${t('online_create')}</button>
        <p>${t('online_create_desc')}</p>
      </div>
      <button class="entry back">${t('back')}</button>
    </div>`);
  const q = <T extends HTMLElement>(sel: string): T => screen.querySelector<T>(`.online-entry ${sel}`)!;
  const nameField = q<HTMLInputElement>('.myname'), code = q<HTMLInputElement>('.invite');
  nameField.addEventListener('change', () => on.onName(nameField.value));
  q('.create-room').addEventListener('click', () => {
    const ok = on.onCreate(nameField.value);
    q('.noname')?.classList.toggle('hidden', ok); // gone when the room opened
    if (!ok) nameField.focus();
  });
  const join = (): void => { q('.badcode')?.classList.toggle('hidden', on.onJoin(code.value, nameField.value)); };
  q('.join-room').addEventListener('click', join);
  code.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  q('.back').addEventListener('click', () => on.onBack());
  q('.open-lobbies').addEventListener('click', () => { keepTyped(); on.onLobbies(); });
  screen.classList.remove('hidden');
  (name ? q<HTMLElement>('.create-room') : nameField).focus({ preventScroll: true });
  /** The name typed is kept on the way to the list. */
  function keepTyped(): void { on.onName(nameField.value); }
}
