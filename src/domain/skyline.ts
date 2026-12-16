import type { Vec2 } from './geometry';
import type { BuiltArea } from './landform';

/** One storey, in metres. */
const STOREY = 3.4;

/**
 * A believable height for a building, in metres. The maps only show outlines, so
 * this is a guess from how big it is and which part of town it stands in.
 */
export function guessHeight(area: number, [x, y]: Vec2, districts: readonly BuiltArea[], roll: number) {
  let rise = 0;
  for (const d of districts) {
    const closeness = 1.15 - Math.hypot(x - d.x, y - d.y) / (d.radius * 1.15);
    if (closeness > 0) rise = Math.max(rise, d.height * Math.min(1, closeness));
  }
  if (area < 260) return STOREY * (1 + roll * 0.9);
  // Sheds, malls and terminals cover a lot of ground but stay low.
  if (area > 9000) return STOREY * (2.2 + roll * 2 + rise * 0.18);
  const slender = Math.min(1, area / 700);
  const storeys = 1.6 + roll * 2 + rise * slender * (0.5 + roll * roll * 2.7);
  return STOREY * Math.min(storeys, 62);
}
