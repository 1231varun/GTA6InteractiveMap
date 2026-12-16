import { describe, expect, it } from 'vitest';
import { PLACES } from '../data/places';
import { KEY_LENTO_LANDMARKS } from '../data/landmarks';
import type { Vec2 } from './geometry';
import { createProjection } from './projection';

const controls = [
  ...Object.values(PLACES).flatMap((p) => (p.g ? [{ game: p.g, map: [p.x, p.y] as Vec2 }] : [])),
  ...KEY_LENTO_LANDMARKS,
];
const projection = createProjection(controls);

describe('projection', () => {
  it('puts known places where they are drawn', () => {
    for (const { game, map } of controls) {
      const [x, y] = projection.toMap(game);
      expect(Math.hypot(x - map[0], y - map[1])).toBeLessThan(4);
    }
  });

  it('goes to the map and back', () => {
    for (const { map } of controls) {
      const [x, y] = projection.toMap(projection.toGame(map));
      expect(Math.hypot(x - map[0], y - map[1])).toBeLessThan(0.01);
    }
  });

  it('never folds, so neighbours stay in the right order', () => {
    for (const { game } of controls) {
      const [a, b, c] = [game, [game[0] + 20, game[1]], [game[0], game[1] + 20]].map((g) =>
        projection.toMap(g as Vec2),
      );
      expect((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])).toBeLessThan(0);
    }
  });
});
