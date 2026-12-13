// The screens of a match over the network (GDD 6, UI rules): the host's room, where
// each online seat gets its invite link and takes the guest's reply code, and the
// guest's join screen, which shows the reply code to send back and then waits.
// Display only: the handlers are main.ts's.

import type { Translator } from '../game/i18n';
import { pawnSvg } from './icons';
import { html, setHtml, type SafeHtml } from './safe-html';

/** Where an online seat's connection is. `local` is a seat on the host's device. */
export type RoomStatus = 'local' | 'preparing' | 'invite' | 'connecting' | 'connected' | 'away';

/** A seat as the host's room shows it. */
export interface RoomSeatView {
  readonly name: string;
  readonly color: string;
  readonly dark: string;
  readonly styleIndex: number;
  readonly online: boolean;
  readonly status: RoomStatus;
  /** The invite link, once written. */
  readonly link: string | null;
  /** The last reply pasted was not one. */
  readonly badReply: boolean;
}

/** What the host's room asks for. */
export interface RoomHandlers {
  onReply(seat: number, code: string): void;
  /** A new invite for a seat whose guest left. */
  onReinvite(seat: number): void;
  onStart(): void;
  onBack(): void;
}

/** What the guest's join screen shows. */
export interface JoinView {
  readonly state: 'preparing' | 'reply' | 'room' | 'error';
  readonly reply: string | null;
  /** The name the player set, or empty: the host then keeps the lobby's name for the seat. */
  readonly name: string;
  /** The room before the match: every seat's name and whether it is connected. */
  readonly seats: readonly { readonly name: string; readonly connected: boolean }[];
  /** The ui_strings key of the error shown in state `error`. */
  readonly error: string | null;
}

export interface JoinHandlers {
  onName(name: string): void;
  onBack(): void;
}

/** Copies `text` and selects it in `field`, so a browser without the clipboard API still lets the player copy it. */
function copy(field: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  field.select();
  void navigator.clipboard?.writeText(text).catch(() => {});
}

/**
 * The host's room: one row per seat; an online seat has its invite link with a copy
 * button and a field for the guest's reply. "Start" works once every guest is
 * connected; during a match (`inMatch`) the screen is for inviting a guest again.
 */
