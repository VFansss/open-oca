// The screens of a match over the network (GDD 6, UI rules). Guests join the room, not a
// seat (rule 4b): the host's lobby has a bar at the top with the guests who have no seat yet
// and the invites not yet answered; the guest's screen shows its reply code, then the room
// with "Sit here" on the free seats. Display only: the handlers are main.ts's.

import type { Translator } from '../game/i18n';
import type { RoomGuest, RoomSeat } from '../game/net';
import { pawnSvg } from './icons';
import { html, setHtml, type SafeHtml } from './safe-html';

/** An invite not yet answered, as the host's bar shows it. */
export interface InviteCard {
  readonly id: string;
  readonly status: 'preparing' | 'invite' | 'connecting' | 'failed';
  readonly link: string | null;
  readonly badReply: boolean;
  /** Why the connection failed (status `failed`): a ui_strings key (GDD 6 rule 12). */
  readonly failure: string | null;
  /** The connection's diary, in the debug mode only. */
  readonly log: string | null;
}

/** What the host's bar shows: the guests without a seat and the invites. */
export interface RoomBarView {
  readonly present: readonly RoomGuest[];
  readonly invites: readonly InviteCard[];
}

/** What the host's bar asks for. */
export interface RoomBarHandlers {
  onInvite(): void;
  onReply(invite: string, code: string): void;
  onCancel(invite: string): void;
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
}

/** What the host's room over the match asks for. */
export interface RoomHandlers extends RoomBarHandlers {
  /** Puts a guest of the bar on a seat its guest left. */
  onSeat(guest: string, seat: string): void;
  onBack(): void;
}

/** What the guest's join screen shows. */
export interface JoinView {
  readonly state: 'preparing' | 'reply' | 'room' | 'error';
  readonly reply: string | null;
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
  onSit(seat: string): void;
  onStand(): void;
  onBack(): void;
}

/** Copies `text` and selects it in `field`, so a browser without the clipboard API still lets the player copy it. */
function copy(field: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  field.select();
  void navigator.clipboard?.writeText(text).catch(() => {});
}

/** The connection's diary and "Copy log", in the debug mode (GDD 22 rule 5d, GDD 6 rule 12). */
export function netLog(log: string | null, t: Translator['t']): SafeHtml | '' {
  return log === null ? '' : html`<details class="netlog" open><summary>${t('debug_netlog')}</summary>
      <textarea class="logtext" readonly rows="6" aria-label="${t('debug_netlog')}">${log}</textarea>
      <button class="entry copylog">${t('debug_copy_log')}</button></details>`;
}

/** Wires every "Copy log" under `root`. */
function wireNetLogs(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.netlog').forEach(d => {
    const field = d.querySelector<HTMLTextAreaElement>('.logtext')!;
    d.querySelector('.copylog')?.addEventListener('click', () => copy(field, field.value));
  });
}

/** A trophy count, only when there is one (GDD 31 rule 13: only for boasting). */
export function winsBadge(wins: number, t: Translator['t']): SafeHtml | '' {
  return wins > 0 ? html`<span class="wins" title="${t('room_wins', { n: wins })}">🏆 ${wins}</span>` : '';
}

/**
 * The host's bar (GDD 6 rule 4b): the guests in the room without a seat, "Invite a friend",
 * and each invite not yet answered with its link and the field for the guest's reply.
 */
export function roomBar(view: RoomBarView, t: Translator['t']): SafeHtml {
  const present = view.present.length
    ? view.present.map(g => html`<li class="guest" data-guest="${g.id}"><b>${g.name}</b>${winsBadge(g.wins, t)}</li>`)
    : html`<li class="none">${t('room_nobody')}</li>`;
  const invites = view.invites.map(v => html`<li class="invitecard" data-invite="${v.id}">
      ${v.status === 'failed' ? html`<div class="answer"><p class="bad">${t(v.failure ?? 'join_lost')}</p>
          <button class="entry cancel" aria-label="${t('room_cancel')}">✕</button></div>`
      : v.link ? html`<div class="invite">
          <input class="link" readonly value="${v.link}" aria-label="${t('room_link')}">
          <button class="entry copy">${t('room_copy')}</button>
        </div>
        <div class="answer">
          <textarea class="reply" rows="2" placeholder="${t('room_reply')}" aria-label="${t('room_reply')}"></textarea>
          <button class="entry connect">${t('room_connect')}</button>
          <button class="entry cancel" aria-label="${t('room_cancel')}">✕</button>
        </div>${v.badReply ? html`<p class="bad">${t('room_bad_reply')}</p>` : ''}`
      : html`<p class="status">${t(`room_state_${v.status}`)}</p>`}${netLog(v.log, t)}</li>`);
  return html`<div class="roombar">
      <div class="presentrow"><span class="label">${t('room_present')}</span><ul class="present">${present}</ul>
        <button class="entry invitebtn">${t('room_invite')}</button></div>
      ${invites.length ? html`<ul class="invites">${invites}</ul>` : ''}
    </div>`;
}

