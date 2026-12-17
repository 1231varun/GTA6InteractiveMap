import { expect, it } from 'vitest';
import { ghostsAmong } from './fingers';

const known = new Map([
  [7, { x: 100, y: 200 }],
  [8, { x: 300, y: 400 }],
]);

it('keeps every finger that is really there', () => {
  expect(ghostsAmong(known, [{ x: 300, y: 401 }, { x: 102, y: 200 }])).toEqual([]); // prettier-ignore
  // Another finger may be resting on a button, where the map doesn't count it.
  expect(ghostsAmong(known, [{ x: 300, y: 401 }, { x: 102, y: 200 }, { x: 5, y: 5 }])).toEqual([]); // prettier-ignore
});

it('finds the finger that lifted without a word', () => {
  expect(ghostsAmong(known, [{ x: 290, y: 410 }])).toEqual([7]);
  expect(ghostsAmong(known, [{ x: 100, y: 190 }])).toEqual([8]);
  expect(ghostsAmong(known, [])).toEqual([7, 8]);
});
