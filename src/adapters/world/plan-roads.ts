import type { Road } from '../../domain/landform';
import { paintRoad } from '../../domain/road-markings';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { ShapeSheet, type ShapeTile } from '../../domain/tiles';

/** What a surface is made of. The shader tells them apart by number. */
export const MADE = {
  highway: 0,
  street: 1,
  white: 2,
  concrete: 3,
  steel: 4,
  sleeper: 5,
  yellow: 6,
} as const;
const { highway: HIGHWAY, street: STREET, white: WHITE, concrete: CONCRETE, steel: STEEL, sleeper: SLEEPER, yellow: YELLOW } = MADE; // prettier-ignore
/** The road itself is always drawn, the rest only from close by. */
const isRoad = (made: number) => made === HIGHWAY || made === STREET;

const TILE = 40;
/** A strip between carriageways narrower than this has a concrete barrier in it. */
const BARRIER = 0.16;

type Point = readonly [x: number, h: number, z: number];

/** Tells whether another road crosses at a point of a road, so no markings are painted through it. */
function findJunctions(roads: readonly Road[]) {
  const CELL = 1.6;
  const cells = new Map<
    string,
    { road: number; x: number; y: number; dx: number; dy: number; reach: number }[]
  >();
  roads.forEach(({ deck, halfWidth = 0.3 }, road) =>
    deck.forEach(([x, y], i) => {
      const [a, b] = [deck[Math.max(0, i - 1)], deck[Math.min(deck.length - 1, i + 1)]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      const entry = { road, x, y, dx: (b[0] - a[0]) / length, dy: (b[1] - a[1]) / length, reach: halfWidth };
      const cell = cells.get(key);
      if (cell) cell.push(entry);
      else cells.set(key, [entry]);
    }),
  );
  const meets = (road: number, i: number) => {
    const { deck, roadClass } = roads[road];
    const at = deck[i];
    if (!at) return false;
    const next = deck[Math.min(deck.length - 1, i + 1)];
    const before = deck[Math.max(0, i - 1)];
    const length = Math.hypot(next[0] - before[0], next[1] - before[1]) || 1;
    const [dx, dy] = [(next[0] - before[0]) / length, (next[1] - before[1]) / length];
    const [ci, cj] = [Math.floor(at[0] / CELL), Math.floor(at[1] / CELL)];
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (const o of cells.get(`${ci + a},${cj + b}`) ?? []) {
          if (o.road === road || Math.hypot(o.x - at[0], o.y - at[1]) > o.reach + 0.3) continue;
          // Streets pass under highways without stopping them.
          if (roadClass === 0 && roads[o.road].roadClass !== 0) continue;
          if (Math.abs(dx * o.dy - dy * o.dx) > 0.3 || roads[o.road].roadClass === 0) return true;
        }
    return false;
  };
  const known = roads.map(({ deck }) => new Int8Array(deck.length).fill(-1));
  return (road: number, i: number) => {
    const answers = known[road];
    if (i < 0 || i >= answers.length) return false;
    if (answers[i] < 0) answers[i] = meets(road, i) ? 1 : 0;
    return answers[i] === 1;
  };
}

/** Flat pieces, sorted into tiles by where they lie. */
class Pieces {
  private readonly sheets = new Map<string, ShapeSheet>();

  quad(a: Point, b: Point, c: Point, d: Point, n: Point, made: number) {
    const [i, j] = [Math.floor(a[0] / TILE), Math.floor(a[2] / TILE)];
    const key = `${i},${j}`;
    let sheet = this.sheets.get(key);
    if (!sheet) this.sheets.set(key, (sheet = new ShapeSheet((i + 0.5) * TILE, (j + 0.5) * TILE, 2)));
    const [p, q, r, s] = [a, b, c, d].map((v) => sheet.corner(v[0], v[1], v[2], n[0], n[1], n[2], made));
    sheet.triangles(isRoad(made) ? 0 : 1, p, q, r, r, q, s);
  }
  pack(): ShapeTile[] {
    return [...this.sheets.values()].map((sheet) => sheet.pack());
  }
}

const UP: Point = [0, 1, 0];

/** Points straight across a road. */
const acrossAt = (deck: Road['deck'], i: number) => {
  const [a, b] = [deck[Math.max(0, i - 1)], deck[Math.min(deck.length - 1, i + 1)]];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length] as const;
};
/** A spot to the side of a road, as far above its deck as asked. */
const beside = (deck: Road['deck'], i: number, off: number, lift: number): Point => {
  const [nx, ny] = acrossAt(deck, i);
  return [deck[i][0] + nx * off, deck[i][2] + lift, deck[i][1] + ny * off];
};

