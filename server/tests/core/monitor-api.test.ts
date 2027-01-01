// The monitor's door (ADR-0013 decision 5): the page and every refusal are answered without the
// monitor, so a bot hitting /monitor never reaches the hub (on Cloudflare, one request, not two).
import { describe, expect, it } from 'vitest';
import { monitorCall, monitorGate, monitorRequest } from '../../src/core/monitor-api';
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

describe('taking things away (ADR-0015 decision 17)', () => {
  const setup = async () => {
    const h = makeHub(), closed: string[] = [];
    const { code } = await h.ghosts.handle({ op: 'new', body: newGhost() }, '1.1.1.1') as { code: string };
    const call = async (method: string, path: string, auth: string | null = `Bearer ${TOKEN}`) => {
      const a = await monitorCall(method, path, () => null, auth, () => h.hub, TOKEN, async c => { closed.push(c); return c === 'AAAAAA'; });
      return a && a.status;
    };
    return { ...h, code, closed, call };
  };

  it('needs the token, and deletes nothing without it', async () => {
    const s = await setup();
    for (const auth of [null, 'Bearer wrong']) for (const path of [`ghosts/${s.code}`, 'rooms/AAAAAA']) expect(await s.call('DELETE', `/monitor/api/${path}`, auth)).toBe(401);
    expect(s.ghosts.alive()).toBe(1);
    expect(s.closed).toEqual([]);
  });

  it('only GET reads and only DELETE deletes', async () => {
    const s = await setup();
    for (const method of ['POST', 'PUT', 'PATCH']) expect(await s.call(method, `/monitor/api/ghosts/${s.code}`)).toBeNull();
    expect(await s.call('GET', `/monitor/api/ghosts/${s.code}`)).toBe(200);
    expect(s.ghosts.alive()).toBe(1);
    expect(await s.call('DELETE', `/monitor/api/ghosts/${s.code}`)).toBe(200);
    expect(await s.call('DELETE', `/monitor/api/ghosts/${s.code}`)).toBe(404);
  });

  it('deletes one thing at a time: the lists themselves cannot be deleted', async () => {
    const s = await setup();
    for (const path of ['ghosts', 'rooms', 'events', 'live', `ghosts/${s.code}/runs`, `ghosts/${s.code}/runs/1`, 'ghosts/*']) expect(await s.call('DELETE', `/monitor/api/${path}`), path).toBe(404);
    expect(s.ghosts.alive()).toBe(1);
  });

  it('refuses the launcher\'s ghost (409): it goes with the challenge', async () => {
    const s = await setup();
    expect(await s.call('DELETE', `/monitor/api/ghosts/${s.code}/runs/${s.ghosts.detail(s.code)!.runs[0].id}`)).toBe(409);
  });

  it('hides and shows any ghost (including the launcher) with PATCH and the token', async () => {
    const s = await setup();
    const id = s.ghosts.detail(s.code)!.runs[0].id;
    expect(await s.call('PATCH', `/monitor/api/ghosts/${s.code}/runs/${id}/hide`, null)).toBe(401);
    expect(await s.call('PATCH', `/monitor/api/ghosts/${s.code}/runs/${id}/hide`)).toBe(200);
    expect(s.ghosts.detail(s.code)!.runs[0].hidden).toBe(true);
    expect(await s.call('PATCH', `/monitor/api/ghosts/${s.code}/runs/${id}/show`)).toBe(200);
    expect(s.ghosts.detail(s.code)!.runs[0].hidden).toBe(false);
    expect(await s.call('PATCH', `/monitor/api/ghosts/${s.code}/runs/999-0/hide`)).toBe(404);
  });

  it('closes a room that answers; one that does not leaves the monitor and the public list', async () => {
    const s = await setup();
    const report = (room: string) => s.hub.report({ room, at: s.clock.t, counts: { requests: 0, relayed: 0, bytes: 0 }, events: [], live: { guests: 1, direct: 0, relay: 1 } });
    report('BBBBBB');
    s.hub.list('BBBBBB', { host: 'Rude', ruleset: 'quiz', title: 'Quiz', free: 2, players: 1, inMatch: false });
    expect(await s.call('DELETE', '/monitor/api/rooms/AAAAAA')).toBe(200);
    expect(await s.call('DELETE', '/monitor/api/rooms/BBBBBB')).toBe(200);
    expect(await s.call('DELETE', '/monitor/api/rooms/BBBBBB')).toBe(404);
    expect(s.closed).toEqual(['AAAAAA', 'BBBBBB', 'BBBBBB']);
    expect([s.hub.rooms(), s.hub.lobbies().rooms]).toEqual([[], []]);
  });
});
