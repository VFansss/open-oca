// The monitor's door (ADR-0013 decision 5): the page and every refusal are answered without the
// monitor, so a bot hitting /monitor never reaches the hub (on Cloudflare, one request, not two).
import { describe, expect, it } from 'vitest';
import { monitorGate } from '../../src/core/monitor-api';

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