/**
 * Where roads split or join, their measured middle can jump sideways. Nothing real does that, so whatever would run
 * at an angle to the road there is left out.
 */
function swerves(deck: Road['deck'], i: number, j: number, from: readonly number[], to: readonly number[]) {
  const [a, b] = [deck[Math.max(0, i - 5)], deck[Math.min(deck.length - 1, j + 5)]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const [px, py] = [to[0] - from[0], to[1] - from[1]];
  return Math.abs(dx * py - dy * px) > 0.2 * (Math.hypot(dx, dy) * Math.hypot(px, py) || 1);
}

/** Bridges, barriers and railway tracks, tile by tile. */
export function planStructures(land: SurveyedLand): ShapeTile[] {
  const solid = new Pieces();
  for (const { deck, halfWidth = 0.3, widths, roadClass } of land.bridges) {
    const kind = roadClass === 0 ? HIGHWAY : STREET;
    const half = (i: number) => widths?.[i] ?? halfWidth;
    for (let i = 0; i + 1 < deck.length; i++) {
      const j = i + 1;
      const strip = (from: (k: number) => number, to: (k: number) => number, low: number, high: number, n: Point, made: number) =>
        solid.quad(beside(deck, i, from(i), low), beside(deck, j, from(j), low), beside(deck, i, to(i), high), beside(deck, j, to(j), high), n, made);
      strip((k) => -half(k), half, 0.05, 0.05, UP, kind);
      const [nx, ny] = acrossAt(deck, i);
      for (const side of [-1, 1]) {
        const edge = (k: number) => half(k) * side;
        const inner = (k: number) => (half(k) - 0.03) * side;
        strip(edge, edge, -0.1, 0.11, [nx * side, 0, ny * side], CONCRETE);
        strip(inner, inner, 0.05, 0.11, [-nx * side, 0, -ny * side], CONCRETE);
        strip(edge, inner, 0.11, 0.11, UP, CONCRETE);
      }
      // Pillars, wherever there's height enough to see them.
      const [x, y, h] = deck[i];
      if (i % 10 !== 4 || h - land.heightAt(x, y) < 0.35) continue;
      for (const off of half(i) > 0.6 ? [-half(i) * 0.55, half(i) * 0.55] : [0]) {
        const [cx, cz, r] = [x + nx * off, y + ny * off, 0.07];
        const foot = land.heightAt(cx, cz) - 0.2;
        for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const [sx, sz] = [cx + dx * r, cz + dz * r];
          const [ox, oz] = [-dz * r, dx * r];
          solid.quad([sx - ox, foot, sz - oz], [sx - ox, h - 0.05, sz - oz], [sx + ox, foot, sz + oz], [sx + ox, h - 0.05, sz + oz], [dx, 0, dz], CONCRETE);
        }
      }
    }
  }

  // A concrete barrier down the middle of highways whose carriageways nearly touch.
  for (const { deck, medians, roadClass } of land.roads) {
    if (roadClass !== 0 || !medians) continue;
    for (let i = 0; i + 2 < deck.length; i += 2) {
      const j = i + 2;
      if (!medians[i] || !medians[j] || medians[i] > BARRIER || medians[j] > BARRIER) continue;
      if (swerves(deck, i, j, deck[i], deck[j])) continue;
      const [nx, ny] = acrossAt(deck, i);
      for (const side of [-1, 1]) solid.quad(beside(deck, i, side * 0.024, 0), beside(deck, j, side * 0.024, 0), beside(deck, i, side * 0.01, 0.1), beside(deck, j, side * 0.01, 0.1), [nx * side * 0.95, 0.3, ny * side * 0.95], CONCRETE);
      solid.quad(beside(deck, i, -0.01, 0.1), beside(deck, j, -0.01, 0.1), beside(deck, i, 0.01, 0.1), beside(deck, j, 0.01, 0.1), UP, CONCRETE);
    }
  }

  for (const { deck } of land.rails)
    for (let i = 0; i + 2 < deck.length; i += 2) {
      const j = i + 2;
      for (const side of [-1, 1]) solid.quad(beside(deck, i, side * 0.05, 0.055), beside(deck, j, side * 0.05, 0.055), beside(deck, i, side * 0.06, 0.055), beside(deck, j, side * 0.06, 0.055), UP, STEEL);
      // Five sleepers to a stretch, laid straight across.
      const [p, q] = [deck[i], deck[j]];
      const [nx, ny] = acrossAt(deck, i);
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5;
        const [x, h, y] = [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t + 0.038, p[1] + (q[1] - p[1]) * t];
        const corner = (a: number, b: number): Point => [x + nx * a * 0.092 + ny * b * 0.016, h, y + ny * a * 0.092 - nx * b * 0.016];
        solid.quad(corner(-1, -1), corner(-1, 1), corner(1, -1), corner(1, 1), UP, SLEEPER);
      }
    }
  return solid.pack();
} // prettier-ignore

