// The screens of a match over the network (GDD 6, UI rules). Guests join the room, not a
// seat (rule 4b): the host's lobby has a bar at the top with the guests who have no seat yet
// and the room's code and link; the guest's screen asks a name, then shows the room with
// "Sit here" on the free seats. Display only: the handlers are main.ts's.

import type { Translator } from '../game/i18n';
import type { RoomGuest, RoomSeat } from '../game/net';
import type { LookPickerView } from './hud';
import { copyText, pageCopyWays } from './clipboard';
import { pawnIcon, topBar } from './icons';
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
  /** The host bans a guest without a seat from the room (GDD 28 rule 11). */
  onBan?(guest: string): void;
}

/** A seat as the host's room over the match shows it. */
export interface RoomSeatView {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly dark: string;
  readonly styleIndex: number;
  /** The photo of its pack figure, when it has one (GDD 13 rule 7). */
  readonly photo?: string;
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
  /** Bans the guest of a seat in the match from the room (GDD 28 rule 11). */
  onBanSeat(seat: string): void;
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
  readonly seats: readonly (RoomSeat & { readonly color: string; readonly dark: string; readonly styleIndex: number; readonly photo?: string })[];
  readonly present: readonly RoomGuest[];
  /** This guest's id in the room. */
  readonly you: string | null;
  /** The ui_strings key of the error shown in state `error`. */
  readonly error: string | null;
  /** True over the match, for a guest who watches: a seat waits for a player (GDD 6 rule 8). */
  readonly inMatch: boolean;
  /** The connection's diary, in the debug mode only (GDD 6 rule 12). */
  readonly log: string | null;
  /** The look panel's grids, indexed like `seats` (protocol 5); null where the guest cannot choose. */
  readonly lookPicker?: LookPickerView | null;
  /**
   * In state `error`: the room plays a pack this page does not have (protocol 5, GDD 6 rule 3d).
   * `differs`: this page has a pack with the same id and version, but other files.
   */
  readonly missingPack?: { readonly name: string; readonly version: string; readonly differs: boolean } | null;
}

