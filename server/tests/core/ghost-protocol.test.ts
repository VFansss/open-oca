// ADR-0015 decision 15, "malformed or huge data" and "code in a name": what the server lets in.
import { describe, expect, it } from 'vitest';
import { cleanName, ghostRoute, parseGhostRequest, rightOnes } from '../../src/core/ghost-protocol';
import { ALL_RIGHT, guid, newGhost, QUESTIONS } from './fixtures';

const NAME_MAX = 20;
const parse = (op: 'new' | 'start' | 'finish' | 'board', body: unknown) =>
  parseGhostRequest({ op, code: op === 'new' ? '' : 'K7Q2MF' }, typeof body === 'string' ? body : JSON.stringify(body), NAME_MAX);

describe('the routes', () => {
  it('are these and no others', () => {
    expect(ghostRoute('POST', '/ghosts')).toEqual({ op: 'new', code: '' });
    expect(ghostRoute('GET', '/ghosts/K7Q2MF')).toEqual({ op: 'read', code: 'K7Q2MF' });
    for (const op of ['start', 'finish', 'board']) expect(ghostRoute('POST', `/ghosts/K7Q2MF/${op}`)).toEqual({ op, code: 'K7Q2MF' });
    for (const [method, path] of [['GET', '/ghosts'], ['GET', '/ghosts/K7Q2MF/start'], ['POST', '/ghosts/K7Q2MF'], ['DELETE', '/ghosts/K7Q2MF'], ['PUT', '/ghosts'],
      ['GET', '/ghosts/k7q2mf'], ['GET', '/ghosts/K7Q2M0'], ['GET', "/ghosts/K7Q2MF'--"], ['GET', '/ghosts/../monitor'], ['GET', '/ghosts/K7Q2MF/'], ['GET', '/ghostsK7Q2MF']]) {
      expect(ghostRoute(method, path), `${method} ${path}`).toBeNull();
    }
  });
});

describe('what a request may hold', () => {
  it('a challenge as the game sends it passes whole', () => {
    expect(parse('new', newGhost())).toEqual({ op: 'new', body: newGhost() });
    expect(parse('start', { guid: guid(2), name: 'Marco', figure: '' })).toEqual({ op: 'start', code: 'K7Q2MF', body: { guid: guid(2), name: 'Marco', figure: '' } });
    expect(parse('finish', { guid: guid(2), moves: '01-30', ms: [1, 2, 3, 4, 5] })).toMatchObject({ op: 'finish' });
    expect(parse('board', { guid: guid(2) })).toMatchObject({ op: 'board' });
  });

  it('refuses what is not JSON, or not an object', () => {
    for (const text of ['', '{', 'null', '[]', '"x"', '1', '{"__proto__":{}}']) for (const op of ['new', 'start', 'finish', 'board'] as const) expect(parse(op, text), `${op} ${text}`).toBeNull();
  });

  it('refuses a field missing, or one it does not know', () => {
    for (const key of Object.keys(newGhost())) {
      const body = { ...newGhost() } as Record<string, unknown>;
      delete body[key];
      expect(parse('new', body), key).toBeNull();
    }
    expect(parse('new', { ...newGhost(), score: 12 })).toBeNull();
    expect(parse('start', { guid: guid(2), name: 'M', figure: '', ip: '1.2.3.4' })).toBeNull();
    expect(parse('board', { guid: guid(2), all: true })).toBeNull();
  });

  it('refuses every value out of its shape', () => {
    const long = Array.from({ length: 41 }, (_, i) => ({ id: `q${i}`, order: [0, 1] }));
    const bad: Record<string, unknown[]> = {
      guid: ['', 'x', 5, null, guid(1).toUpperCase().replace('8000', 'A000'), `${guid(1)} `, "' OR 1=1 --"],
      name: ['', '   ', 5, null, '\u200b\u202e', 'x'.repeat(401)],
      figure: ['../x', 'A', 'x'.repeat(41), null, '<b>'],
      game: ['1', '1.4.0', 'v1.4', '1.4 ', '01.4', 1.4],
      setup: ['', 'openoca', newGhost().setup.replace(':p1~', ':p2~'), `${newGhost().setup}\n`, `<script>${newGhost().setup}`],
      check: ['', '0123456789ABCDEF', '0123'],
      moves: ['', '0123', '012300', '01234', '0123x', 1230, null],
      ms: [[], [1, 2, 3, 4], [1, 2, 3, 4, -1], [1, 2, 3, 4, 1.5], [1, 2, 3, 4, 600_001], [1, 2, 3, 4, '5'], [1, 2, 3, 4, null], 'x', { length: 5 }],
      questions: [[], QUESTIONS.slice(1), long, [...QUESTIONS.slice(0, 4), QUESTIONS[0]], [...QUESTIONS.slice(0, 4), { id: 'x' }], [...QUESTIONS.slice(0, 4), { id: 'x', order: [0, 0] }],
        [...QUESTIONS.slice(0, 4), { id: 'x', order: [0, 1, 2, 3, 4] }], [...QUESTIONS.slice(0, 4), { id: 'x', order: [1, 2] }], [...QUESTIONS.slice(0, 4), { id: 'x', order: [0, 1], answer: 'y' }], 'x', null],
    };
    for (const [key, values] of Object.entries(bad)) for (const v of values) expect(parse('new', { ...newGhost(), [key]: v }), `${key} = ${JSON.stringify(v)}`).toBeNull();
  });

  it('refuses a choice the question does not have', () => {
    const two = [{ id: 'yes-no', order: [1, 0] }, ...QUESTIONS.slice(1)];
    expect(parse('new', newGhost({ questions: two, moves: '11230' }))).not.toBeNull();
    expect(parse('new', newGhost({ questions: two, moves: '21230' }))).toBeNull();
  });
});

describe('a name', () => {
  it('keeps letters of any script, accents and emoji', () => {
    for (const s of ['Anna', "Dell'Oca", 'Niccolò', '李雷', 'Ольга', 'Anna 🪿']) expect(cleanName(s, NAME_MAX)).toBe(s);
  });

  it('loses line breaks, invisible and direction-changing characters, and towers of accents', () => {
    expect(cleanName('  An\n na\u0000\u200b\u202e ', NAME_MAX)).toBe('An na');
    expect(cleanName(`Z${'\u0301'.repeat(50)}`, NAME_MAX)!.length).toBeLessThanOrEqual(3);
    expect(cleanName('\u3164\u2800', NAME_MAX)).toBeNull();
  });

  it('is cut at its limit without breaking a character', () => {
    expect(cleanName('🪿'.repeat(30), NAME_MAX)).toBe('🪿'.repeat(NAME_MAX));
  });

  it('that looks like code stays text: whoever shows it escapes it', () => {
    expect(cleanName('<img src=x>', NAME_MAX)).toBe('<img src=x>');
  });
});

describe('the score', () => {
  it('is counted from the choices: the pack\'s first answer is the right one, wherever it was shown', () => {
    expect(rightOnes(QUESTIONS, ALL_RIGHT)).toBe('11111');
    expect(rightOnes(QUESTIONS, '0-030')).toBe('10011');
  });
});
