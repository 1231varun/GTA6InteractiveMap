import { fieldCentre } from './fields';
import { clamp, createRandom, layeredNoise, noise, smoothstep, type Vec2 } from './geometry';
import type { Place, Places } from './places';

/** 0 highway, 1 main road, 2 country lane. */
export type RoadClass = 0 | 1 | 2;
export type RoadPlan = readonly [number, readonly (readonly number[])[]];

export interface LandformPlan {
  mainland: Vec2[];
  islands: [number, number, number, number, number][];
  lakes: [number, number, number, number, number][];
  peaks: [number, number, number, number][];
  sprawl: { x: number; y: number; radius: number; height: number }[];
  airport: [number, number, number, number];
}

export interface BuiltArea {
  name: string;
  x: number;
  y: number;
  radius: number;
  height: number;
}

export interface Road {
  roadClass: RoadClass;
  /** Half the width of the road, when it's known. */
  halfWidth?: number;
  points: Vec2[];
  /** x, y and surface height, evenly spaced. */
  deck: [number, number, number][];
  /** Half the width at each spot of the deck, when it was measured. */
  widths?: number[];
  /** Half the strip between two carriageways at each spot. 0 where there's only one. */
  medians?: number[];
}

export interface Bridge {
  roadClass: RoadClass;
  /** Half the width of the deck, when it's known. */
  halfWidth?: number;
  deck: [number, number, number][];
  /** The same at each spot, when it was measured. */
  widths?: number[];
}

export const BOUNDS = { x0: -150, y0: -190, x1: 1110, y1: 1330 } as const;
export const BOUNDS_WIDTH = BOUNDS.x1 - BOUNDS.x0;
export const BOUNDS_HEIGHT = BOUNDS.y1 - BOUNDS.y0;

/** Streams are tracked this far to either side. */
export const STREAM_REACH = 6;
const STREAM_DETAIL = 700;
const SHORE_REACH = 42;
const ROAD_REACH = 6;

/** Catmull-Rom curve, then midpoint displacement for a natural edge. */
function organic(
  points: readonly Vec2[],
  closed: boolean,
  sub: number,
  rough: number,
  random: () => number,
  passes: number,
) {
  const n = points.length;
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.min(n - 1, Math.max(0, i))]);
  let out: Vec2[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      const axis = (k: 0 | 1) =>
        0.5 *
        (2 * p1[k] +
          (p2[k] - p0[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push([axis(0), axis(1)]);
    }
  }
  if (!closed) out.push(points[n - 1]);
  for (let pass = 0; pass < passes && rough > 0; pass++) {
    const next: Vec2[] = [];
    const m = out.length;
    for (let i = 0; i < (closed ? m : m - 1); i++) {
      const a = out[i];
      const b = out[(i + 1) % m];
      const k = (random() - 0.5) * rough;
      next.push(a, [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k]);
    }
    if (!closed) next.push(out[m - 1]);
    out = next;
  }
  return out;
}

function ring([x, y, rx, ry, rotation]: readonly number[], random: () => number): Vec2[] {
  const n = Math.max(8, Math.min(18, Math.round((rx + ry) / 4)));
  const points = Array.from({ length: n }, (_, i): Vec2 => {
    const angle = (i / n) * Math.PI * 2;
    const k = 0.86 + random() * 0.28;
    const ex = Math.cos(angle) * rx * k;
    const ey = Math.sin(angle) * ry * k;
    return [
      x + ex * Math.cos(rotation) - ey * Math.sin(rotation),
      y + ex * Math.sin(rotation) + ey * Math.cos(rotation),
    ];
  });
  return organic(points, true, 3, 0.4, random, 1);
}

/** Distance fields on a regular grid: the source for both rendering and placement. */
export class DistanceGrid {
  readonly width: number;
  readonly height: number;
  readonly cell: number;

  constructor(width: number) {
    this.width = width;
    this.height = Math.round((width * BOUNDS_HEIGHT) / BOUNDS_WIDTH);
    this.cell = BOUNDS_WIDTH / width;
  }

  field(fill: number) {
    return new Float32Array(this.width * this.height).fill(fill);
  }

  /** Lowers each cell to its distance from the segment, noting which side it lies on. */
  splat(field: Float32Array, a: Vec2, b: Vec2, reach: number, side?: Int8Array) {
    const { width, height, cell } = this;
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - BOUNDS.x0) / cell));
    const i1 = Math.min(width - 1, Math.ceil((Math.max(a[0], b[0]) + reach - BOUNDS.x0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - BOUNDS.y0) / cell));
    const j1 = Math.min(height - 1, Math.ceil((Math.max(a[1], b[1]) + reach - BOUNDS.y0) / cell));
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const squared = dx * dx + dy * dy || 1e-6;
    for (let j = j0; j <= j1; j++) {
      const y = BOUNDS.y0 + (j + 0.5) * cell;
      for (let i = i0; i <= i1; i++) {
        const x = BOUNDS.x0 + (i + 0.5) * cell;
        const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / squared));
        const ex = x - a[0] - dx * t;
        const ey = y - a[1] - dy * t;
        const distance = Math.sqrt(ex * ex + ey * ey);
        const o = j * width + i;
        if (distance < field[o]) {
          field[o] = distance;
          if (side) side[o] = dx * ey - dy * ex < 0 ? -1 : 1;
        }
      }
    }
  }

  fillPolygon(mask: Uint8Array, polygon: readonly Vec2[], value: number) {
    const { width, height, cell } = this;
    for (let j = 0; j < height; j++) {
      const y = BOUNDS.y0 + (j + 0.5) * cell;
      const crossings: number[] = [];
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        if (a[1] > y !== b[1] > y) crossings.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      crossings.sort((p, q) => p - q);
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const from = Math.max(0, Math.ceil((crossings[k] - BOUNDS.x0) / cell - 0.5));
        const to = Math.min(width - 1, Math.floor((crossings[k + 1] - BOUNDS.x0) / cell - 0.5));
        for (let i = from; i <= to; i++) mask[j * width + i] = value;
      }
    }
  }

  sample(field: Float32Array, x: number, y: number) {
    const fx = Math.min(this.width - 1.001, Math.max(0, (x - BOUNDS.x0) / this.cell - 0.5));
    const fy = Math.min(this.height - 1.001, Math.max(0, (y - BOUNDS.y0) / this.cell - 0.5));
    const i = fx | 0;
    const j = fy | 0;
    const u = fx - i;
    const v = fy - j;
    const o = j * this.width + i;
    const below = o + this.width;
    return (
      (field[o] * (1 - u) + field[o + 1] * u) * (1 - v) + (field[below] * (1 - u) + field[below + 1] * u) * v
    );
  }
}

