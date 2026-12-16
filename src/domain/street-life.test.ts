import { describe, expect, it } from 'vitest';
import { scaledFrame } from './frames';
import { planStreetLife } from './street-life';
import { COVER, COVER_LAYERS, EDGE_STEP, SHORE_STEP, SURFACE, SURFACE_LAYERS } from './survey-format';
import { SurveyedLand, type Survey } from './surveyed-land';

/** A seaside town: sea east of x = 900, sand from 840 to 900, a pier at 900 to 1000, and a car park inland. */
function town(): Survey {
  const base = { cell: 4, width: 300, height: 200 };
  const cover = { cell: 20, width: 60, height: 40 };
  const relief = { cell: 50, width: 24, height: 16, step: 0.1 };
  const surface = new Uint8Array(base.width * base.height * SURFACE_LAYERS);
  /** Metres inside a rectangle, as seen from its nearest side. */
  const within = (x: number, y: number, [x0, y0, x1, y1]: number[]) =>
    Math.min(x - x0, x1 - x, y - y0, y1 - y);
  for (let j = 0; j < base.height; j++)
    for (let i = 0; i < base.width; i++) {
      const [x, y] = [(i + 0.5) * 4, (j + 0.5) * 4];
      const put = (layer: number, metres: number, step = EDGE_STEP) =>
        (surface[(j * base.width + i) * SURFACE_LAYERS + layer] = Math.max(0, Math.min(255, Math.round(128 + metres / step)))); // prettier-ignore
      put(SURFACE.shore, 900 - x, SHORE_STEP);
      put(SURFACE.sand, within(x, y, [840, 0, 900, 800]));
      put(SURFACE.road, within(x, y, [0, 396, 780, 404]));
      put(SURFACE.path, within(x, y, [103, 503, 157, 557]));
      put(SURFACE.rail, within(x, y, [900, 200, 1000, 206]));
      put(SURFACE.paved, 800 - x);
    }
  const ground = new Uint8Array(cover.width * cover.height * COVER_LAYERS);
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 40; i++) ground[(j * 60 + i) * COVER_LAYERS + COVER.urban] = 255;
  return {
    info: { corner: [0, 800], base, cover, relief, levels: [], helipads: [], roofs: [] },
    base: surface,
    cover: ground,
    relief: new Uint16Array(relief.width * relief.height).fill(50),
    lines: [{ kind: 'main', width: 8, points: [[10, 400], [770, 400]], halves: [4, 4], gaps: [0, 0] }], // prettier-ignore
    buildings: [],
  };
}

describe('street life', () => {
  const frame = scaledFrame([0, 0], [0, 0], 0.0725);
  const land = new SurveyedLand(town(), frame, 0.0725, {});
  const { lamps, parked, moored, umbrellas, planes } = planStreetLife(land);
  const game = (f: { x: number; y: number }) => frame.toGame([f.x, f.y]);

  it('lights the road from beside it', () => {
    expect(lamps.length).toBeGreaterThan(12);
    for (const lamp of lamps) expect(Math.abs(game(lamp)[1] - 400)).toBeGreaterThan(3.9);
  });

  it('parks cars by the kerb and along the edges of the car park, not in the middle of the road', () => {
    const inLot = parked.filter((f) => game(f)[1] < 310);
    expect(inLot.length).toBeGreaterThan(10);
    for (const car of parked) expect(Math.abs(game(car)[1] - 400)).toBeGreaterThan(2);
  });

  it('ties boats up by the pier and opens umbrellas on the sand', () => {
    expect(moored.length).toBeGreaterThan(3);
    for (const boat of moored) expect(game(boat)[0]).toBeGreaterThan(904);
    expect(umbrellas.length).toBeGreaterThan(10);
    for (const u of umbrellas) {
      expect(game(u)[0]).toBeGreaterThan(838);
      expect(game(u)[0]).toBeLessThan(895);
    }
    expect(planes).toEqual([]);
  });
});
