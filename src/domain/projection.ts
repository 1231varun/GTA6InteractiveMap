import type { Vec2 } from './geometry';

/** Converts between game coordinates and positions on the drawn map. */
export interface Projection {
  toMap(game: Vec2): Vec2;
  toGame(map: Vec2): Vec2;
}

export interface ControlPoint {
  game: Vec2;
  map: Vec2;
}

const SCALE = 1000;
/** A little slack keeps neighbouring control points from fighting. */
const SMOOTHING = 0.004;
const kernel = (squared: number) => (squared < 1e-9 ? 0 : 0.5 * squared * Math.log(squared));

/**
 * The drawn map has its own shape, so a simple scale won't do. A thin-plate
 * spline lines up the shared places and bends everything in between smoothly.
 */
export function createProjection(points: readonly ControlPoint[]): Projection {
  const n = points.length;
  const size = n + 3;
  const nodes = points.map(({ game }) => [game[0] / SCALE, game[1] / SCALE] as const);

  const solve = (target: readonly number[]) => {
    const rows = Array.from({ length: size }, () => new Float64Array(size + 1));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++)
        rows[i][j] = kernel((nodes[i][0] - nodes[j][0]) ** 2 + (nodes[i][1] - nodes[j][1]) ** 2);
      rows[i][i] += SMOOTHING;
      rows[i][n] = rows[n][i] = 1;
      rows[i][n + 1] = rows[n + 1][i] = nodes[i][0];
      rows[i][n + 2] = rows[n + 2][i] = nodes[i][1];
      rows[i][size] = target[i];
    }
    for (let c = 0; c < size; c++) {
      let pivot = c;
      for (let r = c + 1; r < size; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[pivot][c])) pivot = r;
      [rows[c], rows[pivot]] = [rows[pivot], rows[c]];
      for (let r = 0; r < size; r++) {
        if (r === c) continue;
        const factor = rows[r][c] / rows[c][c];
        if (factor) for (let k = c; k <= size; k++) rows[r][k] -= factor * rows[c][k];
      }
    }
    return rows.map((row, i) => row[size] / row[i]);
  };
  const wx = solve(points.map((p) => p.map[0]));
  const wy = solve(points.map((p) => p.map[1]));

  const toMap = ([X, Y]: Vec2): Vec2 => {
    const a = X / SCALE;
    const b = Y / SCALE;
    let x = wx[n] + wx[n + 1] * a + wx[n + 2] * b;
    let y = wy[n] + wy[n + 1] * a + wy[n + 2] * b;
    for (let i = 0; i < n; i++) {
      const weight = kernel((a - nodes[i][0]) ** 2 + (b - nodes[i][1]) ** 2);
      x += wx[i] * weight;
      y += wy[i] * weight;
    }
    return [x, y];
  };

  // No closed form for the reverse, so walk there from the nearest control point.
  const toGame = ([x, y]: Vec2): Vec2 => {
    let [X, Y] = [0, 0];
    let nearest = Infinity;
    for (const { game, map } of points) {
      const distance = (map[0] - x) ** 2 + (map[1] - y) ** 2;
      if (distance < nearest) {
        nearest = distance;
        [X, Y] = game;
      }
    }
    const step = 5;
    for (let i = 0; i < 40; i++) {
      const [a, b] = toMap([X, Y]);
      const ex = x - a;
      const ey = y - b;
      if (Math.hypot(ex, ey) < 1e-4) break;
      const [ax, ay] = toMap([X + step, Y]);
      const [bx, by] = toMap([X, Y + step]);
      const j11 = (ax - a) / step;
      const j21 = (ay - b) / step;
      const j12 = (bx - a) / step;
      const j22 = (by - b) / step;
      const det = j11 * j22 - j12 * j21;
      if (Math.abs(det) < 1e-9) break;
      const dX = (ex * j22 - ey * j12) / det;
      const dY = (ey * j11 - ex * j21) / det;
      const limit = Math.min(1, 900 / (Math.hypot(dX, dY) || 1));
      X += dX * limit;
      Y += dY * limit;
    }
    return [X, Y];
  };

  return { toMap, toGame };
}
