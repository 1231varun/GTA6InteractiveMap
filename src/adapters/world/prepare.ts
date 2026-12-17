import { RUNWAYS } from '../../data/runways';
import { AROUND_BASE } from '../../data/airbase';
import { OPEN_WATER } from '../../data/landmark-sites';
import type { Party } from '../../domain/crowds';
import { planGreens } from '../../domain/greens';
import type { GroundGrid } from '../../domain/ground-grid';
import { clearPlatforms } from '../../domain/platforms';
import { STATE_SCALE, stateFrame } from '../../domain/state-frame';
import { planPlanes } from '../../domain/street-life';
import {
  COVER,
  COVER_LAYERS,
  SURFACE_LAYERS,
  type SurveyInfo,
  type SurveyLine,
} from '../../domain/survey-format';
import type { Door, OpenSite } from '../../domain/survey-sites';
import { SurveyedLand, type Survey } from '../../domain/surveyed-land';
import { packThings, type ShapeTile } from '../../domain/tiles';
import { measuredPlaces } from '../../measured-places';
import { planBuildings } from './plan-buildings';
import { planCity } from './plan-city';
import { planPaint, planStructures } from './plan-roads';
import { planLandmarks, planStreets, planTracks, planTrees, type LandmarkFacts, type Layer, type Tracks } from './plan-things'; // prettier-ignore

/** Two pictures with four layers each, because a picture can't hold eight. */
export type Halves = [Uint8Array, Uint8Array];
export interface GroundPlan {
  info: Pick<SurveyInfo, 'corner' | 'levels'>;
  /** Cells across and down, and how wide the whole picture is in map units. */
  base: { halves: Halves; width: number; height: number };
  cover: { halves: Halves; width: number; height: number };
  size: [number, number];
  grid: GroundGrid;
}

/** Pieces of the world, in the order they're wanted: first the land itself, then what's seen from furthest away. */
export type WorldPart =
  | ({ part: 'ground' } & GroundPlan)
  | { part: 'shapes'; name: 'city' | 'structures' | 'paint'; tiles: ShapeTile[] }
  | { part: 'sites'; sites: OpenSite[] }
  | { part: 'landmarks'; facts: LandmarkFacts }
  | { part: 'tracks'; tracks: Tracks }
  | { part: 'things'; layers: Layer[] }
  | { part: 'parties'; parties: Party[] };

export interface Wishes {
  doors: Door[];
  trees: number;
  boats: number;
  /** Phones get the overview at half the sharpness. They can't show more from that high up. */
  isLight: boolean;
}

export function split(data: Uint8Array, layers: number): Halves {
  const cells = data.length / layers;
  const [a, b] = [new Uint8Array(cells * 4), new Uint8Array(cells * 4)];
  for (let i = 0; i < cells; i++)
    for (let k = 0; k < 4; k++) {
      a[i * 4 + k] = data[i * layers + k];
      b[i * 4 + k] = data[i * layers + k + 4];
    }
  return [a, b];
}
/** The same picture at half the width and height. */
function halve(data: Uint8Array, width: number): Uint8Array {
  const height = data.length / 4 / width;
  const out = new Uint8Array((data.length / 4) | 0);
  for (let j = 0, o = 0; j < height; j += 2)
    for (let i = 0; i < width; i += 2)
      for (let k = 0; k < 4; k++, o++) {
        const at = (j * width + i) * 4 + k;
        out[o] = (data[at] + data[at + 4] + data[at + width * 4] + data[at + width * 4 + 4] + 2) >> 2;
      }
  return out;
}

/** The ground shader reads these four first, then the rest. The plan for the greens takes the place of plain grass. */
const COVER_ORDER = [COVER.forest, COVER.field, COVER.urban, COVER.building, COVER.park, COVER.grass, COVER.sand, COVER.depth]; // prettier-ignore

function planGround(
  { survey }: SurveyedLand,
  grid: GroundGrid,
  greens: Uint8Array,
  isLight: boolean,
): GroundPlan {
  // prettier-ignore
  const { info, base, cover } = survey;
  const arranged = new Uint8Array(cover.length);
  for (let i = 0; i < cover.length; i += COVER_LAYERS)
    COVER_ORDER.forEach((layer, k) => (arranged[i + k] = layer === COVER.grass ? greens[i / COVER_LAYERS] : cover[i + layer])); // prettier-ignore
  const full = split(base, SURFACE_LAYERS);
  const n = isLight ? 2 : 1;
  return {
    info: { corner: info.corner, levels: info.levels },
    base: {
      halves: isLight ? [halve(full[0], info.base.width), halve(full[1], info.base.width)] : full,
      width: info.base.width / n,
      height: info.base.height / n,
    },
    cover: { halves: split(arranged, COVER_LAYERS), width: info.cover.width, height: info.cover.height },
    size: [info.base.width * info.base.cell * STATE_SCALE, info.base.height * info.base.cell * STATE_SCALE],
    grid: { ...grid, heights: grid.heights.slice() },
  };
}

/** Turns the survey into everything the map draws, one part at a time. Runs in a worker, so the page stays smooth. */
export function* prepareWorld(survey: Survey, wishes: Wishes): Generator<WorldPart> {
  const cleared = clearPlatforms(survey, OPEN_WATER);
  const runways = RUNWAYS.map(({ from, to, width }): SurveyLine => {
    const half = width / 2;
    return { kind: 'runway', width, points: [[...from], [...to]], halves: [half, half], gaps: [0, 0] };
  });
  const lines = [...survey.lines.filter((l) => l.kind !== 'runway'), ...runways];
  const land = new SurveyedLand({ ...survey, lines }, stateFrame, STATE_SCALE, measuredPlaces);
  // The docks are the one place where open ground really is a concrete yard.
  const greens = planGreens(land, [{ ...measuredPlaces.port, radius: 26 }], cleared);
  yield { part: 'ground', ...planGround(land, land.ground, greens, wishes.isLight) };

  const { buildings, sites, helipads } = planBuildings(survey, land, wishes.doors);
  yield { part: 'sites', sites };
  const city = planCity(land, buildings, helipads);
  yield { part: 'shapes', name: 'city', tiles: city.tiles };
  yield { part: 'shapes', name: 'structures', tiles: planStructures(land) };
  yield { part: 'landmarks', facts: planLandmarks(land, buildings) };
  yield { part: 'tracks', tracks: planTracks(land, wishes.boats) };
  const planes = planPlanes(land, AROUND_BASE.map((p) => land.frame.toMap(p))); // prettier-ignore
  yield { part: 'things', layers: planTrees(land, wishes.trees, greens, planes) };
  yield { part: 'shapes', name: 'paint', tiles: planPaint(land) };
  yield { part: 'things', layers: [...city.equipment].map(([kind, things]) => ({ name: `roof:${kind}`, tiles: packThings(things, 40) })) }; // prettier-ignore
  const { layers, parties } = planStreets(land, planes);
  yield { part: 'things', layers };
  yield { part: 'parties', parties };
}
