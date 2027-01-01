// What a room tells the monitor (ADR-0013 decision 5). No IP, name or message content: only
// kinds, counts and short details (a limit's kind, a close reason, a number of players).

/** What happened, as the monitor counts it. */
export type MonitorEventKind =
  | 'room_open' | 'room_close'
  | 'guest_join' | 'guest_leave'
  | 'path_direct' | 'path_relay' | 'path_fallback'
  | 'match_start' | 'match_end' | 'late_join'
  | 'ghost_new' | 'ghost_start' | 'ghost_finish' | 'ghost_expired' | 'ghost_deleted' | 'ghost_hidden' | 'ghost_shown'
  | 'limit' | 'error';

/** One event: when, what, and a short detail. */
export interface MonitorEvent {
  readonly at: number;
  readonly kind: MonitorEventKind;
  readonly detail?: string;
}

/** Counters added up since the last report. */
export interface Counts {
  /** Requests as the provider counts them: frames in, connections, reports. */
  requests: number;
  /** Frames forwarded from one side to the other. */
  relayed: number;
  /** Bytes of the forwarded frames. */
  bytes: number;
}

/** What a room has now: the live view. */
export interface RoomLive {
  readonly guests: number;
  readonly direct: number;
  readonly relay: number;
}

/** A room's report: since the last one, and how it is now (null once it has closed). */
export interface RoomReport {
  readonly room: string;
  readonly at: number;
  readonly counts: Counts;
  readonly events: readonly MonitorEvent[];
  readonly live: RoomLive | null;
}

/** Counters at zero. */
export const noCounts = (): Counts => ({ requests: 0, relayed: 0, bytes: 0 });
