// What both adapters answer over plain HTTP (ADR-0013 decision 1): the room creation and the
// health check, with the CORS headers that let the game call from any page (GitHub Pages, a
// file:// build, the dev server).

import type { LimitKind } from './limits';
import type { LobbiesAnswer } from './protocol';
import type { RoomState } from './room';
import type { ApiAnswer } from './monitor-api';

/** Headers every answer carries: any page may call the server; only POST and GET. */
export const CORS: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

const json = (status: number, value: unknown): ApiAnswer => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(value) });

/** The answer to `POST /rooms`: the code and host key, or why not (429 a limit, 503 the daily ceiling). */
export function roomAnswer(r: RoomState | { refused: LimitKind }): ApiAnswer {
  if ('refused' in r) return json(r.refused === 'daily' ? 503 : 429, { refused: r.refused });
  return json(201, { code: r.code, hostKey: r.hostKey });
}

/** `GET /lobbies`: the public rooms (GDD 6 rule 3c). */
export function lobbiesAnswer(a: LobbiesAnswer): ApiAnswer {
  return json(200, a);
}

/** `GET /health`. */
export const HEALTH: ApiAnswer = json(200, { ok: true });

/** The room code in a WebSocket path, `/rooms/<code>`, or null. */
export function roomPath(path: string): string | null {
  const m = /^\/rooms\/([2-9A-HJKMNP-Z]{4,12})$/.exec(path);
  return m ? m[1] : null;
}
