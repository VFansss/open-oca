// The director applies attribute changes and bankruptcy per design/gdd/attributes.md
// (rules 4, 6, 9; AC-03, AC-13, AC-15).
import { describe, expect, it } from 'vitest';
import type { Director, GameEvent } from '../../../../src/game/director';
import { die, makePack, scriptedRng, started, textCard } from '../fixtures';

type Of<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;
const all = <T extends GameEvent['type']>(d: Director, type: T): Of<T>[] => d.events.filter(e => e.type === type) as Of<T>[];

describe('Director attribute changes', () => {
  it('logs requested, applied and value, clamped to the pack min (AC-03)', () => {
    // Arrange: money from 30 with min 0, a tile that costs 50
    const pack = makePack({ tiles: { 2: { type: 'attribute', attribute: 'money', delta: -50 } } });
    pack.attributes = [{ id: 'money', label: 'Soldi', initial: 30, min: 0 }];
    pack.rules.bankruptcy = null;
    const d = started(pack, 2, scriptedRng([die(2), die(1)]));

    // Act
    d.act({ type: 'roll' });

    // Assert
    const change = all(d, 'attribute')[0];
    expect(change).toMatchObject({ playerId: 'a', attribute: 'money', requested: -50, applied: -30, value: 0, cause: 'tile' });
    expect(d.player('a').attrs.get('money')).toBe(0);
  });
});

describe('Director bankruptcy as a threshold', () => {
  it('fires at exactly zero, right after the change that caused it (AC-13)', () => {
    const d = started(makePack({ tiles: { 3: { type: 'attribute', attribute: 'money', delta: -100 } } }), 2, scriptedRng([die(3), die(1)]));

    d.act({ type: 'roll' });

    const types = d.events.map(e => e.type);
    const drop = types.indexOf('attribute');
    expect(types.slice(drop, drop + 4)).toEqual(['attribute', 'bankrupt', 'attribute', 'moved']);
    expect(all(d, 'attribute')[1]).toMatchObject({ requested: 100, applied: 100, value: 100, cause: 'bankrupt' });
    expect(d.player('a').pos).toBe(0);
    expect(d.player('a').attrs.get('money')).toBe(100);
  });

  it('does not fire when one effect list goes below and back above zero (AC-15)', () => {
    const swing = textCard('swing', [{ type: 'attribute', attribute: 'money', delta: -150 }, { type: 'attribute', attribute: 'money', delta: 150 }]);
    const d = started(makePack({ tiles: { 2: { type: 'card', deck: 'imprevisti' } }, imprevisti: [swing] }), 2, scriptedRng([die(2), 0]));

    d.act({ type: 'roll' });
    d.act({ type: 'ack' });

    expect(all(d, 'bankrupt')).toEqual([]);
    expect(d.player('a').attrs.get('money')).toBe(100);
  });

  it('with an "all" card, bankruptcy comes after every target got its change (AC-15)', () => {
    const tax = textCard('tax', [{ type: 'attribute', attribute: 'money', delta: -100 }], 'all');
    const d = started(makePack({ tiles: { 2: { type: 'card', deck: 'imprevisti' } }, imprevisti: [tax] }), 3, scriptedRng([die(2), 0]));

    d.act({ type: 'roll' });
    d.act({ type: 'ack' });

    const types = d.events.map(e => e.type);
    const lastTax = types.lastIndexOf('attribute', types.indexOf('bankrupt'));
    expect(all(d, 'attribute').slice(0, 3).map(e => e.playerId).sort()).toEqual(['a', 'b', 'c']);
    expect(types.indexOf('bankrupt')).toBeGreaterThan(lastTax);
    expect(all(d, 'bankrupt').map(e => e.playerId).sort()).toEqual(['a', 'b', 'c']);
  });
});
