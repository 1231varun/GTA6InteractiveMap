import type { Vec2 } from '../../src/domain/geometry';

/** A road as one smooth stroke: its true centre, and half its width along the way. Everything is in cells. */
export interface Stroke {
  points: Vec2[];
  half: number[];
}

/** Cells between the spots where a road is measured. */
const SPACING = 2;
/** How far to look for the edges of a lane before its width is known, in cells. */
const WIDEST_LANE = 7;
/** How far the centre may be off where both edges can be seen, and where they can't. */
const [SEEN_ERROR, UNSEEN_ERROR] = [0.35, 3];
/** Bends gentler than this are smoothed, sharper ones are real corners. Cells, for three spots in a row. */
const BEND = 0.14;

/** The same line as evenly spaced spots. */
export function resample(points: readonly Vec2[], spacing: number): Vec2[] {
  const out: Vec2[] = [points[0]];
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let next = spacing - walked; next <= length; next += spacing) {
      out.push([a[0] + ((b[0] - a[0]) * next) / length, a[1] + ((b[1] - a[1]) * next) / length]);
      walked = next - length;
    }
    walked = length < spacing && walked >= 0 ? walked + length : -walked;
  }
  const last = points[points.length - 1];
  const end = out[out.length - 1];
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > spacing / 2 || out.length < 2) out.push(last);
  else out[out.length - 1] = last;
  return out;
}

/** The line that stays near the given values and bends as little as it can. Solves five diagonals directly. */
function relax(values: Float64Array, trust: Float64Array, stiff: Float64Array): Float64Array {
  const n = values.length;
  const [d, e, f] = [0, 1, 2].map(() => new Float64Array(n));
  const z = values.map((v, i) => v * trust[i]);
  d.set(trust);
  for (let i = 1; i + 1 < n; i++) {
    const s = stiff[i];
    d[i - 1] += s;
    d[i] += 4 * s;
    d[i + 1] += s;
    e[i - 1] -= 2 * s;
    e[i] -= 2 * s;
    f[i - 1] += s;
  }
  for (let i = 0; i < n; i++) {
    for (const [k, off] of [[1, e], [2, f]] as const) {
      if (i + k >= n) continue;
      const share = off[i] / d[i];
      d[i + k] -= share * off[i];
      if (k === 1 && i + 2 < n) e[i + 1] -= share * f[i];
      z[i + k] -= share * z[i];
    }
  } // prettier-ignore
  for (let i = n - 1; i >= 0; i--) {
    if (i + 1 < n) z[i] -= e[i] * z[i + 1];
    if (i + 2 < n) z[i] -= f[i] * z[i + 2];
    z[i] /= d[i];
  }
  return z;
}

