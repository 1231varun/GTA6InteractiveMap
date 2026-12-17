import { KNOWN_ROOFS, LANDMARK_SITES, OPEN_WATER } from '../../data/landmark-sites';
import { ALONE, isDeckOnly, isJetty, liftOf, shipOf, type Hull } from '../../domain/at-sea';
import type { Vec2 } from '../../domain/geometry';
import { STATE_SCALE, stateFrame } from '../../domain/state-frame';
import { estimateHeights } from '../../domain/survey-heights';
import { footingOf, openBuildings, type Door, type Footing, type RaisedBuilding, type SurveyedBuilding } from '../../domain/survey-sites'; // prettier-ignore
import { SURFACE } from '../../domain/survey-format';
import type { Survey, SurveyedLand } from '../../domain/surveyed-land';

/** Metres from the water up to the planks of a jetty. */
const JETTY = 1.4;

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
  /** Just as slim, but over water and away from any road: part of a jetty. */
  const isWalkway = ({ x, y }: Footing) => land.shoreAt(x, y) < 0 && land.edgeAt(x, y, SURFACE.road) < -14;
  /** Where a landmark has a shape of its own, the plain building makes way. */
  const landmarks = LANDMARK_SITES.map(({ game, replaces }) => ({ at: stateFrame.toMap(game), replaces }));
  const isLandmark = ({ area, x, y }: Footing) =>
    landmarks.some(({ at, replaces }) => {
      const far = Math.hypot(at[0] - x, at[1] - y) / STATE_SCALE;
      return far < (replaces ? 16 : 8) && area < (far < 4 ? 1700 : 700) * STATE_SCALE ** 2;
    });
  const open = OPEN_WATER.filter((o) => !o.keepsBuildings).map(({ game, reach }) => ({ at: stateFrame.toMap(game), reach: reach * STATE_SCALE })); // prettier-ignore
  const isOpenWater = ({ x, y }: Footing) => open.some(({ at, reach }) => Math.hypot(at[0] - x, at[1] - y) < reach); // prettier-ignore
  /** A marker at the top of a mast says nothing about the sheds at its foot. */
  const isBesideLandmark = ([X, Y]: readonly [number, number, number]) =>
    LANDMARK_SITES.some(({ game }) => Math.hypot(game[0] - X, game[1] - Y) < 45);
  const buildings = footings.flatMap((footing, i): SurveyedBuilding[] => {
    const { isLarge, roof, ridge, isOnTop, isJoined } = survey.buildings[i];
    if (!isOnTop) isGone = replaced.has(i);
    return isGone ||
      replaced.has(i) ||
      (isKerb(footing) && !isWalkway(footing)) ||
      isLandmark(footing) ||
      isOpenWater(footing)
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
  // Volumes that touch belong together: they stand on the same posts, or make up one ship.
  let lift = 0;
  let ship: Hull | null = null;
  let isDeck = false;
  const raised = buildings.flatMap((building, i): RaisedBuilding[] => {
    const { isOnTop, isJoined } = building;
    const extent = extents[i];
    const isFirst = !isOnTop && !isJoined;
    if (isFirst) {
      let end = i + 1;
      while (end < buildings.length && (buildings[end].isOnTop || buildings[end].isJoined)) end++;
      const parts = buildings.slice(i, end).filter((b) => !b.isOnTop);
      // Most of the state is nowhere near the water, and needs no closer look.
      const isNear = land.shoreAt(building.x, building.y) < 60 * STATE_SCALE;
      ship = isNear && building.isLarge ? shipOf(land, parts) : null;
      lift = isNear && !ship ? liftOf(land, building) : 0;
      isDeck = isNear && !ship && isDeckOnly(land, parts);
    }
    if (ship) return isFirst ? [{ ...building, ...extent, ship }] : [];
    // Nobody builds a tower on posts. Whatever the neighbours on land look like, these stay low.
    if (isDeck || (building.reach > 12 * STATE_SCALE && isDeckOnly(land, [building]))) {
      // A road bridge has its own edge already.
      const isEdge = land.edgeAt(building.x, building.y, SURFACE.road) > -9;
      return isOnTop || isEdge ? [] : [{ ...building, ...extent, lift: 3, isDeck: true }];
    }
    if (!lift) return [{ ...building, ...extent }];
    if (!isOnTop && building.roof === 'flat' && isJetty(land, building))
      return [{ ...building, ...extent, lift: JETTY, isDeck: true }];
    const height = Math.min(extent.height, isOnTop ? 9.5 : 6.8);
    return [{ ...building, ...extent, height, from: Math.min(extent.from, height - 2), lift }];
  });
  return { buildings: [...raised, ...layWalkways(raised)], sites, helipads: pads };
}

/** The survey lost the thin walkways between a stilt house and the far ends of its jetty, so they're laid again. */
function layWalkways(buildings: readonly RaisedBuilding[]): RaisedBuilding[] {
  const [LONGEST, HALF] = [95 * STATE_SCALE, 1 * STATE_SCALE];
  const houses = buildings.filter((b) => b.lift === ALONE && !b.isDeck && !b.isOnTop);
  return buildings.flatMap((deck): RaisedBuilding[] => {
    if (!deck.isDeck || deck.lift !== JETTY) return [];
    const far = (b: Footing) => Math.hypot(b.x - deck.x, b.y - deck.y);
    const house = houses.reduce<RaisedBuilding | null>(
      (best, b) => (!best || far(b) < far(best) ? b : best),
      null,
    );
    if (!house || far(house) > LONGEST || far(house) < house.reach + deck.reach) return [];
    const [dx, dy] = [(house.x - deck.x) / far(house), (house.y - deck.y) / far(house)];
    const corner = (from: Footing, side: number): Vec2 => [
      from.x - dy * HALF * side,
      from.y + dx * HALF * side,
    ];
    const outline = [corner(deck, -1), corner(house, -1), corner(house, 1), corner(deck, 1)];
    return [{ ...deck, ...footingOf(outline), isJoined: false }];
  });
}
