import { describe, expect, it } from 'vitest';
import { findSheet, tileBounds, tileKey, tilesFor, tilesNear, type GroundView, type TileSet } from './tiles';

const set: TileSet = {
  id: 'test',
  name: 'Test',
  patches: new Map(),
  ranges: Object.fromEntries(
    [0, 1, 2, 3, 4, 5, 6].map((z) => [z, { x0: 0, y0: 0, x1: 2 ** z - 1, y1: 2 ** z - 1 }]),
  ),
};
/** Looking straight down on a square around a spot. */
const above = (X: number, Y: number, reach: number, unitsPerPixel: number): GroundView => ({
  isVisible: ({ corner: [x, y], size }) =>
    x < X + reach && x + size > X - reach && y > Y - reach && y - size < Y + reach,
  unitsPerPixel: () => unitsPerPixel,
});
const deepest = (view: GroundView, tiles = set) => Math.max(...tilesFor(view, tiles).map((t) => t.z));

describe('tiles', () => {
  it('shows one tile pixel per game unit at level five', () =>
    expect(deepest(above(100, 100, 50, 1))).toBe(5));

  it('never shows a tile blurrier than the screen, until there is nothing sharper', () => {
    expect(deepest(above(100, 100, 50, 0.9))).toBe(6);
    expect(deepest(above(100, 100, 50, 0.001))).toBe(6);
    expect(deepest(above(0, 0, 9999, 9999))).toBe(0);
  });

  it('puts the origin at the corner of four tiles', () => {
    expect(tileBounds({ z: 1, x: 1, y: 1 })).toEqual({ corner: [0, 0], size: 16384 });
  });

  it('lists coarse tiles before the sharper ones that cover them', () => {
    const tiles = tilesFor(above(0, 0, 100, 1), set);
    expect(tiles.filter((t) => t.z === 5)).toHaveLength(4);
    const order = tiles.map((t) => t.z);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const listed = new Set(tiles.map(tileKey));
    for (const { z, x, y } of tiles)
      if (z) expect(listed.has(tileKey({ z: z - 1, x: x >> 1, y: y >> 1 }))).toBe(true);
  });

  it('follows a map with its own square of the world and smaller pictures', () => {
    const grid = { corner: [-15872, 13312] as const, size: 24576, pixels: 256 };
    expect(tileBounds({ z: 1, x: 1, y: 1 }, grid)).toEqual({ corner: [-3584, 1024], size: 12288 });
    // A quarter of the width needs two more levels to look as sharp.
    const view = above(100, 100, 50, 3);
    expect(deepest(view, { ...set, grid })).toBe(
      deepest(view, { ...set, grid: { ...grid, pixels: 1024 } }) + 2,
    );
  });

  it('spends detail on near ground when the view is tilted', () => {
    const tilted: GroundView = {
      isVisible: () => true,
      unitsPerPixel: ({ corner: [x, y], size }) =>
        0.5 + Math.hypot(Math.max(x, -x - size, 0), Math.max(-y, y - size, 0)) / 500,
    };
    const tiles = tilesFor(tilted, set);
    expect(Math.max(...tiles.map((t) => t.z))).toBe(6);
    expect(tiles.length).toBeLessThan(200);
  });

  it('respects the edges of the tile set', () => {
    const small = { ...set, ranges: { ...set.ranges, 1: { x0: 0, x1: 0, y0: 0, y1: 0 } } };
    const tiles = tilesFor(above(0, 0, 20000, 4), small);
    expect(tiles.filter((t) => t.z === 1)).toHaveLength(1);
    expect(tiles.filter((t) => t.z === 2)).toHaveLength(4);
  });

  it('finds nearby tiles at one level, nearest first', () => {
    const view: GroundView = {
      isVisible: () => true,
      unitsPerPixel: ({ corner: [x, y], size }) => Math.hypot(x + size / 2 - 500, y - size / 2 - 500),
    };
    const tiles = tilesNear(view, set, 4, 3000);
    expect(tiles[0]).toEqual({ z: 4, x: 8, y: 7 });
    expect(tiles.length).toBeLessThan(12);
  });
});

it('finds where the map stops and what colour the sea is there', () => {
  const size = 64;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 10; y < 50; y++)
    for (let x = 0; x < 40; x++) pixels.set([40, 90, 160, 255], (y * size + x) * 4);
  const sheet = findSheet(pixels, size);
  expect(sheet.x0).toBe(0);
  expect(sheet.x1).toBeCloseTo(39 / 64);
  expect(sheet.y0).toBeCloseTo(11 / 64);
  expect(sheet.y1).toBeCloseTo(49 / 64);
  expect(sheet.edge.map((v) => Math.round(v * 255))).toEqual([40, 90, 160]);
});
