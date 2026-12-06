import { describe, expect, it } from 'vitest';
import raw from '../../data/config.json';
import rawTiming from '../../data/config_timing.json';
import { config, mapConfig } from '../../src/config';

/** Every { value, min, max, step } object in the raw file, with its dotted path. */
function tunables(node: unknown, path = ''): [string, { value: number; min: number; max: number; step: number }][] {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return [];
  const o = node as Record<string, unknown>;
  if (['value', 'min', 'max', 'step'].every(k => typeof o[k] === 'number')) return [[path, o as never]];
  return Object.entries(o).flatMap(([k, v]) => tunables(v, path ? `${path}.${k}` : k));
}

describe('config.json and config_timing.json', () => {
  it('keeps every tuning value inside its own range', () => {
    const all = [...tunables(raw), ...tunables(rawTiming)];
    expect(all.length).toBeGreaterThan(10);
    for (const [path, t] of all) {
      expect(t.min, path).toBeLessThanOrEqual(t.max);
      expect(t.value, path).toBeGreaterThanOrEqual(t.min);
      expect(t.value, path).toBeLessThanOrEqual(t.max);
      expect(t.step, path).toBeGreaterThan(0);
    }
  });

  it('uses snake_case keys only', () => {
    const keys = (n: unknown): string[] => !n || typeof n !== 'object' ? []
      : Array.isArray(n) ? n.flatMap(keys) : Object.entries(n).flatMap(([k, v]) => [k, ...keys(v)]);
    for (const k of [...keys(raw), ...keys(rawTiming)]) expect(k, k).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it('has a seat style for the human and every possible AI', () => {
    expect(config.seats.length).toBeGreaterThanOrEqual(config.aiCount.max + 1);
  });

  it('maps a changed raw value into the typed config', () => {
    const copy = structuredClone(rawTiming);
    copy.match.hop_seconds.value = 0.33;
    copy.screen.pill_seconds.value = 2.2;
    const mapped = mapConfig(raw, copy);
    expect(mapped.timing.hopSeconds).toBe(0.33);
    expect(mapped.feedback.pillSeconds).toBe(2.2);
  });

  it('gives every time a note that says what it is', () => {
    for (const block of [rawTiming.match, rawTiming.screen]) {
      for (const [k, v] of Object.entries(block)) expect((v as { note?: string }).note, k).toMatch(/\S/);
    }
  });
});
