import { describe, expect, it } from 'vitest';
import { fullscreenOffered, isFullscreen, toggleFullscreen, type FullscreenHost } from '../../../src/ui/fullscreen';

function host(o: { enabled?: boolean; installed?: boolean; refuse?: boolean } = {}): FullscreenHost & { calls: string[] } {
  let el: Element | null = null;
  const calls: string[] = [];
  return {
    calls,
    fullscreenEnabled: o.enabled ?? true,
    get fullscreenElement() { return el; },
    requestFullscreen: async () => { calls.push('request'); if (o.refuse) throw new Error('denied'); el = {} as Element; },
    exitFullscreen: async () => { calls.push('exit'); el = null; },
    installed: () => o.installed ?? false,
  };
}

describe('fullscreen switch (GDD hud rule 10e)', () => {
  it('is offered in a browser tab that can go full screen', () => {
    expect(fullscreenOffered(host())).toBe(true);
  });

  it('is not offered in an installed app', () => {
    expect(fullscreenOffered(host({ installed: true }))).toBe(false);
  });

  it('is not offered where the browser cannot go full screen', () => {
    expect(fullscreenOffered(host({ enabled: false }))).toBe(false);
  });

  it('goes full screen, then leaves it', async () => {
    const h = host();
    await toggleFullscreen(h);
    expect(isFullscreen(h)).toBe(true);
    await toggleFullscreen(h);
    expect(isFullscreen(h)).toBe(false);
    expect(h.calls).toEqual(['request', 'exit']);
  });

  it('stays as it is when the browser refuses', async () => {
    const h = host({ refuse: true });
    await toggleFullscreen(h);
    expect(isFullscreen(h)).toBe(false);
  });
});
