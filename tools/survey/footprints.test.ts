import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../../src/domain/geometry';
import { traceFootprints } from './footprints';

const SIZE = 60;
const draw = (isSet: (x: number, y: number) => boolean) =>
  Uint8Array.from({ length: SIZE * SIZE }, (_, i) => (isSet(i % SIZE, Math.floor(i / SIZE)) ? 1 : 0));
const inBox = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) =>
  x >= x0 && x < x1 && y >= y0 && y < y1;
/** Positive when the corners run clockwise on screen. */
const signedArea = (points: Vec2[]) =>
  points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + (x * ny - nx * y) / 2;
  }, 0);

describe('building outlines', () => {
  it('traces a box exactly, clockwise', () => {
    const [box, ...others] = traceFootprints(draw(inBox(10, 12, 30, 20)), SIZE);
    expect(others).toHaveLength(0);
    expect(box.outline).toEqual([[10, 12], [30, 12], [30, 20], [10, 20]]); // prettier-ignore
    expect(box).toMatchObject({ area: 160, isCut: false });
    expect(signedArea(box.outline)).toBe(160);
  });

  it('keeps an L shape as an L', () => {
    const [a, b] = [inBox(5, 5, 15, 40), inBox(5, 30, 35, 40)];
    const [shape] = traceFootprints(
      draw((x, y) => a(x, y) || b(x, y)),
      SIZE,
    );
    expect(shape.outline).toHaveLength(6);
    expect(signedArea(shape.outline)).toBe(shape.area);
  });

  it('turns a slanted wall into one wall', () => {
    const [slanted] = traceFootprints(
      draw((x, y) => x > 8 && x < 50 && y > 10 + x / 3 && y < 24 + x / 3),
      SIZE,
    );
    expect(slanted.outline.length).toBeLessThan(8);
    expect(Math.abs(signedArea(slanted.outline) - slanted.area)).toBeLessThan(slanted.area * 0.08);
  });

  it('keeps touching corners apart and notices buildings cut by the edge', () => {
    const [a, b] = [inBox(0, 5, 10, 15), inBox(10, 15, 20, 25)];
    const shapes = traceFootprints(
      draw((x, y) => a(x, y) || b(x, y)),
      SIZE,
    );
    expect(shapes.map((s) => s.isCut)).toEqual([true, false]);
  });

  it('copes with a full image and an empty one', () => {
    expect(traceFootprints(draw(() => true), SIZE)[0].outline).toHaveLength(4); // prettier-ignore
    expect(traceFootprints(draw(() => false), SIZE)).toEqual([]); // prettier-ignore
  });
});
