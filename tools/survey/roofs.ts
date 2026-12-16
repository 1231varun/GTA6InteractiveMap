import { traceFootprints } from '../../src/domain/footprints';
import type { Vec2 } from '../../src/domain/geometry';
import { unevenness } from '../../src/domain/roof-forms';
import type { RoofShape } from '../../src/domain/survey-format';
import { isLargeShade } from './kinds';
import type { Mask } from './raster';

/** One volume of a building: its outline in cells, and what its shading says about the roof. */
export interface Part {
  outline: Vec2[];
  area: number;
  /** Drawn in the darker shade the map keeps for larger blocks. */
  isLarge: boolean;
  roof: RoofShape;
  /** Which way the ridge runs, in radians clockwise from east. */
  ridge: number;
  /** A box standing on the roof of the part before it. */
  isOnTop: boolean;
  /** Parts that touch share a number. */
  block: number;
  /** The first cell of the block, reading across and then down. Every window that sees it agrees on it. */
  anchor: Vec2;
}

interface Region {
  id: number;
  cells: number[];
  tone: number;
  isLarge: boolean;
  /** 1 faces the light, -1 faces away, 0 is level. */
  slope: number;
  isShaded: boolean;
  /** How many cell edges it shares with each neighbour. 0 is open ground. */
  beside: Map<number, number>;
  block: number;
}

/** Level roofs have one tone for each shade of building. Sloping ones are lighter or darker. */
const LEVEL = { large: 128, small: 154 };
const SMALLEST_REGION = 12;

/** Divides buildings into patches of even tone. The map draws a thin line around each volume. */
function findRegions(buildings: Mask, tone: Uint8Array, blue: Uint8Array, width: number) {
  const label = new Int32Array(buildings.length);
  const isEven = new Uint8Array(buildings.length);
  const inside: number[] = [];
  for (let i = 0; i < buildings.length; i++) {
    if (!buildings[i]) continue;
    inside.push(i);
    const jump = Math.max(...[i - 1, i + 1, i - width, i + width].map((n) => (buildings[n] ? Math.abs(tone[n] - tone[i]) : 0))); // prettier-ignore
    if (jump <= 3) isEven[i] = 1;
  }
  const groups: number[][] = [[]];
  // Painted roofs, ships and signs have colours of their own. Each is one volume, whatever its pattern.
  const isOdd = (i: number) => blue[i] < 20 || blue[i] > 66;
  for (const start of inside) {
    if (!isOdd(start) || label[start]) continue;
    const cells = [start];
    label[start] = groups.length;
    for (let at = 0; at < cells.length; at++)
      for (const n of [cells[at] - 1, cells[at] + 1, cells[at] - width, cells[at] + width])
        if (buildings[n] && !label[n] && isOdd(n)) {
          label[n] = groups.length;
          cells.push(n);
        }
    if (cells.length < 120) {
      for (const c of cells) label[c] = 0;
      groups.push([]);
    } else groups.push(cells);
  }
  for (const start of inside) {
    if (!isEven[start] || label[start]) continue;
    const id = groups.length;
    const cells = [start];
    label[start] = id;
    let sum = tone[start];
    for (let at = 0; at < cells.length; at++)
      for (const n of [cells[at] - 1, cells[at] + 1, cells[at] - width, cells[at] + width]) {
        if (!isEven[n] || label[n] || Math.abs(tone[n] - tone[cells[at]]) > 3) continue;
        if (Math.abs(tone[n] - sum / cells.length) > 6) continue;
        label[n] = id;
        sum += tone[n];
        cells.push(n);
      }
    if (cells.length < SMALLEST_REGION) {
      for (const c of cells) label[c] = 0;
      groups.push([]);
    } else groups.push(cells);
  }
  // The lines between volumes belong to whichever side reaches them first.
  const spread = (rounds: number) => {
    let edge = inside.filter((i) => !label[i]);
    for (let round = 0; round < rounds && edge.length; round++) {
      const claims: [number, number][] = [];
      const left: number[] = [];
      for (const i of edge) {
        const near = [i - 1, i + 1, i - width, i + width].filter((n) => buildings[n] && label[n]);
        if (!near.length) left.push(i);
        else claims.push([i, label[near.sort((a, b) => Math.abs(tone[a] - tone[i]) - Math.abs(tone[b] - tone[i]))[0]]]); // prettier-ignore
      }
      for (const [i, id] of claims) {
        label[i] = id;
        groups[id].push(i);
      }
      edge = left;
      if (!claims.length) break;
    }
    return edge;
  };
  // Whatever stays unclaimed and is sizeable has shading that changes all over: something round.
  const shaded = new Set<number>();
  for (const start of spread(5)) {
    if (label[start]) continue;
    const cells = [start];
    label[start] = groups.length;
    for (let at = 0; at < cells.length; at++)
      for (const n of [cells[at] - 1, cells[at] + 1, cells[at] - width, cells[at] + width])
        if (buildings[n] && !label[n]) {
          label[n] = groups.length;
          cells.push(n);
        }
    shaded.add(groups.length);
    groups.push(cells);
  }

  const regions = new Map<number, Region>();
  groups.forEach((cells, id) => {
    if (!cells.length) return;
    const average = (data: Uint8Array) => cells.reduce((sum, i) => sum + data[i], 0) / cells.length;
    const [light, tint] = [average(tone), average(blue)];
    const isLarge = isLargeShade(tint, light);
    const off = light - (isLarge ? LEVEL.large : LEVEL.small);
    const beside = new Map<number, number>();
    for (const i of cells)
      for (const n of [i - 1, i + 1, i - width, i + width]) {
        const other = buildings[n] ? label[n] : 0;
        if (other !== id) beside.set(other, (beside.get(other) ?? 0) + 1);
      }
    const slope = tint < 20 || Math.abs(off) < 5.5 ? 0 : Math.sign(off);
    regions.set(id, { id, cells, tone: light, isLarge, slope, isShaded: shaded.has(id), beside, block: 0 });
  });
  return { regions, label };
}

