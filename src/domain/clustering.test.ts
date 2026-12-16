import { expect, it } from 'vitest';
import { stack } from './clustering';
import type { Vec2 } from './geometry';

const many: Vec2[] = Array.from({ length: 5000 }, (_, i) => [(i * 37) % 991, (i * 91) % 1277]);

it('stacks close points, separates far ones and loses nothing', () => {
  const points: Vec2[] = [[0, 0], [1, 0], [0, 1], [50, 50]]; // prettier-ignore
  expect(stack(points, (p) => p, 5).map((s) => s.items.length)).toEqual([3, 1]);
  expect(stack(many, (p) => p, 30).reduce((n, s) => n + s.items.length, 0)).toBe(5000);
});

it('keeps every stack exactly on a real point, however far you zoom out', () => {
  for (const radius of [1, 12, 80, 400])
    for (const { x, y, items } of stack(many, (p) => p, radius)) expect([x, y]).toEqual(items[0]);
});

it('joins the nearest stack, so a pin is never counted further away than it needs to be', () => {
  const points: Vec2[] = [[0, 0], [9, 0], [6, 0]]; // prettier-ignore
  expect(stack(points, (p) => p, 8).map((s) => s.items)).toEqual([[[0, 0]], [[9, 0], [6, 0]]]); // prettier-ignore
});
