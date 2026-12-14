// GDD 21 rule 7b — the event log: names apart, a change marked, newest first, a cap.
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/game/director';
import { describe as describeEvent } from '../../../src/ui/describe';
import { EventLog, LOG_LOOKS, logSegments, markDelta, markedName, nextLogLook, segments } from '../../../src/ui/event-log';
import { i18n } from '../../../src/game/i18n';
import { textIn, type Text } from '../../../src/game/pack';
import { makePack } from '../game/fixtures';

const pack = makePack();
const read = (t: Text): string => textIn(t, 'it', 'it');
const name = (id: string): string => ({ a: 'Anna', b: 'Bruno' })[id] ?? id;
const ev = (e: object): GameEvent => ({ seq: 0, round: 1, loopId: 0, ...e }) as GameEvent;

describe('event log', () => {
  it('cycles off, strong, light, faint and back to off', () => {
    expect(LOG_LOOKS.map(nextLogLook)).toEqual(['strong', 'light', 'faint', 'off']);
  });

  it('splits a described line into text and the players named in it', () => {
    const marked = describeEvent(ev({ type: 'released', playerId: 'a', by: 'b' }), markedName, pack, i18n, read)!;
    expect(segments(marked, name)).toEqual([
      { kind: 'player', id: 'b', text: 'Bruno' },
      { kind: 'text', text: ' frees ' },
      { kind: 'player', id: 'a', text: 'Anna' },
      { kind: 'text', text: '!' },
    ]);
  });

  it('keeps a line with no name as one text piece', () => {
    expect(segments('Round 3', name)).toEqual([{ kind: 'text', text: 'Round 3' }]);
  });

  it('marks an attribute change as a delta beside the name', () => {
    const e = ev({ type: 'attribute', entity: 'b', attribute: 'money', requested: -30, applied: -30, value: 70, cause: 'tile' });
    const marked = describeEvent(e, markedName, pack, i18n, read)!;
    expect(logSegments(e, marked, name)).toEqual([
      { kind: 'player', id: 'b', text: 'Bruno' },
      { kind: 'text', text: ': ' },
      { kind: 'delta', value: -30, text: '-30' },
      { kind: 'text', text: ' soldi' },
    ]);
  });

  it('leaves the text whole when the change is not in it', () => {
    expect(markDelta([{ kind: 'text', text: 'nothing' }], 5)).toEqual([{ kind: 'text', text: 'nothing' }]);
  });

  it('puts the newest line first and drops the oldest past the cap', () => {
    const log = new EventLog(3);
    for (const n of [1, 2, 3, 4]) log.push([{ kind: 'text', text: `line ${n}` }]);
    expect(log.lines.map(l => (l.segments[0] as { text: string }).text)).toEqual(['line 4', 'line 3', 'line 2']);
  });

  it('puts a change under the line that caused it, after the changes already there', () => {
    const log = new EventLog(10);
    const t = (text: string) => [{ kind: 'text' as const, text }];
    log.push(t('older'));
    log.push(t('toll'));
    expect(log.push(t('-30 coins'), true)).toBe(1);
    expect(log.push(t('-1 life'), true)).toBe(2);
    log.push(t('next roll'));
    expect(log.lines.map(l => (l.segments[0] as { text: string }).text)).toEqual(['next roll', 'toll', '-30 coins', '-1 life', 'older']);
  });

  it('puts a change on top of an empty log', () => {
    expect(new EventLog(3).push([{ kind: 'text', text: 'x' }], true)).toBe(0);
  });

  it('empties at a new match', () => {
    const log = new EventLog(5);
    log.push([{ kind: 'text', text: 'x' }], true);
    expect(log.lines[0].sub).toBe(true);
    log.clear();
    expect(log.lines).toHaveLength(0);
  });
});
