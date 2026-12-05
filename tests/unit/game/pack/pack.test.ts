import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../../src/game/pack';
import { choiceCard, classicPack, makePack, textCard } from '../fixtures';

describe('validatePack', () => {
  it('accepts the shipped classic pack', () => {
    expect(validatePack(classicPack())).toEqual([]);
  });

  it('uses snake_case keys (tile indexes aside) in the shipped classic pack', () => {
    const keys = (n: unknown): string[] => !n || typeof n !== 'object' ? []
      : Array.isArray(n) ? n.flatMap(keys) : Object.entries(n).flatMap(([k, v]) => [k, ...keys(v)]);
    for (const k of keys(classicPack())) expect(k, k).toMatch(/^([a-z][a-z0-9_]*|\d+)$/);
  });

  it('accepts the test fixture pack', () => {
    expect(validatePack(makePack())).toEqual([]);
  });

  it('rejects a tile outside the board', () => {
    const errors = validatePack(makePack({ length: 10, tiles: { 12: { type: 'goose' } } }));
    expect(errors.join()).toContain('tile 12');
  });

  it('rejects a jump off the board', () => {
    const errors = validatePack(makePack({ tiles: { 3: { type: 'jump', to: 99 } } }));
    expect(errors.join()).toContain('jump to 99');
  });

  it('rejects an unknown attribute and an unknown deck', () => {
    const errors = validatePack(makePack({ tiles: {
      2: { type: 'attribute', attribute: 'mana', delta: 1 },
      3: { type: 'card', deck: 'nope' },
    } }));
    expect(errors.join()).toContain('unknown attribute "mana"');
    expect(errors.join()).toContain('unknown deck "nope"');
  });

  it('rejects a move tile with both a fixed and a ranged amount', () => {
    const errors = validatePack(makePack({ tiles: { 2: { type: 'move', by: 1, min: 1, max: 2 } } }));
    expect(errors.join()).toContain('move needs either');
  });

  it('rejects a choice that targets every player', () => {
    const card = { ...choiceCard('c'), target: 'all' as const };
    expect(validatePack(makePack({ imprevisti: [card] })).join()).toContain('must target "current"');
  });

  it('rejects a choice without exactly two options', () => {
    const card = choiceCard('c');
    card.options!.push({ label: 'c', effects: [] });
    expect(validatePack(makePack({ imprevisti: [card] })).join()).toContain('exactly 2 options');
  });

  it('rejects an empty deck and a card with neither effects nor options', () => {
    const bad = { id: 'x', title: 'x', text: 'x', target: 'current' as const };
    expect(validatePack(makePack({ imprevisti: [] })).join()).toContain('deck "imprevisti" is empty');
    expect(validatePack(makePack({ imprevisti: [bad] })).join()).toContain('needs "effects" or "options"');
  });

  it('rejects a director deck that does not exist', () => {
    const pack = makePack({ director: [textCard('d')] });
    pack.director_deck = 'missing';
    expect(validatePack(pack).join()).toContain('director_deck "missing"');
  });
});
