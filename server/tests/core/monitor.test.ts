// ADR-0013 decision 5 and GDD 6 AC-23: counters by hour for 30 days, today/7/30-day summaries,
// the last events, the live view, and today's requests against the provider's limit.
import { describe, expect, it } from 'vitest';
import { noCounts, type RoomReport } from '../../src/core/events';
import { Monitor } from '../../src/core/monitor';
import { CONFIG, Clock, memorySql } from './fixtures';

const HOUR = 3_600_000, DAY = 24 * HOUR;

function setup(settings = CONFIG.monitor) {
  const clock = new Clock(Date.UTC(2026, 11, 13, 10, 30));
  return { clock, monitor: new Monitor(memorySql(), settings, clock.now) };
}

const report = (at: number, room = 'K7Q2MF', extra: Partial<RoomReport> = {}): RoomReport => ({
  room, at, counts: { requests: 10, relayed: 8, bytes: 800 }, events: [], live: { guests: 2, direct: 1, relay: 1 }, ...extra,
});

describe('Monitor', () => {
  it('adds the counts of every report into its hour', () => {
    const { clock, monitor } = setup();
    monitor.ingest(report(clock.t));
    monitor.ingest(report(clock.t + 60_000));
    expect(monitor.summary('day').totals).toMatchObject({ requests: 20, relayed: 16, bytes: 1600 });
  });

  it('counts events by kind, with the detail of limits and closes, and keeps the recent ones newest first', () => {
    const { clock, monitor } = setup();
    monitor.ingest(report(clock.t, 'A', { counts: noCounts(), events: [
      { at: clock.t, kind: 'room_open' },
      { at: clock.t + 1, kind: 'limit', detail: 'rate' },
      { at: clock.t + 2, kind: 'room_close', detail: 'idle' },
    ] }));
    expect(monitor.summary('day').totals).toMatchObject({ room_open: 1, limit: 1, 'limit.rate': 1, room_close: 1, 'room_close.idle': 1 });
    expect(monitor.recent(2)).toEqual([{ at: clock.t + 2, kind: 'room_close', detail: 'idle' }, { at: clock.t + 1, kind: 'limit', detail: 'rate' }]);
  });

  it('keeps only the last recent_events events', () => {
    const { clock, monitor } = setup({ ...CONFIG.monitor, recentEvents: 5 });
    for (let i = 0; i < 12; i++) monitor.record({ at: clock.t + i, kind: 'guest_join' });
    expect(monitor.recent(100)).toHaveLength(5);
    expect(monitor.summary('day').totals.guest_join).toBe(12); // the counters keep everything
  });

  it('splits today by hour and the last days by day, today included', () => {
    const { clock, monitor } = setup();
    monitor.add({ requests: 5 }, clock.t - 3 * DAY);
    monitor.add({ requests: 7 }, clock.t - 9 * DAY);
    monitor.add({ requests: 2 }, clock.t - 2 * HOUR);
    monitor.add({ requests: 1 }, clock.t);
    const day = monitor.summary('day');
    expect(day.series).toHaveLength(11); // 00:00 to 10:00
    expect(day.series[8].totals).toEqual({ requests: 2 });
    expect(day.totals.requests).toBe(3);
    const week = monitor.summary('7d');
    expect(week.series).toHaveLength(7);
    expect(week.totals.requests).toBe(8);
    expect(week.series[3].totals.requests).toBe(5);
    expect(monitor.summary('30d').totals.requests).toBe(15);
  });

  it('counts today from midnight UTC, against the provider limit and the soft ceiling', () => {
    const { clock, monitor } = setup({ ...CONFIG.monitor, dailySoftLimit: 100 });
    monitor.add({ requests: 500 }, clock.t - DAY);
    monitor.add({ requests: 99 });
    expect(monitor.requestsToday()).toBe(99);
    expect(monitor.busy()).toBe(false);
    monitor.add({ requests: 1 });
    expect(monitor.busy()).toBe(true);
    expect(monitor.live()).toMatchObject({ requestsToday: 100, providerLimit: CONFIG.monitor.providerDailyRequests, softLimit: 100 });
  });

  it('shows the rooms open now, and forgets a closed room or one not heard from', () => {
    const { clock, monitor } = setup();
    monitor.ingest(report(clock.t, 'A'));
    monitor.ingest(report(clock.t, 'B', { live: { guests: 3, direct: 0, relay: 3 } }));
    expect(monitor.live()).toMatchObject({ rooms: 2, guests: 5, direct: 1, relay: 4 });
    monitor.ingest(report(clock.t, 'A', { live: null }));
    expect(monitor.live().rooms).toBe(1);
    // A quiet room (a lobby where nobody plays) sends no report, and is still open.
    clock.advance(4 * CONFIG.monitor.reportMs);
    expect(monitor.live().rooms).toBe(1);
    // No room outlives room_max_hours: one not heard from since is gone (it ended without saying so).
    clock.advance(CONFIG.monitor.liveMs);
    expect(monitor.live().rooms).toBe(0);
  });

  it('keeps the rooms open now when the monitor starts again on the same storage (a Durable Object evicted)', () => {
    const clock = new Clock(Date.UTC(2026, 11, 13, 10, 30));
    const sql = memorySql();
    new Monitor(sql, CONFIG.monitor, clock.now).ingest(report(clock.t, 'A'));
    const again = new Monitor(sql, CONFIG.monitor, clock.now);
    expect(again.live()).toMatchObject({ rooms: 1, guests: 2, direct: 1, relay: 1 });
    again.ingest(report(clock.t, 'A', { live: null }));
    expect(new Monitor(sql, CONFIG.monitor, clock.now).live().rooms).toBe(0);
  });

  it('forgets the hours older than the kept days', () => {
    const clock = new Clock(Date.UTC(2026, 11, 13, 10, 30));
    const sql = memorySql();
    const monitor = new Monitor(sql, CONFIG.monitor, clock.now);
    monitor.add({ requests: 3 }, clock.t - 40 * DAY);
    monitor.add({ requests: 4 }, clock.t - 10 * DAY);
    monitor.prune();
    expect(sql.exec("SELECT SUM(value) AS n FROM hourly WHERE metric = 'requests'")[0].n).toBe(4);
  });
});
