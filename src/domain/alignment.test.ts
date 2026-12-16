import { describe, expect, it } from 'vitest';
import { LANDMARKS } from '../data/landmarks';
import { applyAffine, invertAffine, solveAlignment, type Affine } from './alignment';

const truth: Affine = [0.61, 0.012, 6400, 0.012, -0.61, 5900];
const points = (count: number) =>
  LANDMARKS.slice(0, count).map(({ name, game }) => {
    const [u, v] = applyAffine(truth, game);
    return { n: name, X: game[0], Y: game[1], u, v };
  });

describe('alignment', () => {
  it('needs three points', () => expect(solveAlignment(points(2), 10000)).toBeNull());

  it('finds the transform from five clicks', () => {
    const { matrix, error } = solveAlignment(points(5), 10000)!;
    const [u, v] = applyAffine(matrix, [-700, 1200]);
    const [tu, tv] = applyAffine(truth, [-700, 1200]);
    expect(Math.hypot(u - tu, v - tv)).toBeLessThan(0.1);
    expect(error).toBeLessThan(1e-6);
  });

  it('names the point that was clicked in the wrong place', () => {
    const clicks = points(6);
    clicks[2].u += 900;
    expect(solveAlignment(clicks, 10000)!.worst).toBe(clicks[2].n);
  });

  it('reverses cleanly', () => {
    const [X, Y] = invertAffine(truth, applyAffine(truth, [123, -456]));
    expect(X).toBeCloseTo(123);
    expect(Y).toBeCloseTo(-456);
  });
});
