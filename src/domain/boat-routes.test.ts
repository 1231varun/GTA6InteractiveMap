import { expect, it } from 'vitest';
import { planBoatRoutes } from './boat-routes';

it('keeps boats afloat and at a steady distance around an island', () => {
  const island = { shoreAt: (x: number, y: number) => 20 - Math.hypot(x, y) };
  const routes = planBoatRoutes(island, { x0: -40, y0: -40, x1: 40, y1: 40 }, 5);
  expect(routes).toHaveLength(5);
  for (const route of routes) {
    const offshore = route.map(([x, y]) => island.shoreAt(x, y));
    expect(Math.max(...offshore)).toBeLessThan(-0.9);
    expect(Math.max(...offshore) - Math.min(...offshore)).toBeLessThan(0.6);
  }
});

it('gives up where there is no coast to follow', () => {
  expect(planBoatRoutes({ shoreAt: () => -5 }, { x0: 0, y0: 0, x1: 9, y1: 9 }, 3)).toEqual([]);
});
