import { expect, it, vi } from 'vitest';
import { PaceKeeper } from './pace-keeper';

const feed = (keeper: PaceKeeper, frames: number, elapsed: () => number) => {
  for (let i = 0; i < frames; i++) keeper.note(elapsed());
};

it('lowers the quality step by step while that helps', () => {
  let cost = 0.06;
  const lower = vi.fn(() => {
    cost *= 0.6;
    return () => {};
  });
  feed(new PaceKeeper(lower), 600, () => cost);
  expect(lower).toHaveBeenCalledTimes(2);
  expect(cost).toBeLessThan(0.027);
});

it('puts the quality back when the browser caps the frame rate', () => {
  const undo = vi.fn();
  const lower = vi.fn(() => undo);
  feed(new PaceKeeper(lower), 900, () => 1 / 30);
  expect(lower).toHaveBeenCalledOnce();
  expect(undo).toHaveBeenCalledOnce();
});

it('ignores a smooth pace and a single long pause', () => {
  const lower = vi.fn(() => () => {});
  const keeper = new PaceKeeper(lower);
  feed(keeper, 300, () => 1 / 60);
  keeper.note(4);
  expect(lower).not.toHaveBeenCalled();
});
