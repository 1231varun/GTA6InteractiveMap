import type { Vec2 } from '../../src/domain/geometry';

/** A building's outline on a map image, in pixels, clockwise as you look at it. */
export interface Footprint {
  outline: Vec2[];
  /** In pixels. */
  area: number;
  /** Cut off by the edge of the image. */
  isCut: boolean;
}

/** Steps east, south, west and north, and the pixels ahead on the left and right of each. */
const STEPS = [
  { by: [1, 0], left: [0, -1], right: [0, 0] },
  { by: [0, 1], left: [0, 0], right: [-1, 0] },
  { by: [-1, 0], left: [-1, 0], right: [-1, -1] },
  { by: [0, -1], left: [-1, -1], right: [0, -1] },
] as const;

/** Walks around one shape with the shape on the right, noting each corner. */
function walk(isInside: (x: number, y: number) => boolean, startX: number, startY: number): Vec2[] {
  const corners: Vec2[] = [];
  let [x, y, heading, hasTurned] = [startX, startY, 0, true];
  do {
    if (hasTurned) corners.push([x, y]);
    x += STEPS[heading].by[0];
    y += STEPS[heading].by[1];
    const { left, right } = STEPS[heading];
    hasTurned = true;
    if (!isInside(x + right[0], y + right[1])) heading = (heading + 1) % 4;
    else if (isInside(x + left[0], y + left[1])) heading = (heading + 3) % 4;
    else hasTurned = false;
  } while (x !== startX || y !== startY || heading !== 0);
  return corners;
}

const offLine = ([x, y]: Vec2, [ax, ay]: Vec2, [bx, by]: Vec2) => {
  const length = Math.hypot(bx - ax, by - ay);
  return length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
};
/** Keeps only the corners that matter, so a slanted wall is one wall and not a staircase. */
function straighten(points: Vec2[], slack: number): Vec2[] {
  const keep = (from: number, to: number): Vec2[] => {
    let [worst, at] = [slack, -1];
    for (let i = from + 1; i < to; i++) {
      const off = offLine(points[i], points[from], points[to % points.length]);
      if (off > worst) [worst, at] = [off, i];
    }
    return at < 0 ? [points[from]] : [...keep(from, at), ...keep(at, to)];
  };
  // Split at the corner farthest from the first, so neither half starts as a single point.
  let far = 0;
  points.forEach((p, i) => {
    const distance = (q: Vec2) => Math.hypot(q[0] - points[0][0], q[1] - points[0][1]);
    if (distance(p) > distance(points[far])) far = i;
  });
  return [...keep(0, far), ...keep(far, points.length)];
}

/** Outlines every separate shape in a mask. */
export function traceFootprints(mask: Uint8Array, width: number, smallest = 12, slack = 1.1): Footprint[] {
  const height = mask.length / width;
  const label = new Int32Array(mask.length);
  const found: Footprint[] = [];
  let id = 0;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start]) continue;
    id++;
    let area = 0;
    let isCut = false;
    const queue = [start];
    label[start] = id;
    while (queue.length) {
      const i = queue.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      area++;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) isCut = true;
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }
    function visit(i: number) {
      if (!mask[i] || label[i]) return;
      label[i] = id;
      queue.push(i);
    }
    if (area < smallest) continue;
    const isInside = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < width && y < height && label[y * width + x] === id;
    const x = start % width;
    const outline = straighten(walk(isInside, x, (start - x) / width), slack);
    if (outline.length > 2) found.push({ outline, area, isCut });
  }
  return found;
}