/** Wires the bar drawn by `roomBar` inside `root`. A reply being typed survives a redraw (`typed`). */
export function wireRoomBar(root: HTMLElement, on: RoomBarHandlers, typed: ReadonlyMap<string, string>): void {
  wireNetLogs(root);
  root.querySelector('.roombar .invitebtn')?.addEventListener('click', () => on.onInvite());
  root.querySelectorAll<HTMLElement>('.roombar .invitecard').forEach(card => {
    const id = card.dataset.invite!;
    const reply = card.querySelector<HTMLTextAreaElement>('.reply');
    if (reply) reply.value = typed.get(id) ?? '';
    card.querySelector('.copy')?.addEventListener('click', () => {
      const link = card.querySelector<HTMLInputElement>('.link')!;
      copy(link, link.value);
    });
    card.querySelector('.connect')?.addEventListener('click', () => on.onReply(id, reply?.value ?? ''));
    card.querySelector('.cancel')?.addEventListener('click', () => on.onCancel(id));
  });
}

/** The replies being typed in the bar under `root`, by invite, to keep across a redraw. */
export function typedReplies(root: HTMLElement): Map<string, string> {
  const typed = new Map<string, string>();
  root.querySelectorAll<HTMLElement>('.roombar .invitecard').forEach(c => {
    const f = c.querySelector<HTMLTextAreaElement>('.reply');
    if (f?.value) typed.set(c.dataset.invite!, f.value);
  });
  return typed;
}

/**
 * The host's room over the match (GDD 6 rule 8): the bar, and the seats in play; a seat whose
 * guest left can be given to a guest of the bar.
 */
