import type { Vec2 } from './geometry';

export interface Landmark {
  name: string;
  game: Vec2;
  hint: string;
}

/** A landmark's position in the game, and where the user clicked it on their image (pixels). */
export interface AlignmentPoint {
  n: string;
  X: number;
  Y: number;
  u: number;
  v: number;
}

/** u = a·X + b·Y + c, v = d·X + e·Y + f */
export type Affine = [number, number, number, number, number, number];

export interface Alignment {
  matrix: Affine;
  /** Typical miss, as a share of the image size. */
  error: number;
  worst: string;
}

export const MIN_POINTS = 3;
export const GOOD_POINTS = 5;

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

export const applyAffine = (m: Affine, [X, Y]: Vec2): Vec2 => [
  m[0] * X + m[1] * Y + m[2],
  m[3] * X + m[4] * Y + m[5],
];

export function invertAffine(m: Affine, [u, v]: Vec2): Vec2 {
  const det = m[0] * m[4] - m[1] * m[3];
  const x = u - m[2];
  const y = v - m[5];
  return [(x * m[4] - y * m[1]) / det, (y * m[0] - x * m[3]) / det];
}

/** Same shape, at any size, position or rotation. */
function fitSimilarity(points: readonly AlignmentPoint[]): Affine | null {
  const mx = mean(points.map((p) => p.X));
  const my = mean(points.map((p) => -p.Y));
  const mu = mean(points.map((p) => p.u));
  const mv = mean(points.map((p) => p.v));
  let a = 0;
  let b = 0;
  let spread = 0;
  for (const p of points) {
    const x = p.X - mx;
    const y = -p.Y - my;
    a += x * (p.u - mu) + y * (p.v - mv);
    b += x * (p.v - mv) - y * (p.u - mu);
    spread += x * x + y * y;
  }
  if (spread < 1) return null;
  a /= spread;
  b /= spread;
  return Math.hypot(a, b) < 1e-9 ? null : [a, b, mu - a * mx + b * my, b, -a, mv - b * mx - a * my];
}

/** Also allows a slightly different width and height, or a small slant. */
function fitAffine(points: readonly AlignmentPoint[]): Affine | null {
  const rows = Array.from({ length: 3 }, () => new Array<number>(5).fill(0));
  for (const p of points) {
    const r = [p.X / 1000, p.Y / 1000, 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) rows[i][j] += r[i] * r[j];
      rows[i][3] += r[i] * p.u;
      rows[i][4] += r[i] * p.v;
    }
  }
  for (let c = 0; c < 3; c++) {
    let pivot = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[pivot][c])) pivot = r;
    [rows[c], rows[pivot]] = [rows[pivot], rows[c]];
    if (Math.abs(rows[c][c]) < 1e-6) return null;
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const factor = rows[r][c] / rows[c][c];
      for (let j = c; j < 5; j++) rows[r][j] -= factor * rows[c][j];
    }
  }
  const s = (i: number, j: number) => rows[i][j] / rows[i][i];
  return [s(0, 3) / 1000, s(1, 3) / 1000, s(2, 3), s(0, 4) / 1000, s(1, 4) / 1000, s(2, 4)];
}

/** One bad click mustn't warp the map, so the looser fit only counts when it stays close to the simple one. */
const isPlausible = (m: Affine) => {
  const sx = Math.hypot(m[0], m[3]);
  const sy = Math.hypot(m[1], m[4]);
  const slant = Math.abs(m[0] * m[1] + m[3] * m[4]) / (sx * sy);
  return Math.abs(sx / sy - 1) < 0.1 && slant < 0.08 && m[0] * m[4] - m[1] * m[3] < 0;
};

export function solveAlignment(points: readonly AlignmentPoint[], imageSize: number): Alignment | null {
  if (points.length < MIN_POINTS) return null;
  const simple = fitSimilarity(points);
  if (!simple) return null;
  const loose = points.length >= GOOD_POINTS ? fitAffine(points) : null;
  const matrix = loose && isPlausible(loose) ? loose : simple;
  const misses = points.map((p) => {
    const [u, v] = applyAffine(matrix, [p.X, p.Y]);
    return Math.hypot(u - p.u, v - p.v) / imageSize;
  });
  return {
    matrix,
    error: Math.sqrt(mean(misses.map((e) => e * e))),
    worst: points[misses.indexOf(Math.max(...misses))].n,
  };
}
