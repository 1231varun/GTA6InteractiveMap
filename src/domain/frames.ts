import { applyAffine, invertAffine, type Affine } from './alignment';
import type { Vec2 } from './geometry';
import type { Projection } from './projection';

/**
 * How game coordinates land on whichever base map is showing. Pins go through
 * a frame, so they never need to know which map is underneath them.
 */
export type MapFrame = Projection;

/** Where a flat image sits in the scene. */
export interface SheetPlacement {
  x: number;
  y: number;
  unitsPerPixel: number;
}

/** A picture the user lined up by hand. */
export function imageFrame(matrix: Affine, sheet: SheetPlacement): MapFrame {
  return {
    toMap: (game) => {
      const [u, v] = applyAffine(matrix, game);
      return [sheet.x + u * sheet.unitsPerPixel, sheet.y + v * sheet.unitsPerPixel];
    },
    toGame: ([x, y]) =>
      invertAffine(matrix, [(x - sheet.x) / sheet.unitsPerPixel, (y - sheet.y) / sheet.unitsPerPixel]),
  };
}

/** Plain north-up scale, for maps already drawn in game coordinates. */
export function scaledFrame(centre: Vec2, onMap: Vec2, unitsPerMetre: number): MapFrame {
  return {
    toMap: ([X, Y]) => [
      onMap[0] + (X - centre[0]) * unitsPerMetre,
      onMap[1] - (Y - centre[1]) * unitsPerMetre,
    ],
    toGame: ([x, y]) => [
      centre[0] + (x - onMap[0]) / unitsPerMetre,
      centre[1] - (y - onMap[1]) / unitsPerMetre,
    ],
  };
}
