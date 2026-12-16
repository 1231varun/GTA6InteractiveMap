import type { Vec2 } from './geometry';

/* Farm fields are laid like bricks on a slightly turned grid. The ground shader
   uses these same numbers, so the hedges planted here line up with what it draws. */
export const FIELD = { width: 15, depth: 9.5, turn: 0.14 } as const;

const [cos, sin] = [Math.cos(FIELD.turn), Math.sin(FIELD.turn)];
const toField = (x: number, y: number): Vec2 => [x * cos + y * sin, y * cos - x * sin];
const toMap = ([u, v]: Vec2): Vec2 => [u * cos - v * sin, u * sin + v * cos];
const shift = (row: number) => (((row % 2) + 2) % 2) * FIELD.width * 0.5;

const cellAt = (x: number, y: number) => {
  const [u, v] = toField(x, y);
  const row = Math.floor(v / FIELD.depth);
  return { u, v, row, column: Math.floor((u + shift(row)) / FIELD.width) };
};
const cornerOf = (column: number, row: number): Vec2 => [
  column * FIELD.width - shift(row),
  row * FIELD.depth,
];

export function fieldCentre(x: number, y: number): Vec2 {
  const { column, row } = cellAt(x, y);
  const [u, v] = cornerOf(column, row);
  return toMap([u + FIELD.width / 2, v + FIELD.depth / 2]);
}
/** Distance to the edge of the field. */
export function hedgeAt(x: number, y: number) {
  const { u, v, column, row } = cellAt(x, y);
  const [left, top] = cornerOf(column, row);
  return Math.min(u - left, left + FIELD.width - u, v - top, top + FIELD.depth - v);
}
/** Evenly spaced points along two sides of every field in an area. Neighbours share the other two. */
export function* hedgerows(x0: number, y0: number, x1: number, y1: number, gap: number): Generator<Vec2> {
  const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => toField(x, y)); // prettier-ignore
  const [us, vs] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
  const rows = [Math.floor(Math.min(...vs) / FIELD.depth), Math.ceil(Math.max(...vs) / FIELD.depth)];
  const columns = [Math.floor(Math.min(...us) / FIELD.width), Math.ceil(Math.max(...us) / FIELD.width) + 1];
  for (let row = rows[0]; row <= rows[1]; row++)
    for (let column = columns[0]; column <= columns[1]; column++) {
      const [u, v] = cornerOf(column, row);
      for (let a = 0; a < FIELD.width; a += gap) yield toMap([u + a, v]);
      for (let a = gap; a < FIELD.depth; a += gap) yield toMap([u, v + a]);
    }
}
