import type { Vec2 } from '../domain/geometry';

/** The big runways, measured for this project: both ends of the centre line and the width, in game metres. */
export const RUNWAYS: { name: string; from: Vec2; to: Vec2; width: number }[] = [
  { name: 'VCIA north', from: [-3622, -257], to: [-2105, -257], width: 46 },
  { name: 'VCIA south', from: [-3592, -579], to: [-2131, -1486], width: 46 },
  { name: 'Mile Zero east', from: [-7063, -6011], to: [-6733, -7077], width: 40 },
  { name: 'Mile Zero west', from: [-6754, -6189], to: [-7537, -7038], width: 56 },
];
