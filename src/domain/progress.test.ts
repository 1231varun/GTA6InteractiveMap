import { describe, expect, it } from 'vitest';
import { emptyProgress, mergeProgress, parseProgress, restamp } from './progress';

describe('progress', () => {
  it('keeps changes made on both devices', () => {
    const phone = { ...emptyProgress(), found: { a: 1 as const }, stamp: { fa: 10 } };
    const laptop = { ...emptyProgress(), notes: { b: 'hi' }, stamp: { nb: 12 } };
    const { merged, localIsNewer, remoteIsNewer } = mergeProgress(phone, laptop);
    expect(merged.found).toEqual({ a: 1 });
    expect(merged.notes).toEqual({ b: 'hi' });
    expect([localIsNewer, remoteIsNewer]).toEqual([true, true]);
  });

  it('lets a later undo win over an earlier find', () => {
    const phone = { ...emptyProgress(), found: { a: 1 as const }, stamp: { fa: 10 } };
    const laptop = { ...emptyProgress(), stamp: { fa: 20 } };
    expect(mergeProgress(phone, laptop).merged.found).toEqual({});
    expect(mergeProgress(laptop, phone).merged.found).toEqual({});
  });

  it('ignores damaged data', () => {
    const parsed = parseProgress({
      found: [1],
      moved: { a: [1, 'x'], b: [1, 2] },
      custom: [{ id: 1 }, null, { id: 'c', name: 'C', x: 1, y: 2 }],
    });
    expect(parsed.moved).toEqual({ b: [1, 2] });
    expect(parsed.custom).toEqual([{ id: 'c', name: 'C', x: 1, y: 2 }]);
    expect(parseProgress('nonsense')).toEqual(emptyProgress());
  });

  it('stamps every item of a restored backup', () => {
    expect(restamp({ ...emptyProgress(), found: { a: 1 }, notes: { b: 'x' } }, 5).stamp).toEqual({
      fa: 5,
      nb: 5,
    });
  });
});