/** Middle, length, breadth and direction of a set of cells. */
function measure(cells: readonly number[], width: number) {
  const n = cells.length;
  let [x, y] = [0, 0];
  for (const i of cells) [x, y] = [x + (i % width), y + Math.floor(i / width)];
  [x, y] = [x / n, y / n];
  let [xx, yy, xy] = [0, 0, 0];
  for (const i of cells) {
    const [dx, dy] = [(i % width) - x, Math.floor(i / width) - y];
    [xx, yy, xy] = [xx + dx * dx, yy + dy * dy, xy + dx * dy];
  }
  const [mean, gap] = [(xx + yy) / 2 / n, Math.hypot((xx - yy) / 2, xy) / n];
  // A bar of length L has a variance of L squared over twelve.
  return { x, y, long: Math.sqrt(12 * (mean + gap)), short: Math.sqrt(12 * Math.max(0, mean - gap)), angle: Math.atan2(2 * xy, xx - yy) / 2 }; // prettier-ignore
}

/**
 * Roofs too small to show each slope as a patch of its own. One half being lighter than the other still
 * gives a ridge away, and when that's true both ways round, all four sides slope.
 */
function smallRoof(
  cells: readonly number[],
  tone: Uint8Array,
  isOwn: (i: number) => boolean,
  width: number,
  angle: number,
) {
  // prettier-ignore
  const inner = cells.filter((i) => [i - 1, i + 1, i - width, i + width].every(isOwn));
  if (inner.length < 14) return null;
  const middle = measure(cells, width);
  const split = (turn: number) => {
    const [nx, ny] = [-Math.sin(turn), Math.cos(turn)];
    const sums = [0, 0];
    const counts = [0, 0];
    for (const i of inner) {
      const off = ((i % width) - middle.x) * nx + (Math.floor(i / width) - middle.y) * ny;
      if (Math.abs(off) < 0.6) continue;
      const side = off > 0 ? 1 : 0;
      sums[side] += tone[i];
      counts[side]++;
    }
    return counts[0] && counts[1] ? Math.abs(sums[0] / counts[0] - sums[1] / counts[1]) : 0;
  };
  const [along, across] = [split(angle), split(angle + Math.PI / 2)];
  const best = Math.max(along, across);
  if (best < 8) return null;
  if (Math.min(along, across) > best * 0.6) return { roof: 'hip' as const, ridge: angle };
  return { roof: 'gable' as const, ridge: along > across ? angle : angle + Math.PI / 2 };
}

