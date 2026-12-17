import { WRITTEN } from './data/corrections';
import { GUIDE_BOOK } from './data/details';
import markers from './data/markers.json';
import { interiorOf } from './domain/interiors';
import { buildPins, type MarkerFile } from './domain/pins';
import { stateFrame } from './domain/state-frame';
import type { Door } from './domain/survey-sites';
import { measuredPlaces } from './measured-places';

/** The guide on land that's drawn to scale, so everything sits at its exact position. It doesn't need the land itself. */
export function buildMeasuredGuide() {
  const places = measuredPlaces;
  const file = markers as unknown as MarkerFile;
  // Positions are exact already, so nothing has to be moved ashore.
  const settled = { ashore: (x: number, y: number): [number, number] => [x, y] };
  const doors: Door[] = [];
  const pins = buildPins(WRITTEN, file, places, settled, stateFrame, GUIDE_BOOK).map((pin) => {
    const kind = interiorOf(pin);
    if (kind) doors.push({ id: pin.id, kind, x: pin.x, y: pin.y });
    return kind ? { ...pin, interior: kind } : pin;
  });
  return { pins, places, doors, projection: stateFrame };
}
