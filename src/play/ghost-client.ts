// The ghost challenge's calls to the room server (GDD 33; ADR-0015 decisions 6–9). The messages
// are the server's own (server/src/core/ghost-protocol.ts), imported as they are, and what comes
// back is checked before anybody reads it.

import {
  parseGhostCreated, parseGhostRuns, parseGhostView,
  type GhostAnswers, type GhostNew, type GhostPlayer, type GhostRefusal, type GhostRun, type GhostView,
} from '../../server/src/core/ghost-protocol';
import { normalizeRoomCode } from '../../server/src/core/protocol';
import { ROOM_CODE_LENGTH } from './relay';

export type { GhostAnswers, GhostNew, GhostPlayer, GhostRow, GhostRun, GhostView } from '../../server/src/core/ghost-protocol';

/** Every reason the server gives for a no. */
const REFUSALS: readonly GhostRefusal[] = ['not_found', 'already_played', 'not_started', 'full', 'time', 'per_day', 'rate', 'daily', 'total', 'bad_request', 'size'];

/** Why a call did not work: the server said no, did not answer, or there is none. */
export type GhostTrouble = GhostRefusal | 'unreachable' | 'no_server';

/** What a call gives. */
export type GhostReply<T> = { readonly value: T } | { readonly why: GhostTrouble };

/** True when the same request may go through later; any other no is for good. */
export function mayWorkLater(why: GhostTrouble): boolean {
  return why === 'unreachable' || why === 'rate' || why === 'per_day' || why === 'daily' || why === 'total' || why === 'no_server';
}

/** The code a page's hash asks to open (`#ghost=K7Q-2MF`), or null. */
export function hashGhost(hash: string): string | null {
  return /^#ghost=/i.test(hash) ? ghostCodeFrom(hash.slice('#ghost='.length)) : null;
}

/** A challenge's code as typed or pasted: the code, with or without its dash, or a whole link; null when it is not one. */
export function ghostCodeFrom(text: string): string | null {
  const at = text.search(/#ghost=/i);
  return normalizeRoomCode((at < 0 ? text : text.slice(at + '#ghost='.length)).trim(), ROOM_CODE_LENGTH);
}

/**
 * The link to a challenge (ADR-0015 decision 6): this page, the pack it needs when it is not the
 * one the page opens with, and the code. Of the page's own options only the server stays.
 */
export function ghostLink(pageUrl: string, code: string, pack: string | null): string {
  const url = new URL(pageUrl), relay = url.searchParams.get('relay'), packUrl = !pack ? url.searchParams.get('packUrl') : null;
  const query = [pack ? `pack=${encodeURIComponent(pack)}` : '', packUrl ? `packUrl=${encodeURIComponent(packUrl)}` : '', relay ? `relay=${encodeURIComponent(relay)}` : ''].filter(Boolean).join('&');
  return `${pageUrl.split(/[?#]/)[0]}${query ? `?${query}` : ''}#ghost=${code}`;
}

/** The server's `/ghosts`, one method a route. */
export class GhostClient {
  /** @param base the room server's address; empty when there is none. */
  constructor(private readonly base: string, private readonly waitMs: number, private readonly fetchFn: typeof fetch = (u, o) => fetch(u, o)) {}

  /** A challenge just played by who launches it: its code. */
  create(body: GhostNew): Promise<GhostReply<{ readonly code: string; readonly expires: number }>> {
    return this.call('', body, parseGhostCreated);
  }

  /** The challenge with its leaderboard, as `guid` may see it: everybody's answers only once it has finished. */
  board(code: string, guid: string): Promise<GhostReply<GhostView>> {
    return this.call(`/${code}/board`, { guid }, v => ofCode(parseGhostView(v), code));
  }

  /** Takes the one attempt of `player`; gives the ghosts to run against, in a challenge of `questions`. */
  start(code: string, player: GhostPlayer, questions: number): Promise<GhostReply<GhostRun[]>> {
    return this.call(`/${code}/start`, { guid: player.guid, name: player.name, figure: player.figure }, v => parseGhostRuns(v, questions));
  }

  /** The answers of an attempt started before: the whole leaderboard. */
  finish(code: string, guid: string, a: GhostAnswers): Promise<GhostReply<GhostView>> {
    return this.call(`/${code}/finish`, { guid, moves: a.moves, ms: a.ms }, v => ofCode(parseGhostView(v), code));
  }

  private async call<T>(path: string, body: unknown, parse: (v: unknown) => T | null): Promise<GhostReply<T>> {
    if (!this.base) return { why: 'no_server' };
    let res: Response, answer: unknown;
    try {
      res = await this.fetchFn(`${this.base.replace(/\/+$/, '')}/ghosts${path}`, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(this.waitMs) });
      answer = await res.json();
    } catch {
      return { why: 'unreachable' };
    }
    if (res.ok) {
      const value = parse(answer);
      return value === null ? { why: 'unreachable' } : { value };
    }
    const why = (answer as { refused?: unknown } | null)?.refused;
    return { why: REFUSALS.find(r => r === why) ?? 'unreachable' };
  }
}

const ofCode = (v: GhostView | null, code: string): GhostView | null => (v?.code === code ? v : null);