export function showHostRoom(screen: HTMLElement, tr: Translator, seats: readonly RoomSeatView[], canStart: boolean, inMatch: boolean, on: RoomHandlers): void {
  const t = tr.t.bind(tr);
  // A reply being typed survives the redraw a status change brings.
  const typed = new Map<string, string>();
  screen.querySelectorAll<HTMLTextAreaElement>('.room .reply').forEach(f => typed.set(f.dataset.i!, f.value));
  const rows: SafeHtml[] = seats.map((s, i) => {
    const status = html`<span class="status st-${s.status}">${t(`room_state_${s.status}`)}</span>`;
    if (!s.online) return html`<li class="seat k-human" style="--c:${s.color}">${pawnSvg(s.styleIndex, s.color, s.dark)}<b class="who">${s.name}</b>${status}</li>`;
    const invite = s.link && (s.status === 'invite' || s.status === 'connecting')
      ? html`<div class="invite">
          <input class="link" data-i="${i}" readonly value="${s.link}" aria-label="${t('room_link')}">
          <button class="entry copy" data-i="${i}">${t('room_copy')}</button>
        </div>
        <div class="answer">
          <textarea class="reply" data-i="${i}" rows="2" placeholder="${t('room_reply')}" aria-label="${t('room_reply')}"></textarea>
          <button class="entry connect" data-i="${i}">${t('room_connect')}</button>
        </div>${s.badReply ? html`<p class="bad">${t('room_bad_reply')}</p>` : ''}`
      : s.status === 'away' ? html`<button class="entry reinvite" data-i="${i}">${t('room_reinvite')}</button>` : '';
    return html`<li class="seat online k-online" style="--c:${s.color}">
      <div class="head">${pawnSvg(s.styleIndex, s.color, s.dark)}<b class="who">${s.name}</b>${status}</div>${invite}</li>`;
  });
  setHtml(screen, html`
    <div class="panel lobby room">
      <h1>${t('room_title')}</h1>
      <p class="sub">${t('room_intro')}</p>
      <ul class="seats">${rows}</ul>
      <div class="startrow">
        <button class="entry back">${t(inMatch ? 'room_to_match' : 'back')}</button>
        ${inMatch ? '' : html`<button class="primary start"${canStart ? '' : ' disabled'}>${t('room_start')}</button>`}
      </div>
      <p class="help">${inMatch ? t('room_in_match') : canStart ? t('room_ready') : t('room_wait')}</p>
    </div>`);
  screen.querySelectorAll<HTMLTextAreaElement>('.room .reply').forEach(f => { f.value = typed.get(f.dataset.i!) ?? ''; });
  const each = (sel: string, f: (i: number) => void): void =>
    screen.querySelectorAll<HTMLElement>(sel).forEach(e => e.addEventListener('click', () => f(Number(e.dataset.i))));
  each('.room .copy', i => copy(screen.querySelector<HTMLInputElement>(`.room .link[data-i="${i}"]`)!, seats[i].link ?? ''));
  each('.room .connect', i => on.onReply(i, screen.querySelector<HTMLTextAreaElement>(`.room .reply[data-i="${i}"]`)!.value));
  each('.room .reinvite', i => on.onReinvite(i));
  screen.querySelector('.room .start')?.addEventListener('click', () => on.onStart());
  screen.querySelector('.room .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** The guest's screen: the reply code to send back, then the room until the host starts. */
export function showJoin(screen: HTMLElement, tr: Translator, view: JoinView, on: JoinHandlers): void {
  const t = tr.t.bind(tr);
  let body: SafeHtml;
  if (view.state === 'error') body = html`<p class="bad">${t(view.error ?? 'join_lost')}</p>`;
  else if (view.state === 'preparing') body = html`<p class="sub">${t('join_preparing')}</p>`;
  else if (view.state === 'room') {
    body = html`<p class="sub">${t('join_room')}</p>
      <ul class="seats">${view.seats.map(s => html`<li class="seat${s.connected ? '' : ' away'}"><b class="who">${s.name}</b><span class="status">${t(s.connected ? 'room_state_connected' : 'room_state_invite')}</span></li>`)}</ul>`;
  } else {
    body = html`<p class="sub">${t('join_intro')}</p>
      <label class="row"><span>${t('join_name')}</span><input class="name" maxlength="16" value="${view.name}" placeholder="${t('join_name_hint')}"></label>
      <textarea class="replycode" readonly rows="4" aria-label="${t('join_copy')}">${view.reply ?? ''}</textarea>
      <button class="primary copy">${t('join_copy')}</button>`;
  }
  setHtml(screen, html`
    <div class="panel lobby join">
      <h1>${t('join_title')}</h1>
      ${body}
      <div class="startrow"><button class="entry back">${t('back')}</button></div>
    </div>`);
  const field = screen.querySelector<HTMLTextAreaElement>('.join .replycode');
  screen.querySelector('.join .copy')?.addEventListener('click', () => { if (field) copy(field, view.reply ?? ''); });
  screen.querySelector<HTMLInputElement>('.join .name')?.addEventListener('change', e => on.onName((e.target as HTMLInputElement).value));
  screen.querySelector('.join .back')!.addEventListener('click', () => on.onBack());
  screen.classList.remove('hidden');
}

/** The screens' own styles, added to the HUD's. */
export const ONLINE_CSS = `
.room .seat.online { flex-direction: column; align-items: stretch; }
.room .seat .head { display: flex; align-items: center; gap: 8px; }
.room .seat .who, .join .seat .who { flex: 1; text-align: left; }
.room .status, .join .status { font-size: 13px; color: var(--muted); }
.room .status.st-connected, .join .seat .status { color: var(--ink); font-weight: 700; }
.room .invite, .room .answer { display: flex; gap: 6px; margin-top: 6px; }
.room .link, .room .reply, .join .replycode, .join .name { flex: 1; min-width: 0; border: 1px solid var(--line2); border-radius: 8px; padding: 6px 8px; font: 13px ui-monospace, monospace; color: var(--ink); background: var(--field); }
.room .reply { resize: vertical; }
.room .entry.copy, .room .entry.connect, .room .entry.reinvite { font-size: 14px; padding: 4px 12px; }
.room .bad, .join .bad { color: #b23a48; font-weight: 700; margin: 4px 0 0; }
.join .replycode { width: 100%; box-sizing: border-box; word-break: break-all; margin: 8px 0; }
.join .name { font: 600 16px system-ui, sans-serif; }
.join .seats { list-style: none; padding: 0; }
.join .seat.away { opacity: .6; }
.room .startrow, .join .startrow { display: flex; justify-content: center; gap: 12px; margin-top: 10px; }
`;