export interface JoinHandlers {
  onName(name: string): void;
  /** Goes into the room with the name chosen. */
  onGo(): void;
  onSit(seat: string): void;
  onStand(): void;
  onBack(): void;
  /** A colour or figure the guest chose for its seat (GDD 31 rule 6b). */
  onLook?(change: { color?: number; figure?: string }): void;
  /** Draws the guest's pawn turning on `canvas`; the function returned stops it and gives its angle. */
  onLookPreview?(canvas: HTMLCanvasElement, angle?: number): () => number;
  /** "Load a pack", for a room whose pack this page does not have. */
  onLoadPack?(): void;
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
export function copy(field: HTMLInputElement | HTMLTextAreaElement | null, text: string, button?: Element | null): void {
  field?.select();
  void copyText(text, pageCopyWays()).then(ok => {
    if (ok && button instanceof HTMLElement && button.dataset.toast) copiedNote(button.dataset.toast);
    if (!ok || !(button instanceof HTMLElement)) return;
    // An icon button shows a tick for a moment; a button with words says "Copied ✓".
    if (button.classList.contains('iconbtn')) {
      button.classList.add('done');
      setTimeout(() => button.classList.remove('done'), 1500);
      return;
    }
    if (!button.dataset.done) return;
    // A button with an icon changes only its words.
    const words = button.querySelector<HTMLElement>('.lbl') ?? button;
    const was = words.textContent;
    words.textContent = button.dataset.done;
    setTimeout(() => { words.textContent = was; }, 1500);
    field?.select();
  });
}

/** Three dots joined by two lines: "share", as on a phone. */
const SHARE_ICON = html`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.8 7.4-4.4M8.3 13.2l7.4 4.4"/></svg>`;
/** Two chain links: the direct link's mark in its pill on a phone. */
const LINK_ICON = html`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>`;
/** A tick: shown on a copy button for a moment after it copied. */
const TICK_ICON = html`<svg class="tick" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`;

/** The phone's share sheet, where the browser has one (`navigator.share`). */
export function canShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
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

/**
 * How friends come in (GDD 6 rule 4, playtest of 2026-12-15): side by side, "Public" (the host's,
 * once the room is open), the room's code with a copy icon, the direct link with copy and, where
 * the browser has a share sheet, share. Or what keeps the room from being there (rules 3, 12).
 */
function shareCard(room: RoomCard, isPublic: boolean | undefined, t: Translator['t']): SafeHtml {
  if (room.status === 'error') {
    return html`<div class="roombar share"><p class="bad" role="alert">${t(room.error ?? 'online_error')}</p>
      <button class="entry retry">${t('room_retry')}</button>${netLog(room.log, t)}</div>`;
  }
  if (room.status === 'creating' || !room.code || !room.link) {
    return html`<div class="roombar share"><p class="status">${t('room_creating')}</p>${netLog(room.log, t)}</div>`;
  }
  const pub = isPublic === undefined ? '' : html`<label class="slot publicslot"><span class="label">${t('room_slot_public')}</span>
      <span class="slotrow"><input type="checkbox" class="public"${isPublic ? html` checked` : ''}><span class="hint">${t('room_public_hint')}</span></span></label>`;
  // The link is long and says nothing to read: it is copied or shared, not shown; a note at the top
  // says what was copied (playtest of 2026-12-14). The field stays, hidden, for the page's copy.
  const share = canShare()
    ? html`<button class="iconbtn share" aria-label="${t('room_share_link')}" title="${t('room_share_link')}" data-text="${t('room_share_text', { code: room.code })}">${SHARE_ICON}</button>` : '';
  return html`<div class="roombar share"><p class="sharetitle">${t('room_share')}</p>
      <div class="shareslots">${pub}
        <div class="slot codeslot"><span class="label">${t('room_code')}</span>
          <span class="slotrow"><b class="code" aria-label="${t('room_code')}">${room.code}</b>
          <button class="iconbtn copycode" aria-label="${t('room_copy_code')}" title="${t('room_copy_code')}" data-toast="${t('room_code_copied', { code: room.code })}">${COPY_ICON}${TICK_ICON}</button></span>
          <span class="hint">${t('room_code_hint')}</span></div>
        <div class="slot linkslot"><span class="label">${t('room_direct_link')}</span><span class="linkicon" aria-hidden="true">${LINK_ICON}</span>
          <input class="link" type="hidden" value="${room.link}">
          <span class="slotrow"><button class="iconbtn copy" aria-label="${t('room_copy')}" title="${t('room_copy')}" data-toast="${t('room_link_copied', { link: room.link })}">${COPY_ICON}${TICK_ICON}</button>${share}</span>
          <span class="hint">${t('room_link_hint')}</span></div>
      </div>${netLog(room.log, t)}</div>`;
}

/**
 * The host's bar (GDD 6 rule 4b): how friends come in. Who is in the room without a seat is
 * `presentRow`, over the list of players (playtest of 2026-12-15).
 */
export function roomBar(view: RoomBarView, t: Translator['t']): SafeHtml {
  return view.room ? shareCard(view.room, view.room.status === 'open' ? view.public : undefined, t) : html``;
}

/**
 * "In the room": the guests without a seat, over the list of players (GDD 6 rule 4b); `you` marks
 * this guest. Who hosts can ban each of them (`host`, GDD 28 rule 11).
 */
export function presentRow(present: readonly RoomGuest[], t: Translator['t'], you: string | null = null, host = false): SafeHtml {
  const ban = (g: RoomGuest): SafeHtml | '' => host
    ? html`<button class="banguest" data-guest="${g.id}" data-sure="${t('room_ban_sure', { name: g.name })}" aria-label="${t('room_ban_name', { name: g.name })}" title="${t('room_ban_name', { name: g.name })}">✕</button>` : '';
  const items = present.length
    ? present.map(g => html`<li class="guest${g.id === you ? ' mine' : ''}" data-guest="${g.id}"><b>${g.name}</b>${winsBadge(g.wins, t)}${ban(g)}</li>`)
    : html`<li class="none">${t('room_nobody')}</li>`;
  return html`<div class="presentrow"><span class="label">${t('room_present')}</span><ul class="present">${items}</ul></div>`;
}

/** Wires the bar drawn by `roomBar` inside `root`. */
export function wireRoomBar(root: HTMLElement, on: RoomBarHandlers): void {
  wireNetLogs(root);
  const link = root.querySelector<HTMLInputElement>('.roombar .link');
  const copyLink = root.querySelector('.roombar .copy');
  copyLink?.addEventListener('click', () => { if (link) copy(null, link.value, copyLink); });
  const copyCode = root.querySelector('.roombar .copycode');
  copyCode?.addEventListener('click', () => copy(null, root.querySelector('.roombar .code')?.textContent ?? '', copyCode));
  // The phone's share sheet: closing it without sharing is no error.
  const share = root.querySelector<HTMLElement>('.roombar .share');
  share?.addEventListener('click', () => {
    if (!link || !canShare()) return;
    navigator.share({ title: 'Open Oca', text: share.dataset.text ?? '', url: link.value }).catch(() => {});
  });
  root.querySelector('.roombar .retry')?.addEventListener('click', () => on.onRetry());
  // Banning is for good: the first press asks, the second bans.
  root.querySelectorAll<HTMLButtonElement>('.presentrow .banguest').forEach(b => b.addEventListener('click', () => {
    if (b.classList.contains('sure')) { on.onBan?.(b.dataset.guest!); return; }
    b.classList.add('sure');
    b.textContent = b.dataset.sure!;
    b.removeAttribute('aria-label');
  }));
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
  /** The room's pack, "Name 1.0.0", shown when the list has every pack; null for an older host's room. */
  readonly pack: string | null;
}

/**
 * What "Public rooms" shows: reading, the rooms read at a time, or why not. `mine`: the list has
 * only the rooms of this page's packs (protocol 5), the default.
 */
export type PublicRoomsView = { readonly mine: boolean } & (
  | { readonly state: 'reading' }
  | { readonly state: 'ok'; readonly rooms: readonly PublicRoomView[]; readonly readAt: string }
  | { readonly state: 'error'; readonly error: string });

/** What "Public rooms" asks for. */
export interface PublicRoomsHandlers {
  onJoin(code: string): void;
  onRefresh(): void;
  onBack(): void;
  /** "Only my packs" ticked or not. */
  onMine(on: boolean): void;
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
      <div class="what"><b class="host">${r.host}</b><span class="title">${r.title}</span>${view.mine ? '' : html`<span class="pack">${r.pack ?? t('lobbies_pack_unknown')}</span>`}</div>
      <span class="state${r.inMatch ? ' on' : ''}">${t(r.inMatch ? 'lobbies_in_match' : 'lobbies_waiting')}</span>
      <span class="seats">${t('lobbies_seats', { players: r.players, free: r.free })}</span>
      <button class="entry go" data-code="${r.code}">${t('lobbies_join')}</button></li>`)}</ul>`;
  const readAt = view.state === 'ok' ? html`<span class="readat">${t('lobbies_read_at', { time: view.readAt })}</span>` : '';
  setHtml(screen, html`
    <div class="panel framed publicrooms">
      ${topBar(t('back'), t('lobbies_title'))}
      <div class="manual" role="note"><p>${t('lobbies_manual')}</p>
        <div class="refreshrow"><button class="primary refresh"${view.state === 'reading' ? html` disabled` : ''}>⟳ ${t('lobbies_refresh')}</button>${readAt}</div>
        <label class="mine"><input type="checkbox" class="minebox"${view.mine ? html` checked` : ''}> ${t('lobbies_mine')}</label></div>
      ${body}
    </div>`);
  screen.querySelectorAll<HTMLButtonElement>('.publicrooms .go').forEach(b => b.addEventListener('click', () => on.onJoin(b.dataset.code!)));
  screen.querySelector('.publicrooms .refresh')!.addEventListener('click', () => on.onRefresh());
  screen.querySelector('.publicrooms .back')!.addEventListener('click', () => on.onBack());
  const mine = screen.querySelector<HTMLInputElement>('.publicrooms .minebox')!;
  mine.addEventListener('change', () => on.onMine(mine.checked));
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
    return html`<li class="seat k-${s.kind}${s.away ? ' away' : ''}${s.standIn ? ' standin' : ''}" style="--c:${s.color}">${pawnIcon(s.styleIndex, s.color, s.dark, s.photo)}<b class="who">${s.name}</b><span class="status">${status}</span>${give}${tools}</li>`;
  });
  setHtml(screen, html`
    <div class="panel lobby framed room overmatch">
      ${topBar(t('room_to_match'), t('room_title'))}
      ${roomBar(bar, t)}
      ${chosenRow(chosen, t)}
      <p class="sub">${t('room_in_match')}</p>
      ${presentRow(bar.present, t, null, true)}
      <ul class="seats">${rows}</ul>
    </div>`);
  wireRoomBar(screen, on);
  screen.querySelectorAll<HTMLSelectElement>('.room .giveseat').forEach(sel => sel.addEventListener('change', () => {
    if (sel.value) on.onSeat(sel.value, sel.dataset.seat!);
  }));
  screen.querySelectorAll<HTMLButtonElement>('.room .standin').forEach(b => b.addEventListener('click', () => on.onStandIn(b.dataset.seat!, b.dataset.on === '1')));
  // Removing is for good: the first press asks, the second removes; the first also offers to ban (GDD 28 rule 11).
  screen.querySelectorAll<HTMLButtonElement>('.room .kick').forEach(b => b.addEventListener('click', () => {
    if (b.classList.contains('sure')) { on.onKick(b.dataset.seat!); return; }
    b.classList.add('sure');
    b.textContent = t('room_kick_sure');
    const ban = document.createElement('button');
    ban.className = 'entry ban';
    ban.textContent = t('room_ban');
    ban.addEventListener('click', () => on.onBanSeat(b.dataset.seat!));
    b.after(ban);
  }));
  screen.querySelector('.room .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** The guest's screen: its name and "Go in", then the room, where it takes a seat. */
export function showJoin(screen: HTMLElement, tr: Translator, view: JoinView, on: JoinHandlers): void {
  const t = tr.t.bind(tr);
  let body: SafeHtml;
  const missing = view.state === 'error' ? view.missingPack : null;
  if (missing) {
    const params = { name: missing.name, version: missing.version };
    body = html`<p class="bad missingpack" role="alert">${t(missing.differs ? 'join_pack_differs' : 'join_pack_missing', params)}</p>
      <button class="primary loadpack">${t('menu_load_pack')}</button>`;
  } else if (view.state === 'error') body = html`<p class="bad">${t(view.error ?? 'join_lost')}</p>`;
  else if (view.state === 'connecting') body = html`<p class="sub">${t('join_connecting', { code: view.code })}</p>`;
  else if (view.state === 'room') {
    const mine = view.seats.find(s => s.guest === view.you && view.you !== null);
    const rows = view.seats.map((s, i) => {
      const me = s === mine;
      // The guest's own pawn opens the look panel of its seat (protocol 5, GDD 31 rule 6b).
      const pawn = me && view.lookPicker && !view.inMatch && !view.waitHost
        ? html`<button class="look" data-i="${i}" aria-label="${t('look_open', { name: s.name })}" title="${t('look_open', { name: s.name })}">${pawnIcon(s.styleIndex, s.color, s.dark, s.photo)}</button>`
        : pawnIcon(s.styleIndex, s.color, s.dark, s.photo);
      const what = s.standIn ? t('room_state_standin') : s.away ? t('room_state_away') : s.kind === 'empty' ? t('room_free') : s.kind === 'guest' ? (me ? t('room_you') : t('room_kind_guest')) : t(`room_kind_${s.kind}`);
      // The host says which seats can be taken now (in the room a free one; mid-match one its guest left, or a late join).
      const action = view.waitHost ? '' : s.open ? html`<button class="entry sit" data-seat="${s.id}">${t('room_sit')}</button>`
        : me ? html`<button class="entry stand">${t('room_stand')}</button>` : '';
      return html`<li class="seat k-${s.kind}${me ? ' mine' : ''}" style="--c:${s.color}">${pawn}<b class="who">${s.kind === 'empty' ? '' : s.name}</b>${winsBadge(s.wins, t)}<span class="status">${what}</span>${action}</li>`;
    });
    // A guest passes the room on too: the same code and link as the host's (GDD 6 rule 4).
    body = html`${roomBar({ present: [], room: { status: 'open', code: view.code, link: view.link, error: null, log: null } }, t)}
      ${view.info ? setupExplain(view.info, t, true) : ''}
      <p class="sub${view.waitHost ? ' waithost' : ''}">${t(view.waitHost ? 'join_wait_host' : view.inMatch ? 'join_watch_seat' : mine ? 'join_room_seated' : 'join_room')}</p>
      ${presentRow(view.present, t, view.you)}
      ${mine && view.lookPicker && !view.inMatch ? html`<p class="lookhint">${t('join_look_hint')}</p>` : ''}
      <ul class="seats">${rows}</ul>`;
  } else {
    body = html`<p class="sub">${t('join_ask', { code: view.code })}</p>
      <label class="row"><span>${t('join_name')}</span><input class="name" maxlength="16" value="${view.name}" placeholder="${t('join_name_hint')}"></label>
      <button class="primary go">${t('join_go')}</button>`;
  }
  setHtml(screen, html`
    <div class="panel lobby framed join${view.inMatch ? ' overmatch' : ''}">
      ${topBar(t(view.inMatch ? 'room_to_match' : 'back'), t(view.state === 'room' ? 'room_title' : 'join_title'))}
      ${body}
      ${netLog(view.log, t)}
    </div>`);
  wireRoomBar(screen, { onRetry: () => {} });
  const name = screen.querySelector<HTMLInputElement>('.join .name');
  name?.addEventListener('change', () => on.onName(name.value));
  screen.querySelector('.join .go')?.addEventListener('click', () => { if (name) on.onName(name.value); on.onGo(); });
  name?.addEventListener('keydown', e => { if (e.key === 'Enter') { on.onName(name.value); on.onGo(); } });
  screen.querySelectorAll<HTMLElement>('.join .sit').forEach(b => b.addEventListener('click', () => on.onSit(b.dataset.seat!)));
  screen.querySelector('.join .stand')?.addEventListener('click', () => on.onStand());
  screen.querySelector('.join .loadpack')?.addEventListener('click', () => on.onLoadPack?.());
  screen.querySelector('.join .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** The screens' own styles, added to the HUD's. */
export const ONLINE_CSS = `
.roombar { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 8px 10px; margin-bottom: 10px; text-align: left; }
.roombar .label, .presentrow .label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
/* "In the room", over the list of players (playtest of 2026-12-15). */
.presentrow { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; margin: 0 0 8px; text-align: left; }
.presentrow .present { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; flex: 1; }
.presentrow .present li { border: 2px solid var(--line); border-radius: 999px; padding: 2px 12px; background: var(--surface); }
.presentrow .present li.none { border: 0; background: none; color: var(--muted); font-style: italic; padding: 2px 0; }
.presentrow .present li.mine { border-color: var(--accent-edge); }
/* How friends come in: three slots side by side; on a phone, three pills on a row (2026-12-15). */
.roombar.share .sharetitle { margin: 0 0 8px; font-size: 16px; font-weight: 700; color: var(--ink); }
.roombar .shareslots { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(190px, 1fr); gap: 10px; overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 2px; scrollbar-width: thin; }
.roombar .slot { scroll-snap-align: start; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border: 2px solid var(--line2); border-radius: 12px; background: var(--surface); min-width: 0; }
.roombar .slotrow { display: flex; align-items: center; gap: 8px; min-height: 40px; }
.roombar .slot .hint { font-size: 13px; line-height: 1.3; color: var(--ink2); }
.roombar .publicslot { cursor: pointer; pointer-events: auto; }
.roombar .slot .code { font-size: 24px; letter-spacing: 2px; }
.roombar .publicslot .slotrow { align-items: flex-start; }
.roombar .publicslot input { width: 22px; height: 22px; flex: none; margin: 2px 0 0; accent-color: var(--accent-edge); }
.roombar .iconbtn { width: 40px; height: 40px; flex: none; display: inline-grid; place-items: center; padding: 0; border-radius: 12px; border: 2px solid var(--line); background: var(--panel); color: var(--ink2); cursor: pointer; }
.roombar .iconbtn:hover { border-color: var(--line2); color: var(--ink); }
.roombar .iconbtn .tick { display: none; }
.roombar .iconbtn.done svg { display: none; }
.roombar .iconbtn.done .tick { display: block; color: var(--accent-edge); }
.roombar .linkicon { display: none; }
/* On a phone the three ways in are pills on one row (playtest of 2026-12-15): each one's
   content in a line, no explanations; the code is its own label, the link has its icon. */
@media (max-width: 700px) {
  .roombar.share { padding: 8px 6px; }
  .roombar.share .sharetitle { margin: 0 4px 6px; }
  .roombar .shareslots { display: flex; flex-wrap: wrap; gap: 6px 4px; justify-content: space-between; scroll-snap-type: none; }
  .roombar .slot { flex: 0 0 auto; flex-direction: row; align-items: center; gap: 4px; padding: 3px 3px 3px 8px; border-radius: 999px; }
  .roombar .slot .hint, .roombar .codeslot > .label, .roombar .linkslot > .label { display: none; }
  .roombar .slotrow { min-height: 0; gap: 3px; }
  .roombar .publicslot { padding-right: 9px; }
  .roombar .publicslot .slotrow { order: -1; align-items: center; }
  .roombar .publicslot input { margin: 0; width: 18px; height: 18px; }
  .roombar .publicslot > .label { font-size: 11px; letter-spacing: 0; }
  .roombar .slot .code { font-size: 14px; letter-spacing: .5px; }
  .roombar .linkicon { display: block; color: var(--ink2); }
  .roombar .linkicon svg { display: block; width: 16px; height: 16px; }
  .roombar .iconbtn { width: 30px; height: 30px; border-radius: 50%; }
  .roombar .iconbtn svg { width: 15px; height: 15px; }
}
/* Two columns (playtest of 2026-12-14): the room and "Public" in a box on the left, the ways in on the right. */
.copiednote { position: fixed; top: 12px; left: 0; right: 0; margin: 0 auto; width: fit-content; z-index: 60; max-width: min(92vw, 640px); box-sizing: border-box; padding: 8px 16px; border-radius: 12px;
  background: var(--panel); color: var(--ink); border: 2px solid var(--accent-edge); box-shadow: 0 6px 18px rgba(70,55,60,.25); font-size: 14px; font-weight: 600; overflow-wrap: anywhere; pointer-events: none; }
.roombar .code { font: 700 26px ui-monospace, monospace; letter-spacing: 3px; color: var(--ink); user-select: all; }
.wins { font-size: 13px; font-weight: 700; color: var(--ink2); margin-left: 6px; white-space: nowrap; }
/* No room beside the name: how the seat is played goes under it, the name stays whole. */
.room .seat, .join .seat { flex-wrap: wrap; }
.room .seat .who, .join .seat .who { flex: 1 1 7.5em; min-width: 0; overflow-wrap: break-word; text-align: left; }
.room .seat .status, .join .seat .status { margin-left: auto; text-align: right; }
.room .status, .join .status, .roombar .status { font-size: 13px; color: var(--muted); margin: 0; }
.room .seat.away .status { color: #b23a48; font-weight: 700; }
.publicrooms.framed { width: min(720px, calc(var(--vw) - 24px)); }
.publicrooms .manual { background: var(--field); border: 2px solid var(--line2); border-radius: 14px; padding: 10px 14px; margin: 4px 0 12px; }
.publicrooms .manual p { margin: 0 0 8px; font-size: 14px; color: var(--ink); font-weight: 600; }
.publicrooms .refreshrow { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.publicrooms .refresh { min-width: 10em; }
.publicrooms .readat { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.publicrooms .rooms { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.publicrooms .pubroom { display: grid; grid-template-columns: 1fr auto auto; grid-template-areas: "what state go" "what seats go"; align-items: center; gap: 2px 12px; background: var(--surface); border: 2px solid var(--line); border-radius: 12px; padding: 8px 12px; text-align: left; }
.publicrooms .what { grid-area: what; display: flex; flex-direction: column; min-width: 0; }
.publicrooms .what .host { font-size: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.publicrooms .what .title { font-size: 13px; color: var(--ink2); }
.publicrooms .what .pack { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.publicrooms .mine { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 14px; color: var(--ink); cursor: pointer; pointer-events: auto; }
.publicrooms .mine input { width: 20px; height: 20px; margin: 0; accent-color: var(--accent-edge); }
.publicrooms .state { grid-area: state; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: var(--muted); text-align: right; }
.publicrooms .state.on { color: var(--ink); }
.publicrooms .seats { grid-area: seats; font-size: 13px; color: var(--ink2); text-align: right; white-space: nowrap; }
.publicrooms .go { grid-area: go; }
/* On a phone who hosts and what they play take the whole width, over the seats and the button. */
@media (max-width: 560px) {
  .publicrooms .pubroom { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "what what" "state go" "seats go"; gap: 2px 12px; }
  .publicrooms .what { margin-bottom: 6px; }
  .publicrooms :is(.state, .seats) { text-align: left; }
  .publicrooms .state { align-self: end; }
  .publicrooms .seats { align-self: start; }
}
.publicrooms .empty, .publicrooms .reading { margin: 8px 0 14px; }
.room .seat.standin .status { color: var(--ink2); }
.room .seattools { margin-left: auto; display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.room .entry.standin, .room .entry.kick, .room .entry.ban { font-size: 13px; padding: 4px 10px; min-height: 34px; }
.room .entry.kick.sure, .room .entry.ban { border-color: #b23a48; color: #b23a48; font-weight: 700; }
.presentrow .banguest { min-width: 32px; min-height: 32px; margin: 0 -8px 0 4px; padding: 0 6px; border: 0; border-radius: 999px; background: none; color: var(--muted); font-weight: 700; cursor: pointer; }
.presentrow .banguest.sure { color: #b23a48; }
.roombar .link, .join .name { flex: 1; min-width: 0; border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; font: 13px ui-monospace, monospace; color: var(--ink); background: var(--field); pointer-events: auto; }
.room .bad, .join .bad, .roombar .bad { color: #b23a48; font-weight: 700; margin: 4px 0 0; }
.join .go { margin-top: 10px; }
.join .name { font: 600 16px var(--font); }
.join .seats, .room .seats { list-style: none; padding: 0; }
.join .seat.mine { outline: 3px solid var(--accent-edge); outline-offset: -3px; border-radius: 10px; }
.late { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: var(--ink2); background: var(--field); border: 1px solid var(--line2); border-radius: 999px; padding: 0 6px; white-space: nowrap; }
.netlog { text-align: left; margin-top: 8px; font-size: 13px; }
.netlog summary { font-weight: 700; color: var(--muted); cursor: pointer; }
.netlog .logtext { width: 100%; box-sizing: border-box; font: 12px ui-monospace, monospace; color: var(--ink); background: var(--field); border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; pointer-events: auto; }
.netlog .copylog { font-size: 14px; padding: 4px 12px; min-height: 36px; }
.lobby .seat .status { font-size: 13px; color: var(--muted); white-space: nowrap; }
.lobby .seat .assign { min-height: 36px; border: 2px solid var(--line); border-radius: 10px; background: var(--field); color: var(--ink); font: inherit; font-size: 13px; pointer-events: auto; }
`;
