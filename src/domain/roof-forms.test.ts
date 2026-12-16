import { describe, expect, it } from 'vitest';
import type { Vec2 } from './geometry';
import { gableRoof, hipRoof, inset, signedArea } from './roof-forms';

const house: Vec2[] = [[0, 0], [10, 0], [10, 6], [0, 6]]; // prettier-ignore
const corner: Vec2[] = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]]; // prettier-ignore

describe('roof forms', () => {
  it('moves walls inwards whichever way round the outline runs, and refuses what is too thin', () => {
    expect(Math.abs(signedArea(inset(house, 1)!))).toBeCloseTo(32);
    expect(Math.abs(signedArea(inset([...house].reverse(), 1)!))).toBeCloseTo(32);
    expect(Math.abs(signedArea(inset(corner, 0.5)!))).toBeCloseTo(64 - 20 + 1, 0);
    expect(inset(house, 3.2)).toBeNull();
  });

  it('builds a gable whose ends reach the ridge and whose slopes cover the house', () => {
    const { walls, top, roof } = gableRoof(house, [5, 3], 0, 4, 2, 1);
    expect(walls).toHaveLength(6);
    expect(Math.max(...walls.map(top))).toBeCloseTo(6);
    expect(top([0, 0])).toBeCloseTo(4);
    expect(roof).toHaveLength(2);
    const covered = roof.reduce((sum, { corners }) => sum + Math.abs(signedArea(corners.map((c): Vec2 => [c[0], c[2]]))), 0); // prettier-ignore
    expect(covered).toBeCloseTo(60);
    for (const { normal } of roof) expect(normal[1]).toBeGreaterThan(0.5);
    // One slope faces north and the other south.
    expect(roof[0].normal[2] * roof[1].normal[2]).toBeLessThan(0);
  });

  it('puts a gable on an L-shaped house without losing any of it', () => {
    const { roof } = gableRoof(corner, [3.6, 3.6], 0, 3, 2, 1);
    const covered = roof.reduce((sum, { corners }) => sum + Math.abs(signedArea(corners.map((c): Vec2 => [c[0], c[2]]))), 0); // prettier-ignore
    expect(covered).toBeCloseTo(64, 0);
  });

  it('hips a rectangle on four sides and leaves an L shape to the gable', () => {
    const roof = hipRoof(house, [5, 3], 0, 4, 2)!;
    expect(roof).toHaveLength(4);
    expect(Math.max(...roof.flatMap((f) => f.corners.map((c) => c[1])))).toBeCloseTo(6);
    for (const { corners, normal } of roof) {
      const [a, b, c] = corners;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      // The stated direction really is square to the face.
      expect(u[0] * normal[0] + u[1] * normal[1] + u[2] * normal[2]).toBeCloseTo(0, 1);
      expect(v[0] * normal[0] + v[1] * normal[1] + v[2] * normal[2]).toBeCloseTo(0, 1);
    }
    expect(hipRoof(corner, [3.6, 3.6], 0, 3, 2)).toBeNull();
  });
});
