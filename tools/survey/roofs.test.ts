import { describe, expect, it } from 'vitest';
import { unevenness } from '../../src/domain/roof-forms';
import { readParts } from './roofs';

const W = 90;
/** Paints buildings the way the map does: an even tone with a darker line around each volume. */
function paint(
  draw: (put: (x: number, y: number, w: number, h: number, tone: number, blue?: number) => void) => void,
) {
  // prettier-ignore
  const mask = new Uint8Array(W * W);
  const tone = new Uint8Array(W * W).fill(167);
  const blue = new Uint8Array(W * W).fill(15);
  draw((x, y, w, h, value, tint = 34) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const isRim = i === x || j === y || i === x + w - 1 || j === y + h - 1;
        mask[j * W + i] = 1;
        tone[j * W + i] = value - (isRim ? 10 : 0);
        blue[j * W + i] = tint;
      }
  });
  return readParts(mask, tone, blue, W, 20);
}

describe('reading roofs', () => {
  it('separates two volumes that touch, and knows they belong together', () => {
    const parts = paint((put) => {
      put(10, 10, 20, 14, 154);
      put(30, 10, 16, 14, 154);
      put(60, 50, 15, 15, 128, 50);
    });
    expect(parts).toHaveLength(3);
    expect(parts.map((p) => p.roof)).toEqual(['flat', 'flat', 'flat']);
    expect(parts[0].block).toBe(parts[1].block);
    expect(parts[2].block).not.toBe(parts[0].block);
    expect(parts.map((p) => p.isLarge)).toEqual([false, false, true]);
  });

  it('sees a lit and a shaded side as one pitched roof, with its ridge between them', () => {
    const [house, ...rest] = paint((put) => {
      put(20, 20, 30, 10, 170);
      put(20, 30, 30, 10, 141);
    });
    expect(rest).toEqual([]);
    expect(house.roof).toBe('gable');
    expect(Math.abs(Math.sin(house.ridge))).toBeLessThan(0.05);
    expect(house.area).toBe(600);
  });

  it('finds the ridge of a roof too small to show its slopes as patches', () => {
    const mask = new Uint8Array(W * W);
    const tone = new Uint8Array(W * W).fill(167);
    const blue = new Uint8Array(W * W).fill(34);
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 13; i++) {
        mask[(30 + j) * W + 30 + i] = 1;
        tone[(30 + j) * W + 30 + i] = (j < 4 ? 168 : 142) + ((i * 7 + j * 5) % 3) * 3;
      }
    const [house] = readParts(mask, tone, blue, W, 20);
    expect(house.roof).toBe('gable');
    expect(Math.abs(Math.sin(house.ridge))).toBeLessThan(0.1);
  });

  it('tells round from square', () => {
    const round = Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i / 1.9099) * 9, Math.sin(i / 1.9099) * 9]); // prettier-ignore
    expect(unevenness(round)).toBeLessThan(0.06);
    expect(unevenness([[0, 0], [9, 0], [9, 9], [0, 9]])).toBeGreaterThan(0.1); // prettier-ignore
  });

  it('spots a box standing on a roof', () => {
    const parts = paint((put) => {
      put(20, 20, 40, 30, 154);
      put(30, 28, 10, 8, 154);
    });
    expect(parts.map((p) => p.isOnTop)).toEqual([false, true]);
    expect(parts[0].area).toBeGreaterThan(1000);
  });
});
