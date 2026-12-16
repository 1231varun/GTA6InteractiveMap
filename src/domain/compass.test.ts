import { expect, it } from 'vitest';
import { offsetBetween, roughDistance } from './compass';

it('reads directions the way the game map does, with north up', () => {
  const from = (x: number, y: number) => offsetBetween([0, 0], [x, y]).direction;
  expect([from(0, 5), from(5, 5), from(5, 0), from(0, -5), from(-5, -5), from(-5, 0), from(-5, 5)]).toEqual([
    'north', 'north-east', 'east', 'south', 'south-west', 'west', 'north-west',
  ]); // prettier-ignore
  expect(offsetBetween([100, 100], [103, 104]).metres).toBe(5);
});

it('rounds distances to something a diver can use', () => {
  expect([3, 38, 834, 1625].map(roughDistance)).toEqual(['3 m', '40 m', '830 m', '1.6 km']);
});
