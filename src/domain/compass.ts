import type { Vec2 } from './geometry';

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** Game coordinates run east and north, with one unit to the metre. */
export function offsetBetween([x0, y0]: Vec2, [x1, y1]: Vec2) {
  const metres = Math.hypot(x1 - x0, y1 - y0);
  const turn = Math.atan2(x1 - x0, y1 - y0) / (Math.PI / 4);
  return { metres, direction: POINTS[(Math.round(turn) + 8) % 8] };
}

/** "1.6 km", "830 m" or "15 m": never more exact than the map can promise. */
export function roughDistance(metres: number) {
  if (metres >= 1000) return `${(metres / 1000).toFixed(1)} km`;
  const step = metres >= 100 ? 10 : metres >= 20 ? 5 : 1;
  return `${Math.round(metres / step) * step} m`;
}
