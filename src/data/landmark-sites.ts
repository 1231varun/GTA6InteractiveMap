import type { Vec2 } from '../domain/geometry';

/** Shapes that a plain building outline can't give. */
export type LandmarkModel =
  | 'mast'
  | 'water-tower'
  | 'orange-tower'
  | 'lighthouse'
  | 'watchtower'
  | 'burned-tower'
  | 'control-tower'
  | 'radar-tower'
  | 'radome'
  | 'observatory'
  | 'concrete-tower'
  | 'viewing-tower'
  | 'ride-tower'
  | 'blimp'
  | 'periscope'
  | 'chimney'
  | 'reactor'
  | 'big-wheel'
  | 'stone-ring'
  | 'town-sign';

export interface LandmarkSite {
  model: LandmarkModel;
  name: string;
  game: Vec2;
  /** Metres, where a guide or the game itself gives it. */
  height?: number;
  /** Degrees clockwise from north. */
  turn?: number;
  /** Takes the place of the plain building that stands here. */
  replaces?: boolean;
  color?: string;
}

/**
 * Places that should be recognisable from afar. Positions come from GTADB (CC BY 4.0), from the imported markers,
 * or from the survey. Heights are from the in-game signs and the GTA Wiki, and shapes follow their descriptions.
 */
export const LANDMARK_SITES: LandmarkSite[] = [
  { model: 'mast', name: 'Bluegrass Radio Mast', game: [-2550, -2335], height: 405 },
  { model: 'mast', name: 'Providence Canyon Antenna Mast', game: [-5238, 5567], height: 90 },
  { model: 'mast', name: 'Flash FM tower', game: [-184, 2451], height: 110, color: '#ff5fa2' },
  { model: 'mast', name: 'Port Gellhorn radio tower', game: [-6487, 3539], height: 80 },
  { model: 'mast', name: 'Southwind Radio Tower', game: [-6284, -6799], height: 80 },
  { model: 'mast', name: 'Kelly County radio mast', game: [-5090, 3357], height: 95 },
  { model: 'mast', name: 'Belville Broadcast Tower', game: [-1266, 3898], height: 120 },
  { model: 'mast', name: 'Ambrosia Radio Tower', game: [-2065, 3311], height: 98 },
  { model: 'mast', name: 'Omega Parkway radio tower', game: [-5209, 303], height: 48 },
  { model: 'mast', name: 'Key Lento cell tower', game: [-2083, -5647], height: 45 },

  { model: 'orange-tower', name: "Tucker's Citrus Farms Water Tower", game: [-3914, 2967], height: 38, replaces: true }, // prettier-ignore
  { model: 'water-tower', name: 'Hamlet Water Tower', game: [-2982, -3084], replaces: true },
  { model: 'water-tower', name: 'Watson Bay Water Tower', game: [-4917, -3239], height: 44, replaces: true },
  { model: 'water-tower', name: 'Port Gellhorn Water Tower', game: [-6338, 4535], replaces: true },
  { model: 'water-tower', name: 'Ambrosia Water Tower', game: [-2990, 4246], height: 68, replaces: true },
  { model: 'water-tower', name: 'Belville Water Tower', game: [-1035, 2770], replaces: true },
  { model: 'water-tower', name: 'Capri Water Tower', game: [-6351, -26], height: 36, replaces: true },
  { model: 'water-tower', name: 'Starfish Island Water Tower', game: [761, 482], height: 24, replaces: true },
  { model: 'water-tower', name: 'Balsero Water Tower', game: [-2254, 876], replaces: true },
  { model: 'water-tower', name: 'Goose Key Water Tower', game: [-6486, -6386], replaces: true },
  { model: 'water-tower', name: 'Leonida State Prison Water Tower', game: [-5033, 1642], replaces: true },

  { model: 'lighthouse', name: 'St. Lucia Lighthouse', game: [664, 6331], height: 47, replaces: true, color: '#23242e' }, // prettier-ignore
  { model: 'lighthouse', name: 'Belpoint Lighthouse', game: [-7977, -500], height: 34, replaces: true, color: '#ffffff' }, // prettier-ignore
  { model: 'lighthouse', name: 'Catalan Key Lighthouse', game: [-398, -2851], height: 29, replaces: true, color: '#ffffff' }, // prettier-ignore
  { model: 'lighthouse', name: 'North coast lighthouse', game: [-3988, 8616], height: 30, color: '#d9584f' },
  { model: 'lighthouse', name: 'Offshore light', game: [-3004, -7257], height: 43, color: '#b65a45' },
  { model: 'lighthouse', name: 'Isolated lighthouse', game: [-2271, -8323], height: 43, replaces: true, color: '#b65a45' }, // prettier-ignore

  { model: 'watchtower', name: 'Stone Hills Watchtower', game: [-4254, 6547], turn: 20, replaces: true },
  { model: 'watchtower', name: 'Kalaga Watchtower', game: [-3062, 7092], turn: 70, replaces: true },
  { model: 'burned-tower', name: 'Moreau Watchtower', game: [-3794, 7781], turn: 10, replaces: true },
  { model: 'viewing-tower', name: 'Pelican Valley Observation Tower', game: [-3749, -2711], height: 21, replaces: true }, // prettier-ignore
  { model: 'ride-tower', name: 'Sky Ride', game: [-4185, 2630], height: 37, replaces: true },
  { model: 'concrete-tower', name: 'Badger R&D Tower', game: [-2646, -6024], height: 62, turn: 4, replaces: true }, // prettier-ignore
  { model: 'observatory', name: 'Hoffman Observatory', game: [-4426, 5357], replaces: true },
  { model: 'periscope', name: 'Downtown Periscope', game: [-332, -327], height: 24, replaces: true },
  { model: 'blimp', name: 'Thicc Herbie', game: [-4447, -6784], turn: 133 },
  { model: 'stone-ring', name: 'Mount Kalaga summit', game: [-3432, 6355] },
  { model: 'big-wheel', name: 'Gellhorn Fun Fair', game: [-6528, 3233], height: 32, turn: 30 },
  { model: 'town-sign', name: 'Vice City Sign', game: [-3767, -462], turn: 95 },

  { model: 'control-tower', name: 'VCIA Control Tower', game: [-2383, -772], height: 86 },
  { model: 'radar-tower', name: 'VCIA radar', game: [-3255, -545], height: 26 },
  {
    model: 'control-tower',
    name: 'Mile Zero control tower',
    game: [-6960, -6591],
    height: 42,
    replaces: true,
  },
  { model: 'radar-tower', name: 'Mile Zero radar', game: [-6702, -6388], height: 28, replaces: true },
  { model: 'radome', name: 'Mile Zero weather radar', game: [-6693, -6243], height: 20 },
  { model: 'radome', name: 'Riquezas Keys Radome', game: [-8083, -6803], height: 17, replaces: true },
  { model: 'radome', name: 'Wild Hog Point Radar Base', game: [-7515, 3243], height: 24, replaces: true },

  { model: 'reactor', name: 'Tortoise Head reactor', game: [-1589.6, -3511], replaces: true },
  { model: 'reactor', name: 'Tortoise Head reactor', game: [-1589.6, -3574], replaces: true },
  { model: 'chimney', name: 'Tortoise Head Unit 1', game: [-1514, -3732], height: 88 },
  { model: 'chimney', name: 'Tortoise Head Unit 2', game: [-1514, -3772], height: 88 },
  { model: 'chimney', name: 'Tortoise Head Unit 3', game: [-1514, -3815], height: 88 },
];

