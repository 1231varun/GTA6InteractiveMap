import { KNOWN_ROOFS, LANDMARK_SITES } from '../../data/landmark-sites';
import type { Vec2 } from '../../domain/geometry';
import { STATE_SCALE, stateFrame } from '../../domain/state-frame';
import { estimateHeights } from '../../domain/survey-heights';
import { footingOf, openBuildings, type Door, type Footing, type SurveyedBuilding } from '../../domain/survey-sites'; // prettier-ignore
import type { Survey, SurveyedLand } from '../../domain/surveyed-land';

/** Decides which buildings stand, how tall they are, and which open up. */
export function planBuildings(survey: Survey, land: SurveyedLand, doors: readonly Door[]) {
  const outlines = survey.buildings.map(({ outline }) => outline.map((p): Vec2 => stateFrame.toMap(p)));
  const footings = outlines.map(footingOf);
  const { sites, replaced } = openBuildings(doors, footings);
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
  return { buildings: raised, sites, helipads: pads };
}
