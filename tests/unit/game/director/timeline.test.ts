// design/gdd/timeline.md (GDD 20) AC-04 and AC-05 on the director's timeline().
import { describe, expect, it } from 'vitest';
import { die, makePack, scriptedRng, started } from '../fixtures';

describe('the timeline (GDD 20)', () => {
  it('AC-04: on the last turn of a round the next round\'s turns follow in seat order', () => {
    const d = started(makePack({ length: 30 }), 3, scriptedRng([die(1), die(1)]));
    d.act({ type: 'roll', by: 'a' });
    d.act({ type: 'roll', by: 'b' });
    const items = d.timeline(3, 8);
    const cur = items.findIndex(x => x.status === 'current');
    expect(items[cur]).toMatchObject({ kind: 'turn', subject: 'c', round: 1 });
    expect(items.slice(cur + 1, cur + 4).map(x => `${x.subject}:${x.round}`)).toEqual(['a:2', 'b:2', 'c:2']);
  });

  it('AC-05: with max_rounds 10 the last item is the end flag of round 10', () => {
    const d = started(makePack({ length: 30, rules: { max_rounds: 10 } }), 2, scriptedRng([]));
    expect(d.timeline().at(-1)).toMatchObject({ kind: 'end', round: 10 });
  });
});
