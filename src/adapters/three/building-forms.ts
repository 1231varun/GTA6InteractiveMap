import { ShapeUtils, Vector2 } from 'three';
import type { Vec2 } from '../../domain/geometry';
import {
  gableRoof,
  hipRoof,
  inset,
  signedArea,
  unevenness,
  type Face,
  type Point3,
} from '../../domain/roof-forms';
import { steadyRandom } from '../../domain/survey-heights';
import type { RaisedBuilding } from '../../domain/survey-sites';
import { PIECE, STYLE } from './facades';

/** Lists of numbers that become one mesh. */
export interface Draft {
  position: number[];
  normal: number[];
  look: number[];
  foot: number[];
  index: number[];
}
export const emptyDraft = (): Draft => ({ position: [], normal: [], look: [], foot: [], index: [] });

/** A roof with room for equipment on it. */
export interface RoofDeck {
  ring: readonly Vec2[];
  /** Above sea level, in map units. */
  height: number;
  /** In square metres. */
  area: number;
  style: number;
  isTall: boolean;
  /** Middle of a helipad, which has to stay clear. */
  pad?: Vec2 | false;
}

export function styleOf(b: RaisedBuilding, scale: number, roll: number): number {
  // prettier-ignore
  const { area, height, from, roof, isLarge, isOnTop } = b;
  const metres = area / scale ** 2;
  if (isOnTop) return from > 40 ? STYLE.glass : STYLE.shed;
  if (roof !== 'flat') return metres < 700 ? STYLE.house : STYLE.shed;
  // Silos and tanks are round, and chimneys are far taller than they are wide. Neither has windows.
  const isTank = metres < 2400 && height < 34 && b.outline.length > 7 && unevenness(b.outline) < 0.07;
  if (isTank || (metres < 330 && height > 26 && height > Math.sqrt(metres) * 2.6)) return STYLE.shed;
  if (height > 38) return roll < 0.58 ? STYLE.glass : STYLE.flats;
  if (metres > 2600 && height < 14) return STYLE.shed;
  if (metres < 190 && height < 8) return STYLE.house;
  if (height < 12) return isLarge || roll < 0.6 ? STYLE.shop : STYLE.flats;
  return roll < 0.2 ? STYLE.glass : roll < 0.45 ? STYLE.shop : STYLE.flats;
}

