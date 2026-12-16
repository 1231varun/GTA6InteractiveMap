import { distanceTo } from '../../src/domain/distance';
import type { Vec2 } from '../../src/domain/geometry';

export { distanceTo };

/** A picture where 1 marks the cells that belong to something. */
export type Mask = Uint8Array;

/** Makes a mask from a rule. A plain loop, because Uint8Array.from copies big pictures into a list first. */
export function maskFrom(size: number, isIn: (i: number) => boolean): Mask {
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i++) if (isIn(i)) out[i] = 1;
  return out;
}

/** Distance to the edge of a shape: positive inside, negative outside. */
export function signedDistance(mask: Mask, width: number): Float32Array {
  const outside = distanceTo(mask, width, 1);
  const inside = distanceTo(mask, width, 0);
  return outside.map((d, i) => (d > 0 ? 0.5 - d : inside[i] - 0.5));
}

/** Rounds off the staircase that comes from measuring square cells. */
export function soften(field: Float32Array, width: number, passes = 1): Float32Array {
  const height = field.length / width;
  let from: Float32Array = field;
  let to: Float32Array = new Float32Array(field.length);
  for (let pass = 0; pass < passes; pass++)
    for (const step of [1, width]) {
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          const isEdge = step === 1 ? x === 0 || x === width - 1 : y === 0 || y === height - 1;
          to[i] = isEdge ? from[i] : from[i] * 0.5 + (from[i - step] + from[i + step]) * 0.25;
        }
      [from, to] = [to, pass === 0 && step === 1 ? new Float32Array(field.length) : from];
    }
  return from;
}

/** The share of marked cells in the square around each one. */
export function shareAround(mask: Mask, width: number, reach: number): Float32Array {
  const height = mask.length / width;
  const sums = new Float32Array(mask.length);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = -reach; x < width; x++) {
      if (x + reach < width) sum += mask[y * width + x + reach];
      if (x - reach - 1 >= 0) sum -= mask[y * width + x - reach - 1];
      if (x >= 0) sums[y * width + x] = sum;
    }
  }
  const out = new Float32Array(mask.length);
  const area = (2 * reach + 1) ** 2;
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -reach; y < height; y++) {
      if (y + reach < height) sum += sums[(y + reach) * width + x];
      if (y - reach - 1 >= 0) sum -= sums[(y - reach - 1) * width + x];
      if (y >= 0) out[y * width + x] = sum / area;
    }
  }
  return out;
}

/** Visits each connected patch of marked cells, corners included. */
export function eachPatch(mask: Mask, width: number, visit: (cells: number[]) => void) {
  const seen = new Uint8Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    for (let at = 0; at < cells.length; at++) {
      const i = cells[at];
      const x = i % width;
      for (let dy = -width; dy <= width; dy += width)
        for (let dx = -1; dx < 2; dx++) {
          const n = i + dy + dx;
          if (n < 0 || n >= mask.length || x + dx < 0 || x + dx >= width || !mask[n] || seen[n]) continue;
          seen[n] = 1;
          cells.push(n);
        }
    }
    visit(cells);
  }
}

/** Wears shapes down to their centre-lines, one cell wide (Zhang and Suen's method). */
export function thin(mask: Mask, width: number): Mask {
  const out = mask.slice();
  const height = mask.length / width;
  // Cells on the rim of the picture would need neighbours that don't exist.
  for (let x = 0; x < width; x++) out[x] = out[(height - 1) * width + x] = 0;
  for (let y = 0; y < height; y++) out[y * width] = out[y * width + width - 1] = 0;
  const ring = [-width, -width + 1, 1, width + 1, width, width - 1, -1, -width - 1];
  let live: number[] = [];
  for (let i = 0; i < out.length; i++) if (out[i]) live.push(i);
  for (let changed = true; changed;) {
    changed = false;
    for (const second of [false, true]) {
      const gone: number[] = [];
      for (const i of live) {
        let [count, turns] = [0, 0];
        for (let k = 0; k < 8; k++) {
          const here = out[i + ring[k]];
          count += here;
          if (!here && out[i + ring[(k + 1) % 8]]) turns++;
        }
        if (count < 2 || count > 6 || turns !== 1) continue;
        const [n, e, s, w] = [out[i + ring[0]], out[i + ring[2]], out[i + ring[4]], out[i + ring[6]]];
        if (second ? !(n && e && w) && !(n && s && w) : !(n && e && s) && !(e && s && w)) gone.push(i);
      }
      for (const i of gone) out[i] = 0;
      if (gone.length) {
        changed = true;
        live = live.filter((i) => out[i]);
      }
    }
  }
  return out;
}