/** Nightclubs, strip clubs and the bars worth a detour. They light up at night. */
export const CLUB_SITES: { name: string; game: Vec2 }[] = [
  { name: 'NINE1NINE', game: [-671, 473] },
  { name: 'The Vault', game: [-776, 471] },
  { name: 'Jack of Hearts', game: [-677, 1232] },
  { name: 'Delights Cabaret', game: [-6362, 3589] },
  { name: 'The Rusty Anchor', game: [-2246, -5274] },
  { name: 'Effluvia', game: [1467, 1339] },
];

/** Spots that should be plain water, within so many metres. */
export interface OpenWater {
  name: string;
  game: Vec2;
  reach: number;
  /** Anything that stands there is kept, and only what's drawn on the water goes. */
  keepsBuildings?: boolean;
  /** A pier runs past it, and stays. */
  keepsPier?: boolean;
}

/** The game's map draws these in detail, which the survey took for land and houses. */
export const OPEN_WATER: OpenWater[] = [
  // On the sea floor, but shown from above.
  { name: 'Freighter Wreck', game: [-1290, -6186], reach: 125 },
  { name: 'Kraken Sculpture', game: [2413, -1759], reach: 45 },
  { name: 'Houseboat at Vice Beach Marina', game: [1308, -50], reach: 27, keepsPier: true },
  { name: 'Jetty of a stilt house', game: [86, -3054], reach: 34, keepsBuildings: true },
];

/** Towers in the city whose real height is known, in metres. */
export const KNOWN_ROOFS: [x: number, y: number, height: number][] = [[-838, -1298, 263]];