/** Builds one volume: walls, a roof that suits it, and for towers a base and setbacks. */
export function raiseBuilding(
  draft: Draft,
  b: RaisedBuilding,
  ground: number,
  scale: number,
): RoofDeck | null {
  const seed = steadyRandom(Math.round(b.x * 8), Math.round(b.y * 8));
  const roll = steadyRandom(Math.round(b.y * 6), Math.round(b.x * 6));
  const style = styleOf(b, scale, roll);
  const metres = b.area / scale ** 2;
  const [from, top] = [b.from * scale, b.height * scale];
  // Walls go a little way into the ground, so nothing floats on a slope.
  const low = b.isOnTop ? from - 0.02 : -0.35;
  const ring: readonly Vec2[] = signedArea(b.outline) < 0 ? [...b.outline].reverse() : b.outline;
  const middle: Vec2 = [b.x, b.y];

  const add = (p: Point3, n: Point3, along: number, height: number, piece: number) => {
    draft.position.push(...p);
    draft.normal.push(...n);
    draft.look.push(along, seed, height);
    draft.foot.push(ground, piece, style);
    return draft.position.length / 3 - 1;
  };
  const walls = (
    line: readonly Vec2[],
    lowAt: (p: Vec2) => number,
    topAt: (p: Vec2) => number,
    piece: number,
    facing = 1,
  ) => {
    // prettier-ignore
    let along = 0;
    line.forEach((p, i) => {
      const q = line[(i + 1) % line.length];
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (length < 1e-5) return;
      const n: Point3 = [(facing * (q[1] - p[1])) / length, 0, (facing * (p[0] - q[0])) / length];
      const [tp, tq] = [topAt(p), topAt(q)];
      const a = add([p[0], lowAt(p), p[1]], n, along, tp, piece);
      add([p[0], tp, p[1]], n, along, tp, piece);
      add([q[0], lowAt(q), q[1]], n, along + length, tq, piece);
      add([q[0], tq, q[1]], n, along + length, tq, piece);
      along += length;
      draft.index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    });
  };
  const cap = (line: readonly Vec2[], height: number, piece: number) => {
    const first = line.map((p) => add([p[0], height, p[1]], [0, 1, 0], 0, height, piece));
    for (const face of ShapeUtils.triangulateShape(line.map(([x, y]) => new Vector2(x, y)), [])) draft.index.push(...face.map((i) => first[i])); // prettier-ignore
  };
  const faces = (list: readonly Face[], piece: number) => {
    for (const { corners, normal } of list) {
      const first = corners.map((c) => add(c, normal, 0, top, piece));
      for (const face of ShapeUtils.triangulateShape(corners.map((c) => new Vector2(c[0], c[2])), [])) draft.index.push(...face.map((i) => first[i])); // prettier-ignore
    }
  };
  /** A flat roof sits a little below the top of its walls. Returns the part you could stand on. */
  const flatTop = (line: readonly Vec2[], bottom: number, height: number): readonly Vec2[] => {
    const lip = Math.min(0.075, height * 0.12);
    const inner = metres > 45 ? inset(line, 0.028) : null;
    if (!inner) {
      walls(line, () => bottom, () => height, PIECE.wall); // prettier-ignore
      cap(line, height, PIECE.roof);
      return line;
    }
    walls(line, () => bottom, () => height + lip, PIECE.wall); // prettier-ignore
    line.forEach((p, i) => {
      const j = (i + 1) % line.length;
      const corners: Point3[] = [p, line[j], inner[i], inner[j]].map((c) => [c[0], height + lip, c[1]]);
      const a = add(corners[0], [0, 1, 0], 0, height, PIECE.trim);
      for (const c of corners.slice(1)) add(c, [0, 1, 0], 0, height, PIECE.trim);
      draft.index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    });
    walls(inner, () => height, () => height + lip, PIECE.trim, -1); // prettier-ignore
    cap(inner, height, PIECE.roof);
    return inner;
  };

  if (b.roof === 'dome') {
    const drum = top * 0.62;
    walls(ring, () => low, () => drum, PIECE.wall); // prettier-ignore
    cap(ring, drum, PIECE.roof);
    const [around, up, radius] = [18, 6, Math.min(b.reach * 0.92, Math.sqrt(b.area / Math.PI) * 0.96)];
    const at = (i: number, j: number) => {
      const [turn, lift] = [(i / around) * Math.PI * 2, (j / up) * (Math.PI / 2)];
      const n: Point3 = [Math.cos(turn) * Math.cos(lift), Math.sin(lift), Math.sin(turn) * Math.cos(lift)];
      return add(
        [b.x + n[0] * radius, drum + n[1] * radius * 0.85, b.y + n[2] * radius],
        n,
        0,
        top,
        PIECE.trim,
      );
    };
    const first = draft.position.length / 3;
    for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) at(i, j);
    for (let j = 0; j < up; j++)
      for (let i = 0; i < around; i++) {
        const a = first + j * (around + 1) + i;
        draft.index.push(a, a + around + 1, a + 1, a + 1, a + around + 1, a + around + 2);
      }
    return null;
  }

  if (b.roof !== 'flat') {
    // The span across the ridge decides how high a pitched roof gets.
    const [nx, ny] = [-Math.sin(b.ridge), Math.cos(b.ridge)];
    const span = Math.max(...ring.map((p) => Math.abs((p[0] - b.x) * nx + (p[1] - b.y) * ny)));
    const rise = Math.min(0.42, span * (metres > 700 ? 0.28 : 0.5));
    const hipped = b.roof === 'hip' ? hipRoof(ring, middle, b.ridge, top, rise) : null;
    if (hipped) {
      walls(ring, () => low, () => top, PIECE.wall); // prettier-ignore
      faces(hipped, PIECE.tiles);
    } else {
      const gable = gableRoof(ring, middle, b.ridge, top, rise, metres < 700 ? 1.07 : 1.015);
      walls(gable.walls, () => low, gable.top, PIECE.wall); // prettier-ignore
      faces(gable.roof, PIECE.tiles);
    }
    return null;
  }

  // Towers stand on a wider base, and the tallest step in again near the top.
  const isTower = !b.isOnTop && b.height > 42 && metres > 380 && metres < 9000;
  const width = Math.sqrt(b.area);
  const shaft = isTower && roll > 0.22 ? inset(ring, Math.min(0.5, width * (0.05 + roll * 0.05))) : null;
  let deck: { line: readonly Vec2[]; height: number };
  if (shaft) {
    const base = (7 + Math.floor(roll * 3) * 3.4) * scale;
    flatTop(ring, low, base);
    const upper = b.height > 78 && roll > 0.45 ? inset(shaft, Math.min(0.42, width * 0.07)) : null;
    if (upper) {
      const step = top * (0.7 + seed * 0.14);
      flatTop(shaft, base - 0.02, step);
      deck = { line: flatTop(upper, step - 0.02, top), height: top };
    } else deck = { line: flatTop(shaft, base - 0.02, top), height: top };
  } else deck = { line: flatTop(ring, low, top), height: top };
  return { ring: deck.line, height: ground + deck.height, area: metres, style, isTall: b.height > 42 };
}
