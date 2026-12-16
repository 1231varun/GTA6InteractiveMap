import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress } from '../domain/progress';
import type { TileSet } from '../domain/tiles';
import { BaseMaps, tileFrame } from './base-maps';
import { Guide } from './guide';
import type { CameraView, DecodedImage, MapRenderer } from './ports';

const tiles: TileSet = {
  id: 'anna,3',
  name: 'Anna v3',
  patches: new Map([['0/0/0', 'ben,1']]),
  ranges: { 0: { x0: 0, x1: 0, y0: 0, y1: 0 } },
};
const projection = {
  toMap: ([x, y]: readonly [number, number]) => [x / 10, y / 10] as const,
  toGame: ([x, y]: readonly [number, number]) => [x * 10, y * 10] as const,
};

function setUp() {
  const goal: CameraView = { x: 12, z: 34, d: 200, p: 0, yaw: 0, rise: 0 };
  const renderer = {
    goal,
    maxTexture: 4096,
    home: vi.fn(),
    jump: vi.fn((to: Partial<CameraView>) => Object.assign(goal, to)),
    fly: vi.fn((to: Partial<CameraView>) => Object.assign(goal, to)),
    setFocus: vi.fn(),
    setSoft: vi.fn(),
    setStyle: vi.fn(),
    showDrawn: vi.fn(),
    showTiles: vi.fn<MapRenderer['showTiles']>(),
    showImage: vi.fn(() => ({ x: 0, y: 0, unitsPerPixel: 1 })),
  };
  const guide = new Guide({
    pins: [],
    places: {},
    regions: [],
    categoryNames: {} as never,
    projection,
    repository: { load: () => ({ settings: {}, progress: emptyProgress() }), save: () => {} },
    sync: { active: false, start: async () => {}, push: () => {} },
    clock: { now: () => 1 },
  });
  const decoded: DecodedImage = { w: 1000, h: 1000, pieces: [], shrunk: false };
  const decoder = { decode: vi.fn(async () => decoded) };
  const notifier = { notify: vi.fn() };
  const maps = new BaseMaps({
    guide,
    renderer: renderer as unknown as MapRenderer,
    images: { save: async () => {}, load: async () => undefined, remove: async () => {} },
    decoder,
    library: {
      load: async () => ({ tileSets: [], photos: [], hasSurvey: false }),
      tileUrl: (_set, _tile, withPatches) => (withPatches ? 'patched.jpg' : 'plain.jpg'),
    },
    notifier,
    clock: { now: () => 1 },
    landmarks: [
      { name: 'A', game: [0, 0], hint: '' },
      { name: 'B', game: [100, 0], hint: '' },
      { name: 'C', game: [0, 100], hint: '' },
    ],
  });
  maps.setTileSets([tiles]);
  return { goal, renderer, guide, decoder, notifier, maps };
}

let app: ReturnType<typeof setUp>;
beforeEach(() => void (app = setUp()));

describe('base maps', () => {
  it("adds names and a credit to the game's own map, and leaves its colours alone", async () => {
    app.maps.setTileSets([tiles, { ...tiles, id: 'real', isGameMap: true, credit: 'Someone' }]);
    await app.maps.choose('tiles:real');
    expect([app.maps.needsNames, app.maps.canSoften, app.maps.credit]).toEqual([true, false, 'Someone']);
    expect(app.renderer.setSoft).toHaveBeenLastCalledWith(false);
    await app.maps.choose('tiles:anna,3');
    expect([app.maps.needsNames, app.maps.canSoften, app.maps.credit]).toEqual([false, true, '']);
    expect(app.renderer.setSoft).toHaveBeenLastCalledWith(true);
  });

  it('keeps your place when switching to tiles and back', async () => {
    await app.maps.choose('tiles:anna,3');
    const [x, z] = tileFrame.toMap([120, 340]);
    expect([app.goal.x, app.goal.z]).toEqual([x, z]);
    await app.maps.choose('streets');
    expect(app.goal.x).toBeCloseTo(12);
    expect(app.goal.z).toBeCloseTo(34);
    expect(app.guide.settings.style).toBe('streets');
  });

  it('keeps a tilted view on tiles, and flattens it for your own image', async () => {
    app.guide.set({ mode: '3d' });
    Object.assign(app.goal, { p: 0.98, rise: 1 });
    await app.maps.choose('tiles:anna,3');
    expect(app.maps.canTilt).toBe(true);
    expect(app.guide.settings.mode).toBe('3d');
    expect(app.goal.p).toBe(0.98);
    await app.maps.add(new File([], 'map.png'));
    expect(app.maps.canTilt).toBe(false);
    expect(app.guide.settings.mode).toBe('2d');
    expect(app.goal).toMatchObject({ p: 0, yaw: 0 });
  });

  it("leaves other people's drawings off until you ask for them", async () => {
    const lastTile = () => app.renderer.showTiles.mock.lastCall![1]({ z: 0, x: 0, y: 0 });
    await app.maps.choose('tiles:anna,3');
    expect(app.maps.hasPatches).toBe(true);
    expect(lastTile()).toBe('plain.jpg');
    app.maps.setPatches(true);
    expect(lastTile()).toBe('patched.jpg');
  });

  it('falls back to the drawn map when the tiles are gone', async () => {
    await app.maps.choose('tiles:missing');
    expect(app.maps.isDrawn).toBe(true);
    expect(app.notifier.notify).toHaveBeenCalled();
  });

  it('goes back to your tiles once they are available again', async () => {
    app.maps.setTileSets([]);
    await app.maps.choose('tiles:anna,3');
    expect(app.maps.isDrawn).toBe(true);
    await app.maps.comeBack();
    expect(app.maps.isDrawn).toBe(true);
    app.maps.setTileSets([tiles]);
    await app.maps.comeBack();
    expect(app.maps.current).toBe('tiles:anna,3');
  });

  it('returns to your tiles after a look inside, unless you picked another map', async () => {
    await app.maps.choose('tiles:anna,3');
    app.maps.stepAside();
    expect(app.maps.isDrawn).toBe(true);
    await app.maps.comeBack();
    expect(app.maps.current).toBe('tiles:anna,3');
    app.maps.stepAside();
    await app.maps.choose('streets');
    await app.maps.comeBack();
    expect(app.maps.current).toBe('streets');
  });

  it('holds pins back until an image is lined up', async () => {
    await app.maps.add(new File([], 'map.png'));
    expect(app.maps.canPlacePins).toBe(false);
    const [a, b, c] = app.maps.landmarks;
    app.maps.setPoint(a, [500, 500]);
    app.maps.setPoint(b, [600, 500]);
    expect(app.maps.setPoint(c, [5000, 400])).toBe(false);
    app.maps.setPoint(c, [500, 400]);
    expect(app.maps.canPlacePins).toBe(true);
    expect(app.guide.mapAt([50, 50])[0]).toBeCloseTo(550);
  });

  it('explains what to do with a PDF', async () => {
    app.decoder.decode.mockRejectedValueOnce(new Error('pdf'));
    await app.maps.add(new File([], 'map.pdf'));
    expect(app.notifier.notify).toHaveBeenLastCalledWith(expect.stringContaining('Preview'));
    expect(app.maps.isDrawn).toBe(true);
  });
});
