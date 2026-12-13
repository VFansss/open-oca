// GDD 6 rule 3c (request of 2026-12-13): the public rooms, as the hub keeps them. A room is in
// the list while its host says it is public and someone can come in; it leaves when it closes,
// goes private, or has not been heard from for longer than a room lives.
import { describe, expect, it } from 'vitest';
import { Lobby } from '../../src/core/lobby';
import type { Listing } from '../../src/core/protocol';
import { CONFIG, Clock, memorySql } from './fixtures';

const listing = (over: Partial<Listing> = {}): Listing => ({ host: 'Bea', ruleset: 'classic', title: 'Classic · With the director', free: 2, players: 2, inMatch: false, ...over });

function setup() {
  const clock = new Clock();
  return { clock, lobby: new Lobby(memorySql(), CONFIG.lobby, clock.now) };
}

describe('Lobby', () => {
  it('lists the public rooms with their code, newest first', () => {
    const s = setup();
    s.lobby.put('AAAAAA', listing({ host: 'Bea' }));
    s.clock.advance(1000);
    s.lobby.put('BBBBBB', listing({ host: 'Carlo', inMatch: true }));
    expect(s.lobby.rooms().map(r => [r.code, r.host, r.inMatch])).toEqual([['BBBBBB', 'Carlo', true], ['AAAAAA', 'Bea', false]]);
  });

  it('a room put again is updated, not listed twice', () => {
    const s = setup();
    s.lobby.put('AAAAAA', listing({ free: 3 }));
    s.lobby.put('AAAAAA', listing({ free: 1 }));
    expect(s.lobby.rooms()).toHaveLength(1);
    expect(s.lobby.rooms()[0].free).toBe(1);
  });

  it('a room going private, closing, or with no seat to take is not listed', () => {
    const s = setup();
    s.lobby.put('AAAAAA', listing());
    s.lobby.put('BBBBBB', listing());
    s.lobby.put('CCCCCC', listing({ free: 0 }));
    s.lobby.put('AAAAAA', null);
    s.lobby.remove('BBBBBB');
    expect(s.lobby.rooms()).toEqual([]);
  });

  it('forgets a room not heard from for longer than a room lives', () => {
    const s = setup();
    s.lobby.put('AAAAAA', listing());
    s.clock.advance(CONFIG.monitor.liveMs + 1);
    expect(s.lobby.rooms()).toEqual([]);
  });

  it('gives at most max_rooms rooms', () => {
    const s = setup();
    for (let i = 0; i < CONFIG.lobby.maxRooms + 5; i++) { s.lobby.put(`R${String(i).padStart(5, '0')}`, listing()); s.clock.advance(1); }
    expect(s.lobby.rooms()).toHaveLength(CONFIG.lobby.maxRooms);
  });
});