const middleOf = (values: readonly number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/**
 * Finds a road's true centre and width by looking out to both edges along the way. Near junctions an edge
 * is missing, so the line simply carries on as it was. `isRoad` tells whether a spot is on the road.
 */
export function strokeOf(
  line: readonly Vec2[],
  isRoad: (x: number, y: number) => boolean,
  width: number,
): Stroke {
  // prettier-ignore
  let points = resample(line, SPACING);
  let half = points.map(() => width / 2);
  for (let pass = 0; pass < 3; pass++) {
    const n = points.length;
    if (n < 4) break;
    const reach = pass ? width * 0.85 + 2 : Math.max(width * 0.85 + 2, WIDEST_LANE);
    const measured = points.map(([x, y], i) => {
      const [a, b] = [points[Math.max(0, i - 2)], points[Math.min(n - 1, i + 2)]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
      // A centre that has drifted off the road is still found, as long as the road is close.
      let start = 0;
      while (start < 3 && !isRoad(x + nx * start, y + ny * start)) start = start > 0 ? -start : -start + 0.5;
      const edge = (side: number) => {
        let far = start * side;
        while (far < reach && isRoad(x + nx * far * side, y + ny * far * side)) far += 0.25;
        return far - 0.125;
      };
      const [left, right] = [edge(-1), edge(1)];
      const hasEdges = left < reach - 0.3 && right < reach - 0.3 && left + right > 1;
      return { x, y, nx, ny, off: (right - left) / 2, across: left + right, hasEdges };
    });
    // The rough trace only knows the width to within a few cells, so take what most of the road says.
    const bothSides = measured.filter((m) => m.hasEdges).map((m) => m.across);
    if (bothSides.length > 3) width = middleOf(bothSides);
    const seen = measured.map((m) => {
      const isClear = m.hasEdges && m.across > width * (pass ? 0.8 : 0.7) && m.across < width * (pass ? 1.2 : 1.35); // prettier-ignore
      const off = isClear ? m.off : 0;
      return { x: m.x + m.nx * off, y: m.y + m.ny * off, half: m.across / 2, isClear };
    });
    const trust = Float64Array.from(seen, (s) => 1 / (s.isClear ? SEEN_ERROR : UNSEEN_ERROR) ** 2);
    const stiff = new Float64Array(n).fill(1 / BEND ** 2);
    const [wantedX, wantedY] = [Float64Array.from(seen, (s) => s.x), Float64Array.from(seen, (s) => s.y)];
    let [xs, ys]: Float64Array[] = [wantedX, wantedY];
    for (let round = 0; round < 5; round++) {
      [xs, ys] = [relax(wantedX, trust, stiff), relax(wantedY, trust, stiff)];
      for (let i = 1; i + 1 < n; i++) {
        const bend = Math.hypot(xs[i - 1] - 2 * xs[i] + xs[i + 1], ys[i - 1] - 2 * ys[i] + ys[i + 1]);
        stiff[i] = 1 / BEND ** 2 / (1 + (bend / BEND) ** 2);
      }
    }
    points = Array.from(xs, (x, i): Vec2 => [x, ys[i]]);
    // Widths change slowly. A bay or a misread edge shouldn't make a bulge.
    const clear = seen.flatMap((s, i) => (s.isClear ? [{ i, half: s.half }] : []));
    const usual = clear.length ? middleOf(clear.map((c) => c.half)) : width / 2;
    let from = 0;
    const local = points.map((_, i) => {
      while (from < clear.length && clear[from].i < i - 12) from++;
      const near: number[] = [];
      for (let k = from; k < clear.length && clear[k].i <= i + 12; k++) near.push(clear[k].half);
      return near.length > 4 ? middleOf(near) : usual;
    });
    half = Array.from(relax(Float64Array.from(local), new Float64Array(n).fill(1), new Float64Array(n).fill(60))); // prettier-ignore
    width = usual * 2;
  }
  return { points, half };
}

/** What a stroke is: the last number of each segment. */
export const STROKE = { street: 0, highway: 1, path: 2 } as const;
export type StrokeKind = (typeof STROKE)[keyof typeof STROKE];

/** Segments of every stroke, filed by square, so a window only looks at what's near it. */
export class StrokeIndex {
  private readonly squares = new Map<number, number[]>();

  /** Each segment is x, y and half width at one end, then at the other, then its kind. */
  constructor(
    private readonly segments: Float32Array,
    private readonly square = 64,
    private readonly margin = 14,
  ) {
    for (let o = 0; o < segments.length; o += 7) {
      const reach = Math.max(segments[o + 2], segments[o + 5]) + margin;
      const [x0, x1] = [Math.min(segments[o], segments[o + 3]), Math.max(segments[o], segments[o + 3])];
      const [y0, y1] = [Math.min(segments[o + 1], segments[o + 4]), Math.max(segments[o + 1], segments[o + 4])]; // prettier-ignore
      for (let j = Math.floor((y0 - reach) / square); j <= (y1 + reach) / square; j++)
        for (let i = Math.floor((x0 - reach) / square); i <= (x1 + reach) / square; i++) {
          const key = j * 65536 + i;
          const list = this.squares.get(key);
          if (list) list.push(o);
          else this.squares.set(key, [o]);
        }
    }
  }

  /** Distance to the nearest edge of any stroke, positive inside, for a window of `per` cells to a cell. */
  field(x0: number, y0: number, span: number, per: number, kinds: readonly StrokeKind[]): Float32Array {
    const out = new Float32Array(span * span).fill(-Infinity);
    const { segments: s, square, margin } = this;
    const near = new Set<number>();
    for (let j = Math.floor(y0 / square); j <= (y0 + span / per) / square; j++)
      for (let i = Math.floor(x0 / square); i <= (x0 + span / per) / square; i++)
        for (const o of this.squares.get(j * 65536 + i) ?? []) near.add(o);
    for (const o of near) {
      if (!kinds.includes(s[o + 6] as StrokeKind)) continue;
      const [ax, ay, ah, bx, by, bh] = s.subarray(o, o + 6);
      const [dx, dy] = [bx - ax, by - ay];
      const squared = dx * dx + dy * dy || 1;
      const reach = Math.max(ah, bh) + margin;
      const clip = (v: number) => Math.max(0, Math.min(span - 1, v));
      const [left, right] = [clip(Math.floor((Math.min(ax, bx) - reach - x0) * per)), clip(Math.ceil((Math.max(ax, bx) + reach - x0) * per))]; // prettier-ignore
      const [top, bottom] = [clip(Math.floor((Math.min(ay, by) - reach - y0) * per)), clip(Math.ceil((Math.max(ay, by) + reach - y0) * per))]; // prettier-ignore
      for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) {
          const [px, py] = [x0 + (x + 0.5) / per - ax, y0 + (y + 0.5) / per - ay];
          const t = Math.max(0, Math.min(1, (px * dx + py * dy) / squared));
          const inside = ah + (bh - ah) * t - Math.hypot(px - dx * t, py - dy * t);
          const i = y * span + x;
          if (inside > out[i]) out[i] = inside;
        }
    }
    return out;
  }
}

/** Takes the stroke's clean edge wherever it agrees with the picture, and the picture at junctions and bays. */
export function cleanEdge(
  seen: Float32Array,
  stroke: Float32Array,
  [agrees, differs]: readonly [number, number],
) {
  // prettier-ignore
  return seen.map((d, i) => {
    const gap = Math.abs(d - stroke[i]);
    if (gap >= differs) return d;
    const t = Math.max(0, (gap - agrees) / (differs - agrees));
    return stroke[i] + (d - stroke[i]) * t * t * (3 - 2 * t);
  });
}
