import { describe, expect, it } from 'vitest';
import { clearPlatforms } from './platforms';
import { COVER_LAYERS, SURFACE, SURFACE_LAYERS } from './survey-format';
import type { Survey } from './surveyed-land';

/** Open sea with a coast in the west, a jetty post, a sandbar and a wreck, at 6 m to a cell. */
function sea() {
  const [width, height] = [96, 64];
  const base = new Uint8Array(width * height * SURFACE_LAYERS);
  const put = (x: number, y: number, layer: number, value = 140) => (base[(y * width + x) * SURFACE_LAYERS + layer] = value); // prettier-ignore
  for (let y = 0; y < height; y++) for (let x = 0; x < 12; x++) put(x, y, SURFACE.shore);
  for (const layer of [SURFACE.shore, SURFACE.paved]) put(50, 20, layer);
  for (const layer of [SURFACE.shore, SURFACE.sand]) put(50, 50, layer);
  for (const layer of [SURFACE.shore, SURFACE.building]) for (let x = 78; x < 84; x++) for (let y = 30; y < 36; y++) put(x, y, layer); // prettier-ignore
  const info = { corner: [0, 0], base: { cell: 6, width, height }, cover: { cell: 24, width: 24, height: 16 }, relief: { cell: 24, width: 24, height: 16, step: 0.1 }, levels: [], helipads: [], roofs: [] } as unknown as Survey['info']; // prettier-ignore
  const survey: Survey = { info, base, cover: new Uint8Array(24 * 16 * COVER_LAYERS), relief: new Uint16Array(24 * 16), lines: [], buildings: [] }; // prettier-ignore
  const at = (x: number, y: number, layer = 0) => base[(y * width + x) * SURFACE_LAYERS + layer];
  return { survey, at };
}

describe('things in the sea that are not land', () => {
  it('takes a post out of the sea, with the shallows around it', () => {
    const { survey, at } = sea();
    const cleared = clearPlatforms(survey);
    expect(at(50, 20)).toBe(0);
    expect(at(54, 20)).toBe(0);
    expect(cleared[5 * 24 + 12]).toBe(1);
  });

  it('keeps the coast and a real sandbar', () => {
    const { survey, at } = sea();
    clearPlatforms(survey);
    expect(at(5, 20)).toBeGreaterThan(128);
    expect(at(50, 50)).toBeGreaterThan(128);
    expect(at(80, 33)).toBeGreaterThan(128);
  });

  it('leaves nothing at a named spot', () => {
    const { survey, at } = sea();
    clearPlatforms(survey, [{ game: [81 * 6, -33 * 6], reach: 40 }]);
    expect(at(80, 33)).toBe(0);
    expect(at(80, 33, SURFACE.building)).toBe(0);
  });
});
