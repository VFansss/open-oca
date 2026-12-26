// The server's settings (ADR-0013 decision 4, GDD 6 tuning knobs): server/config.json, mapped
// once and passed in. Nothing in the core reads a file.

/** The limits a room and the gate apply. */
export interface Limits {
  readonly roomsPerIpPerHour: number;
  readonly openRoomsPerIp: number;
  readonly connectionsPerIpPerMinute: number;
  readonly guestsPerRoom: number;
  readonly messagesPerSecond: number;
  /** Messages a link may send at once before the per-second rate applies. */
  readonly burst: number;
  readonly messageMaxBytes: number;
  readonly roomIdleMs: number;
  readonly roomMaxMs: number;
}

/** What the monitor keeps and how close to the provider's limit the server goes. */
export interface MonitorSettings {
  readonly days: number;
  readonly recentEvents: number;
  readonly reportMs: number;
  /** A room not heard from for this long is no longer live: no room lives longer (room_max_hours). */
  readonly liveMs: number;
  /** The provider's daily request limit (Cloudflare Free: 100,000). */
  readonly providerDailyRequests: number;
  /** Past this many requests today, no new rooms (the matches under way go on). */
  readonly dailySoftLimit: number;
}

/** The public rooms (GDD 6 rule 3c). */
export interface LobbySettings {
  /** The most rooms `GET /lobbies` gives, newest first. */
  readonly maxRooms: number;
  /** A room passes its listing to the hub at most this often: the latest one, later. */
  readonly listMinMs: number;
  /** A listing not heard from for this long is gone: no room lives longer (room_max_hours). */
  readonly staleMs: number;
}

/** The ghost challenges (ADR-0015 decisions 7, 9 and 15). */
export interface GhostSettings {
  readonly codeLength: number;
  /** How long a challenge lives. */
  readonly lifeMs: number;
  /** The most players in one challenge, and challenges alive at once on the server. */
  readonly playersMax: number;
  readonly maxTotal: number;
  /** Per network: challenges created and attempts started in a day, calls in a minute. */
  readonly newPerIpPerDay: number;
  readonly startsPerIpPerDay: number;
  readonly callsPerIpPerMinute: number;
  readonly bodyMaxBytes: number;
  /** The longest name shown, in characters. */
  readonly nameMax: number;
}

export interface ServerConfig {
  readonly relayVersion: number;
  readonly codeLength: number;
  readonly limits: Limits;
  readonly monitor: MonitorSettings;
  readonly lobby: LobbySettings;
  readonly ghosts: GhostSettings;
}

/** The shape of server/config.json. */
export interface RawServerConfig {
  relay_version: number;
  code_length: number;
  limits: {
    rooms_per_ip_per_hour: number; open_rooms_per_ip: number; connections_per_ip_per_minute: number;
    guests_per_room: number; messages_per_second: number; burst: number; message_max_kb: number;
    room_idle_minutes: number; room_max_hours: number;
  };
  monitor: { days: number; recent_events: number; report_seconds: number; provider_daily_requests: number; daily_soft_limit: number };
  lobby: { max_rooms: number; list_min_seconds: number };
  ghosts: {
    days: number; players_max: number; max_total: number; per_ip_per_day: number; starts_per_ip_per_day: number;
    calls_per_ip_per_minute: number; body_max_kb: number; name_max: number;
  };
}

/** Maps server/config.json into the units the core uses (milliseconds, bytes). */
export function mapServerConfig(r: RawServerConfig): ServerConfig {
  const l = r.limits, m = r.monitor, g = r.ghosts;
  return {
    relayVersion: r.relay_version,
    codeLength: r.code_length,
    limits: {
      roomsPerIpPerHour: l.rooms_per_ip_per_hour,
      openRoomsPerIp: l.open_rooms_per_ip,
      connectionsPerIpPerMinute: l.connections_per_ip_per_minute,
      guestsPerRoom: l.guests_per_room,
      messagesPerSecond: l.messages_per_second,
      burst: l.burst,
      messageMaxBytes: l.message_max_kb * 1024,
      roomIdleMs: l.room_idle_minutes * 60_000,
      roomMaxMs: l.room_max_hours * 3_600_000,
    },
    monitor: {
      days: m.days,
      recentEvents: m.recent_events,
      reportMs: m.report_seconds * 1000,
      liveMs: l.room_max_hours * 3_600_000,
      providerDailyRequests: m.provider_daily_requests,
      dailySoftLimit: m.daily_soft_limit,
    },
    lobby: {
      maxRooms: r.lobby.max_rooms,
      listMinMs: r.lobby.list_min_seconds * 1000,
      staleMs: l.room_max_hours * 3_600_000,
    },
    ghosts: {
      codeLength: r.code_length,
      lifeMs: g.days * 86_400_000,
      playersMax: g.players_max,
      maxTotal: g.max_total,
      newPerIpPerDay: g.per_ip_per_day,
      startsPerIpPerDay: g.starts_per_ip_per_day,
      callsPerIpPerMinute: g.calls_per_ip_per_minute,
      bodyMaxBytes: g.body_max_kb * 1024,
      nameMax: g.name_max,
    },
  };
}