export interface Cover {
  wetland: number;
  forest: number;
  farmland: number;
  dry: number;
}

/** What everything that stands on the map needs to know about the ground. */
export interface Land {
  readonly roads: Road[];
  readonly bridges: Bridge[];
  readonly builtAreas: BuiltArea[];
  /** Distance to the shore. Positive on land, negative at sea. */
  shoreAt(x: number, y: number): number;
  /** Distance to the edge of the nearest road. */
  roadAt(x: number, y: number): number;
  /** How built-up a spot is, from 0 to 1. */
  urbanAt(x: number, y: number): number;
  heightAt(x: number, y: number): number;
  coverAt(x: number, y: number): Cover;
  isFarmed(x: number, y: number): boolean;
  isWet(x: number, y: number, margin?: number): boolean;
  /** Moves a point that belongs on land back inside the shoreline. */
  ashore(x: number, y: number, margin?: number): Vec2;
}

/** Afterglow's own land: coast, lakes, hills, ground cover, towns and roads. */
export class Landform implements Land {
  readonly grid: DistanceGrid;
  /** Distance to the shore. Positive on land, negative at sea. */
  readonly shore: Float32Array;
  /** Distance to the nearest road of each class, and which side of it. */
  readonly roadDistance: [Float32Array, Float32Array, Float32Array];
  readonly roadSide: [Int8Array, Int8Array, Int8Array];
  readonly roads: Road[];
  readonly bridges: Bridge[] = [];
  readonly builtAreas: BuiltArea[];
  private readonly streamGrid = new DistanceGrid(STREAM_DETAIL);
  private readonly stream: Float32Array;

