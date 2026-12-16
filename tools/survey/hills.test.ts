import { expect, it } from 'vitest';
import { solveHills, splitWater } from './hills';

const SIZE = 64;
const CELL = 24;
/** An island with one mountain, and a lake part-way up its eastern side. */
const isLake = (x: number, y: number) => Math.hypot(x - 46, y - 32) < 4;
const peak = (x: number, y: number) => 180 * Math.exp(-(((x - 30) / 11) ** 2) - ((y - 32) / 14) ** 2);
const heightOf = (x: number, y: number) => (isLake(x, y) ? peak(46, 32) : peak(x, y));
const isSea = (x: number, y: number) => Math.hypot(x - 32, y - 32) > 29;
const grid = <T extends Float32Array | Uint8Array>(out: T, read: (x: number, y: number) => number) => {
  for (let i = 0; i < out.length; i++) out[i] = read(i % SIZE, Math.floor(i / SIZE));
  return out;
};
/** Darker where the land climbs to the north-west, as the map draws it. */
const shade = grid(new Float32Array(SIZE * SIZE), (x, y) => {
  if (isSea(x, y) || isLake(x, y)) return NaN;
  const east = (peak(x + 1, y) - peak(x - 1, y)) / 2 / CELL;
  const north = (peak(x, y - 1) - peak(x, y + 1)) / 2 / CELL;
  return -0.155 * (-0.67 * east + 0.74 * north);
});
const sea = grid(new Uint8Array(SIZE * SIZE), (x, y) => +isSea(x, y));
const pond = grid(new Uint8Array(SIZE * SIZE), (x, y) => +isLake(x, y));
const spots = [[30, 32], [22, 20], [40, 40], [14, 34], [34, 48], [42, 22]].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, z: heightOf(x, y) })); // prettier-ignore

it('rebuilds a mountain from its shading and a few known heights', () => {
  const z = solveHills({ width: SIZE, cell: CELL, shade, sea, pond, spots }, 3);
  const at = (x: number, y: number) => z[y * SIZE + x];
  expect(at(30, 32)).toBeGreaterThan(165);
  for (const [x, y] of [[26, 26], [36, 36], [20, 32], [30, 44]]) expect(Math.abs(at(x, y) - heightOf(x, y))).toBeLessThan(14); // prettier-ignore
  expect(at(1, 1)).toBe(0);
  // The lake is level, and well above the sea.
  expect(Math.abs(at(44, 32) - at(48, 32))).toBeLessThan(2.5);
  expect(at(46, 32)).toBeGreaterThan(8);
});

it('is not thrown by a marker down a mine or up a tower', () => {
  const wrong = [...spots, { x: 24.5, y: 34.5, z: -90 }, { x: 36.5, y: 28.5, z: 420 }];
  const z = solveHills({ width: SIZE, cell: CELL, shade, sea, pond, spots: wrong }, 3);
  expect(Math.abs(z[34 * SIZE + 24] - heightOf(24, 34))).toBeLessThan(30);
  expect(Math.abs(z[28 * SIZE + 36] - heightOf(36, 28))).toBeLessThan(45);
});

it('tells the sea from lakes and rivers', () => {
  const width = 8;
  const water = Uint8Array.from('11110000' + '11110000' + '11111100' + '11110000' + '00000110', Number);
  const channel = [20, 21];
  const result = splitWater(water, width, (mask) => mask.map((v, i) => (channel.includes(i) ? 0 : v)));
  expect([result[0], result[19], result[20], result[37]]).toEqual([1, 1, 0, 1]);
  expect(splitWater(Uint8Array.from([0, 0, 0, 0, 1, 0, 0, 0, 0]), 3, (m) => m)[4]).toBe(0);
});
