// The screens of a match over the network (GDD 6, UI rules). Guests join the room, not a
// seat (rule 4b): the host's lobby has a bar at the top with the guests who have no seat yet
// and the room's code and link; the guest's screen asks a name, then shows the room with
// "Sit here" on the free seats. Display only: the handlers are main.ts's.

import type { Translator } from '../game/i18n';
import type { RoomGuest, RoomSeat } from '../game/net';
import { copyText, pageCopyWays } from './clipboard';
import { pawnSvg } from './icons';
import { html, setHtml, type SafeHtml } from './safe-html';
import { setupExplain, type SetupInfo } from './setup-explain';

/** The host's room on the server, as its bar shows it (GDD 6 rules 3 and 4). */
export interface RoomCard {
  readonly status: 'creating' | 'open' | 'error';
  /** The code as shown (`K7Q-2MF`). */
  readonly code: string | null;
  readonly link: string | null;
  /** Why the room is not there: a ui_strings key (GDD 6 rule 12). */
  readonly error: string | null;
  /** The connection's diary, in the debug mode only. */
  readonly log: string | null;
}

/** What the host's bar shows: the guests without a seat and the room. */
export interface RoomBarView {
  readonly present: readonly RoomGuest[];
  readonly room: RoomCard | null;
  /** The host's "Public" box (GDD 6 rule 3c): ticked or not; left out on a guest's screen. */
  readonly public?: boolean;
}

/** What the host's bar asks for. */
export interface RoomBarHandlers {
  /** A new room, after the last one failed or closed. */
  onRetry(): void;
  /** The host ticked or cleared "Public". */
  onPublic?(on: boolean): void;
}

/** A seat as the host's room over the match shows it. */
export interface RoomSeatView {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly dark: string;
  readonly styleIndex: number;
  /** `local`, `ai`, `guest` or `empty`, and for a guest whether it left. */
  readonly kind: RoomSeat['kind'];
  readonly away: boolean;
  /** True when it can be given now: left by its guest, or free for a late join. */
  readonly open: boolean;
  /** True when its player is in the match (not removed). */
  readonly playing: boolean;
  /** True when the host's AI plays it while its guest is away (GDD 6 rule 8d). */
  readonly standIn: boolean;
}

/** What the host's room over the match asks for. */
export interface RoomHandlers extends RoomBarHandlers {
  /** Puts a guest of the bar on a seat its guest left. */
  onSeat(guest: string, seat: string): void;
  /** Lets the AI play a seat whose guest left, or waits for its guest again (rule 8d). */
  onStandIn(seat: string, on: boolean): void;
  /** Removes a guest's seat from the match, for good (rule 8d). */
  onKick(seat: string): void;
  onBack(): void;
}

/** What the guest's join screen shows. */
export interface JoinView {
  /** `ask`: the name, then "Go in"; `connecting`; `room`; `error`. */
  readonly state: 'ask' | 'connecting' | 'room' | 'error';
  /** The room's code as shown (`K7Q-2MF`). */
  readonly code: string;
  /** The room's link, to pass on to a friend. */
  readonly link: string;
  /**
   * The host's choice explained (playlist, Mode and Ruleset with their descriptions), live as the
   * host changes it (GDD 6 rule 4c); null while it is not known.
   */
  readonly info: SetupInfo | null;
  /**
   * True when the host is still on the last match (its results) and this guest is already back in
   * the room: seats cannot be taken or given back until the host comes back (BUG-009).
   */
  readonly waitHost: boolean;
  /** The name the player set, or empty: the host then gives one. */
  readonly name: string;
  /** The room: its seats (with their colours) and the guests without a seat. */
  readonly seats: readonly (RoomSeat & { readonly color: string; readonly dark: string; readonly styleIndex: number })[];
  readonly present: readonly RoomGuest[];
  /** This guest's id in the room. */
  readonly you: string | null;
  /** The ui_strings key of the error shown in state `error`. */
  readonly error: string | null;
  /** True over the match, for a guest who watches: a seat waits for a player (GDD 6 rule 8). */
  readonly inMatch: boolean;
  /** The connection's diary, in the debug mode only (GDD 6 rule 12). */
  readonly log: string | null;
}

