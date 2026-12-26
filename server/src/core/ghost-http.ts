// The ghost challenge over HTTP (ADR-0015 decision 15), the same on both adapters: the body is
// read up to a limit before anything looks at it, then checked, then answered.

import type { GhostSettings } from './config';
import { ghostRoute, parseGhostRequest, type GhostRefusal, type GhostRequest } from './ghost-protocol';
import type { GhostResult } from './ghosts';
import type { ApiAnswer } from './monitor-api';

declare class TextDecoder { constructor(label: string, options: { fatal: boolean }); decode(bytes: Uint8Array): string }

/** What both platforms' requests have, as far as this file reads them. */
export interface HttpRequest {
  readonly method: string;
  readonly headers: { get(name: string): string | null };
  readonly body: AsyncIterable<Uint8Array> | null;
}

const STATUS: Readonly<Record<GhostRefusal, number>> = {
  not_found: 404, already_played: 409, not_started: 409, full: 409, time: 400, bad_request: 400, size: 413, per_day: 429, rate: 429, daily: 503, total: 503,
};

/** A request under `/ghosts` read and checked, why it is refused, or null when `path` is not one. */
export async function readGhostRequest(req: HttpRequest, path: string, cfg: GhostSettings): Promise<GhostRequest | { readonly refused: GhostRefusal } | null> {
  const route = ghostRoute(req.method, path);
  if (!route) return null;
  const text = route.op === 'read' ? '' : await readText(req, cfg.bodyMaxBytes);
  if (text === null) return { refused: 'size' };
  return parseGhostRequest(route, text, cfg.nameMax) ?? { refused: 'bad_request' };
}

/** The answer to an operation. */
export function ghostAnswer(r: GhostResult): ApiAnswer {
  if ('refused' in r) return json(STATUS[r.refused], { refused: r.refused });
  if (r.ok === 'new') return json(201, { code: r.code, expires: r.expires });
  return json(200, r.ok === 'start' ? { runs: r.runs } : r.view);
}

/** The body as text, or null when it is longer than `max` bytes: it stops reading there, whatever length was declared. */
async function readText(req: HttpRequest, max: number): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > max) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const c of req.body ?? []) {
    size += c.length;
    if (size > max) return null;
    chunks.push(c);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(all); } catch { return ''; } // not text: refused as a bad request
}

const json = (status: number, value: unknown): ApiAnswer => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(value) });
