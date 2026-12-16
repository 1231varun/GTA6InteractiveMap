import { MOVED, SAME_AS, WRITTEN } from './data/corrections';
import { GUIDE_BOOK } from './data/details';
import markers from './data/markers.json';
import { interiorOf } from './domain/interiors';
import { buildPins, type GuideEntry, type MarkerFile } from './domain/pins';
import { stateFrame } from './domain/state-frame';
import type { Door } from './domain/survey-sites';
import { measuredPlaces, projection } from './measured-places';

/** The guide on land that's drawn to scale, so everything sits at its exact position. It doesn't need the land itself. */
export function buildMeasuredGuide() {
  const places = measuredPlaces;
  const file = markers as unknown as MarkerFile;
  const entries = WRITTEN.map((entry): GuideEntry => {
    if (file.links[entry.id] || MOVED[entry.id] || SAME_AS[entry.id]) return entry;
    // Guides described these in words, so their position is only as good as that description.
    const game = projection.toGame([entry.x, entry.y]);
    const [x, y] = stateFrame.toMap(game);
    return { ...entry, x, y, game, approximate: true };
  });
  // Positions are exact already, so nothing has to be moved ashore.
  const settled = { ashore: (x: number, y: number): [number, number] => [x, y] };
  const doors: Door[] = [];
  const pins = buildPins(entries, file, places, settled, stateFrame, GUIDE_BOOK).map((pin) => {
    const kind = interiorOf(pin);
    if (kind) doors.push({ id: pin.id, kind, x: pin.x, y: pin.y });
    const placed = pin.game ? pin : { ...pin, game: stateFrame.toGame([pin.x, pin.y]), approximate: true };
    return kind ? { ...placed, interior: kind } : placed;
  });
  return { pins, places, doors, projection: stateFrame };
}
