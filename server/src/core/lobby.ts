// The public rooms (GDD 6 rule 3c): the listing each public room's host sends, kept by the hub
// on the same SQL port as the monitor, so it survives the hub being evicted on Cloudflare.
// A room leaves the list when its host makes it private, when it closes, when nobody can come
// in (no seat to take), or when it has not been heard from for longer than a room lives.

import type { LobbySettings } from './config';
import type { Sql } from './monitor';
import type { Listing, LobbyRoom } from './protocol';

export class Lobby {
  constructor(private readonly sql: Sql, private readonly cfg: LobbySettings, private readonly now: () => number) {
    sql.exec('CREATE TABLE IF NOT EXISTS lobby (room TEXT PRIMARY KEY, listing TEXT NOT NULL, at INTEGER NOT NULL)');
  }

  /** Room `code` public with `listing`, or private (null). */
  put(code: string, listing: Listing | null): void {
    if (listing === null) { this.remove(code); return; }
    this.sql.exec('INSERT INTO lobby (room, listing, at) VALUES (?, ?, ?) ON CONFLICT (room) DO UPDATE SET listing = excluded.listing, at = excluded.at',
      code, JSON.stringify(listing), this.now());
  }

  /** Room `code` closed. */
  remove(code: string): void {
    this.sql.exec('DELETE FROM lobby WHERE room = ?', code);
  }

  /** Every public room's listing by its code, full ones too, for the monitor. */
  all(): Map<string, Listing> {
    return new Map(this.sql.exec('SELECT room, listing FROM lobby').map(r => [String(r.room), JSON.parse(String(r.listing)) as Listing]));
  }

  /** The public rooms someone can come into, newest first, at most `maxRooms`. */
  rooms(): LobbyRoom[] {
    this.sql.exec('DELETE FROM lobby WHERE at < ?', this.now() - this.cfg.staleMs);
    // Rooms with no seat to take stay stored (one may free up) but are not shown.
    const rows = this.sql.exec('SELECT room, listing, at FROM lobby ORDER BY at DESC, room DESC');
    const out: LobbyRoom[] = [];
    for (const r of rows) {
      const l = JSON.parse(String(r.listing)) as Listing;
      if (l.free > 0) out.push({ ...l, code: String(r.room), at: Number(r.at) });
      if (out.length >= this.cfg.maxRooms) break;
    }
    return out;
  }
}
