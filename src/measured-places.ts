import { KEY_LENTO_LANDMARKS } from './data/landmarks';
import { PLACES } from './data/places';
import type { Place, Places } from './domain/places';
import { createProjection } from './domain/projection';
import { stateFrame } from './domain/state-frame';

/** How the game's own coordinates bend onto the drawn land. */
export const projection = createProjection([
  ...Object.values(PLACES as Places).flatMap((p) => (p.g ? [{ game: p.g, map: [p.x, p.y] as const }] : [])),
  ...KEY_LENTO_LANDMARKS,
]);

/** Every town and area, where it really lies. */
export const measuredPlaces: Places = Object.fromEntries(
  Object.entries(PLACES as Places).map(([key, p]): [string, Place] => {
    const label = p.g ?? p.label ?? projection.toGame([p.x, p.y]);
    const [x, y] = stateFrame.toMap(label);
    return [key, { ...p, x, y, label }];
  }),
);
