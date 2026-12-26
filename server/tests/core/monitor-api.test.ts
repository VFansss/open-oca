// The monitor's door (ADR-0013 decision 5): the page and every refusal are answered without the
// monitor, so a bot hitting /monitor never reaches the hub (on Cloudflare, one request, not two).
import { describe, expect, it } from 'vitest';
import { monitorGate, monitorRequest } from '../../src/core/monitor-api';
import { MONITOR_PAGE, MONITOR_SCRIPT } from '../../src/core/monitor-page';
import { makeHub, newGhost } from './fixtures';

const TOKEN = 'secret-token';

describe('monitorGate', () => {
  it('answers the page itself, and refuses a call without the right token', () => {
    expect(monitorGate('/monitor', null, TOKEN)?.status).toBe(200);
    expect(monitorGate('/monitor/api/live', null, TOKEN)?.status).toBe(401);
    expect(monitorGate('/monitor/api/live', 'Bearer wrong', TOKEN)?.status).toBe(401);
  });

  it('says the monitor is off when the server has no token', () => {
    expect(monitorGate('/monitor', null, undefined)?.status).toBe(404);
    expect(monitorGate('/monitor/api/live', 'Bearer x', undefined)?.status).toBe(404);
  });

  it('lets a call with the right token through to the monitor (null), and ignores other paths', () => {
    expect(monitorGate('/monitor/api/live', `Bearer ${TOKEN}`, TOKEN)).toBeNull();
    expect(monitorGate('/rooms', null, TOKEN)).toBeNull();
  });
});

describe('the page (ADR-0015 decision 15)', () => {
  it('may run only its own script file, talk only to its server, and sit in nobody\'s frame', () => {
    const csp = monitorGate('/monitor', null, TOKEN)!.headers!['Content-Security-Policy'];
    for (const rule of ["default-src 'none'", "script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'"]) expect(csp).toContain(rule);
    expect(MONITOR_PAGE).not.toMatch(/<script>|\son\w+=/);
    expect(monitorGate('/monitor/app.js', null, TOKEN)).toMatchObject({ status: 200, type: expect.stringContaining('javascript') });
  });

  it('its script is valid', () => {
    expect(() => new Function(MONITOR_SCRIPT)).not.toThrow();
  });
});

describe('everything the server keeps (ADR-0015 decision 16)', () => {
  const ask = (hub: ReturnType<typeof makeHub>['hub'], path: string) => {
    const a = monitorRequest(path, () => null, `Bearer ${TOKEN}`, () => hub, TOKEN)!;
    return { status: a.status, body: JSON.parse(a.body) };
  };

  it('lists the rooms one by one, with what a public one shows', () => {
    const { hub, clock } = makeHub();
    const live = { guests: 2, direct: 1, relay: 1 }, counts = { requests: 0, relayed: 0, bytes: 0 };
    hub.report({ room: 'AAAAAA', at: clock.t, counts, events: [], live });
    hub.report({ room: 'BBBBBB', at: clock.t + 1, counts, events: [], live });
    const listing = { host: 'Bea', ruleset: 'quiz', title: 'Quiz', free: 0, players: 3, inMatch: true };
    hub.list('AAAAAA', listing);
    expect(ask(hub, '/monitor/api/rooms').body).toEqual([{ room: 'BBBBBB', at: clock.t + 1, ...live, listing: null }, { room: 'AAAAAA', at: clock.t, ...live, listing }]);
  });

  it('lists the challenges and opens one; a code that is not there is a 404', async () => {
    const { hub, ghosts } = makeHub();
    const { code } = await ghosts.handle({ op: 'new', body: newGhost() }, '1.1.1.1') as { code: string };
    expect(ask(hub, '/monitor/api/ghosts').body).toMatchObject([{ code, by: 'Anna', started: 1, finished: 1 }]);
    expect(ask(hub, `/monitor/api/ghosts/${code}`).body).toMatchObject({ code, runs: [{ name: 'Anna', by: true }] });
    expect(ask(hub, '/monitor/api/ghosts/ZZZZZZ').status).toBe(404);
    expect(ask(hub, '/monitor/api/live').body).toMatchObject({ ghosts: 1 });
  });
});
