import { describe, expect, it } from 'vitest';
import { bridgeGaps, closeGaps, distanceTo, eachPatch, joinStraight, shareAround, signedDistance, simplify, soften, squareUp, steady, thin, traceNetwork } from './raster'; // prettier-ignore

const draw = (text: string) => {
  const rows = text.trim().split('\n').map((r) => r.trim()); // prettier-ignore
  return { width: rows[0].length, mask: Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0)) };
};
const block = (w: number, h: number, isIn: (x: number, y: number) => boolean) =>
  Uint8Array.from({ length: w * h }, (_, i) => (isIn(i % w, Math.floor(i / w)) ? 1 : 0));

describe('survey measuring', () => {
  it('measures the exact distance to the nearest marked cell', () => {
    const mask = block(40, 30, (x, y) => (x === 7 && y === 5) || (x === 31 && y === 22));
    const d = distanceTo(mask, 40);
    for (const [x, y] of [
      [7, 5],
      [10, 9],
      [39, 29],
      [0, 0],
      [20, 14],
    ])
      // prettier-ignore
      expect(d[y * 40 + x]).toBeCloseTo(Math.min(Math.hypot(x - 7, y - 5), Math.hypot(x - 31, y - 22)), 4);
    expect(distanceTo(new Uint8Array(9), 3).every((v) => v === Infinity)).toBe(true);
  });

  it('is positive inside a shape, negative outside, and zero at the edge', () => {
    const d = signedDistance(
      block(20, 20, (x) => x >= 10),
      20,
    );
    expect([d[5 * 20 + 9], d[5 * 20 + 10], d[5 * 20 + 13], d[5 * 20 + 6]]).toEqual([-0.5, 0.5, 3.5, -3.5]);
    const soft = soften(d, 20, 2);
    expect(soft[5 * 20 + 13]).toBeCloseTo(3.5);
  });

  it('knows how much of the surroundings is marked', () => {
    const share = shareAround(
      block(21, 21, (x) => x < 10),
      21,
      2,
    );
    expect(share[10 * 21 + 5]).toBeCloseTo(1);
    expect(share[10 * 21 + 9]).toBeCloseTo(0.6);
    expect(share[10 * 21 + 15]).toBe(0);
  });

  it('keeps patches that touch at a corner together', () => {
    const { mask, width } = draw(`
      ##...
      ..#..
      .....
      ...##`);
    const sizes: number[] = [];
    eachPatch(mask, width, (cells) => sizes.push(cells.length));
    expect(sizes).toEqual([3, 2]);
  });

  it('finds the streets of a crossroads and joins the ones that run straight on', () => {
    const roads = block(80, 80, (x, y) => (x >= 38 && x < 43 && y > 3 && y < 76) || (y >= 38 && y < 43 && x > 3 && x < 76)); // prettier-ignore
    const network = traceNetwork(thin(roads, 80), 80, 6);
    expect(network).toHaveLength(4);
    const streets = joinStraight(network.map((line) => ({ ...line, group: 0 })));
    expect(streets).toHaveLength(2);
    for (const { points } of streets) expect(points.length).toBeGreaterThan(60);
    const split = joinStraight(network.map((line, i) => ({ ...line, group: i })));
    expect(split).toHaveLength(4);
  });

  it('finds a ring road that meets nothing', () => {
    const ring = block(60, 60, (x, y) => Math.abs(Math.hypot(x - 30, y - 30) - 20) < 2);
    const network = traceNetwork(thin(ring, 60), 60, 6);
    expect(network.length).toBeGreaterThan(0);
    expect(network.reduce((sum, l) => sum + l.points.length, 0)).toBeGreaterThan(80);
  });

  it('carries a street on under a highway, but not into a street that points elsewhere', () => {
    const line = (points: [number, number][], from: number, to: number) => ({ points, from, to });
    const [west, east] = [line([[0, 10], [5, 10], [10, 10]], 1, 2), line([[24, 11], [30, 11], [40, 11]], 3, 4)]; // prettier-ignore
    const links = bridgeGaps([west, east], 20);
    expect(links).toHaveLength(3);
    expect(links[2]).toMatchObject({ points: [[10, 10], [24, 11]], from: 2, to: 3 }); // prettier-ignore
    const away = line([[24, 30], [30, 40], [36, 50]], 5, 6); // prettier-ignore
    expect(bridgeGaps([west, away], 40)).toHaveLength(2);
    expect(bridgeGaps([west, east], 10)).toHaveLength(2);
  });

  it('closes narrow gaps and steadies a jittery line', () => {
    const twin = block(30, 30, (x, y) => y > 4 && y < 25 && ((x > 8 && x < 13) || (x > 13 && x < 18)));
    expect(closeGaps(twin, 30, 2)[15 * 30 + 13]).toBe(1);
    const line = steady(Array.from({ length: 20 }, (_, i): [number, number] => [i, i % 2]), 6); // prettier-ignore
    expect(line[0]).toEqual([0, 0]);
    expect(line[10][1]).toBeCloseTo(0.5, 1);
  });

  it('squares up a wobbly building and leaves a round one alone', () => {
    const turn = 0.3;
    const at = (x: number, y: number): [number, number] => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]; // prettier-ignore
    const square = squareUp([at(0, 0.4), at(20.4, -0.3), at(19.7, 12.2), at(0.3, 11.8)]);
    expect(square).toHaveLength(4);
    square.forEach((a, i) => {
      const [b, c] = [square[(i + 1) % 4], square[(i + 2) % 4]];
      const bend = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
      expect(Math.abs(bend)).toBeLessThan(0.01);
    });
    const round = Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i / 1.91) * 20, Math.sin(i / 1.91) * 20]); // prettier-ignore
    const kept = squareUp(round);
    const widths = kept.map((p) => Math.hypot(p[0], p[1]));
    expect(Math.min(...widths)).toBeGreaterThan(15);
  });

  it('drops points along a straight line but keeps corners', () => {
    expect(simplify([[0, 0], [1, 0.1], [2, 0], [5, 0], [5, 5]], 0.5)).toEqual([[0, 0], [5, 0], [5, 5]]); // prettier-ignore
  });
});
