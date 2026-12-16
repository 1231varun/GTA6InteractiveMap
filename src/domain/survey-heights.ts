import type { Vec2 } from './geometry';
import type { BuiltArea } from './landform';
import { guessHeight } from './skyline';
import type { SurveyedBuilding } from './survey-sites';

export interface HeightClues {
  /** Roofs with a known height, as x, y and metres. */
  roofs: readonly (readonly [x: number, y: number, height: number])[];
  helipads: readonly Vec2[];
}
/** Where a volume starts and ends, in metres above the ground. */
export interface Extent {
  from: number;
  height: number;
  hasHelipad: boolean;
}

export const steadyRandom = (x: number, y: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** How far a known roof says something about its neighbours, in map units. */
const SAY = 22;
const STOREY = 3.4;
/** Nothing that covers more ground than this, in square metres, is a tower. */
const SPRAWLING = 7000;
/** Nor is anything this slender a building with floors. */
const MAST = 320;

export function contains(outline: readonly Vec2[], x: number, y: number) {
  let inside = false;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
  });
  return inside;
}
const isOn = (b: SurveyedBuilding, x: number, y: number) =>
  Math.hypot(x - b.x, y - b.y) <= b.reach && contains(b.outline, x, y);

/**
 * Heights for every volume. Roofs with a known height get it. The rest are estimated from the ones
 * around them, then from how big they are and which part of town they're in. Volumes of one building
 * step down from its main block, and boxes on a roof start where that roof ends.
 */
export function estimateHeights(
  buildings: readonly SurveyedBuilding[],
  { roofs, helipads }: HeightClues,
  areas: readonly BuiltArea[],
  scale: number,
): Extent[] {
  // prettier-ignore
  const knownOf = (b: SurveyedBuilding) => {
    const on = roofs.filter((r) => isOn(b, r[0], r[1])).map((r) => r[2]);
    return on.length ? Math.max(...on) : null;
  };
  // A lone water tower or mast doesn't make the houses around it any taller.
  const telling = roofs.filter(([x, y, height]) => {
    const under = buildings.find((b) => isOn(b, x, y));
    const metres = (under?.area ?? 0) / scale ** 2;
    const isSlim = metres < MAST && height > 2.2 * Math.sqrt(metres);
    return !isSlim || height < 4 * guessHeight(600, [x, y], areas, 0.5);
  });
  const guess = (building: SurveyedBuilding, roll: number, hasHelipad: boolean) => {
    const { x, y, area, isLarge } = building;
    const base = guessHeight(area / scale ** 2, [x, y], areas, roll);
    let [sum, weight] = [0, 0];
    for (const [rx, ry, height] of telling) {
      const far = Math.hypot(rx - x, ry - y);
      if (far > SAY) continue;
      const w = (1 - far / SAY) ** 2;
      sum += height * w;
      weight += w;
    }
    const around = weight ? (sum / weight) * Math.min(1, weight * 1.6) : 0;
    if (hasHelipad) return Math.max(base, around * 0.9, 24 + roll * 26);
    // Arenas, malls and terminals stay low, whatever stands beside them.
    if (area / scale ** 2 > SPRAWLING) return Math.min(base, 30);
    // The map keeps its darker shade for the bigger blocks.
    return isLarge
      ? Math.max(Math.min(base, 45), around * (0.35 + roll * 0.6))
      : Math.min(base, 9 + roll * 8);
  };

  const extents: Extent[] = [];
  for (let start = 0; start < buildings.length;) {
    let end = start + 1;
    while (end < buildings.length && buildings[end].isJoined) end++;
    const group = buildings.slice(start, end);
    const main = group.filter((b) => !b.isOnTop).reduce((a, b) => (b.area > a.area ? b : a), group[0]);
    const pad = helipads.some((h) => isOn(main, h[0], h[1]));
    const mainHeight = Math.max(STOREY, knownOf(main) ?? guess(main, steadyRandom(Math.round(main.x * 3), Math.round(main.y * 3)), pad)); // prettier-ignore
    let host = mainHeight;
    for (const b of group) {
      const roll = steadyRandom(Math.round(b.x * 5 + 3), Math.round(b.y * 5));
      const hasHelipad = helipads.some((h) => isOn(b, h[0], h[1]));
      const known = knownOf(b);
      if (b.isOnTop) {
        const under = group.filter((o) => !o.isOnTop && isOn(o, b.x, b.y));
        const from = under.length ? extents[start + group.indexOf(under[0])].height : host;
        const rise = from < 16 ? 2 + roll * 1.6 : 3 + roll * 4.5;
        extents.push({ from, height: known && known > from + 1 ? known : from + rise, hasHelipad });
        continue;
      }
      let height = mainHeight;
      if (known) height = known;
      else if (b !== main) height = mainHeight < 9 ? Math.min(mainHeight, 3.2 + roll * 4) : mainHeight * (0.45 + roll * 0.5); // prettier-ignore
      // Pitched roofs sit on low walls, unless they cover something as big as a church.
      if (b.roof !== 'flat' && !known)
        height = Math.min(height, b.area / scale ** 2 < 420 ? 3 + roll * 3.6 : 11);
      host = height;
      extents.push({ from: 0, height: Math.max(3, height), hasHelipad });
    }
    start = end;
  }
  return extents;
}