export interface Line {
  /** Cells along the line, as x and y. */
  points: Vec2[];
  from: number;
  to: number;
}

/** Turns centre-lines into a network: lines that meet at numbered junctions. */
export function traceNetwork(lines: Mask, width: number, shortest: number): Line[] {
  const step = [-width, 1, width, -1, -width + 1, width + 1, width - 1, -width - 1];
  // A diagonal counts only when there's no way round by the side, or every bend would look like a junction.
  const next = (i: number) =>
    step.filter((s, k) => {
      if (!lines[i + s]) return false;
      if (k < 4) return true;
      const across = s === -width + 1 || s === width + 1 ? 1 : -1;
      return !lines[i + across] && !lines[i + s - across];
    });
  const isNode = (i: number) => next(i).length !== 2;
  const at = (i: number): Vec2 => [i % width, Math.floor(i / width)];
  const used = new Set<string>();
  const found: { cells: number[] }[] = [];
  const follow = (start: number, first: number) => {
    const cells = [start, start + first];
    used.add(`${start},${first}`);
    while (!isNode(cells[cells.length - 1]) && cells[cells.length - 1] !== start) {
      const here = cells[cells.length - 1];
      const before = cells[cells.length - 2];
      const on = next(here).find((s) => here + s !== before);
      if (on === undefined) break;
      cells.push(here + on);
    }
    const last = cells[cells.length - 1];
    used.add(`${last},${cells[cells.length - 2] - last}`);
    for (const c of cells) passed[c] = 1;
    found.push({ cells });
  };
  const passed = new Uint8Array(lines.length);
  for (let i = 0; i < lines.length; i++)
    if (lines[i] && isNode(i)) for (const s of next(i)) if (!used.has(`${i},${s}`)) follow(i, s);
  // What's left are loops that never meet anything.
  for (let i = 0; i < lines.length; i++) {
    const [s] = lines[i] && !passed[i] ? next(i) : [];
    if (s !== undefined) follow(i, s);
  }

  // Junctions only a step or two apart are one junction.
  const parent = new Map<number, number>();
  const root = (i: number): number => {
    const p = parent.get(i);
    return p === undefined || p === i ? i : root(p);
  };
  const isStub = ({ cells }: { cells: number[] }) =>
    cells.length <= 4 && cells[0] !== cells[cells.length - 1];
  for (const line of found)
    if (isStub(line)) parent.set(root(line.cells[0]), root(line.cells[line.cells.length - 1]));
  let network = found
    .filter((line) => !isStub(line))
    .map(({ cells }) => ({ points: cells.map(at), from: root(cells[0]), to: root(cells[cells.length - 1]) }));

  // Short dead ends are only roughness along the edge of a wide road.
  const ends = () => {
    const count = new Map<number, number>();
    for (const { from, to } of network) for (const n of [from, to]) count.set(n, (count.get(n) ?? 0) + 1);
    return count;
  };
  const count = ends();
  network = network.filter(
    ({ points, from, to }) =>
      points.length >= shortest || (count.get(from)! > 1 && count.get(to)! > 1) || from === to,
  );
  return network;
}

const heading = (points: readonly Vec2[]): Vec2 => {
  const [a, b] = [points[0], points[Math.min(points.length - 1, 5)]];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
};

