import { TILE_SCALE, tileFrame } from './application/base-maps';
import { ENTRIES } from './data/entries';
import markers from './data/markers.json';
import { RELIC_NOTES } from './data/relics';
import type { Vec2 } from './domain/geometry';
import { buildPins, type GuideEntry, type MarkerFile } from './domain/pins';
import type { Place, Places } from './domain/places';
import { estimateHeights } from './domain/survey-heights';
import { footingOf, openBuildings, type Footing, type SurveyedBuilding } from './domain/survey-sites';
import { SurveyedLand, type Survey } from './domain/surveyed-land';
import { places as drawnPlaces, projection } from './guide-data';

/** The same guide on land that's drawn to scale, so everything sits at its exact position. */
export function buildSurveyedWorld(survey: Survey) {
  const places: Places = Object.fromEntries(
    Object.entries(drawnPlaces).map(([key, p]): [string, Place] => {
      const label = p.g ?? p.label ?? projection.toGame([p.x, p.y]);
      const [x, y] = tileFrame.toMap(label);
      return [key, { ...p, x, y, label }];
    }),
  );
  const land = new SurveyedLand(survey, tileFrame, TILE_SCALE, places);

  const file = markers as unknown as MarkerFile;
  const entries = ENTRIES.map((entry): GuideEntry => {
    if (file.links[entry.id]) return entry;
    // Guides described these in words, so their position is only as good as that description.
    const game = projection.toGame([entry.x, entry.y]);
    const [x, y] = tileFrame.toMap(game);
    return { ...entry, x, y, game, approximate: true };
  });
  const pins = buildPins(entries, file, places, land, tileFrame, RELIC_NOTES).map((pin) =>
    pin.game ? pin : { ...pin, game: tileFrame.toGame([pin.x, pin.y]), approximate: true },
  );

  const outlines = survey.buildings.map(({ outline }) => outline.map((p): Vec2 => tileFrame.toMap(p)));
  const footings = outlines.map(footingOf);
  const { sites, replaced } = openBuildings(pins, footings);
  // When a building makes way for its cutaway version, whatever stood on its roof goes too.
  let isGone = false;
  /** Kerbs of raised roads share the buildings' colour. They're long, and only a few metres wide. */
  const isKerb = ({ outline, area }: Footing) => {
    const around = outline.reduce((sum, p, i) => {
      const q = outline[(i + 1) % outline.length];
      return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
    }, 0);
    // The sides of a rectangle with the same area and outline.
    const half = around / 2 / TILE_SCALE;
    const metres = area / TILE_SCALE ** 2;
    const width = (half - Math.sqrt(Math.max(0, half * half - 4 * metres))) / 2;
    const length = half - width;
    return (width < 4.8 && length > 26) || (width < 3.2 && length > 11);
  };
  const buildings = footings.flatMap((footing, i): SurveyedBuilding[] => {
    const { isLarge, roof, ridge, isOnTop, isJoined } = survey.buildings[i];
    if (!isOnTop) isGone = replaced.has(i);
    return isGone || replaced.has(i) || isKerb(footing)
      ? []
      : [{ ...footing, isLarge, roof, ridge, isOnTop, isJoined }];
  });
  const { roofs, helipads } = survey.info;
  const pads = helipads.map((p) => tileFrame.toMap(p));
  const extents = estimateHeights(
    buildings,
    {
      roofs: roofs.map(([X, Y, height]) => [...tileFrame.toMap([X, Y]), height] as const),
      helipads: pads,
    },
    land.builtAreas,
    TILE_SCALE,
  );
  const raised = buildings.map((building, i) => ({ ...building, ...extents[i] }));
  return { land, pins, places, sites, buildings: raised, helipads: pads, projection: tileFrame };
}