/** Every line on the roads and runways, tile by tile. */
export function planPaint(land: SurveyedLand): ShapeTile[] {
  const lines = new Pieces();
  const isJunction = findJunctions(land.roads);
  land.roads.forEach((road, index) => {
    const { deck, roadClass, halfWidth = 0.3, widths } = road;
    // Paint hugs the ground, which may lean, but stays up on the deck of a bridge.
    const isRaised = deck.map(([x, y, h]) => h > land.heightAt(x, y) + 0.06);
    const spot = (i: number, off: number): Point => {
      const [x, h, y] = beside(deck, i, off, 0.035);
      return [x, isRaised[i] ? h + 0.025 : land.heightAt(x, y) + 0.02, y];
    };
    const stripes = paintRoad(road, {
      isJunction: (i) => isJunction(index, i),
      isTown: (i) => roadClass > 0 && land.urbanAt(deck[i][0], deck[i][1]) > 0.35,
      isEdge: (i, side) => {
        const [x, , y] = beside(deck, i, side * ((widths?.[i] ?? halfWidth) + 0.16), 0);
        return isRaised[i] || land.roadAt(x, y) > 0.02;
      },
    });
    for (const { paint, from, to, share, start, end, width } of stripes) {
      // Where a highway splits, its middle runs over the grass between the two halves.
      const isOff = [[from, start], [to, end]].some(([i, off]) => {
        const [x, , y] = beside(deck, i, off, 0);
        return !isRaised[i] && land.roadAt(x, y) > 0.02;
      });
      if (isOff) continue;
      const ends = [[from, start], [to, end]].map(([i, off]) => beside(deck, i, off, 0)).map(([x, , y]) => [x, y] as const); // prettier-ignore
      if (swerves(deck, from, to, ends[0], ends[1])) continue;
      const [a, c] = [spot(from, start), spot(from, start + width)];
      const part = (p: Point, q: Point): Point => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share, p[2] + (q[2] - p[2]) * share];
      lines.quad(a, part(a, spot(to, end)), c, part(c, spot(to, end + width)), UP, paint === 'white' ? WHITE : YELLOW);
    }
  });

  for (const { deck, halfWidth = 1.6 } of land.runways) {
    const [p, q] = [deck[0], deck[deck.length - 1]];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [dx, dy] = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
    const spot = (far: number, off: number): Point => {
      const [x, y] = [p[0] + dx * far - dy * off, p[1] + dy * far + dx * off];
      return [x, land.heightAt(x, y) + 0.025, y];
    };
    /** Split along the way, so long lines lie on the ground. */
    const paint = (from: number, to: number, off: number, width: number) => {
      const n = Math.ceil((to - from) / 1.6);
      for (let k = 0; k < n; k++) {
        const [a, b] = [from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n];
        lines.quad(spot(a, off), spot(b, off), spot(a, off + width), spot(b, off + width), UP, WHITE);
      }
    };
    for (const side of [-1, 1]) paint(0.6, length - 0.6, side * (halfWidth - 0.1) - 0.03, 0.06);
    for (let far = 8; far < length - 9; far += 3.6) paint(far, far + 2.2, -0.03, 0.06);
    // Bars at each end, and the broad blocks that pilots aim for.
    for (const at of [0.8, length - 3]) for (let k = 0; k < 6; k++) for (const side of [-1, 1]) paint(at, at + 2.2, side * (0.16 + k * 0.2) - 0.05, 0.11);
    for (const at of [length * 0.2, length * 0.8 - 2]) for (const side of [-1, 1]) paint(at, at + 2, side * 0.62 - 0.17, 0.34);
  }
  return lines.pack();
} // prettier-ignore