/** Joins lines that run straight on through a junction, so a street stays one street. */
export function joinStraight<T extends Line & { group: number }>(lines: readonly T[], sharpest = 0.7): T[] {
  type End = { line: number; isStart: boolean; out: Vec2 };
  const meeting = new Map<number, End[]>();
  lines.forEach((line, i) => {
    const add = (node: number, end: End) => meeting.set(node, [...(meeting.get(node) ?? []), end]);
    if (line.from === line.to) return;
    add(line.from, { line: i, isStart: true, out: heading(line.points) });
    add(line.to, { line: i, isStart: false, out: heading([...line.points].reverse()) });
  });
  const partner = new Map<string, End>();
  const key = (e: End) => `${e.line},${e.isStart}`;
  for (const ends of meeting.values()) {
    const pairs = ends
      .flatMap((a, i) => ends.slice(i + 1).map((b) => ({ a, b, bend: a.out[0] * b.out[0] + a.out[1] * b.out[1] })))
      .filter(({ a, b, bend }) => bend < -sharpest && a.line !== b.line && lines[a.line].group === lines[b.line].group)
      .sort((p, q) => p.bend - q.bend); // prettier-ignore
    for (const { a, b } of pairs) {
      if (partner.has(key(a)) || partner.has(key(b))) continue;
      partner.set(key(a), b);
      partner.set(key(b), a);
    }
  }
  const done = new Set<number>();
  const chainFrom = (start: number, isStart: boolean) => {
    // Enter by one end, leave by the other, and carry on into whatever is paired there.
    const points: Vec2[] = [];
    let [i, forwards] = [start, isStart];
    let last = lines[start];
    while (!done.has(i)) {
      done.add(i);
      last = lines[i];
      const along = forwards ? last.points : [...last.points].reverse();
      points.push(...(points.length ? along.slice(1) : along));
      const onward = partner.get(`${i},${!forwards}`);
      if (!onward) break;
      [i, forwards] = [onward.line, onward.isStart];
    }
    return { ...last, points };
  };
  const joined: T[] = [];
  lines.forEach((_, i) => {
    for (const isStart of [true, false])
      if (!done.has(i) && !partner.has(`${i},${isStart}`)) joined.push(chainFrom(i, isStart));
  });
  lines.forEach((_, i) => {
    if (!done.has(i)) joined.push(chainFrom(i, true));
  });
  return joined;
}

/** Leaves out points that make no visible difference. */
export function simplify(points: readonly Vec2[], slack: number): Vec2[] {
  if (points.length < 3) return [...points];
  const [a, b] = [points[0], points[points.length - 1]];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [worst, at] = [0, 0];
  points.forEach(([x, y], i) => {
    const off = length
      ? Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / length
      : Math.hypot(x - a[0], y - a[1]);
    if (off > worst) [worst, at] = [off, i];
  });
  if (worst <= slack) return [a, b];
  return [...simplify(points.slice(0, at + 1), slack).slice(0, -1), ...simplify(points.slice(at), slack)];
}

/** Grows every shape by a few cells and shrinks it back, which closes narrow gaps. */
export function closeGaps(mask: Mask, width: number, reach: number): Mask {
  const out = distanceTo(mask, width);
  const grown = maskFrom(mask.length, (i) => out[i] <= reach);
  const back = distanceTo(grown, width, 0);
  return maskFrom(mask.length, (i) => back[i] > reach);
}

/** Evens out the jitter of a line that was walked cell by cell. The ends stay put. */
export function steady(points: readonly Vec2[], passes: number): Vec2[] {
  let line = [...points];
  for (let pass = 0; pass < passes; pass++)
    line = line.map((p, i) => {
      const [a, b] = [line[i - 1], line[i + 1]];
      return a && b ? [(a[0] + b[0]) / 4 + p[0] / 2, (a[1] + b[1]) / 4 + p[1] / 2] : p;
    });
  return line;
}

