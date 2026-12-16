import { beforeEach, describe, expect, it } from 'vitest';
import { scaledFrame } from '../domain/frames';
import type { Category, Pin } from '../domain/pins';
import { emptyProgress, type Progress } from '../domain/progress';
import { Guide } from './guide';
import type { ProgressSync, StateRepository } from './ports';

const pin = (id: string, more: Partial<Pin> = {}): Pin => ({
  id, cat: 'gun', name: id, x: 10, y: 20, place: 'town', description: '', steps: [], sources: [], ...more,
}); // prettier-ignore

let saved: Progress;
let pushed: Progress[];
let receive: (remote: Progress) => Progress | null;
let now: number;

function create(pins: Pin[]) {
  const repository: StateRepository = {
    load: () => ({ settings: {}, progress: saved }),
    save: (_, p) => void (saved = structuredClone(p)),
  };
  const sync: ProgressSync = {
    active: true,
    start: async (on) => void (receive = on),
    push: (p) => void pushed.push(structuredClone(p)),
  };
  return new Guide({
    pins,
    places: { town: { name: 'Town', x: 0, y: 0, tier: 2, info: '' } },
    regions: [{ name: 'North', places: new Set(['town']) }],
    categoryNames: { gun: 'Guns' } as Record<Category, string>,
    projection: { toMap: ([x, y]) => [x / 10, y / 10], toGame: ([x, y]) => [x * 10, y * 10] },
    repository,
    sync,
    clock: { now: () => ++now },
  });
}

beforeEach(() => {
  [saved, pushed, now] = [emptyProgress(), [], 100];
});

describe('guide', () => {
  it('saves and syncs a find, then undoes it', () => {
    const guide = create([pin('a')]);
    const a = guide.find('a')!;
    guide.toggleFound(a);
    expect(saved.found).toEqual({ a: 1 });
    expect(pushed).toHaveLength(1);
    guide.toggleFound(a);
    expect(guide.foundCount).toBe(0);
    expect(saved.stamp.fa).toBeGreaterThan(100);
  });

  it('hides found pins, later chapters and switched-off categories', () => {
    const guide = create([pin('a'), pin('b', { chapter: 3 }), pin('c', { cat: 'card' })]);
    guide.set({ chapter: 1, off: { card: true } });
    expect(guide.pins.filter((p) => guide.isShown(p)).map((p) => p.id)).toEqual(['a']);
    guide.set({ hideFound: true });
    guide.toggleFound(guide.find('a')!);
    expect(guide.pins.some((p) => guide.isShown(p))).toBe(false);
  });

  it('shows one topic by itself without touching your filters', () => {
    const guide = create([pin('a'), pin('b', { cat: 'card' }), pin('c', { cat: 'safe' })]);
    const shown = () => guide.pins.filter((p) => guide.isShown(p)).map((p) => p.id).join(''); // prettier-ignore
    guide.set({ off: { card: true } });
    expect(shown()).toBe('ac');
    guide.showOnly('Cards', ['card']);
    expect(shown()).toBe('b');
    expect(guide.showingOnly).toBe('Cards');
    guide.showEverything();
    expect(shown()).toBe('ac');
    guide.showOnly('Cards', ['card']);
    guide.toggleCategories(['safe'], true);
    expect(shown()).toBe('a');
    expect(guide.showingOnly).toBe('');
  });

  it('keeps story pins out of search until spoilers are on', () => {
    const guide = create([pin('secret', { name: 'Secret car', story: true })]);
    expect(guide.search('secret')).toHaveLength(0);
    guide.set({ story: true });
    expect(guide.search('secret')).toHaveLength(1);
  });

  it('moves a pin on one base map and finds it on the other', () => {
    const guide = create([pin('a', { game: [100, 200] })]);
    const a = guide.find('a')!;
    guide.useFrame(scaledFrame([0, 0], [0, 0], 0.5));
    expect(guide.positionOf(a)).toEqual([50, -100]);
    guide.move(a, [200, -300]);
    expect(guide.positionOf(a)).toEqual([200, -300]);
    guide.useFrame(null);
    expect(guide.positionOf(a)).toEqual([40, 60]);
  });

  it('takes newer changes from another device', async () => {
    const guide = create([pin('a')]);
    await guide.startSync();
    expect(receive({ ...emptyProgress(), found: { a: 1 }, stamp: { fa: 999 } })).toBeNull();
    expect(guide.isFound(guide.find('a')!)).toBe(true);
  });

  it('restores a backup and rejects other files', () => {
    const guide = create([pin('a')]);
    guide.toggleFound(guide.find('a')!);
    const backup = guide.exportBackup();
    guide.toggleFound(guide.find('a')!);
    expect(guide.importBackup('{"app":"other"}')).toBe(false);
    expect(guide.importBackup('not json')).toBe(false);
    expect(guide.importBackup(backup)).toBe(true);
    expect(guide.foundCount).toBe(1);
  });
});