  constructor(
    private readonly plan: LandformPlan,
    places: Places,
    roadPlan: readonly RoadPlan[],
    detail = 2048,
  ) {
    const random = createRandom(20261119);
    const grid = (this.grid = new DistanceGrid(detail));
    const land = [
      organic(plan.mainland, true, 4, 0.62, random, 2),
      ...plan.islands.map((r) => ring(r, random)),
    ];
    const lakes = plan.lakes.map((r) => ring(r, random));
    const mask = new Uint8Array(grid.width * grid.height);
    for (const polygon of land) grid.fillPolygon(mask, polygon, 1);
    for (const polygon of lakes) grid.fillPolygon(mask, polygon, 0);

    this.shore = grid.field(SHORE_REACH);
    for (const polygon of [...land, ...lakes])
      polygon.forEach((p, i) => grid.splat(this.shore, p, polygon[(i + 1) % polygon.length], SHORE_REACH));
    for (let i = 0; i < mask.length; i++) if (!mask[i]) this.shore[i] = -this.shore[i];

    const isBuilt = (p: Place): p is Place & { u: number } => p.u !== undefined;
    this.builtAreas = [
      ...Object.values(places)
        .filter(isBuilt)
        .map((p) => ({ name: p.name, x: p.x, y: p.y, radius: p.u, height: p.h ?? 1 })),
      ...plan.sprawl.map((s) => ({ name: 'suburb', ...s })),
    ];

    this.stream = this.carveStreams();

    const cells = mask.length;
    this.roadDistance = [grid.field(8), grid.field(8), grid.field(8)];
    this.roadSide = [
      new Int8Array(cells).fill(1),
      new Int8Array(cells).fill(1),
      new Int8Array(cells).fill(1),
    ];
    const lines = roadPlan.map(([roadClass, points]) => ({
      roadClass: roadClass as RoadClass,
      points: organic(points as unknown as Vec2[], false, 6, 0, random, 0),
    }));
    for (const { roadClass, points } of lines)
      for (let i = 0; i + 1 < points.length; i++)
        grid.splat(
          this.roadDistance[roadClass],
          points[i],
          points[i + 1],
          ROAD_REACH,
          this.roadSide[roadClass],
        );
    this.roads = lines.map((line) => ({ ...line, deck: this.layDeck(line.points, line.roadClass) }));
  }

  shoreAt(x: number, y: number) {
    return this.grid.sample(this.shore, x, y);
  }

  /** Distance to the edge of the nearest road. */
  roadAt(x: number, y: number) {
    const [highway, main, lane] = this.roadDistance.map((field) => this.grid.sample(field, x, y));
    return Math.min(highway - 0.85, main - 0.4, lane - 0.1);
  }

  /** How built-up a spot is, from 0 to 1. */
  urbanAt(x: number, y: number) {
    const [ax, ay, arx, ary] = this.plan.airport;
    if (((x - ax) / arx) ** 2 + ((y - ay) / ary) ** 2 < 1) return 0;
    let best = 0;
    for (const area of this.builtAreas) {
      const dx = x - area.x;
      const dy = y - area.y;
      const reach = area.radius * 1.5;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      best = Math.max(best, 1.25 - Math.hypot(dx, dy) / area.radius);
    }
    return best <= 0 ? 0 : Math.min(1, Math.max(0, best + (noise(x / 5, y / 5) - 0.5) * 0.5));
  }

