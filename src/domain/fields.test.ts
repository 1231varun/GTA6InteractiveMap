import { expect, it } from 'vitest';
import { FIELD, fieldCentre, hedgeAt, hedgerows } from './fields';

const spots = Array.from({ length: 400 }, (_, i) => [(i * 37.7) % 900, ((i * 53.3) % 1200) - 90] as const);

it('gives every spot in a field the same centre', () => {
  for (const [x, y] of spots) {
    const centre = fieldCentre(x, y);
    expect(fieldCentre(...centre)[0]).toBeCloseTo(centre[0]);
    expect(fieldCentre(...centre)[1]).toBeCloseTo(centre[1]);
    expect(hedgeAt(...centre)).toBeCloseTo(FIELD.depth / 2);
    expect(Math.hypot(x - centre[0], y - centre[1])).toBeLessThanOrEqual(
      Math.hypot(FIELD.width, FIELD.depth) / 2 + 1e-6,
    );
  }
});

it('plants hedges exactly on the edges of fields', () => {
  const hedge = [...hedgerows(100, 100, 200, 200, 1.5)];
  expect(hedge.length).toBeGreaterThan(800);
  for (const [x, y] of hedge) expect(Math.abs(hedgeAt(x, y))).toBeLessThan(1e-6);
});
