import type { Landmark } from '../domain/alignment';
import type { ControlPoint } from '../domain/projection';

/** Easy to spot, and spread across the state, for lining up a map image. */
export const LANDMARKS: Landmark[] = [
  {
    name: 'Belpoint Lighthouse',
    game: [-7977, -500],
    hint: 'The lighthouse on Belpoint Island, off the west coast by Capri.',
  },
  {
    name: 'Aqua Stadium',
    game: [605, -1870],
    hint: 'The big stadium in the south of Gloriana Key, south-east of Vice City.',
  },
  {
    name: 'St. Lucia Lighthouse',
    game: [659, 6321],
    hint: 'The lighthouse on a small island off the north-east coast.',
  },
  {
    name: 'Riquezas Keys Radome',
    game: [-8083, -6803],
    hint: 'The round radar dome at the far western end of the Keys.',
  },
  { name: 'Badger R&D Tower', game: [-2648, -6031], hint: 'The tall tower in the middle of Key Lento.' },
  { name: 'Boone Speedway', game: [-3118, -3378], hint: 'The race track on the edge of Hamlet.' },
  { name: 'Bonanza Giant', game: [-4123, 8147], hint: 'A landmark near Bonanza, in the far north.' },
  {
    name: 'Mount Hailes Golf Course',
    game: [-1137, 5274],
    hint: 'The golf course on the eastern side of Lake Leonida.',
  },
  {
    name: 'Hoffman Observatory',
    game: [-4426, 5358],
    hint: 'The observatory on the western peak of North Kelly.',
  },
  {
    name: 'Wild Hog Point Radar Base',
    game: [-7515, 3243],
    hint: 'The radar base on the point west of Port Gellhorn.',
  },
  { name: 'Sahara Arena', game: [-367, 477], hint: 'The arena on the Downtown waterfront in Vice City.' },
  {
    name: 'Leaf Links Golf Course',
    game: [764, 2309],
    hint: 'The golf course on the bay, north of the Rialto Islands.',
  },
  {
    name: 'Courtland Park Stadium',
    game: [-251, -1931],
    hint: 'The stadium by Catalan Key, south of Downtown.',
  },
  {
    name: 'King Gator Adventure Golf',
    game: [-3881, 706],
    hint: 'Mini golf inland, between Capri and Vice City.',
  },
  { name: 'Dino Golf', game: [-4510, 3830], hint: 'Mini golf at Frogswater, west of Ambrosia.' },
];

/** Extra control points, because Key Lento is drawn larger than scale. */
export const KEY_LENTO_LANDMARKS: ControlPoint[] = [
  { game: [-2246, -5274], map: [616, 1064] },
  { game: [-2648, -6031], map: [589, 1079] },
  { game: [-2937, -6427], map: [572, 1094] },
  { game: [-3253, -6553], map: [556, 1095] },
  { game: [-2006, -5708], map: [634, 1076] },
];
