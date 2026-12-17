import { expect, it } from 'vitest';
import { pinRadius, pinSpacing } from './pin-layer';
import { SMALLEST } from './pin-sprites';

it('keeps every icon readable, from the whole state down to one street, without sudden jumps', () => {
  const zooms = Array.from({ length: 60 }, (_, i) => 4 * 0.9 ** i);
  const sizes = zooms.map((z) => pinRadius(z, false));
  expect(sizes[0]).toBeGreaterThan(SMALLEST);
  expect(sizes.at(-1)).toBe(12);
  sizes.slice(1).forEach((size, i) => {
    expect(size).toBeGreaterThanOrEqual(sizes[i]);
    expect(size - sizes[i]).toBeLessThan(0.6);
  });
});

it('gives pins more room from afar, where there are far more of them', () => {
  for (const isPhone of [false, true]) {
    expect(pinSpacing(1, isPhone)).toBeGreaterThan(pinRadius(1, isPhone) * 2);
    expect(pinSpacing(0.02, isPhone)).toBeLessThan(pinSpacing(1, isPhone) * 0.6);
  }
});
