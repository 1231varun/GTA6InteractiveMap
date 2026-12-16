import { expect, it } from 'vitest';
import { guessHeight } from './skyline';

const downtown = [{ name: 'Downtown', x: 0, y: 0, radius: 40, height: 12 }];

it('raises towers downtown and keeps homes and sheds low', () => {
  const tower = guessHeight(1600, [0, 0], downtown, 0.9);
  expect(tower).toBeGreaterThan(80);
  expect(tower).toBeLessThan(220);
  expect(guessHeight(1600, [500, 500], downtown, 0.9)).toBeLessThan(16);
  expect(guessHeight(120, [0, 0], downtown, 0.9)).toBeLessThan(8);
  expect(guessHeight(30000, [0, 0], downtown, 0.9)).toBeLessThan(25);
});
