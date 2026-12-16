import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress } from '../domain/progress';
import { BaseMaps } from './base-maps';
import { Guide } from './guide';
import type { CameraView, DecodedImage, MapRenderer } from './ports';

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
    setStyle: vi.fn(),
    showDrawn: vi.fn(),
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
    notifier,
    clock: { now: () => 1 },
    landmarks: [
      { name: 'A', game: [0, 0], hint: '' },
      { name: 'B', game: [100, 0], hint: '' },
      { name: 'C', game: [0, 100], hint: '' },
    ],
  });
  return { goal, renderer, guide, decoder, notifier, maps };
}

let app: ReturnType<typeof setUp>;
beforeEach(() => void (app = setUp()));

describe('base maps', () => {
  it('keeps your place when switching style, and remembers the style', async () => {
    await app.maps.choose('streets');
    expect([app.goal.x, app.goal.z]).toEqual([12, 34]);
    expect(app.guide.settings.style).toBe('streets');
    expect(app.maps.options.map((o) => o.id)).toEqual(['scenic', 'streets']);
  });

  it('flattens a tilted view for your own image', async () => {
    app.guide.set({ mode: '3d' });
    Object.assign(app.goal, { p: 0.98, rise: 1 });
    await app.maps.add(new File([], 'map.png'));
    expect(app.maps.isDrawn).toBe(false);
    expect(app.guide.settings.mode).toBe('2d');
    expect(app.goal).toMatchObject({ p: 0, yaw: 0 });
  });

  it('opens the drawn map when the saved one is gone', async () => {
    app.guide.set({ base: 'tiles:real' });
    await app.maps.choose('tiles:real');
    expect(app.maps.isDrawn).toBe(true);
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