export interface JoinHandlers {
  onName(name: string): void;
  /** Goes into the room with the name chosen. */
  onGo(): void;
  onSit(seat: string): void;
  onStand(): void;
  onBack(): void;
}

/** A note at the top of the screen for a few seconds: what was just copied. */
export function copiedNote(text: string): void {
  document.querySelector('.copiednote')?.remove();
  const note = document.createElement('div');
  note.className = 'copiednote';
  note.setAttribute('role', 'status');
  note.textContent = text;
  // Inside the HUD, so it has the theme's colours and font.
  (document.querySelector('.hud') ?? document.body).append(note);
  setTimeout(() => note.remove(), COPIED_NOTE_MS);
}
/** How long the "copied" note stays. */
const COPIED_NOTE_MS = 3500;

/** Copies `text` and selects it in `field`, so a browser without the clipboard API still lets the player copy it. */
function copy(field: HTMLInputElement | HTMLTextAreaElement | null, text: string, button?: Element | null): void {
  field?.select();
  void copyText(text, pageCopyWays()).then(ok => {
    if (ok && button instanceof HTMLElement && button.dataset.toast) copiedNote(button.dataset.toast);
    // The button says it for a moment: "Copied ✓".
    if (!ok || !(button instanceof HTMLElement) || !button.dataset.done) return;
    // A button with an icon changes only its words.
    const words = button.querySelector<HTMLElement>('.lbl') ?? button;
    const was = words.textContent;
    words.textContent = button.dataset.done;
    setTimeout(() => { words.textContent = was; }, 1500);
    field?.select();
  });
}

/** Two sheets, one over the other: "copy". */
const COPY_ICON = html`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>`;

/** The connection's diary and "Copy log", in the debug mode (GDD 22 rule 5d, GDD 6 rule 12). */
export function netLog(log: string | null, t: Translator['t']): SafeHtml | '' {
  return log === null ? '' : html`<details class="netlog" open><summary>${t('debug_netlog')}</summary>
      <textarea class="logtext" readonly rows="6" aria-label="${t('debug_netlog')}">${log}</textarea>
      <button class="entry copylog" data-done="${t('room_copied')}">${t('debug_copy_log')}</button></details>`;
}

/** Wires every "Copy log" under `root`. */
function wireNetLogs(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.netlog').forEach(d => {
    const field = d.querySelector<HTMLTextAreaElement>('.logtext')!;
    const b = d.querySelector('.copylog');
    b?.addEventListener('click', () => copy(field, field.value, b));
  });
}

/** A trophy count, only when there is one (GDD 31 rule 13: only for boasting). */
export function winsBadge(wins: number, t: Translator['t']): SafeHtml | '' {
  return wins > 0 ? html`<span class="wins" title="${t('room_wins', { n: wins })}">🏆 ${wins}</span>` : '';
}

/** What the match is, in the room (GDD 31 rule 1b): Mode · Ruleset, or the playlist. */
function chosenRow(chosen: { title: string; detail: string; playlist: boolean }, t: Translator['t']): SafeHtml {
  return html`<div class="chosenrow"><div><small>${t(chosen.playlist ? 'pick_playlist' : 'lobby_chosen')}</small><b class="chosen">${chosen.title}</b>${chosen.detail ? html` <span>${chosen.detail}</span>` : ''}</div></div>`;
}

