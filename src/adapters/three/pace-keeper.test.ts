import { expect, it } from 'vitest';
import { PaceKeeper } from './pace-keeper';

/** A device that needs this long for a full picture, with a fixed part that sharpness doesn't change. */
const run = (pace: PaceKeeper, frames: number, full: number, fixed = 0.002, least = 1 / 60) => {
  for (let i = 0; i < frames; i++) pace.note(Math.max(least, fixed + full * pace.share ** 2));
};

it('leaves a device that keeps up alone', () => {
  const pace = new PaceKeeper(1);
  run(pace, 2000, 0.01);
  expect(pace.share).toBe(1);
});

it('draws less sharply until the frames come in time, and no further', () => {
  const pace = new PaceKeeper(1);
  run(pace, 600, 0.03);
  expect(pace.share).toBeLessThan(0.82);
  expect(pace.share).toBeGreaterThan(0.6);
  const settled = pace.share;
  run(pace, 600, 0.03);
  expect(Math.abs(pace.share - settled)).toBeLessThan(0.12);
});

it('gets its sharpness back when things are easier', () => {
  const pace = new PaceKeeper(0.8);
  run(pace, 1500, 0.006);
  expect(pace.share).toBe(1);
});

it('takes a step back when the browser caps the frame rate, because it gains nothing', () => {
  const pace = new PaceKeeper(0.8);
  run(pace, 800, 0.004, 0.002, 1 / 30);
  expect(pace.share).toBe(0.8);
});
