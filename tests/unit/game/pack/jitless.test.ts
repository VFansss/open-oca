// ADR-0002, Implementation Guidelines: `z.config({ jitless: true })` lives in its own
// module, imported first by the schema module, so it is in place before any schema
// is built (Zod reads `globalConfig.jitless` when a schema is created).
import { describe, expect, it, vi } from 'vitest';
import { globalConfig } from 'zod/v4/core';
import { loadSources } from '../../architecture/source';

describe('zod without generated code', () => {
  it('the schema module imports the jitless setup before zod', () => {
    const source = loadSources().get('src/game/pack/schema.ts')!;
    const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map(m => m[1]);
    expect(imports[0]).toBe('./zod-setup');
  });

  it('loading the validator turns jitless on', async () => {
    globalConfig.jitless = undefined;
    vi.resetModules();
    await import('../../../../src/game/pack/validate');
    expect(globalConfig.jitless).toBe(true);
  });
});