/** The room's code, its link with "Copy", or what keeps it from being there (GDD 6 rules 3, 4, 12). */
function roomCard(room: RoomCard, t: Translator['t']): SafeHtml {
  if (room.status === 'error') {
    return html`<div class="roomcard"><p class="bad" role="alert">${t(room.error ?? 'online_error')}</p>
      <button class="entry retry">${t('room_retry')}</button></div>`;
  }
  if (room.status === 'creating' || !room.code || !room.link) return html`<div class="roomcard"><p class="status">${t('room_creating')}</p></div>`;
  // The link is long and says nothing to read: it is copied, not shown; a note at the top says what
  // was copied (playtest of 2026-12-14). The field stays, hidden, for the page's copy.
  return html`<div class="roomcard">
      <p class="status">${t('room_share')}</p>
      <div class="coderow"><span class="label">${t('room_code')}</span><b class="code" aria-label="${t('room_code')}">${room.code}</b>
        <button class="entry copycode" data-done="${t('room_copied')}">${t('room_copy_code')}</button></div>
      <p class="or"><span>${t('room_or')}</span></p>
      <div class="invite"><span class="label">${t('room_link')}</span>
        <input class="link" type="hidden" value="${room.link}">
        <button class="entry copy" data-done="${t('room_copied')}" data-toast="${t('room_link_copied', { link: room.link })}">${COPY_ICON}<span class="lbl">${t('room_copy')}</span></button></div>
    </div>`;
}

/**
 * The host's bar (GDD 6 rule 4b): the guests in the room without a seat, and the room's code
 * and link to give friends.
 */
export function roomBar(view: RoomBarView, t: Translator['t']): SafeHtml {
  const present = view.present.length
    ? view.present.map(g => html`<li class="guest" data-guest="${g.id}"><b>${g.name}</b>${winsBadge(g.wins, t)}</li>`)
    : html`<li class="none">${t('room_nobody')}</li>`;
  // Two columns (playtest of 2026-12-14): who is in the room and "Public" in a box on the left, how
  // to let friends in on the right. One under the other on a phone.
  return html`<div class="roombar two">
      <div class="roomleft">${publicBox(view, t)}<div class="presentrow"><span class="label">${t('room_present')}</span><ul class="present">${present}</ul></div></div>
      ${view.room ? roomCard(view.room, t) : ''}${netLog(view.room?.log ?? null, t)}
    </div>`;
}

/** The host's "Public" box, once the room is open (GDD 6 rule 3c): private unless ticked. */
function publicBox(view: RoomBarView, t: Translator['t']): SafeHtml | '' {
  if (view.public === undefined || view.room?.status !== 'open') return '';
  return html`<label class="publicrow"><input type="checkbox" class="public"${view.public ? html` checked` : ''}>
    <span><b>${t('room_public')}</b> ${t('room_public_desc')}</span></label>`;
}

/** Wires the bar drawn by `roomBar` inside `root`. */
export function wireRoomBar(root: HTMLElement, on: RoomBarHandlers): void {
  wireNetLogs(root);
  const link = root.querySelector<HTMLInputElement>('.roombar .link');
  const copyLink = root.querySelector('.roombar .copy');
  copyLink?.addEventListener('click', () => { if (link) copy(null, link.value, copyLink); });
  const copyCode = root.querySelector('.roombar .copycode');
  copyCode?.addEventListener('click', () => copy(null, root.querySelector('.roombar .code')?.textContent ?? '', copyCode));
  root.querySelector('.roombar .retry')?.addEventListener('click', () => on.onRetry());
  const pub = root.querySelector<HTMLInputElement>('.roombar .public');
  pub?.addEventListener('change', () => on.onPublic?.(pub.checked));
}

/** A public room as the list shows it. */
export interface PublicRoomView {
  readonly code: string;
  readonly host: string;
  /** "Mode · Ruleset", in this page's language when it has the pack. */
  readonly title: string;
  readonly players: number;
  readonly free: number;
  readonly inMatch: boolean;
}

/** What "Public rooms" shows: reading, the rooms read at a time, or why not. */
export type PublicRoomsView =
  | { readonly state: 'reading' }
  | { readonly state: 'ok'; readonly rooms: readonly PublicRoomView[]; readonly readAt: string }
  | { readonly state: 'error'; readonly error: string };

/** What "Public rooms" asks for. */
export interface PublicRoomsHandlers {
  onJoin(code: string): void;
  onRefresh(): void;
  onBack(): void;
}

/**
 * "Public rooms" (GDD 6 rule 3c): the rooms anyone can go into, with a tap. The list does not
 * refresh by itself, and says so: "Refresh" reads it again.
 */
