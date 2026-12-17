import { describe, expect, it } from 'vitest';
import { Trail, type Stop } from './trail';

const guide = (id: string): Stop => ({ kind: 'guide', id, title: id });
const pin = (id: string): Stop => ({ kind: 'pin', id, title: id });

describe('Trail', () => {
  it('leads from a pin back to the guide that showed it, and forward again', () => {
    const trail = Trail.start();
    trail.visit(guide('safes'));
    trail.note({ scroll: 1800 });
    trail.visit(pin('bank'));
    expect(trail.before).toMatchObject({ id: 'safes', scroll: 1800 });
    trail.moveTo(trail.index - 1);
    expect(trail.current.title).toBe('safes');
    expect(trail.after?.title).toBe('bank');
  });

  it('drops what was ahead once you go somewhere else', () => {
    const trail = Trail.start();
    trail.visit(pin('a'));
    trail.visit(pin('b'));
    trail.moveTo(1);
    trail.visit(pin('c'));
    expect(trail.all.map((s) => s.title)).toEqual(['Map', 'a', 'c']);
    expect(trail.after).toBeUndefined();
  });

  it('takes no step for the place you are already at', () => {
    const trail = Trail.start();
    expect(trail.visit(pin('a'))).toBe(true);
    expect(trail.visit(pin('a'))).toBe(false);
    expect(trail.visit(guide('a'))).toBe(true);
    expect(trail.all).toHaveLength(3);
  });

  it('closes a guide past every page that was read in a row', () => {
    const trail = Trail.start();
    trail.visit(pin('a'));
    trail.visit(guide('one'));
    trail.visit(guide('two'));
    expect(trail.stepsToMap).toBe(2);
  });

  it('never moves off either end', () => {
    const trail = Trail.start();
    trail.moveTo(-1);
    trail.moveTo(5);
    expect(trail.current.kind).toBe('map');
    expect(trail.stepsToMap).toBe(0);
  });

  it('is picked up after a reload, unless what was saved makes no sense', () => {
    const trail = Trail.start();
    trail.visit(guide('safes'));
    const saved: unknown = JSON.parse(JSON.stringify(trail.all));
    expect(Trail.resume(saved, 1)?.current).toEqual(guide('safes'));
    expect(Trail.resume(saved, 7)).toBeNull();
    expect(Trail.resume([{}], 0)).toBeNull();
    expect(Trail.resume(null, 0)).toBeNull();
  });
});
