import { expect, it } from 'vitest';
import { viewKey } from './view-key';

const view = { x: 500, z: 545, d: 900, p: 0, yaw: 0, rise: 0, lift: 0 };
const keyWithShift = (shift: number, x = view.x) =>
  viewKey({
    view: { ...view, x },
    size: [390, 844],
    project: () => [195, 422 - shift, true, 1],
  });

it('stays the same while nothing moves', () => {
  expect(keyWithShift(0)).toBe(keyWithShift(0));
});

it('changes when the camera moves', () => {
  expect(keyWithShift(0, 501)).not.toBe(keyWithShift(0));
});

it('changes when the panel slides the map without moving the camera, so pins stay on their spots', () => {
  expect(keyWithShift(214)).not.toBe(keyWithShift(0));
});
