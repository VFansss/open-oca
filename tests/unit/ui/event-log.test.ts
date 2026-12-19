// GDD 21 rule 7b — the event log: names apart, a change marked, newest first, a cap.
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/game/director';
import { describe as describeEvent } from '../../../src/ui/describe';
import { EventLog, LOG_LOOKS, cardLine, logSegments, markDelta, markedName, nextLogLook, segments } from '../../../src/ui/event-log';
import { fitLogSize, fitLogTop, logText } from '../../../src/ui/event-log-view';
import { i18n } from '../../../src/game/i18n';
import { textIn, type Text } from '../../../src/game/pack';
import { makePack, textEvent } from '../game/fixtures';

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

  it('names the player and the group of a card drawn, so a bankruptcy reads in the log', () => {
    const cards = makePack({ events: { bankruptcy: [textEvent('bankrupt')], director: [textEvent('sleigh', [], 'all')] } });
    const label = (g: string): string => ({ bankruptcy: 'Bankruptcy', director: 'Santa Claus' })[g] ?? g;
    const one = ev({ type: 'eventShown', eventId: 'bankrupt', targets: ['b'] });
    const marked = cardLine(one, markedName, cards, i18n, read, label)!;
    expect(segments(marked, name)).toEqual([
      { kind: 'player', id: 'b', text: 'Bruno' },
      { kind: 'text', text: ' — Bankruptcy: bankrupt' },
    ]);
    expect(cardLine(ev({ type: 'eventShown', eventId: 'sleigh', targets: ['a', 'b'] }), name, cards, i18n, read, label)).toBe('Santa Claus: sleigh');
  });

  it('a card drawn reads short as the player and its title; for everyone, the group and its title', () => {
    const cards = makePack({ events: { bankruptcy: [textEvent('bankrupt')], director: [textEvent('sleigh', [], 'all')] } });
    const label = (g: string): string => ({ bankruptcy: 'Bankruptcy', director: 'Santa Claus' })[g] ?? g;
    expect(cardLine(ev({ type: 'eventShown', eventId: 'bankrupt', targets: ['b'] }), name, cards, i18n, read, label, true)).toBe('Bruno · bankrupt');
    expect(cardLine(ev({ type: 'eventShown', eventId: 'sleigh', targets: ['a', 'b'] }), name, cards, i18n, read, label, true)).toBe('Santa Claus · sleigh');
  });

  it('keeps each line in both forms; the short one is the full one when none is given', () => {
    const log = new EventLog(10);
    const t = (text: string) => [{ kind: 'text' as const, text }];
    log.push(t('Oca: Anna moves forward 5, to tile 10'), false, t('Anna · Oca · → 10 (+5)'));
    log.push(t('Round 2'));
    expect(logText(log.lines)).toBe('Round 2\nOca: Anna moves forward 5, to tile 10');
    expect(logText(log.lines, true)).toBe('Round 2\nAnna · Oca · → 10 (+5)');
  });

  it('has no card line for another event or a card the pack lacks', () => {
    expect(cardLine(ev({ type: 'rolled', playerId: 'a', dice: [3], total: 3 }), name, pack, i18n, read, g => g)).toBeNull();
    expect(cardLine(ev({ type: 'eventShown', eventId: 'missing', targets: ['a'] }), name, pack, i18n, read, g => g)).toBeNull();
  });

  it('copies the match as text, newest first, a change indented under its cause', () => {
    const log = new EventLog(10);
    log.push([{ kind: 'player', id: 'b', text: 'Bruno' }, { kind: 'text', text: ' — Toll' }]);
    log.push([{ kind: 'player', id: 'b', text: 'Bruno' }, { kind: 'text', text: ': ' }, { kind: 'delta', value: -30, text: '-30' }, { kind: 'text', text: ' coins' }], true);
    log.push([{ kind: 'text', text: 'Round 2' }]);
    expect(logText(log.lines)).toBe('Round 2\nBruno — Toll\n    Bruno: -30 coins');
  });

  it('keeps a moved panel on screen and a resized one within the screen', () => {
    expect(fitLogTop(-50, 300, 720)).toBe(10);
    expect(fitLogTop(600, 300, 720)).toBe(410);
    expect(fitLogTop(200.4, 300, 720)).toBe(200);
    // At the top the bottom keeps room for the action zone; moved down it may reach the edge.
    expect(fitLogSize(300, 2000, 1280, 720)).toEqual({ w: 300, h: 570 });
    expect(fitLogSize(300, 2000, 1280, 720, 200)).toEqual({ w: 300, h: 510 });
    expect(fitLogSize(50, 10, 1280, 720)).toEqual({ w: 200, h: 96 });
  });
});
