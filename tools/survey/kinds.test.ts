import { expect, it } from 'vitest';
import { KIND, isRailColour, kindOf } from './kinds';

it('tells every kind of ground apart by its colour', () => {
  const samples: [number, number, number, keyof typeof KIND][] = [
    [73, 145, 169, 'water'], [110, 176, 193, 'water'], [113, 151, 136, 'grass'], [81, 134, 113, 'park'], [98, 142, 114, 'forest'],
    [92, 132, 106, 'forest'], [125, 151, 113, 'marsh'], [193, 182, 149, 'sand'], [160, 167, 175, 'paved'], [193, 193, 198, 'path'],
    [210, 212, 219, 'road'], [217, 219, 217, 'track'], [228, 219, 188, 'highway'], [137, 152, 171, 'low'], [105, 123, 155, 'tall'], [128, 140, 156, 'low'], [160, 178, 202, 'low'],
  ]; // prettier-ignore
  for (const [r, g, b, kind] of samples) expect([r, g, b, kindOf(r, g, b)]).toEqual([r, g, b, KIND[kind]]);
  expect([isRailColour(146, 166, 192), isRailColour(137, 152, 171)]).toEqual([true, false]);
});
