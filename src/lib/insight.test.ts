import { describe, expect, it } from 'vitest';
import { advice, fixed, report, worst } from './insight';
import type { Mark, MarkKind, Step } from './types';

const step = (id: string, turn: Step['turn'] = 'left', changedAt = '2027-01-01T00:00:00Z'): Step => ({ id, turn, words: '', photo: '', changedAt });
const mark = (visitId: string, stepId: string, kind: MarkKind, day: number, ms = 10000): Mark => ({ visitId, stepId, kind, ms, at: `2027-01-${String(day).padStart(2, '0')}T10:00:00Z` });

describe('where people get lost', () => {
  it('counts each visit once per step, however often they press', () => {
    const [r] = report([step('a')], [mark('v1', 'a', 'stuck', 2), mark('v1', 'a', 'stuck', 2), mark('v1', 'a', 'seen', 2), mark('v2', 'a', 'seen', 2)]);
    expect(r).toMatchObject({ people: 2, stuck: 1, medianSec: 10 });
  });
  it('picks the step with the largest share of lost people', () => {
    const marks = [mark('v1', 'a', 'seen', 2), mark('v2', 'a', 'stuck', 2), mark('v3', 'a', 'seen', 2), mark('v1', 'b', 'stuck', 2), mark('v2', 'b', 'stuck', 2), mark('v3', 'b', 'seen', 2)];
    expect(worst(report([step('a'), step('b')], marks))?.step.id).toBe('b');
  });
  it('stays quiet when one person in ten got lost', () => {
    expect(worst(report([step('a')], Array.from({ length: 10 }, (_, i) => mark('v' + i, 'a', i ? 'seen' : 'stuck', 2))))).toBeNull();
  });
  it('starts a fresh count when the picture changes, and says whether the change helped', () => {
    const s = step('a', 'left', '2027-01-05T00:00:00Z');
    const [r] = report([s], [mark('v1', 'a', 'stuck', 2), mark('v2', 'a', 'seen', 3), mark('v3', 'a', 'seen', 6), mark('v4', 'a', 'seen', 7), mark('v5', 'a', 'seen', 8)]);
    expect(r).toMatchObject({ people: 3, stuck: 0, before: { people: 2, stuck: 1 } });
    expect(fixed(r)).toBe(true); expect(worst([r])).toBeNull();
  });
  it('asks for a new photo first when the place has changed', () => {
    expect(advice(report([step('a')], [mark('v1', 'a', 'different', 2)])[0])).toMatch(/looks different now/);
  });
});
