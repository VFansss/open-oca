// The first step of a new match (design/gdd/lobby.md, rule 1b, request of 2026-12-13): the
// pack's Modes as pills with their Rulesets under them, and the Playlist group at the bottom,
// on the left; on the right the descriptions of the Mode and of the Ruleset (or of the
// playlist and its matches), both always in view. Hovering or focusing an item shows it in its
// box; once one is chosen, its box stays on the choice. Display only: main.ts keeps the choice.

import type { Translator } from '../game/i18n';
import { keyText } from './pad-glyphs';
import { html, setHtml, type SafeHtml } from './safe-html';

/** An item of the picker, with the words its box shows. */
export interface PickItem {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

/** A Ruleset; `challenge`, a ghost challenge, has its own tag: "Async PvP" (GDD 33 rule 1). */
export type PickRuleset = PickItem & { readonly challenge: boolean };

/** What the picker shows: the Modes with their Rulesets, the playlists, and the choice so far. */
export interface PickerView {
  /** `kind`, how the Mode is played: against each other or as one team (GDD 35 rule 26). */
  readonly modes: readonly (PickItem & { readonly kind: 'pvp' | 'coop'; readonly rulesets: readonly PickRuleset[] })[];
  readonly playlists: readonly (PickItem & { readonly matches: readonly string[]; readonly shuffle: boolean })[];
  /** The choice: a Mode, possibly with its Ruleset; or a playlist. */
  readonly mode: string | null;
  readonly ruleset: string | null;
  readonly playlist: string | null;
  /** True when the room is online: the title says so. */
  readonly online: boolean;
}

/** What the picker asks for. */
export interface PickerHandlers {
  onMode(id: string): void;
  onRuleset(id: string): void;
  onPlaylist(id: string): void;
  onNext(): void;
  onBack(): void;
}

type Box = 'mode' | 'ruleset';

/** Draws the picker into `screen`. */
export function showPicker(screen: HTMLElement, tr: Translator, view: PickerView, on: PickerHandlers): void {
  const t = tr.t.bind(tr);
  // A pill that had the focus (keyboard, gamepad) gives it to the new choice after the redraw.
  const hadFocus = document.activeElement instanceof HTMLElement && document.activeElement.classList.contains('pill') && screen.contains(document.activeElement);
  const pill = (kind: string, item: PickItem, chosen: boolean, extra = '', tag: SafeHtml | '' = ''): SafeHtml =>
    html`<button class="pill ${kind}${chosen ? ' chosen' : ''}" data-kind="${kind}" data-id="${item.id}"${extra ? html` data-mode="${extra}"` : ''} aria-pressed="${chosen ? 'true' : 'false'}">${item.name}${tag}</button>`;
  // Every Mode says how it is played: PvP or Coop (GDD 35 rule 26).
  const kindTag = (k: 'pvp' | 'coop' | 'async'): SafeHtml => html`<span class="kindtag ${k}">${t(`mode_kind_${k}`)}</span>`;
  const modes = view.modes.map(m => html`<li class="group">
      ${pill('mode', m, !view.playlist && view.mode === m.id, '', kindTag(m.kind))}
      <ul class="children">${m.rulesets.map(r => html`<li>${pill('ruleset', r, !view.playlist && view.ruleset === r.id, m.id, r.challenge ? kindTag('async') : '')}</li>`)}</ul>
    </li>`);
  const lists = view.playlists.length
    ? html`<li class="group playlists"><span class="grouplabel">${t('pick_playlists')}</span>
        <ul class="children">${view.playlists.map(p => html`<li>${pill('playlist', p, view.playlist === p.id)}</li>`)}</ul></li>`
    : '';
  const ready = view.playlist !== null || view.mode !== null;
  setHtml(screen, html`
    <div class="panel lobby picker">
      <h1>${t(view.online ? 'pick_title_online' : 'pick_title')}</h1>
      <div class="cols">
        <section class="col pick-col" aria-label="${t('pick_choose')}">
          <ul class="tree">${modes}${lists}</ul>
        </section>
        <section class="col about-col" aria-live="polite">
          <div class="about about-mode"></div>
          <div class="about about-ruleset"></div>
        </section>
      </div>
      <div class="startrow">
        <button class="entry back">${t('back')}</button>
        <button class="primary next"${ready ? '' : ' disabled'}>${t('pick_next')}</button>
      </div>
      <p class="help">${keyText(t('pick_help'), t('pick_help_pad'))}</p>
    </div>`);

  const modeOf = (id: string) => view.modes.find(m => m.id === id);
  const rulesetOf = (id: string) => view.modes.flatMap(m => m.rulesets).find(r => r.id === id);
  const listOf = (id: string) => view.playlists.find(p => p.id === id);
  const boxes: Record<Box, HTMLElement> = {
    mode: screen.querySelector<HTMLElement>('.about-mode')!,
    ruleset: screen.querySelector<HTMLElement>('.about-ruleset')!,
  };
  const fill = (box: Box, label: string, item: PickItem | undefined, after: SafeHtml | '' = ''): void => {
    setHtml(boxes[box], item
      ? html`<h3><small>${label}</small>${item.name}</h3><p>${item.description}</p>${after}`
      : html`<h3><small>${label}</small></h3><p class="hint">${t(box === 'mode' ? 'pick_hint_mode' : 'pick_hint_ruleset')}</p>`);
  };
  /** The boxes for the choice, with `hover` shown in a box that has no choice yet. */
  const show = (hover: HTMLElement | null): void => {
    const hk = hover?.dataset.kind, hid = hover?.dataset.id ?? '';
    // A playlist, chosen or hovered with nothing chosen: its description and its matches.
    const list = view.playlist ? listOf(view.playlist) : hk === 'playlist' && !view.mode ? listOf(hid) : undefined;
    if (list) {
      fill('mode', t('pick_playlist'), list);
      const order = t(list.shuffle ? 'lobby_playlist_shuffle' : 'lobby_playlist_sequence');
      setHtml(boxes.ruleset, html`<h3><small>${t('pick_matches')}</small>${order}</h3><ol class="matches">${list.matches.map(m => html`<li>${m}</li>`)}</ol>`);
      return;
    }
    const mode = view.mode ?? (hk === 'mode' ? hid : hk === 'ruleset' ? hover!.dataset.mode! : null);
    fill('mode', t('lobby_mode'), mode ? modeOf(mode) : undefined);
    const ruleset = view.ruleset ?? (hk === 'ruleset' && (!view.mode || hover!.dataset.mode === view.mode) ? hid : null);
    fill('ruleset', t('lobby_ruleset'), ruleset ? rulesetOf(ruleset) : undefined);
  };
  show(null);
  screen.querySelectorAll<HTMLElement>('.picker .pill').forEach(p => {
    p.addEventListener('pointerenter', () => show(p));
    p.addEventListener('focus', () => show(p));
    p.addEventListener('pointerleave', () => show(null));
    p.addEventListener('click', () => {
      const id = p.dataset.id!;
      if (p.dataset.kind === 'mode') on.onMode(id);
      else if (p.dataset.kind === 'ruleset') on.onRuleset(id);
      else on.onPlaylist(id);
    });
  });
  // The lobby can take a moment to draw (a pack's figures): "Next" says so at once, and stays pressed.
  const next = screen.querySelector<HTMLButtonElement>('.picker .next')!;
  next.addEventListener('click', () => {
    next.disabled = true;
    next.textContent = t('pick_loading');
    next.setAttribute('aria-busy', 'true');
    on.onNext();
  });
  screen.querySelector('.picker .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
  // The choice keeps the focus across the redraw a click brings, for the keyboard and the gamepad;
  // with no focus, Enter (A on a gamepad) is "Next".
  if (!hadFocus) return;
  const chosen = screen.querySelector<HTMLElement>('.picker .pill.chosen:not(.mode)') ?? screen.querySelector<HTMLElement>('.picker .pill.chosen') ?? screen.querySelector<HTMLElement>('.picker .pill');
  chosen?.focus({ preventScroll: true });
}

/** The picker's styles. */
export const PICKER_CSS = `
.picker .tree, .picker .children { list-style: none; margin: 0; padding: 0; }
.picker .tree { display: flex; flex-direction: column; gap: 10px; text-align: left; }
.picker .children { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 0 22px; padding-left: 12px; border-left: 3px solid var(--line2); }
.picker .pill { min-height: 40px; border: 2px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); font: inherit; font-weight: 700; padding: 6px 18px; cursor: pointer; pointer-events: auto; }
.picker .pill.mode { font-size: 17px; display: inline-flex; align-items: center; gap: 8px; }
.kindtag { font-size: 11px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; padding: 2px 7px; border-radius: 999px; border: 1.5px solid currentColor; }
.picker .kindtag.coop { color: #2f7d4a; }
.picker .kindtag.pvp { color: #9a3b2e; }
.kindtag.async { color: #6a4bb5; }
.picker .children li { max-width: 100%; }
.picker .pill.ruleset { display: inline-flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 0 7px; max-width: 100%; }
.hud[data-ui="dark"] .picker .kindtag.coop { color: #7fd39c; }
.hud[data-ui="dark"] .picker .kindtag.pvp { color: #f09a8a; }
.hud[data-ui="dark"] .kindtag.async { color: #c3aef5; }
.picker .pill.chosen .kindtag, .hud[data-ui="dark"] .picker .pill.chosen .kindtag { color: inherit; }
.picker .pill.ruleset, .picker .pill.playlist { font-size: 14px; font-weight: 600; min-height: 34px; padding: 4px 14px; }
.picker .pill:hover { background: var(--hover); }
.picker .pill.chosen { background: var(--accent); color: var(--accent-ink); border-color: var(--accent-edge); }
.picker .grouplabel { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.picker .about-col { display: flex; flex-direction: column; gap: 12px; text-align: left; }
.picker .about { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 10px 14px; min-height: 96px; }
.picker .about h3 { margin: 0 0 4px; font-size: 18px; }
.picker .about h3 small { display: block; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.picker .about p { margin: 0; color: var(--ink2); }
.picker .about .hint { color: var(--muted); font-style: italic; }
.picker .about .matches { margin: 4px 0 0; padding-left: 20px; }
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
.lobby .chosenrow { display: flex; align-items: center; gap: 10px; justify-content: space-between; background: var(--field); border: 2px solid var(--line2); border-radius: 12px; padding: 6px 10px; margin-bottom: 10px; text-align: left; }
.lobby .chosenrow b { font-size: 16px; }
.lobby .chosenrow small { display: block; color: var(--muted); font-size: 12px; }
.lobby .chosenrow .chosenbtns { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.lobby .chosenrow .change, .lobby .chosenrow .howtobtn { min-height: 36px; padding: 4px 14px; font-size: 14px; }
@media (max-width: 700px) {
  .online-entry .ways { grid-template-columns: minmax(0, 1fr); }
  .picker .about { min-height: 0; }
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
