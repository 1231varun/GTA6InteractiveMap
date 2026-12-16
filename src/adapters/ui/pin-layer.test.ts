import { expect, it } from 'vitest';
import { pinRadius } from './pin-layer';

it('draws small drops from afar and readable icons up close, without sudden jumps', () => {
  const zooms = Array.from({ length: 60 }, (_, i) => 4 * 0.9 ** i);
  const sizes = zooms.map((z) => pinRadius(z, false));
  expect(sizes[0]).toBe(5);
  expect(sizes.at(-1)).toBe(12);
  sizes.slice(1).forEach((size, i) => {
    expect(size).toBeGreaterThanOrEqual(sizes[i]);
    expect(size - sizes[i]).toBeLessThan(0.6);
  });
});
