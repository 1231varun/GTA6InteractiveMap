import type { Vec2 } from '../domain/geometry';

/** Places with photos in the local photos/ folder. They appear only when the photos are there. */
export const PHOTO_SPOTS: { id: string; name: string; place: string; game: Vec2; info: string }[] = [
  {
    id: 'b259',
    name: 'Te Invito',
    place: 'hamlet',
    game: [-2572, -3522],
    info: 'A store in Hamlet, matched by fans to a real one in Homestead, Florida.',
  },
  {
    id: 'b315',
    name: 'Schlott Construction',
    place: 'gellhorn',
    game: [-6220, 4450],
    info: 'A building in Port Gellhorn, matched by fans to a real one in Miami.',
  },
];
