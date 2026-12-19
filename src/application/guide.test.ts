import { beforeEach, describe, expect, it } from 'vitest';
import { scaledFrame } from '../domain/frames';
import type { Task } from '../domain/chapters';
import type { Category, Pin } from '../domain/pins';
import { emptyProgress, type Progress } from '../domain/progress';
import { Guide } from './guide';
import type { ProgressSync, Settings, StateRepository } from './ports';

const pin = (id: string, more: Partial<Pin> = {}): Pin => ({
  id, cat: 'gun', name: id, x: 10, y: 20, place: 'town', description: '', steps: [], sources: [], ...more,
}); // prettier-ignore

let saved: Progress;
let pushed: Progress[];
let receive: (remote: Progress) => Progress | null;
let now: number;

function create(pins: Pin[], settings: Partial<Settings> = {}, tasks: Task[] = []) {
  const repository: StateRepository = {
    load: () => ({ settings, progress: saved }),
    save: (_, p) => void (saved = structuredClone(p)),
  };
  const sync: ProgressSync = {
    active: true,
    start: async (on) => void (receive = on),
    push: (p) => void pushed.push(structuredClone(p)),
  };
  return new Guide({
    tasks,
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
    guide.set({ chapterNow: 1, off: { card: true } });
    expect(guide.pins.filter((p) => guide.isShown(p)).map((p) => p.id)).toEqual(['a']);
    guide.set({ hideFound: true });
    guide.toggleFound(guide.find('a')!);
    expect(guide.pins.some((p) => guide.isShown(p))).toBe(false);
  });

  it('hides what the chapter has closed, and can show one chapter by itself', () => {
    const guide = create([
      pin('gone', { chapter: 1, closes: { chapter: 1 } }),
      pin('hurry', { closes: { chapter: 2 } }),
      pin('later', { chapter: 3 }),
      pin('any'),
    ]);
    const shown = () => guide.pins.filter((p) => guide.isShown(p)).map((p) => p.id).join(); // prettier-ignore
    expect(shown()).toBe('gone,hurry,later,any');
    guide.set({ chapterNow: 2 });
    expect(shown()).toBe('hurry,any');
    expect(guide.timing(guide.find('hurry')!)).toBe('closing');
    guide.showWhere('Chapter 1', (p) => p.closes?.chapter === 1, true);
    expect(shown()).toBe('gone');
  });

  it('keeps a place on the map while something there has to be done in time', () => {
    const necklace = { id: 'todo-necklace', name: 'Necklace', what: '', steps: [], sources: [], at: 'shop', chapter: 1, closes: { chapter: 1 } }; // prettier-ignore
    const guide = create([pin('shop', { chapter: 3 }), pin('bank', { chapter: 3 })], {}, [necklace]);
    const shown = () => guide.pins.filter((p) => guide.isShown(p)).map((p) => p.id).join(); // prettier-ignore
    guide.set({ chapterNow: 1 });
    expect(shown()).toBe('shop');
    expect(guide.isTimed(guide.find('shop')!)).toBe(true);
    guide.toggleDone('todo-necklace');
    expect(guide.isTimed(guide.find('shop')!)).toBe(false);
    guide.set({ chapterNow: 2 });
    expect(shown()).toBe('');
  });

  it('stops hiding story spoilers from chapters the player has reached', () => {
    const guide = create([pin('home', { story: true, chapter: 2 }), pin('twist', { story: true })]);
    const masked = () => guide.pins.filter((p) => guide.isMasked(p)).map((p) => p.id).join(); // prettier-ignore
    expect(masked()).toBe('home,twist');
    guide.set({ chapterNow: 1 });
    expect(masked()).toBe('home,twist');
    guide.set({ chapterNow: 2 });
    expect(masked()).toBe('twist');
    guide.set({ chapterNow: 6 });
    expect(masked()).toBe('');
  });

  it('ticks off tasks that have no pin, and keeps a chapter set in an older version', () => {
    const guide = create([pin('a')]);
    guide.toggleDone('todo-cash');
    expect(guide.isDone('todo-cash')).toBe(true);
    expect(guide.foundCount).toBe(0);
    expect(saved.found).toEqual({ 'todo-cash': 1 });
    expect(create([pin('a')], { chapter: 3 } as never).settings.chapterNow).toBe(3);
    expect(create([pin('a')], { chapter: 5 } as never).settings.chapterNow).toBe(0);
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
  it('finds a kind of loot by the words for it, then the places that hold it, richest first', () => {
    const weed = (low: number, high: number) => ({
      worth: { low, high },
      sites: ['A'],
      pages: [],
      hauls: [{ good: 'weed' as const, sites: ['A'], priced: [] }],
    });
    const guide = create([
      pin('Barber', { loot: weed(1900, 13500) }),
      pin('Farm', { loot: weed(9400, 36200) }),
      pin('Weed Shop'),
      pin('Bank', { loot: { worth: { low: 5000, high: 20000 }, sites: ['A'], pages: [], hauls: [] } }),
      pin('Vault', { story: true, loot: weed(50000, 90000) }),
    ]);
    const hits = guide.search('weed');
    expect(hits[0]).toEqual({ loot: 'weed' });
    // The name still wins, and among the places that only hold it the biggest take leads.
    expect(hits.slice(1).map((h) => ('pin' in h ? h.pin.id : ''))).toEqual(['Weed Shop', 'Farm', 'Barber']);
    expect(guide.lootCount('weed')).toBe(3);
    expect(guide.lootCount('any')).toBe(4);
    expect(guide.search('acid')).toEqual([]);
    expect(guide.search('we').some((h) => 'loot' in h)).toBe(false);
  });
});