  /**
   * Streams follow the lines where a smooth pattern crosses zero, so they wander
   * and never just stop. Gives the distance to the middle of the nearest one,
   * with the sign telling the banks apart.
   */
  private carveStreams() {
    const { width, height, cell } = this.streamGrid;
    const level = this.streamGrid.field(0);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const x = BOUNDS.x0 + (i + 0.5) * cell;
        const y = BOUNDS.y0 + (j + 0.5) * cell;
        level[j * width + i] =
          noise(x / 88 + 3.7, y / 88 + 1.2) * 0.66 + noise(x / 31 + 9, y / 31) * 0.27 + noise(x / 11, y / 11 + 5) * 0.07 - 0.5; // prettier-ignore
      }
    const distance = this.streamGrid.field(STREAM_REACH);
    for (let j = 1; j < height - 1; j++)
      for (let i = 1; i < width - 1; i++) {
        const o = j * width + i;
        const slope =
          Math.hypot(level[o + 1] - level[o - 1], level[o + width] - level[o - width]) / (2 * cell);
        distance[o] = clamp(level[o] / Math.max(slope, 1e-4), -STREAM_REACH, STREAM_REACH);
      }
    return distance;
  }
  streamAt(x: number, y: number) {
    return this.streamGrid.sample(this.stream, x, y);
  }
  /** How much water a stream carries here, from 0 (dry) to 1. */
  flowAt(x: number, y: number) {
    const spring = smoothstep(0.4, 0.62, noise(x / 130 + 20, y / 130 + 8));
    if (spring === 0) return 0;
    // Streams rise in the hills. They don't climb over them.
    const lowland = 1 - smoothstep(11, 19, this.heightAt(x, y));
    return (
      spring *
      lowland *
      (1 - smoothstep(0.02, 0.12, this.urbanAt(x, y))) *
      smoothstep(0.2, 2, this.shoreAt(x, y))
    );
  }
  isWet(x: number, y: number, margin = 0) {
    return Math.abs(this.streamAt(x, y)) < 0.9 + margin && this.flowAt(x, y) > 0.2;
  }
  /** Whole fields are either farmed or not, so farmland ends at a hedge and not in a blur. */
  isFarmed(x: number, y: number) {
    return this.coverAt(...fieldCentre(x, y)).farmland > 0.45;
  }

  heightAt(x: number, y: number) {
    const shore = this.shoreAt(x, y);
    if (shore <= 0) return 0;
    let height = 0;
    for (const [px, py, radius, top] of this.plan.peaks) {
      const q = ((x - px) ** 2 + (y - py) ** 2) / (radius * radius);
      if (q < 6) height += top * Math.exp(-q * 1.25);
    }
    const rough = layeredNoise(x / 26, y / 26);
    const ridge = 1 - Math.abs(noise(x / 15 + 40, y / 15) * 2 - 1);
    height *= 0.55 + rough * 0.5 + ridge * 0.28;
    height += rough * (1 + 8 * smoothstep(420, 200, y)) * (1 - 0.8 * smoothstep(600, 700, y));
    const levelled = 1 - 0.92 * smoothstep(0.05, 0.5, this.urbanAt(x, y));
    return 0.35 + height * smoothstep(0, 16, shore) * levelled;
  }

  coverAt(x: number, y: number): Cover {
    const blob = (cx: number, cy: number, r: number) =>
      smoothstep(1.15, 0.35, Math.hypot(x - cx, y - cy) / r);
    const n = layeredNoise(x / 34, y / 34) - 0.5;
    const wet = Math.max(blob(430, 745, 168), blob(540, 915, 80), blob(385, 577, 46), blob(480, 890, 90));
    const forest = Math.max(smoothstep(360, 190, y + n * 120), blob(372, 486, 40), blob(322, 706, 44) * 0.8);
    // Farms gather around the farming towns, with more scattered across the flat middle of the state.
    const belt = smoothstep(300, 350, y) * smoothstep(690, 600, y) + smoothstep(770, 800, y) * smoothstep(500, 560, x); // prettier-ignore
    const scattered = belt * smoothstep(0.5, 0.64, noise(x / 46 + 2, y / 46 + 6)) * smoothstep(6, 14, this.shoreAt(x, y)); // prettier-ignore
    const farm = Math.max(
      blob(440, 470, 84),
      blob(575, 812, 62),
      blob(640, 330, 70),
      blob(300, 360, 46),
      scattered * 0.95,
    );
    const dry = Math.max(blob(300, 222, 34), blob(610, 560, 60) * 0.5);
    const unit = (v: number) => Math.min(1, Math.max(0, v));
    return {
      wetland: unit(wet + n * 0.5),
      forest: unit(forest + n * 0.4),
      farmland: unit(farm * (1 - wet) + n * 0.5),
      dry: unit(dry + n * 0.3),
    };
  }

  /** Moves a point that belongs on land back inside the shoreline. */
  ashore(x: number, y: number, margin = 0.9): Vec2 {
    for (let i = 0; i < 24; i++) {
      const shore = this.shoreAt(x, y);
      if (shore >= margin) break;
      const e = 0.9;
      const gx = this.shoreAt(x + e, y) - this.shoreAt(x - e, y);
      const gy = this.shoreAt(x, y + e) - this.shoreAt(x, y - e);
      const length = Math.hypot(gx, gy);
      if (length < 1e-4) break;
      const step = Math.min(6, margin - shore + 0.25);
      x += (gx / length) * step;
      y += (gy / length) * step;
    }
    return [x, y];
  }

  /** Gives a road its surface heights. Over water it becomes a bridge. */
  private layDeck(points: readonly Vec2[], roadClass: RoadClass): Road['deck'] {
    const dense: Vec2[] = [];
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i], points[i + 1]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2));
      for (let s = 0; s < n; s++)
        dense.push([a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]);
    }
    dense.push(points[points.length - 1]);
    const wet = dense.map(([x, y]) => this.shoreAt(x, y) < 0.9);
    const land = dense.map(([x, y]) => this.heightAt(x, y) + 0.05);
    const raw = land.map((h, i) => (wet[i] ? Math.max(h, 1.5) : h));
    const deck = dense.map(([x, y], i): [number, number, number] => {
      const near = raw.slice(Math.max(0, i - 4), i + 5);
      const average = near.reduce((sum, h) => sum + h, 0) / near.length;
      return [x, y, Math.max(land[i], wet[i] ? average : Math.min(average, land[i] + 0.9))];
    });
    for (let i = 0; i < dense.length; i++) {
      if (!wet[i]) continue;
      let end = i;
      while (end < dense.length && wet[end]) end++;
      this.bridges.push({ roadClass, deck: deck.slice(Math.max(0, i - 4), Math.min(dense.length, end + 4)) });
      i = end;
    }
    return deck;
  }
}
