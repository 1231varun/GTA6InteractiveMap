import type { Vec2 } from '../domain/geometry';

/** Mile Zero Air Station, laid out from the survey and the descriptions in the guides. Everything is in game metres. */
const at = (x: number, y: number): Vec2 => [-6880 + (x - 500) * 1.5, -6600 - (y - 500) * 1.5];
const row = (from: Vec2, to: Vec2, count: number) =>
  Array.from({ length: count }, (_, i): Vec2 => {
    const t = count > 1 ? i / (count - 1) : 0;
    return at(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
  });

export type Equipment = 'jet' | 'helicopter' | 'lifter' | 'transport' | 'tank' | 'carrier' | 'truck';
/** Equipment parked in rows, with the way it faces in degrees clockwise from north. */
export const PARKED: { kind: Equipment; facing: number; spots: Vec2[] }[] = [
  { kind: 'jet', facing: 252, spots: row([517, 330], [582, 535], 15) },
  { kind: 'jet', facing: 162, spots: row([412, 655], [470, 637], 4) },
  { kind: 'helicopter', facing: 252, spots: row([596, 590], [632, 702], 5) },
  { kind: 'lifter', facing: 60, spots: row([304, 392], [290, 432], 3) },
  { kind: 'transport', facing: 340, spots: [at(400, 572), at(437, 600)] },
  {
    kind: 'tank',
    facing: 342,
    spots: [...row([293, 768], [330, 757], 6), ...row([300, 815], [336, 806], 6)],
  },
  { kind: 'carrier', facing: 72, spots: [...row([684, 552], [694, 598], 5), ...row([672, 556], [680, 596], 4)] }, // prettier-ignore
  { kind: 'truck', facing: 72, spots: row([706, 560], [708, 610], 4) },
];

/** The perimeter fence, all the way round. */
export const FENCE: Vec2[] = (
  [[392, 72], [440, 58], [483, 54], [512, 68], [530, 112], [550, 176], [602, 242], [629, 330], [676, 488], [700, 565], [698, 640], [716, 700], [704, 738], [700, 818], [640, 846], [560, 862], [470, 884], [366, 904], [270, 875], [132, 900], [8, 862], [4, 748], [66, 652], [118, 530], [86, 492], [148, 362], [118, 316], [118, 290], [160, 280], [226, 160], [262, 174], [304, 120]] as Vec2[]
).map(([x, y]) => at(x, y)); // prettier-ignore

/** The whole island the base is on, where no airliner parks. */
export const AROUND_BASE: Vec2[] = [at(-60, 0), at(800, 0), at(800, 960), at(-60, 960)];

/** Guarded gates, with the way out in degrees clockwise from north. */
export const GATES: { at: Vec2; facing: number }[] = [
  { at: at(392, 72), facing: 10 },
  { at: at(684, 486), facing: 80 },
  { at: at(703, 822), facing: 160 },
  { at: at(606, 243), facing: 45 },
];
/** Floodlights around the aprons. */
export const FLOODLIGHTS: Vec2[] = [at(478, 180), at(500, 262), at(540, 320), at(572, 420), at(604, 520), at(636, 622), at(662, 728), at(512, 776), at(446, 640), at(372, 552), at(92, 640), at(236, 470), at(330, 372)]; // prettier-ignore
