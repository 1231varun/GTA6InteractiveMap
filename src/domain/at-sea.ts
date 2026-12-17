import type { Vec2 } from './geometry';
import type { Footing } from './survey-sites';
import type { SurveyedLand } from './surveyed-land';

/* The survey can't tell a ship or a stilt house from any other building. What lies around it can. */

/** A ship, in map units. */
export interface Hull {
  x: number;
  y: number;
  length: number;
  width: number;
  /** Where the bow points, as an angle from east towards south. */
  turn: number;
}

/** The tightest box around an outline. Its length runs along `turn`. One of its sides always lies along a wall. */
export function boxAround(outline: readonly Vec2[]): Hull {
  let best: Hull | null = null;
  const tried = new Set<number>();
  for (let k = 0; k < outline.length; k++) {
    const [p, q] = [outline[k], outline[(k + 1) % outline.length]];
    const degrees = Math.round((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI + 180) % 90;
    if (tried.has(degrees)) continue;
    tried.add(degrees);
    const turn = (degrees * Math.PI) / 180;
    const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of outline) {
      const [a, b] = [x * dx + y * dy, y * dx - x * dy];
      if (a < a0) a0 = a;
      if (a > a1) a1 = a;
      if (b < b0) b0 = b;
      if (b > b1) b1 = b;
    }
    const [along, across, u, v] = [a1 - a0, b1 - b0, (a0 + a1) / 2, (b0 + b1) / 2];
    if (best && along * across >= best.length * best.width) continue;
    const isLong = along >= across;
    best = { x: u * dx - v * dy, y: u * dy + v * dx, length: isLong ? along : across, width: isLong ? across : along, turn: isLong ? turn : turn + Math.PI / 2 }; // prettier-ignore
  }
  return best!;
}

/** The outline of a hull seen from above: square at the stern, pointed at the bow. */
export function hullOutline({ x, y, length, width, turn }: Hull, margin = 0): Vec2[] {
  const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
  const half = [[-0.5, 0.4], [-0.47, 0.5], [0.26, 0.5], [0.37, 0.42], [0.45, 0.25], [0.5, 0.04]]; // prettier-ignore
  return [...half, ...half.map(([u, v]) => [u, -v]).reverse()].map(([u, v]): Vec2 => {
    const along = u * (length + margin * 2);
    const across = v * (width + margin * 2);
    return [x + dx * along - dy * across, y + dy * along + dx * across];
  });
}

/** How much of the surroundings is water, from 0 to 1, this many metres outside the walls. */
function waterAround(land: SurveyedLand, { outline, x, y }: Footing, metres: number) {
  const wet = outline.filter(([px, py]) => {
    const reach = Math.hypot(px - x, py - y) || 1;
    const grow = 1 + (metres * land.scale) / reach;
    return land.shoreAt(x + (px - x) * grow, y + (py - y) * grow) < 0;
  });
  return wet.length / outline.length;
}

/**
 * The hull of a ship, or null for anything else: long, slim, solid, and with water along at least one side. Some are
 * drawn as one shape and others as many that touch.
 */
export function shipOf(land: SurveyedLand, parts: readonly Footing[]): Hull | null {
  const metre = land.scale;
  const outline = parts.flatMap((part) => part.outline);
  if (Math.max(...parts.map((part) => part.reach)) < 9 * metre || outline.length > 400) return null;
  const hull = boxAround(outline);
  const [length, width] = [hull.length / metre, hull.width / metre];
  if (length < 45 || length > 300 || width < 11 || width > 55 || length / width < 3.2) return null;
  const area = parts.reduce((sum, part) => sum + part.area, 0);
  if (area < hull.length * hull.width * 0.62) return null;
  const around = hullOutline(hull, 26 * metre);
  const water = around.filter(([x, y]) => land.shoreAt(x, y) < 0).length / around.length;
  if (water < 0.35) return null;
  // The bow is the end that narrows.
  const [dx, dy] = [Math.cos(hull.turn), Math.sin(hull.turn)];
  const widthAt = (end: 1 | -1) => {
    const across = outline
      .filter(([x, y]) => end * ((x - hull.x) * dx + (y - hull.y) * dy) > hull.length * 0.42)
      .map(([x, y]) => Math.abs((y - hull.y) * dx - (x - hull.x) * dy));
    return across.reduce((sum, v) => sum + v, 0) / (across.length || 1);
  };
  const [front, back] = [widthAt(1), widthAt(-1)];
  // Anything shorter than a freighter has to look like a boat: afloat all round, with a pointed bow.
  if (length < 100 && (water < 0.9 || Math.min(front, back) > Math.max(front, back) * 0.75)) return null;
  return front <= back ? hull : { ...hull, turn: hull.turn + Math.PI };
}

/** The floor of a house out in open water, in metres above it. */
export const ALONE = 3.6;

/** How far above the water a building's floor is, in metres. 0 when it stands on land. */
export function liftOf(land: SurveyedLand, building: Footing): number {
  if (building.area > 2500 * land.scale ** 2) return 0;
  const shore = land.shoreAt(building.x, building.y) / land.scale;
  const isAlone = shore < 14 && waterAround(land, building, 14) > 0.95;
  return isAlone ? ALONE : shore < -2 ? 1.6 : 0;
}

/** Wide enough for rooms, and not stretched out like a bridge. */
function isRoomy(land: SurveyedLand, { outline }: Footing): boolean {
  const { length, width } = boxAround(outline);
  return width > 7 * land.scale && length < width * 2.2;
}

/** A flat part of a house over water that's too narrow for rooms is its jetty. */
export function isJetty(land: SurveyedLand, { outline }: Footing): boolean {
  return boxAround(outline).width < 6.5 * land.scale;
}

/**
 * Whether touching volumes over water are no house at all, but an old bridge, a jetty or the edge of a road bridge.
 * Houses aren't that long and slim.
 */
export function isDeckOnly(land: SurveyedLand, parts: readonly Footing[]): boolean {
  const { length, width } = boxAround(parts.flatMap((part) => part.outline));
  if (length < 24 * land.scale || length < width * 3) return false;
  if (parts.some((part) => isRoomy(land, part))) return false;
  return parts.reduce((sum, part) => sum + waterAround(land, part, 12), 0) > parts.length * 0.3;
}
