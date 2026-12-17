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

/** The tightest box around an outline. Its length runs along `turn`. */
export function boxAround(outline: readonly Vec2[]): Hull {
  let best: Hull | null = null;
  for (let degrees = 0; degrees < 180; degrees += 3) {
    const turn = (degrees * Math.PI) / 180;
    const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
    const along = outline.map(([x, y]) => x * dx + y * dy);
    const across = outline.map(([x, y]) => y * dx - x * dy);
    const [a0, a1, b0, b1] = [
      Math.min(...along),
      Math.max(...along),
      Math.min(...across),
      Math.max(...across),
    ];
    const [length, width, u, v] = [a1 - a0, b1 - b0, (a0 + a1) / 2, (b0 + b1) / 2];
    if (length < width || (best && length * width >= best.length * best.width)) continue;
    best = { x: u * dx - v * dy, y: u * dy + v * dx, length, width, turn };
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
  if (Math.max(...parts.map((part) => part.reach)) < 22 * metre || outline.length > 400) return null;
  const hull = boxAround(outline);
  const [length, width] = [hull.length / metre, hull.width / metre];
  if (length < 100 || length > 300 || width < 13 || width > 55 || length / width < 3.2) return null;
  const area = parts.reduce((sum, part) => sum + part.area, 0);
  if (area < hull.length * hull.width * 0.62) return null;
  const around = hullOutline(hull, 26 * metre);
  if (around.filter(([x, y]) => land.shoreAt(x, y) < 0).length < around.length * 0.35) return null;
  // The bow is the end that narrows.
  const [dx, dy] = [Math.cos(hull.turn), Math.sin(hull.turn)];
  const widthAt = (end: 1 | -1) => {
    const across = outline
      .filter(([x, y]) => end * ((x - hull.x) * dx + (y - hull.y) * dy) > hull.length * 0.42)
      .map(([x, y]) => Math.abs((y - hull.y) * dx - (x - hull.x) * dy));
    return across.reduce((sum, v) => sum + v, 0) / (across.length || 1);
  };
  return widthAt(1) <= widthAt(-1) ? hull : { ...hull, turn: hull.turn + Math.PI };
}

/** How far above the water a building's floor is, in metres. 0 when it stands on land. */
export function liftOf(land: SurveyedLand, building: Footing): number {
  if (building.area > 2500 * land.scale ** 2) return 0;
  const shore = land.shoreAt(building.x, building.y) / land.scale;
  const isAlone = shore < 14 && waterAround(land, building, 14) > 0.95;
  return isAlone ? 3.6 : shore < -2 ? 1.6 : 0;
}

/**
 * Whether touching volumes over water are no house at all, but an old bridge, a jetty or the edge of a road bridge.
 * Houses aren't that long and slim.
 */
export function isDeckOnly(land: SurveyedLand, parts: readonly Footing[]): boolean {
  const { length, width } = boxAround(parts.flatMap((part) => part.outline));
  if (length < 24 * land.scale || length < width * 3) return false;
  return parts.reduce((sum, part) => sum + waterAround(land, part, 12), 0) > parts.length * 0.3;
}
