import { expect, it } from 'vitest';
import { byKind, stack } from './clustering';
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

it('puts the most common kind first, and keeps the order when two are as common', () => {
  const kinds = byKind(['gun', 'card', 'safe', 'card', 'safe'], (s) => s);
  expect(kinds.map(([kind, items]) => [kind, items.length])).toEqual([['card', 2], ['safe', 2], ['gun', 1]]); // prettier-ignore
});
