// design/gdd/screens.md, rule 8b and AC-09: the match duration as the pause menu and the results write it.
import { describe, expect, it } from 'vitest';
import { formatDuration } from '../../../src/ui/duration';

describe('formatDuration', () => {
  it('writes m:ss under an hour', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(9.9)).toBe('0:09');
    expect(formatDuration(90)).toBe('1:30');
    expect(formatDuration(3599)).toBe('59:59');
  });

  it('writes h:mm:ss from an hour up', () => {
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('reads negative or non-finite seconds as 0', () => {
    expect(formatDuration(-5)).toBe('0:00');
    expect(formatDuration(NaN)).toBe('0:00');
    expect(formatDuration(Infinity)).toBe('0:00');
  });
});
