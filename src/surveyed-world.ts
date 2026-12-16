import { STATE_SCALE, stateFrame } from './domain/state-frame';
import { MOVED, SAME_AS, WRITTEN } from './data/corrections';
import { GUIDE_BOOK } from './data/details';
import { KNOWN_ROOFS, LANDMARK_SITES } from './data/landmark-sites';
import markers from './data/markers.json';
import { RUNWAYS } from './data/runways';
import type { Vec2 } from './domain/geometry';
import { buildPins, type GuideEntry, type MarkerFile } from './domain/pins';
import type { Place, Places } from './domain/places';
import type { SurveyLine } from './domain/survey-format';
import { estimateHeights } from './domain/survey-heights';
import { footingOf, openBuildings, type Footing, type SurveyedBuilding } from './domain/survey-sites';
import { SurveyedLand, type Survey } from './domain/surveyed-land';
import { places as drawnPlaces, projection } from './guide-data';

/** The same guide on land that's drawn to scale, so everything sits at its exact position. */
export function buildSurveyedWorld(survey: Survey) {
  const places: Places = Object.fromEntries(
    Object.entries(drawnPlaces).map(([key, p]): [string, Place] => {
      const label = p.g ?? p.label ?? projection.toGame([p.x, p.y]);
      const [x, y] = stateFrame.toMap(label);
      return [key, { ...p, x, y, label }];
    }),
  );
  const runways = RUNWAYS.map(({ from, to, width }): SurveyLine => {
    const half = width / 2;
    return { kind: 'runway', width, points: [[...from], [...to]], halves: [half, half], gaps: [0, 0] };
  });
  const lines = [...survey.lines.filter((l) => l.kind !== 'runway'), ...runways];
  const land = new SurveyedLand({ ...survey, lines }, stateFrame, STATE_SCALE, places);

  const file = markers as unknown as MarkerFile;
  const entries = WRITTEN.map((entry): GuideEntry => {
    if (file.links[entry.id] || MOVED[entry.id] || SAME_AS[entry.id]) return entry;
    // Guides described these in words, so their position is only as good as that description.
    const game = projection.toGame([entry.x, entry.y]);
    const [x, y] = stateFrame.toMap(game);
    return { ...entry, x, y, game, approximate: true };
  });
  const pins = buildPins(entries, file, places, land, stateFrame, GUIDE_BOOK).map((pin) =>
    pin.game ? pin : { ...pin, game: stateFrame.toGame([pin.x, pin.y]), approximate: true },
  );

  const outlines = survey.buildings.map(({ outline }) => outline.map((p): Vec2 => stateFrame.toMap(p)));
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
    const half = around / 2 / STATE_SCALE;
    const metres = area / STATE_SCALE ** 2;
    const width = (half - Math.sqrt(Math.max(0, half * half - 4 * metres))) / 2;
    const length = half - width;
    return (width < 4.8 && length > 26) || (width < 3.2 && length > 11);
  };
  /** Where a landmark has a shape of its own, the plain building makes way. */
  const landmarks = LANDMARK_SITES.map(({ game, replaces }) => ({ at: stateFrame.toMap(game), replaces }));
  const isLandmark = ({ area, x, y }: Footing) =>
    landmarks.some(({ at, replaces }) => {
      const far = Math.hypot(at[0] - x, at[1] - y) / STATE_SCALE;
      return far < (replaces ? 16 : 8) && area < (far < 4 ? 1700 : 700) * STATE_SCALE ** 2;
    });
  /** A marker at the top of a mast says nothing about the sheds at its foot. */
  const isBesideLandmark = ([X, Y]: readonly [number, number, number]) =>
    LANDMARK_SITES.some(({ game }) => Math.hypot(game[0] - X, game[1] - Y) < 45);
  const buildings = footings.flatMap((footing, i): SurveyedBuilding[] => {
    const { isLarge, roof, ridge, isOnTop, isJoined } = survey.buildings[i];
    if (!isOnTop) isGone = replaced.has(i);
    return isGone || replaced.has(i) || isKerb(footing) || isLandmark(footing)
      ? []
      : [{ ...footing, isLarge, roof, ridge, isOnTop, isJoined }];
  });
  const { roofs, helipads } = survey.info;
  const pads = helipads.map((p) => stateFrame.toMap(p));
  const extents = estimateHeights(
    buildings,
    {
      roofs: [...roofs.filter((r) => !isBesideLandmark(r)), ...KNOWN_ROOFS].map(
        ([X, Y, height]) => [...stateFrame.toMap([X, Y]), height] as const,
      ),
      helipads: pads,
    },
    land.builtAreas,
    STATE_SCALE,
  );
  const raised = buildings.map((building, i) => ({ ...building, ...extents[i] }));
  return { land, pins, places, sites, buildings: raised, helipads: pads, projection: stateFrame };
}
