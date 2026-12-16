import { expect, it } from 'vitest';
import { heightOn, sampleGround } from './ground-grid';

it('reads heights off the same triangles the ground is drawn with', () => {
  const grid = sampleGround({ x0: 10, y0: 20, x1: 14, y1: 24 }, 2, (x, y) => (x === 12 && y === 22 ? 8 : 0));
  expect([grid.columns, grid.rows]).toEqual([3, 3]);
  expect(heightOn(grid, 12, 22)).toBeCloseTo(8);
  expect(heightOn(grid, 11, 22)).toBeCloseTo(4);
  // The diagonal runs from top right to bottom left, so this spot lies on a triangle that never touches the peak.
  expect(heightOn(grid, 10.5, 20.5)).toBe(0);
  expect(heightOn(grid, 11.5, 21.5)).toBeCloseTo(4);
  expect(heightOn(grid, -50, 900)).toBe(0);
});
