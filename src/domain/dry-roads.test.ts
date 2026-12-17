import { describe, expect, it } from 'vitest';
import { dryRoads } from './dry-roads';
import { SURFACE, SURFACE_LAYERS } from './survey-format';

/** Each letter is a square metre: water, a road over water, road, paving or grass. */
function survey(rows: string[]) {
  const width = rows[0].length;
  const layers = new Uint8Array(width * rows.length * SURFACE_LAYERS).fill(60);
  [...rows.join('')].forEach((letter, i) => {
    const at = i * SURFACE_LAYERS;
    layers[at + SURFACE.shore] = letter === '~' || letter === 'w' ? 100 : 160;
    if (letter === 'r' || letter === 'w') layers[at + SURFACE.road] = 140;
    if (letter === 'r' || letter === 'p') layers[at + SURFACE.paved] = 140;
  });
  const isWater = (x: number, y: number) => layers[(y * width + x) * SURFACE_LAYERS + SURFACE.shore] < 128;
  return { layers, width, isWater };
}

describe('dry roads', () => {
  it('turns a puddle at the end of a road back into road', () => {
    const { layers, width, isWater } = survey(['pppppp', 'rrr~~p', 'rrr~~p', 'pppppp']);
    expect(dryRoads(layers, width, 1)).toBeGreaterThan(0);
    expect(isWater(3, 1)).toBe(false);
    expect(layers[(width + 3) * SURFACE_LAYERS + SURFACE.road]).toBeGreaterThan(128);
  });

  it('keeps garden pools, ponds beside a road and anything large', () => {
    const pool = survey(['pppp', 'p~~p', 'pppp']);
    const pond = survey(['rrrr', 'g~~g', 'g~~g', 'gggg']);
    expect(dryRoads(pool.layers, pool.width, 1)).toBe(0);
    expect(dryRoads(pond.layers, pond.width, 1)).toBe(0);
    const lake = survey(['rrrr', 'r~~r', 'rrrr']);
    expect(dryRoads(lake.layers, lake.width, 30)).toBe(2);
    const river = survey(['rrrrrrrrrr', '~~~~~~~~~~', 'rrrrrrrrrr']);
    expect(dryRoads(river.layers, river.width, 20)).toBe(0);
  });

  it('dries a road on land that leads up to a bridge, and leaves the bridge over the water', () => {
    const rows = ['gggggggg~~~~~~~~', 'gggggggg~~~~~~~~', 'wwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwww', 'gggggggg~~~~~~~~', 'gggggggg~~~~~~~~']; // prettier-ignore
    const { layers, width, isWater } = survey(rows);
    dryRoads(layers, width, 1);
    for (const x of [0, 3, 6]) expect(isWater(x, 2), `${x}`).toBe(false);
    for (const x of [9, 12, 15]) expect(isWater(x, 2), `${x}`).toBe(true);
  });
});
