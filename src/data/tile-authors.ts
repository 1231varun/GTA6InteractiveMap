import type { Shade } from '../domain/tiles';

/**
 * The flat grey each map author fills buildings with. It's how the 3D view knows
 * where to raise them. Maps from anyone else still tilt, just without buildings.
 */
export const BUILDING_SHADES: Record<string, Shade> = {
  yanis: [56, 80],
  dupzor: [154, 184],
};