export function showPublicRooms(screen: HTMLElement, tr: Translator, view: PublicRoomsView, on: PublicRoomsHandlers): void {
  const t = tr.t.bind(tr);
  let body: SafeHtml;
  if (view.state === 'reading') body = html`<p class="sub reading">${t('lobbies_reading')}</p>`;
  else if (view.state === 'error') body = html`<p class="bad" role="alert">${t(view.error)}</p>`;
  else if (!view.rooms.length) body = html`<p class="sub empty">${t('lobbies_empty')}</p>`;
  else body = html`<ul class="rooms">${view.rooms.map(r => html`<li class="pubroom" data-code="${r.code}">
      <div class="what"><b class="host">${r.host}</b><span class="title">${r.title}</span></div>
      <span class="state${r.inMatch ? ' on' : ''}">${t(r.inMatch ? 'lobbies_in_match' : 'lobbies_waiting')}</span>
      <span class="seats">${t('lobbies_seats', { players: r.players, free: r.free })}</span>
      <button class="entry go" data-code="${r.code}">${t('lobbies_join')}</button></li>`)}</ul>`;
  const readAt = view.state === 'ok' ? html`<span class="readat">${t('lobbies_read_at', { time: view.readAt })}</span>` : '';
  setHtml(screen, html`
    <div class="panel publicrooms">
      <h2>${t('lobbies_title')}</h2>
      <div class="manual" role="note"><p>${t('lobbies_manual')}</p>
        <div class="refreshrow"><button class="primary refresh"${view.state === 'reading' ? html` disabled` : ''}>⟳ ${t('lobbies_refresh')}</button>${readAt}</div></div>
      ${body}
      <button class="entry back">${t('back')}</button>
    </div>`);
  screen.querySelectorAll<HTMLButtonElement>('.publicrooms .go').forEach(b => b.addEventListener('click', () => on.onJoin(b.dataset.code!)));
  screen.querySelector('.publicrooms .refresh')!.addEventListener('click', () => on.onRefresh());
  screen.querySelector('.publicrooms .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/**
 * The host's room over the match (GDD 6 rule 8): the bar, and the seats in play; a seat whose
 * guest left can be given to a guest of the bar.
 */
export function showHostRoom(screen: HTMLElement, tr: Translator, seats: readonly RoomSeatView[], bar: RoomBarView, chosen: { title: string; detail: string; playlist: boolean }, on: RoomHandlers): void {
  const t = tr.t.bind(tr);
  const rows = seats.map(s => {
    const status = s.kind === 'guest' ? t(s.standIn ? 'room_state_standin' : s.away ? 'room_state_away' : 'room_state_connected') : t(`room_kind_${s.kind}`);
    const give = s.open && bar.present.length
      ? html`<select class="giveseat" data-seat="${s.id}" aria-label="${t('room_give_seat')}"><option value="">${t('room_give_seat')}</option>${bar.present.map(g => html`<option value="${g.id}">${g.name}</option>`)}</select>`
      : '';
    // A guest's seat in play: the AI can play it while its guest is away, or the host removes it (rule 8d).
    const guestInPlay = s.kind === 'guest' && s.playing;
    const standIn = guestInPlay && s.away
      ? html`<button class="entry standin" data-seat="${s.id}" data-on="${s.standIn ? '' : '1'}">${t(s.standIn ? 'room_standin_stop' : 'room_standin')}</button>` : '';
    const kick = guestInPlay ? html`<button class="entry kick" data-seat="${s.id}">${t('room_kick')}</button>` : '';
    const tools = standIn || kick ? html`<span class="seattools">${standIn}${kick}</span>` : '';
    return html`<li class="seat k-${s.kind}${s.away ? ' away' : ''}${s.standIn ? ' standin' : ''}" style="--c:${s.color}">${pawnSvg(s.styleIndex, s.color, s.dark)}<b class="who">${s.name}</b><span class="status">${status}</span>${give}${tools}</li>`;
  });
  setHtml(screen, html`
    <div class="panel lobby room overmatch">
      <h1>${t('room_title')}</h1>
      ${roomBar(bar, t)}
      ${chosenRow(chosen, t)}
      <p class="sub">${t('room_in_match')}</p>
      <ul class="seats">${rows}</ul>
      <div class="startrow"><button class="entry back">${t('room_to_match')}</button></div>
    </div>`);
  wireRoomBar(screen, on);
  screen.querySelectorAll<HTMLSelectElement>('.room .giveseat').forEach(sel => sel.addEventListener('change', () => {
    if (sel.value) on.onSeat(sel.value, sel.dataset.seat!);
  }));
  screen.querySelectorAll<HTMLButtonElement>('.room .standin').forEach(b => b.addEventListener('click', () => on.onStandIn(b.dataset.seat!, b.dataset.on === '1')));
  // Removing is for good: the first press asks, the second removes.
  screen.querySelectorAll<HTMLButtonElement>('.room .kick').forEach(b => b.addEventListener('click', () => {
    if (b.classList.contains('sure')) { on.onKick(b.dataset.seat!); return; }
    b.classList.add('sure');
    b.textContent = t('room_kick_sure');
  }));
  screen.querySelector('.room .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** The guest's screen: its name and "Go in", then the room, where it takes a seat. */
export function showJoin(screen: HTMLElement, tr: Translator, view: JoinView, on: JoinHandlers): void {
  const t = tr.t.bind(tr);
  let body: SafeHtml;
  if (view.state === 'error') body = html`<p class="bad">${t(view.error ?? 'join_lost')}</p>`;
  else if (view.state === 'connecting') body = html`<p class="sub">${t('join_connecting', { code: view.code })}</p>`;
  else if (view.state === 'room') {
    const mine = view.seats.find(s => s.guest === view.you && view.you !== null);
    const rows = view.seats.map(s => {
      const me = s === mine;
      const what = s.standIn ? t('room_state_standin') : s.away ? t('room_state_away') : s.kind === 'empty' ? t('room_free') : s.kind === 'guest' ? (me ? t('room_you') : t('room_kind_guest')) : t(`room_kind_${s.kind}`);
      // The host says which seats can be taken now (in the room a free one; mid-match one its guest left, or a late join).
      const action = view.waitHost ? '' : s.open ? html`<button class="entry sit" data-seat="${s.id}">${t('room_sit')}</button>`
        : me ? html`<button class="entry stand">${t('room_stand')}</button>` : '';
      return html`<li class="seat k-${s.kind}${me ? ' mine' : ''}" style="--c:${s.color}">${pawnSvg(s.styleIndex, s.color, s.dark)}<b class="who">${s.kind === 'empty' ? '' : s.name}</b>${winsBadge(s.wins, t)}<span class="status">${what}</span>${action}</li>`;
    });
    const present = view.present.map(g => html`<li class="guest${g.id === view.you ? ' mine' : ''}"><b>${g.name}</b>${winsBadge(g.wins, t)}</li>`);
    // A guest passes the room on too: the same code and link as the host's (GDD 6 rule 4).
    body = html`<div class="roombar two"><div class="roomleft"><div class="presentrow"><span class="label">${t('room_present')}</span><ul class="present">${present.length ? present : html`<li class="none">${t('room_nobody')}</li>`}</ul></div></div>
      ${roomCard({ status: 'open', code: view.code, link: view.link, error: null, log: null }, t)}</div>
      ${view.info ? setupExplain(view.info, t) : ''}
      <p class="sub${view.waitHost ? ' waithost' : ''}">${t(view.waitHost ? 'join_wait_host' : view.inMatch ? 'join_watch_seat' : mine ? 'join_room_seated' : 'join_room')}</p>
      <ul class="seats">${rows}</ul>`;
  } else {
    body = html`<p class="sub">${t('join_ask', { code: view.code })}</p>
      <label class="row"><span>${t('join_name')}</span><input class="name" maxlength="16" value="${view.name}" placeholder="${t('join_name_hint')}"></label>
      <button class="primary go">${t('join_go')}</button>`;
  }
  setHtml(screen, html`
    <div class="panel lobby join${view.inMatch ? ' overmatch' : ''}">
      <h1>${t(view.state === 'room' ? 'room_title' : 'join_title')}</h1>
      ${body}
      ${netLog(view.log, t)}
      <div class="startrow"><button class="entry back">${t(view.inMatch ? 'room_to_match' : 'back')}</button></div>
    </div>`);
  wireRoomBar(screen, { onRetry: () => {} });
  const name = screen.querySelector<HTMLInputElement>('.join .name');
  name?.addEventListener('change', () => on.onName(name.value));
  screen.querySelector('.join .go')?.addEventListener('click', () => { if (name) on.onName(name.value); on.onGo(); });
  name?.addEventListener('keydown', e => { if (e.key === 'Enter') { on.onName(name.value); on.onGo(); } });
  screen.querySelectorAll<HTMLElement>('.join .sit').forEach(b => b.addEventListener('click', () => on.onSit(b.dataset.seat!)));
  screen.querySelector('.join .stand')?.addEventListener('click', () => on.onStand());
  screen.querySelector('.join .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** The screens' own styles, added to the HUD's. */
export const ONLINE_CSS = `
.roombar { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 8px 10px; margin-bottom: 10px; text-align: left; }
.roombar .presentrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.roombar .label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.roombar .present { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; flex: 1; }
.roombar .present li { border: 2px solid var(--line); border-radius: 999px; padding: 2px 12px; background: var(--surface); }
.roombar .present li.none { border: 0; background: none; color: var(--muted); font-style: italic; padding: 2px 0; }
.roombar .present li.mine { border-color: var(--accent-edge); }
.roombar .roomcard { border-top: 1px dashed var(--line2); margin-top: 8px; padding-top: 8px; }
.roombar .roomcard > .status { font-size: 15px; font-weight: 600; color: var(--ink); margin: 0 0 6px; }
.roombar .coderow, .roombar .invite { display: flex; align-items: center; gap: 4px 10px; flex-wrap: wrap; min-width: 0; }
.roombar .coderow .label, .roombar .invite .label { flex-basis: 100%; }
.roombar .or { display: flex; align-items: center; gap: 8px; margin: 8px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.roombar .or::before, .roombar .or::after { content: ''; flex: 1; border-top: 1px dashed var(--line2); }
.roombar .entry.copy { display: inline-flex; align-items: center; gap: 6px; }
/* Two columns (playtest of 2026-12-14): the room and "Public" in a box on the left, the ways in on the right. */
.roombar.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; align-items: start; }
.roombar.two .roomleft { border: 2px solid var(--line2); border-radius: 12px; padding: 8px 10px; background: var(--surface); display: flex; flex-direction: column; gap: 8px; }
.roombar.two .roomleft .publicrow { margin: 0; padding: 0 0 8px; border-top: 0; border-bottom: 1px dashed var(--line2); }
.roombar.two .presentrow { flex-direction: column; align-items: flex-start; }
.roombar.two .roomcard { border-top: 0; margin-top: 0; padding-top: 0; }
.roombar.two .netlog { grid-column: 1 / -1; }
@media (max-width: 560px) { .roombar.two { grid-template-columns: 1fr; } }
.copiednote { position: fixed; top: 12px; left: 0; right: 0; margin: 0 auto; width: fit-content; z-index: 60; max-width: min(92vw, 640px); box-sizing: border-box; padding: 8px 16px; border-radius: 12px;
  background: var(--panel); color: var(--ink); border: 2px solid var(--accent-edge); box-shadow: 0 6px 18px rgba(70,55,60,.25); font-size: 14px; font-weight: 600; overflow-wrap: anywhere; pointer-events: none; }
.roombar .code { font: 700 26px ui-monospace, monospace; letter-spacing: 3px; color: var(--ink); user-select: all; }
.wins { font-size: 13px; font-weight: 700; color: var(--ink2); margin-left: 6px; white-space: nowrap; }
.room .seat .who, .join .seat .who { flex: 1; text-align: left; }
.room .status, .join .status, .roombar .status { font-size: 13px; color: var(--muted); margin: 0; }
.room .seat.away .status { color: #b23a48; font-weight: 700; }
.roombar .publicrow { display: flex; align-items: flex-start; gap: 8px; margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--line2); text-align: left; font-size: 14px; color: var(--ink2); cursor: pointer; pointer-events: auto; }
.roombar .publicrow input { width: 20px; height: 20px; margin: 1px 0 0; accent-color: var(--accent-edge); flex: none; }
.roombar .publicrow b { color: var(--ink); }
.publicrooms { width: min(640px, 94vw); }
.publicrooms .manual { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 10px 14px; margin: 10px 0 12px; text-align: left; }
.publicrooms .manual p { margin: 0 0 8px; font-size: 14px; color: var(--ink); font-weight: 600; }
.publicrooms .refreshrow { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.publicrooms .refresh { min-width: 10em; }
.publicrooms .readat { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.publicrooms .rooms { list-style: none; margin: 0 0 12px; padding: 0; display: flex; flex-direction: column; gap: 8px; max-height: 50dvh; overflow-y: auto; pointer-events: auto; }
.publicrooms .pubroom { display: grid; grid-template-columns: 1fr auto auto; grid-template-areas: "what state go" "what seats go"; align-items: center; gap: 2px 12px; background: var(--surface); border: 2px solid var(--line); border-radius: 12px; padding: 8px 12px; text-align: left; }
.publicrooms .what { grid-area: what; display: flex; flex-direction: column; min-width: 0; }
.publicrooms .what .host { font-size: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.publicrooms .what .title { font-size: 13px; color: var(--ink2); }
.publicrooms .state { grid-area: state; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: var(--muted); text-align: right; }
.publicrooms .state.on { color: var(--accent-edge); }
.publicrooms .seats { grid-area: seats; font-size: 13px; color: var(--ink2); text-align: right; white-space: nowrap; }
.publicrooms .go { grid-area: go; }
.publicrooms .empty, .publicrooms .reading { margin: 8px 0 14px; }
.room .seat.standin .status { color: var(--ink2); }
.room .seattools { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.room .entry.standin, .room .entry.kick { font-size: 13px; padding: 4px 10px; min-height: 34px; }
.room .entry.kick.sure { border-color: #b23a48; color: #b23a48; font-weight: 700; }
.roombar .link, .join .name { flex: 1; min-width: 0; border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; font: 13px ui-monospace, monospace; color: var(--ink); background: var(--field); pointer-events: auto; }
.roombar .entry.copy, .roombar .entry.copycode, .roombar .entry.retry, .join .entry.sit, .join .entry.stand, .lobby .entry.free { font-size: 14px; padding: 4px 12px; min-height: 36px; }
.room .bad, .join .bad, .roombar .bad { color: #b23a48; font-weight: 700; margin: 4px 0 0; }
.join .go { margin-top: 10px; }
.join .name { font: 600 16px system-ui, sans-serif; }
.join .seats, .room .seats { list-style: none; padding: 0; }
.join .seat.mine { outline: 3px solid var(--accent-edge); outline-offset: -3px; border-radius: 10px; }
.room .startrow, .join .startrow { display: flex; justify-content: center; gap: 12px; margin-top: 10px; }
.room .startrow { margin-bottom: 12px; }
.late { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: var(--ink2); background: var(--field); border: 1px solid var(--line2); border-radius: 999px; padding: 0 6px; white-space: nowrap; }
.netlog { text-align: left; margin-top: 8px; font-size: 13px; }
.netlog summary { font-weight: 700; color: var(--muted); cursor: pointer; }
.netlog .logtext { width: 100%; box-sizing: border-box; font: 12px ui-monospace, monospace; color: var(--ink); background: var(--field); border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; pointer-events: auto; }
.netlog .copylog { font-size: 14px; padding: 4px 12px; min-height: 36px; }
.lobby .seat .status { font-size: 13px; color: var(--muted); white-space: nowrap; }
.lobby .seat .assign { min-height: 36px; border: 2px solid var(--line); border-radius: 10px; background: var(--field); color: var(--ink); font: inherit; font-size: 13px; pointer-events: auto; }
`;
