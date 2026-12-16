import type { Vec2 } from '../domain/geometry';

/**
 * Police stations and hospitals, measured for this project from the signs on their roofs. Fire stations and
 * dealers come from GTADB (CC BY 4.0). Names are the ones used in the game, or by the guides where it has none.
 */
export interface Station {
  id: string;
  kind: 'police' | 'hospital' | 'fire' | 'dealer';
  name: string;
  place: string;
  game: Vec2;
}

const list = (kind: Station['kind'], rows: [id: string, name: string, place: string, x: number, y: number][]) =>
  rows.map(([id, name, place, x, y]): Station => ({ id, kind, name, place, game: [x, y] })); // prettier-ignore

export const STATIONS: Station[] = [
  ...list('police', [
    ['r-vbpd', 'Vice Beach Police Station', 'ocean', 1501, 414],
    ['pd-vicedale', 'Vice-Dale Police Department', 'crosstown', -789, 796],
    ['pd-tequesta', 'Vice City Police Department, Tequesta', 'tequesta', -1251, -1406],
    ['pd-washington', 'Vice Beach Police, Washington Island', 'washington', 1376, 2588],
    ['pd-penmarch', 'Vice-Dale Police, Penmarch Isle', 'washington', 1198, 1698],
    ['pd-waning', 'Waning Sands Police Station', 'waning', 139, 4123],
    ['pd-leonard', "Leonard County Sheriff's Office", 'waning', -24, 4264],
    ['pd-belville', 'Belville Police Station', 'belville', -1473, 2858],
    ['r-ambrosia', 'Ambrosia Police Department', 'ambrosia', -2841, 4255],
    ['r-hamlet', 'Hamlet Police Department', 'hamlet', -2646, -3529],
    ['pd-mariana', "Mariana County Sheriff's Office", 'watson', -3980, -2439],
    ['pd-watson', 'Watson Bay Police Station', 'watson', -4988, -3373],
    ['pd-lento', 'Key Lento Police Station', 'lento', -2777, -6228],
    ['pd-capri', 'Capri Police Station', 'capri', -7041, 195],
    ['pd-highway', 'Leonida Highway Patrol, Moreau', 'moreau', -2520, 7941],
  ]),
  ...list('hospital', [
    ['r-vbh', 'St. Vitus Medical Center', 'washington', 1026, 2080],
    ['r-rockridge', 'Vice City Hospital', 'rockridge', -1086, 942],
    ['r-southside', 'Brooks Healthcare Medical Center', 'southside', -1677, -2267],
    ['r-belville', 'Belville Hospital', 'belville', -1411, 2877],
    ['h-ambrosia', 'Ambrosia Hospital', 'ambrosia', -2925, 4490],
  ]),
  ...list('fire', [
    ['r-saltonfire', 'City of Vice Fire Rescue Station No. 3', 'salton', -1550, 99],
    ['f-laperle', 'City of Vice Fire Rescue Station No. 9', 'laperle', -783, 1740],
    ['f-ambrosia', 'Mason Porter Fire Station', 'ambrosia', -2273, 3863],
    ['f-capri', 'City of Capri Fire Rescue Station 20', 'capri', -6476, 112],
    ['f-lento', 'Key Lento Fire Station', 'lento', -1953, -5236],
  ]),
  ...list('dealer', [
    ['d-marlin', 'Marlin Motors', 'southside', -1632, -1751],
    ['d-status', 'Status Auto Imports', 'bayside', -546, 1467],
    ['d-vapid', 'Southside Vapid Dealership', 'southside', -1987, -2339],
    ['d-gallivanter', 'Gallivanter Dealership', 'southside', -1582, -2328],
    ['d-fontana', 'Fontana Motorsports', 'capri', -6320, 276],
    ['d-randy', 'Leonida Auto World', 'balsero', -2638, 855],
    ['d-scooters', 'Burnout Scooters', 'gellhorn', -6454, 3328],
  ]),
];