/** Links dead ends that face each other, such as a street that passes under a highway. */
export function bridgeGaps<T extends Line>(lines: readonly T[], longest: number): T[] {
  const count = new Map<number, number>();
  for (const { from, to } of lines) for (const n of [from, to]) count.set(n, (count.get(n) ?? 0) + 1);
  const ends = lines.flatMap((line) =>
    [true, false]
      .filter((isStart) => count.get(isStart ? line.from : line.to) === 1)
      .map((isStart) => {
        const points = isStart ? line.points : [...line.points].reverse();
        return { line, node: isStart ? line.from : line.to, at: points[0], out: heading(points) };
      }),
  );
  const taken = new Set<number>();
  const links: T[] = [];
  const pairs = ends
    .flatMap((a, i) =>
      ends.slice(i + 1).map((b) => {
        const [dx, dy] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
        const gap = Math.hypot(dx, dy);
        // Both must point straight at each other across the gap.
        const aligned = gap > 0 && gap < longest ? Math.max((dx * a.out[0] + dy * a.out[1]) / gap, -(dx * b.out[0] + dy * b.out[1]) / gap) : 1; // prettier-ignore
        return { a, b, gap, aligned };
      }),
    )
    .filter(({ aligned }) => aligned < -0.9)
    .sort((p, q) => p.gap - q.gap);
  for (const { a, b } of pairs) {
    if (taken.has(a.node) || taken.has(b.node)) continue;
    taken.add(a.node).add(b.node);
    links.push({ ...a.line, points: [a.at, b.at], from: a.node, to: b.node });
  }
  return [...lines, ...links];
}

/**
 * Squares up a building that was traced from a picture: walls that nearly follow its main direction
 * are made to, and corners are put back where those walls meet. Odd shapes are left as they are.
 */
export function squareUp(points: readonly Vec2[], slack = 3): Vec2[] {
  const n = points.length;
  if (n < 4) return [...points];
  const walls = points.map((a, i) => {
    const b = points[(i + 1) % n];
    return {
      a,
      b,
      length: Math.hypot(b[0] - a[0], b[1] - a[1]),
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    };
  });
  // Averaging four times the angle treats all four sides of a rectangle alike.
  const [sx, sy] = walls.reduce(([x, y], w) => [x + Math.cos(w.angle * 4) * w.length, y + Math.sin(w.angle * 4) * w.length], [0, 0]); // prettier-ignore
  const main = Math.atan2(sy, sx) / 4;
  const quarter = Math.PI / 2;
  const lines = walls.map((w) => {
    const turns = (w.angle - main) / quarter;
    const off = Math.abs(turns - Math.round(turns)) * 90;
    const angle = off < 24 || w.length < 4 ? main + Math.round(turns) * quarter : w.angle;
    return { x: (w.a[0] + w.b[0]) / 2, y: (w.a[1] + w.b[1]) / 2, dx: Math.cos(angle), dy: Math.sin(angle) };
  });
  const out: Vec2[] = [];
  lines.forEach((line, i) => {
    const before = lines[(i + n - 1) % n];
    const corner = points[i];
    const cross = before.dx * line.dy - before.dy * line.dx;
    if (Math.abs(cross) < 0.2) {
      // Two walls in the same direction, one set back from the other: step straight across.
      const onto = (l: typeof line): Vec2 => {
        const t = (corner[0] - l.x) * l.dx + (corner[1] - l.y) * l.dy;
        return [l.x + l.dx * t, l.y + l.dy * t];
      };
      const [p, q] = [onto(before), onto(line)];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.2) out.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
      else out.push(p, q);
      return;
    }
    const t = ((line.x - before.x) * line.dy - (line.y - before.y) * line.dx) / cross;
    out.push([before.x + before.dx * t, before.y + before.dy * t]);
  });
  const far = out.some(
    (p) => Math.min(...points.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))) > slack * 1.5,
  );
  const areaOf = (ring: readonly Vec2[]) => Math.abs(ring.reduce((sum, a, i) => sum + a[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * a[1], 0)) / 2; // prettier-ignore
  const ratio = areaOf(out) / areaOf(points);
  return far || ratio < 0.8 || ratio > 1.25 ? [...points] : out;
}

/** The same for a closed outline, where no corner is special. */
export function simplifyRing(points: readonly Vec2[], slack: number): Vec2[] {
  let far = 0;
  const from = (q: Vec2) => Math.hypot(q[0] - points[0][0], q[1] - points[0][1]);
  points.forEach((p, i) => {
    if (from(p) > from(points[far])) far = i;
  });
  const [there, back] = [points.slice(0, far + 1), [...points.slice(far), points[0]]];
  const ring = [...simplify(there, slack).slice(0, -1), ...simplify(back, slack).slice(0, -1)];
  return ring.length < 3 ? [...points] : ring;
}
