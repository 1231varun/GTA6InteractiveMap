import { expect, it } from 'vitest';
import { readSign } from './signs';

/** Reads a drawing where # is cream, with its middle at the middle of the sign. */
function read(width: number, height: number, isCream: (x: number, y: number) => boolean) {
  return readSign((x, y) => Math.abs(x) <= width / 2 && Math.abs(y) <= height / 2 && isCream(x, y), width, height); // prettier-ignore
}

it('tells a shield, a cross and a helipad apart', () => {
  const shield = (x: number, y: number) => Math.abs(x) < 6 - Math.max(0, y) * 0.9;
  expect(read(16, 18, shield)).toBe('police');
  const inBox = (x: number, y: number) => Math.max(Math.abs(x), Math.abs(y)) > 9;
  const cross = (x: number, y: number) => inBox(x, y) || (Math.abs(x) < 2 && Math.abs(y) < 5) || (Math.abs(y) < 2 && Math.abs(x) < 5); // prettier-ignore
  expect(read(22, 22, cross)).toBe('hospital');
  const ring = (x: number, y: number) => Math.abs(Math.hypot(x, y) - 13) < 1.6;
  const letter = (x: number, y: number) => (Math.abs(Math.abs(x) - 4) < 1.2 && Math.abs(y) < 6) || (Math.abs(y) < 1.2 && Math.abs(x) < 5); // prettier-ignore
  expect(read(30, 30, (x, y) => ring(x, y) || letter(x, y))).toBe('helipad');
});

it('leaves out specks, road stubs and solid blocks', () => {
  expect(read(6, 6, () => true)).toBeNull();
  expect(read(16, 16, () => true)).toBeNull();
  expect(read(16, 34, () => true)).toBeNull();
  expect(read(30, 30, (x) => x > 12)).toBeNull();
});