/** Reads every volume of every building in a picture, with its roof. */
export function readParts(
  buildings: Mask,
  tone: Uint8Array,
  blue: Uint8Array,
  width: number,
  smallest: number,
): Part[] {
  // prettier-ignore
  const { regions, label } = findRegions(buildings, tone, blue, width);
  const groupOf = new Map<number, number>([...regions.keys()].map((id) => [id, id]));
  const members = (id: number) => [...groupOf].filter(([, g]) => g === id).map(([r]) => regions.get(r)!);

  // A lit side and a shaded side that meet along most of their length are one pitched roof.
  const sides = new Map([...regions.values()].filter((r) => r.slope).map((r) => [r.id, measure(r.cells, width)])); // prettier-ignore
  const pairs: { a: Region; b: Region; score: number; border: number }[] = [];
  for (const a of regions.values()) {
    if (a.slope !== 1) continue;
    for (const [id, border] of a.beside) {
      const b = regions.get(id);
      if (!b || b.slope !== -1 || b.isLarge !== a.isLarge || border < 5) continue;
      const [la, lb] = [sides.get(a.id)!.long, sides.get(b.id)!.long];
      const ratio = a.cells.length / b.cells.length;
      if (border < 0.45 * Math.min(la, lb) || ratio < 0.3 || ratio > 3.4) continue;
      pairs.push({ a, b, border, score: border / Math.max(la, lb) });
    }
  }
  const shape = new Map<number, RoofShape>();
  const ridge = new Map<number, number>();
  const used = new Set<number>();
  for (const { a, b } of pairs.sort((p, q) => q.score - p.score)) {
    if (used.has(a.id) || used.has(b.id)) continue;
    used.add(a.id).add(b.id);
    groupOf.set(b.id, a.id);
    shape.set(a.id, 'gable');
    const seam = a.cells.filter((i) => [i - 1, i + 1, i - width, i + width].some((n) => label[n] === b.id));
    ridge.set(a.id, measure(seam, width).angle);
  }
  // The triangular ends of a hipped roof touch both of its long sides.
  for (const r of regions.values()) {
    if (!r.slope || used.has(r.id)) continue;
    const edge = [...r.beside.values()].reduce((sum, v) => sum + v, 0);
    for (const [id, kind] of shape) {
      const pair = members(id);
      const touching = pair.map((m) => r.beside.get(m.id) ?? 0);
      const size = pair.reduce((sum, m) => sum + m.cells.length, 0);
      if (touching.filter((t) => t > 2).length < 2 || touching.reduce((s, t) => s + t, 0) < edge * 0.3 || r.cells.length > size * 0.45) continue; // prettier-ignore
      groupOf.set(r.id, id);
      used.add(r.id);
      if (kind === 'gable') shape.set(id, 'hip');
      break;
    }
  }

  // Number the blocks of touching volumes.
  let blocks = 0;
  for (const start of regions.values()) {
    if (start.block) continue;
    start.block = ++blocks;
    const queue = [start];
    while (queue.length)
      for (const id of queue.pop()!.beside.keys()) {
        const next = regions.get(id);
        if (!next || next.block) continue;
        next.block = blocks;
        queue.push(next);
      }
  }

  const anchors = new Map<number, number>();
  for (const { block, cells } of regions.values())
    anchors.set(
      block,
      cells.reduce((first, i) => Math.min(first, i), anchors.get(block) ?? Infinity),
    );

  const parts: Part[] = [];
  const groups = new Map<number, Region[]>();
  for (const [id, g] of groupOf) groups.set(g, [...(groups.get(g) ?? []), regions.get(id)!]);
  const areaOf = (g: number) => groups.get(g)!.reduce((sum, r) => sum + r.cells.length, 0);
  for (const [g, list] of groups) {
    const cells = list.flatMap((r) => r.cells);
    if (cells.length < smallest) continue;
    const [x0, y0] = [cells.reduce((m, i) => Math.min(m, i % width), Infinity), Math.floor(cells.reduce((m, i) => Math.min(m, i), Infinity) / width)]; // prettier-ignore
    const w = cells.reduce((m, i) => Math.max(m, i % width), 0) - x0 + 3;
    const h = Math.floor(cells.reduce((m, i) => Math.max(m, i), 0) / width) - y0 + 3;
    const own = new Uint8Array(w * h);
    for (const i of cells) own[(Math.floor(i / width) - y0 + 1) * w + (i % width) - x0 + 1] = 1;
    const [best] = traceFootprints(own, w, smallest * 0.6, 0.8).sort((a, b) => b.area - a.area);
    if (!best) continue;
    const sharing = new Map<number, number>();
    for (const r of list)
      for (const [id, length] of r.beside) {
        const other = id ? groupOf.get(id)! : 0;
        if (other !== g) sharing.set(other, (sharing.get(other) ?? 0) + length);
      }
    const rim = [...sharing.values()].reduce((sum, v) => sum + v, 0);
    const [host, shared] = [...sharing].filter(([id]) => id).sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
    const isOnTop = shared > rim * 0.72 && cells.length < areaOf(host) * 0.5;
    const size = measure(cells, width);
    let roof = shape.get(g) ?? 'flat';
    let angle = ridge.get(g) ?? size.angle;
    if (roof === 'flat' && cells.length < 1600 && size.short > 4) {
      const ids = new Set(list.map((r) => r.id));
      const small = smallRoof(cells, tone, (i) => ids.has(label[i]), width, size.angle);
      if (small) [roof, angle] = [small.roof, small.ridge];
    }
    if (list.length === 1 && list[0].isShaded && cells.length > 150 && unevenness(best.outline) < 0.06)
      roof = 'dome';
    parts.push({
      outline: best.outline.map(([x, y]): Vec2 => [x + x0 - 1, y + y0 - 1]),
      area: best.area,
      isLarge: list[0].isLarge,
      roof,
      ridge: angle,
      isOnTop,
      block: list[0].block,
      anchor: [anchors.get(list[0].block)! % width, Math.floor(anchors.get(list[0].block)! / width)],
    });
  }
  // Boxes on a roof come right after the block they stand on.
  return parts.sort((a, b) => a.block - b.block || Number(a.isOnTop) - Number(b.isOnTop) || b.area - a.area);
}
