import { describe, expect, it } from 'vitest';
import { scaledFrame } from './frames';
import type { Pin } from './pins';
import { COVER, COVER_LAYERS, SURFACE, SURFACE_LAYERS } from './survey-format';
import { footingOf, openBuildings } from './survey-sites';
import { plantTrees } from './survey-trees';
import { SurveyedLand, type Survey } from './surveyed-land';

/** A pond in the north-east, 60 m across. */
const isPond = (i: number, j: number) => i >= 84 && i < 90 && j >= 10 && j < 16;
/** A square kilometre: sea in the west, land in the east from x = 500, woods in its southern half. */
function survey(): Survey {
  const base = { cell: 10, width: 100, height: 100 };
  const cover = { cell: 25, width: 40, height: 40 };
  const relief = { cell: 50, width: 20, height: 20, step: 0.1 };
  const surface = new Uint8Array(base.width * base.height * SURFACE_LAYERS);
  for (let j = 0; j < base.height; j++)
    for (let i = 0; i < base.width; i++)
      surface[(j * base.width + i) * SURFACE_LAYERS + SURFACE.shore] = isPond(i, j) ? 100 : Math.max(0, Math.min(255, 128 + ((i + 0.5) * 10 - 500) / 0.5)); // prettier-ignore
  const ground = new Uint8Array(cover.width * cover.height * COVER_LAYERS);
  for (let j = 20; j < 40; j++)
    for (let i = 20; i < 40; i++) ground[(j * cover.width + i) * COVER_LAYERS + COVER.forest] = 255;
  return {
    info: { corner: [0, 1000], base, cover, relief, levels: [], helipads: [], roofs: [] },
    base: surface,
    cover: ground,
    // Zero only at sea. A pond on the land keeps its height.
    relief: Uint16Array.from({ length: relief.width * relief.height }, (_, i) => (i % relief.width < 10 ? 0 : 400)), // prettier-ignore
    lines: [{ kind: 'highway', width: 24, points: [[100, 500], [900, 500]], halves: [12, 12], gaps: [1, 1] }], // prettier-ignore
    buildings: [],
  };
}
const frame = scaledFrame([0, 0], [0, 0], 0.1);
const land = new SurveyedLand(survey(), frame, 0.1, {});
const at = (X: number, Y: number) => frame.toMap([X, Y]);

describe('measured land', () => {
  it('knows how far the shore is, near and far', () => {
    expect(land.shoreAt(...at(530, 400))).toBeCloseTo(3, 0);
    expect(land.shoreAt(...at(480, 400))).toBeCloseTo(-2, 0);
    expect(land.shoreAt(...at(900, 400))).toBeGreaterThan(35);
    expect(land.shoreAt(...at(100, 400))).toBeLessThan(-35);
  });

  it('is flat at sea, has hills on land, and never moves a pin', () => {
    expect(land.heightAt(...at(200, 700))).toBe(0);
    expect(land.heightAt(...at(800, 800))).toBeGreaterThan(3);
    expect(land.ashore(12.5, -3)).toEqual([12.5, -3]);
  });

  it('leaves a pond up in the hills where it is', () => {
    const pond = at(870, 870);
    expect(land.shoreAt(...pond)).toBeLessThan(0);
    expect(land.heightAt(...pond)).toBeGreaterThan(3);
  });

  it('carries a highway over the water on a bridge that meets the road at both ends', () => {
    expect(land.roads).toHaveLength(1);
    expect(land.bridges).toHaveLength(1);
    const { deck } = land.bridges[0];
    const top = Math.max(...deck.slice(0, 30).map((p) => p[2]));
    expect(top).toBeGreaterThan(0.5);
    const road = land.roads[0].deck;
    road.slice(1).forEach((p, i) => expect(Math.abs(p[2] - road[i][2])).toBeLessThan(0.45));
  });

  it('plants trees in the woods and none in the sea or on the open ground', () => {
    const trees = plantTrees(land, 5000);
    expect(trees.length).toBeGreaterThan(200);
    for (const { x, y } of trees) {
      const [X, Y] = frame.toGame([x, y]);
      expect(X).toBeGreaterThan(500);
      expect(Y).toBeLessThan(520);
    }
    expect(plantTrees(land, 50).length).toBeLessThan(90);
  });
});

describe('places you can enter', () => {
  const pin = (id: string, x: number, y: number): Pin => ({
    id, cat: 'bank', name: id, x, y, place: '', description: '', steps: [], sources: [],
  }); // prettier-ignore
  const square = (x: number, y: number, size: number) =>
    footingOf([[x, y], [x + size, y], [x + size, y + size], [x, y + size]]); // prettier-ignore

  it('replaces a small building, and opens beside one that is too big to replace', () => {
    const pins = [pin('corner', 1, 1), pin('mall', 22, 25)];
    const { sites, replaced } = openBuildings(pins, [square(0, 0, 2), square(20, 20, 10)]);
    expect([...replaced]).toEqual([0]);
    expect([sites[0].x, sites[0].y]).toEqual([1, 1]);
    // It takes the place of the whole building, so it should be about as big.
    expect(sites[0].scale).toBe(0.8);
    expect(sites[1].x).toBeLessThan(20);
    // The pin itself stays exactly where it was.
    expect([pins[1].x, pins[1].y]).toEqual([22, 25]);
  });
});
