import { CATEGORIES } from './data/catalogue';
import { WRITTEN } from './data/corrections';
import { GUIDE_BOOK } from './data/details';
import { LANDFORM_PLAN } from './data/landform-plan';
import markers from './data/markers.json';
import { PLACES } from './data/places';
import roads from './data/roads.json';
import { placeInteriors } from './domain/interiors';
import { Landform, type RoadPlan } from './domain/landform';
import { buildPins, type Category, type MarkerFile } from './domain/pins';
import type { Places } from './domain/places';
import { projection } from './measured-places';

export const places: Places = PLACES;
export const categoryNames = Object.fromEntries(
  Object.entries(CATEGORIES).map(([id, c]) => [id, c.name]),
) as Record<Category, string>;

export { projection };

/** Builds the land and puts every pin on it. Shared by the app and the tools. */
export function buildWorld(detail?: number, roadPlan = roads as unknown as RoadPlan[]) {
  const land = new Landform(LANDFORM_PLAN, places, roadPlan, detail);
  const pins = buildPins(WRITTEN, markers as unknown as MarkerFile, places, land, projection, GUIDE_BOOK);
  return { land, pins };
}
export function buildWorldWithInteriors(detail?: number) {
  const { land, pins } = buildWorld(detail);
  return { land, pins, ...placeInteriors(land, pins) };
}