export function showHostRoom(screen: HTMLElement, tr: Translator, seats: readonly RoomSeatView[], bar: RoomBarView, on: RoomHandlers): void {
  const t = tr.t.bind(tr);
  const typed = typedReplies(screen);
  const rows = seats.map(s => {
    const status = s.kind === 'guest' ? t(s.away ? 'room_state_away' : 'room_state_connected') : t(`room_kind_${s.kind}`);
    const give = s.open && bar.present.length
      ? html`<select class="giveseat" data-seat="${s.id}" aria-label="${t('room_give_seat')}"><option value="">${t('room_give_seat')}</option>${bar.present.map(g => html`<option value="${g.id}">${g.name}</option>`)}</select>`
      : '';
    return html`<li class="seat k-${s.kind}${s.away ? ' away' : ''}" style="--c:${s.color}">${pawnSvg(s.styleIndex, s.color, s.dark)}<b class="who">${s.name}</b><span class="status">${status}</span>${give}</li>`;
  });
  setHtml(screen, html`
    <div class="panel lobby room">
      <h1>${t('room_title')}</h1>
      ${roomBar(bar, t)}
      <p class="sub">${t('room_in_match')}</p>
      <ul class="seats">${rows}</ul>
      <div class="startrow"><button class="entry back">${t('room_to_match')}</button></div>
    </div>`);
  wireRoomBar(screen, on, typed);
  screen.querySelectorAll<HTMLSelectElement>('.room .giveseat').forEach(sel => sel.addEventListener('change', () => {
    if (sel.value) on.onSeat(sel.value, sel.dataset.seat!);
  }));
  screen.querySelector('.room .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** The guest's screen: the reply code to send back, then the room, where it takes a seat. */
export function showJoin(screen: HTMLElement, tr: Translator, view: JoinView, on: JoinHandlers): void {
  const t = tr.t.bind(tr);
  let body: SafeHtml;
  if (view.state === 'error') body = html`<p class="bad">${t(view.error ?? 'join_lost')}</p>`;
  else if (view.state === 'preparing') body = html`<p class="sub">${t('join_preparing')}</p>`;
  else if (view.state === 'room') {
    const mine = view.seats.find(s => s.guest === view.you && view.you !== null);
    const rows = view.seats.map(s => {
      const me = s === mine;
      const what = s.away ? t('room_state_away') : s.kind === 'empty' ? t('room_free') : s.kind === 'guest' ? (me ? t('room_you') : t('room_kind_guest')) : t(`room_kind_${s.kind}`);
      // The host says which seats can be taken now (in the room a free one; mid-match one its guest left, or a late join).
      const action = s.open ? html`<button class="entry sit" data-seat="${s.id}">${t('room_sit')}</button>`
        : me ? html`<button class="entry stand">${t('room_stand')}</button>` : '';
      return html`<li class="seat k-${s.kind}${me ? ' mine' : ''}" style="--c:${s.color}">${pawnSvg(s.styleIndex, s.color, s.dark)}<b class="who">${s.kind === 'empty' ? '' : s.name}</b>${winsBadge(s.wins, t)}<span class="status">${what}</span>${action}</li>`;
    });
    const present = view.present.map(g => html`<li class="guest${g.id === view.you ? ' mine' : ''}"><b>${g.name}</b>${winsBadge(g.wins, t)}</li>`);
    body = html`<div class="roombar"><div class="presentrow"><span class="label">${t('room_present')}</span><ul class="present">${present.length ? present : html`<li class="none">${t('room_nobody')}</li>`}</ul></div></div>
      <p class="sub">${t(view.inMatch ? 'join_watch_seat' : mine ? 'join_room_seated' : 'join_room')}</p>
      <ul class="seats">${rows}</ul>`;
  } else {
    body = html`<p class="sub">${t('join_intro')}</p>
      <label class="row"><span>${t('join_name')}</span><input class="name" maxlength="16" value="${view.name}" placeholder="${t('join_name_hint')}"></label>
      <textarea class="replycode" readonly rows="4" aria-label="${t('join_copy')}">${view.reply ?? ''}</textarea>
      <button class="primary copy">${t('join_copy')}</button>`;
  }
  setHtml(screen, html`
    <div class="panel lobby join">
      <h1>${t(view.state === 'room' ? 'room_title' : 'join_title')}</h1>
      ${body}
      ${netLog(view.log, t)}
      <div class="startrow"><button class="entry back">${t(view.inMatch ? 'room_to_match' : 'back')}</button></div>
    </div>`);
  wireNetLogs(screen);
  const field = screen.querySelector<HTMLTextAreaElement>('.join .replycode');
  screen.querySelector('.join .copy')?.addEventListener('click', () => { if (field) copy(field, view.reply ?? ''); });
  screen.querySelector<HTMLInputElement>('.join .name')?.addEventListener('change', e => on.onName((e.target as HTMLInputElement).value));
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
.roombar .invitebtn { min-height: 36px; padding: 4px 14px; font-size: 14px; }
.roombar .invites { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.roombar .invitecard { border-top: 1px dashed var(--line2); padding-top: 8px; }
.wins { font-size: 13px; font-weight: 700; color: var(--ink2); margin-left: 6px; white-space: nowrap; }
.room .seat .who, .join .seat .who { flex: 1; text-align: left; }
.room .status, .join .status, .roombar .status { font-size: 13px; color: var(--muted); margin: 0; }
.room .seat.away .status { color: #b23a48; font-weight: 700; }
.roombar .invite, .roombar .answer { display: flex; gap: 6px; margin-top: 6px; }
.roombar .link, .roombar .reply, .join .replycode, .join .name { flex: 1; min-width: 0; border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; font: 13px ui-monospace, monospace; color: var(--ink); background: var(--field); pointer-events: auto; }
.roombar .reply { resize: vertical; }
.roombar .entry.copy, .roombar .entry.connect, .roombar .entry.cancel, .join .entry.sit, .join .entry.stand, .lobby .entry.free { font-size: 14px; padding: 4px 12px; min-height: 36px; }
.room .bad, .join .bad, .roombar .bad { color: #b23a48; font-weight: 700; margin: 4px 0 0; }
.join .replycode { width: 100%; box-sizing: border-box; word-break: break-all; margin: 8px 0; }
.join .name { font: 600 16px system-ui, sans-serif; }
.join .seats, .room .seats { list-style: none; padding: 0; }
.join .seat.mine { outline: 3px solid var(--accent-edge); outline-offset: -3px; border-radius: 10px; }
.room .startrow, .join .startrow { display: flex; justify-content: center; gap: 12px; margin-top: 10px; }
.late { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: var(--ink2); background: var(--field); border: 1px solid var(--line2); border-radius: 999px; padding: 0 6px; white-space: nowrap; }
.netlog { text-align: left; margin-top: 8px; font-size: 13px; }
.netlog summary { font-weight: 700; color: var(--muted); cursor: pointer; }
.netlog .logtext { width: 100%; box-sizing: border-box; font: 12px ui-monospace, monospace; color: var(--ink); background: var(--field); border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; pointer-events: auto; }
.netlog .copylog { font-size: 14px; padding: 4px 12px; min-height: 36px; }
.lobby .seat .status { font-size: 13px; color: var(--muted); white-space: nowrap; }
.lobby .seat .assign { min-height: 36px; border: 2px solid var(--line); border-radius: 10px; background: var(--field); color: var(--ink); font: inherit; font-size: 13px; pointer-events: auto; }
`;
