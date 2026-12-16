import { describe, expect, it } from 'vitest';
import type { Road, RoadClass } from './landform';
import { lanesAt, paintRoad } from './road-markings';

const straight = (roadClass: RoadClass, half: number, median = 0): Road => {
  const deck = Array.from({ length: 41 }, (_, i): [number, number, number] => [i * 0.45, 0, 0.03]);
  return { roadClass, points: [[0, 0], [18, 0]], deck, halfWidth: half, widths: deck.map(() => half), medians: deck.map(() => median) }; // prettier-ignore
};
const open = { isJunction: () => false, isTown: () => false, isEdge: () => true };

describe('road markings', () => {
  it('gives a highway two sides of three lanes, with yellow on the inside and white on the outside', () => {
    const road = straight(0, 0.98, 0.06);
    expect(lanesAt(road, 5)).toMatchObject({ lanes: 3, isOneWay: false });
    const stripes = paintRoad(road, open);
    const solid = stripes.filter((s) => s.share === 1);
    for (const { paint, start } of solid) expect(Math.abs(start) < 0.5).toBe(paint === 'yellow');
    // Two dashed lines on each side.
    expect(stripes.filter((s) => s.share < 1 && s.from === 10)).toHaveLength(4);
    // A straight road needs few pieces.
    expect(solid.length).toBeLessThan(30);
  });

  it('treats a highway without a median as a one-way ramp', () => {
    expect(lanesAt(straight(0, 0.3), 5)).toMatchObject({ isOneWay: true, lanes: 2 });
  });

  it('paints nothing through a junction, and a crossing in front of it in town', () => {
    const isJunction = (i: number) => i >= 18 && i <= 22;
    const stripes = paintRoad(straight(1, 0.5), { ...open, isJunction, isTown: () => true });
    for (const { from, to } of stripes) expect(to < 18 || from > 22).toBe(true);
    expect(stripes.filter((s) => s.width > 0.03 && s.from === 16).length).toBeGreaterThan(8);
    expect(stripes.filter((s) => s.width > 0.03 && s.from === 5)).toHaveLength(0);
  });

  it('leaves out the edge line where another road joins', () => {
    const road = straight(1, 0.5);
    const isEdge = (_: number, side: number) => side > 0;
    const white = paintRoad(road, { ...open, isEdge }).filter((s) => s.paint === 'white' && s.share === 1);
    expect(white.length).toBeGreaterThan(0);
    for (const { start } of white) expect(start).toBeGreaterThan(0);
  });

  it('follows a bend closely', () => {
    const road = straight(1, 0.4);
    road.deck = road.deck.map((_, i) => [Math.cos(i / 12) * 5.4, Math.sin(i / 12) * 5.4, 0.03]);
    const yellow = paintRoad(road, open).filter((s) => s.paint === 'yellow');
    expect(Math.max(...yellow.map((s) => s.to - s.from))).toBeLessThan(3);
  });
});
