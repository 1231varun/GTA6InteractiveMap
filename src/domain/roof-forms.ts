import type { Vec2 } from './geometry';

export type Point3 = readonly [x: number, h: number, y: number];

/** A flat piece of a building: its corners in order, and which way it faces. */
export interface Face {
  corners: Point3[];
  normal: Point3;
}

export const signedArea = (ring: readonly Vec2[]) =>
  ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length];
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;

/** Moves every wall inwards by the same distance. Null when the shape is too thin for that. */
export function inset(ring: readonly Vec2[], by: number): Vec2[] | null {
  const n = ring.length;
  const area = signedArea(ring);
  const inward = Math.sign(area);
  const walls = ring.map((a, i) => {
    const b = ring[(i + 1) % n];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [dx, dy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    return { x: a[0] - dy * by * inward, y: a[1] + dx * by * inward, dx, dy };
  });
  const out: Vec2[] = walls.map((wall, i) => {
    const before = walls[(i + n - 1) % n];
    const cross = before.dx * wall.dy - before.dy * wall.dx;
    if (Math.abs(cross) < 0.05) return [wall.x, wall.y];
    const t = ((wall.x - before.x) * wall.dy - (wall.y - before.y) * wall.dx) / cross;
    return [before.x + before.dx * t, before.y + before.dy * t];
  });
  // Walls that turned round, or a shape that grew, mean it collapsed on the way.
  const isSound = out.every((a, i) => {
    const b = out[(i + 1) % n];
    return (b[0] - a[0]) * walls[i].dx + (b[1] - a[1]) * walls[i].dy > 0;
  });
  const left = signedArea(out) * inward;
  return isSound && left > Math.abs(area) * 0.12 && left < Math.abs(area) ? out : null;
}

export const shrinkTowards = (ring: readonly Vec2[], [x, y]: Vec2, share: number): Vec2[] =>
  ring.map((p) => [x + (p[0] - x) * share, y + (p[1] - y) * share]);

/** The part of a shape on one side of a line. */
function clip(ring: readonly Vec2[], side: (p: Vec2) => number): Vec2[] {
  const out: Vec2[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const [da, db] = [side(a), side(b)];
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return out;
}

export interface Pitched {
  /** Height of the wall's top at a spot, so gable ends reach up to the ridge. */
  top: (p: Vec2) => number;
  /** The outline again, with corners added where the ridge meets a wall. */
  walls: Vec2[];
  roof: Face[];
}

/** A roof of two slopes that meet along a ridge through the middle, on any outline. */
export function gableRoof(
  ring: readonly Vec2[],
  [cx, cy]: Vec2,
  ridge: number,
  eaves: number,
  rise: number,
  overhang = 1.05,
): Pitched {
  // prettier-ignore
  const [nx, ny] = [-Math.sin(ridge), Math.cos(ridge)];
  const off = (p: Vec2) => (p[0] - cx) * nx + (p[1] - cy) * ny;
  const half = Math.max(...ring.map((p) => Math.abs(off(p)))) || 1;
  const top = (p: Vec2) => eaves + rise * (1 - Math.abs(off(p)) / half);
  const walls: Vec2[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    walls.push(a);
    const [da, db] = [off(a), off(b)];
    if (da * db < -1e-9) {
      const t = da / (da - db);
      walls.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  const cover = shrinkTowards(ring, [cx, cy], overhang);
  const steep = rise / half;
  const roof = [1, -1].flatMap((side): Face[] => {
    const piece = clip(cover, (p) => off(p) * side);
    if (piece.length < 3) return [];
    const length = Math.hypot(steep, 1);
    return [{ corners: piece.map((p) => [p[0], top(p) + 0.004, p[1]]), normal: [(nx * side * steep) / length, 1 / length, (ny * side * steep) / length] }]; // prettier-ignore
  });
  return { top, walls, roof };
}

/** A roof that slopes on all four sides. Only for outlines that are close to a rectangle. */
export function hipRoof(
  ring: readonly Vec2[],
  [cx, cy]: Vec2,
  ridge: number,
  eaves: number,
  rise: number,
): Face[] | null {
  // prettier-ignore
  const [dx, dy] = [Math.cos(ridge), Math.sin(ridge)];
  const along = ring.map((p) => (p[0] - cx) * dx + (p[1] - cy) * dy);
  const across = ring.map((p) => -(p[0] - cx) * dy + (p[1] - cy) * dx);
  let [a0, a1, b0, b1] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
  if (Math.abs(signedArea(ring)) < (a1 - a0) * (b1 - b0) * 0.8) return null;
  const grow = 0.02;
  [a0, a1, b0, b1] = [a0 - grow, a1 + grow, b0 - grow, b1 + grow];
  const middle = (b0 + b1) / 2;
  const run = Math.min((b1 - b0) / 2, (a1 - a0) / 2);
  const at = (a: number, b: number, h: number): Point3 => [cx + a * dx - b * dy, h, cy + a * dy + b * dx];
  const [r0, r1] = [at(a0 + run, middle, eaves + rise), at(a1 - run, middle, eaves + rise)];
  const [p, q, r, s] = [at(a0, b0, eaves), at(a1, b0, eaves), at(a1, b1, eaves), at(a0, b1, eaves)];
  const face = (corners: Point3[], ox: number, oy: number, reach: number): Face => {
    const steep = rise / reach;
    const length = Math.hypot(steep, 1);
    return { corners, normal: [((ox * dx - oy * dy) * steep) / length, 1 / length, ((ox * dy + oy * dx) * steep) / length] }; // prettier-ignore
  };
  const halfWidth = (b1 - b0) / 2;
  return [face([p, q, r1, r0], 0, -1, halfWidth), face([r, s, r0, r1], 0, 1, halfWidth), face([q, r, r1], 1, 0, run), face([s, p, r0], -1, 0, run)]; // prettier-ignore
}

/** How evenly round an outline is: close to 0 for a circle, above 0.1 for a square. */
export function unevenness(outline: readonly Vec2[]) {
  const n = outline.length;
  const [x, y] = [outline.reduce((s, p) => s + p[0], 0) / n, outline.reduce((s, p) => s + p[1], 0) / n];
  // Corners alone would make a square look round, so look at the middle of each side too.
  const reach = outline.flatMap((p, i) => {
    const q = outline[(i + 1) % n];
    return [Math.hypot(p[0] - x, p[1] - y), Math.hypot((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - y)];
  });
  const mean = reach.reduce((s, r) => s + r, 0) / reach.length;
  return Math.sqrt(reach.reduce((s, r) => s + (r - mean) ** 2, 0) / reach.length) / mean;
}
