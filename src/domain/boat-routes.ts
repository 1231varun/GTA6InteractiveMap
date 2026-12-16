import { createRandom, type Vec2 } from './geometry';
import type { Land } from './landform';

const STEP = 1.2;

/**
 * Courses for boats, found by sailing along the coast at a steady distance from it.
 * Each one ends where it would run aground or meet its own start.
 */
export function planBoatRoutes(
  land: Pick<Land, 'shoreAt'>,
  box: { x0: number; y0: number; x1: number; y1: number },
  count: number,
) {
  // prettier-ignore
  const random = createRandom(2187);
  const routes: Vec2[][] = [];
  const slope = (x: number, y: number): Vec2 => [
    land.shoreAt(x + 0.7, y) - land.shoreAt(x - 0.7, y),
    land.shoreAt(x, y + 0.7) - land.shoreAt(x, y - 0.7),
  ];
  for (let tries = 0; tries < count * 60 && routes.length < count; tries++) {
    let x = box.x0 + random() * (box.x1 - box.x0);
    let y = box.y0 + random() * (box.y1 - box.y0);
    const keep = land.shoreAt(x, y);
    if (keep > -1.6 || keep < -11) continue;
    const route: Vec2[] = [[x, y]];
    for (let i = 0; i < 260; i++) {
      const [gx, gy] = slope(x, y);
      const length = Math.hypot(gx, gy);
      if (length < 0.15) break;
      // Across the slope keeps the distance; a little along it corrects any drift.
      const drift = Math.max(-0.6, Math.min(0.6, (keep - land.shoreAt(x, y)) * 0.35));
      x += ((-gy + gx * drift) / length) * STEP;
      y += ((gx + gy * drift) / length) * STEP;
      if (land.shoreAt(x, y) > -0.9) break;
      route.push([x, y]);
      if (i > 30 && Math.hypot(x - route[0][0], y - route[0][1]) < STEP * 1.5) {
        route.push(route[0]);
        break;
      }
    }
    if (route.length > 45) routes.push(route);
  }
  return routes;
}
