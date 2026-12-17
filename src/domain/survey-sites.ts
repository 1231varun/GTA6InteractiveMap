import type { Hull } from './at-sea';
import type { Vec2 } from './geometry';
import type { InteriorKind } from './interiors';
import type { SurveyBuilding } from './survey-format';
import { contains, type Extent } from './survey-heights';

export interface Footing {
  outline: readonly Vec2[];
  x: number;
  y: number;
  reach: number;
  /** In square map units. */
  area: number;
  /** Direction of the longest wall. */
  turn: number;
}

/** A building of the measured land, standing where it really does. */
export type SurveyedBuilding = Footing &
  Pick<SurveyBuilding, 'isLarge' | 'roof' | 'ridge' | 'isOnTop' | 'isJoined'>;
export type RaisedBuilding = SurveyedBuilding &
  Extent & {
    /** Metres from the water up to the floor, for one that stands on posts. */
    lift?: number;
    /** Nothing but a deck: an old bridge, a jetty or a boardwalk. */
    isDeck?: boolean;
    ship?: Hull;
  };

export function footingOf(outline: readonly Vec2[]): Footing {
  const n = outline.length;
  const x = outline.reduce((sum, p) => sum + p[0], 0) / n;
  const y = outline.reduce((sum, p) => sum + p[1], 0) / n;
  let [area, longest, turn] = [0, 0, 0];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length > longest) [longest, turn] = [length, Math.atan2(-(b[1] - a[1]), b[0] - a[0])];
  });
  const reach = Math.max(...outline.map((p) => Math.hypot(p[0] - x, p[1] - y)));
  return { outline, x, y, reach, area: Math.abs(area) / 2, turn };
}

/** A place you can enter is about 15 m across at this size, unless it replaces a real building. */
const SCALE = 0.5;
/** The cutaway building is this long and deep before scaling. */
const MODEL = { long: 2, deep: 1.8 };

/** Length and depth along the longest wall. */
function sizeOf({ outline, turn }: Footing) {
  const [dx, dy] = [Math.cos(turn), -Math.sin(turn)];
  const along = outline.map((p) => p[0] * dx + p[1] * dy);
  const across = outline.map((p) => p[0] * dy - p[1] * dx);
  return { long: Math.max(...along) - Math.min(...along), deep: Math.max(...across) - Math.min(...across) };
}
/** Anything larger than this, in square map units, stays standing. The way in is beside it instead. */
const LARGEST = 7;
const CELL = 12;

/** Where someone can go in, according to the guide. */
export interface Door {
  /** The pin it belongs to. */
  id: string;
  kind: InteriorKind;
  x: number;
  y: number;
}
/** Where the cutaway version of the building stands. */
export interface OpenSite extends Door {
  rotation: number;
  scale: number;
}

/**
 * Opens up the buildings you can enter, right where their pins are. Small buildings give way to the
 * cutaway version. Returns the sites and which buildings they replace.
 */
export function openBuildings(doors: readonly Door[], footings: readonly Footing[]) {
  const cells = new Map<string, number[]>();
  footings.forEach(({ x, y }, i) => {
    const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
    cells.set(key, [...(cells.get(key) ?? []), i]);
  });
  const around = (x: number, y: number) => {
    const found: number[] = [];
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        found.push(...(cells.get(`${Math.floor(x / CELL) + a},${Math.floor(y / CELL) + b}`) ?? []));
    return found;
  };
  const replaced = new Set<number>();
  const sites: OpenSite[] = [];
  for (const { id, kind, ...door } of doors) {
    let { x, y } = door;
    let rotation = 0;
    let scale = SCALE;
    const near = around(x, y)
      .map((i) => ({ i, f: footings[i], far: Math.hypot(footings[i].x - x, footings[i].y - y) }))
      .filter(({ f, far }) => far < f.reach + 1)
      .sort((a, b) => a.far - b.far);
    if (near.length) rotation = near[0].f.turn;
    for (const { i, f, far } of near) {
      if (f.area <= LARGEST) {
        if (contains(f.outline, x, y)) {
          replaced.add(i);
          const { long, deep } = sizeOf(f);
          scale = Math.min(0.8, Math.max(0.42, Math.min(long / MODEL.long, deep / MODEL.deep)));
          [x, y, rotation] = [f.x, f.y, f.turn];
        } else if (far < 0.5) replaced.add(i);
      } else if (contains(f.outline, x, y)) {
        // Step out through the nearest wall.
        const wall = nearestWall(f.outline, x, y);
        const away = Math.hypot(wall[0] - x, wall[1] - y) || 1;
        [x, y] = [wall[0] + ((wall[0] - x) / away) * 0.6, wall[1] + ((wall[1] - y) / away) * 0.6];
      }
    }
    // Two pins in one building share its cutaway version.
    if (sites.some((s) => Math.hypot(s.x - x, s.y - y) < 0.7)) continue;
    sites.push({ id, kind, x, y, rotation, scale });
  }
  return { sites, replaced };
}

function nearestWall(outline: readonly Vec2[], x: number, y: number): Vec2 {
  let best: Vec2 = outline[0];
  let nearest = Infinity;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const at: Vec2 = [a[0] + dx * t, a[1] + dy * t];
    const distance = Math.hypot(at[0] - x, at[1] - y);
    if (distance < nearest) [nearest, best] = [distance, at];
  });
  return best;
}
