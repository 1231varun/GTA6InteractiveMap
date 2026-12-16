import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../../src/domain/geometry';
import { STROKE, StrokeIndex, cleanEdge, resample, strokeOf } from './strokes';

/** A road 5 cells wide along a gentle curve, with a street joining from the north at x = 60. */
const centre = (x: number) => 40 + 9 * Math.sin(x / 38);
const isRoad = (x: number, y: number) => {
  // The picture is made of whole cells, so its edges are stairs.
  const [cx, cy] = [Math.floor(x) + 0.5, Math.floor(y) + 0.5];
  return (Math.abs(cy - centre(cx)) < 2.5 && cx > 0 && cx < 160) || (Math.abs(cx - 60) < 2.5 && cy < centre(60) && cy > 0);
}; // prettier-ignore
const roughLine = Array.from({ length: 150 }, (_, i): Vec2 => [i + 5, Math.round(centre(i + 5) + (i % 7 < 3 ? 0.8 : -0.4) - (Math.abs(i - 55) < 5 ? 1.5 : 0))]); // prettier-ignore

describe('road strokes', () => {
  const { points, half } = strokeOf(roughLine, isRoad, 5);

  it('finds the true centre of a road from a rough trace, straight through a junction', () => {
    const inner = points.filter(([x]) => x > 14 && x < 146);
    expect(inner.length).toBeGreaterThan(50);
    for (const [x, y] of inner) expect(Math.abs(y - centre(x))).toBeLessThan(0.55);
  });
  it('has no wobble: the direction changes slowly and evenly', () => {
    for (let i = 8; i + 8 < points.length; i++) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
      expect(Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1])).toBeLessThan(0.12);
    }
  });
  it('measures the width, also where a street joins', () => {
    for (const h of half.slice(6, -6)) expect(Math.abs(h - 2.5)).toBeLessThan(0.3);
  });
  it('works out the width by itself when the first guess is far off', () => {
    for (const guess of [2, 9]) {
      const found = strokeOf(roughLine, isRoad, guess);
      for (const h of found.half.slice(6, -6)) expect(Math.abs(h - 2.5)).toBeLessThan(0.4);
      const inner = found.points.filter(([x]) => x > 14 && x < 146);
      for (const [x, y] of inner) expect(Math.abs(y - centre(x))).toBeLessThan(0.6);
    }
  });
  it('keeps a real corner', () => {
    const isCorner = (x: number, y: number) => (Math.abs(y - 20) < 3 && x < 63 && x > 0) || (Math.abs(x - 60) < 3 && y > 17 && y < 90); // prettier-ignore
    const line = [...Array.from({ length: 58 }, (_, i): Vec2 => [i + 2, 20]), ...Array.from({ length: 66 }, (_, i): Vec2 => [60, 21 + i])]; // prettier-ignore
    const bend = strokeOf(line, isCorner, 6).points;
    const nearest = Math.min(...bend.map(([x, y]) => Math.hypot(x - 60, y - 20)));
    expect(nearest).toBeLessThan(3);
  });
});

it('spaces a line out evenly and keeps its ends', () => {
  const even = resample([[0, 0], [3, 0], [3, 7.2]], 2); // prettier-ignore
  expect(even[0]).toEqual([0, 0]);
  expect(even[even.length - 1]).toEqual([3, 7.2]);
  expect(even[2][1]).toBeCloseTo(1);
  expect(resample([[0, 0], [0.5, 0]], 2)).toEqual([[0, 0], [0.5, 0]]); // prettier-ignore
});

it('draws strokes as distances, and trusts them only where the picture agrees', () => {
  const index = new StrokeIndex(Float32Array.from([2, 10, 3, 30, 10, 3, 0, 20, 2, 4, 20, 30, 4, 1]));
  const field = index.field(0, 0, 64, 2, [STROKE.street, STROKE.highway]);
  const at = (x: number, y: number) => field[y * 2 * 64 + x * 2];
  expect(at(10, 10)).toBeCloseTo(2.75, 1);
  expect(at(10, 14)).toBeCloseTo(-1.25, 1);
  expect(index.field(0, 0, 64, 2, [STROKE.highway])[20 * 64 + 20]).toBeLessThan(0);
  const mixed = cleanEdge(Float32Array.from([1.3, 5, -2]), Float32Array.from([1, 1, -Infinity]), [1, 2]);
  expect([...mixed].map((v) => +v.toFixed(2))).toEqual([1, 5, -2]);
});
