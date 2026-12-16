import { FENCE, PARKED } from '../../data/airbase';
import { FLEET, type VehicleKind } from '../../data/fleet';
import { CLUB_SITES } from '../../data/landmark-sites';
import { STATIONS } from '../../data/stations';
import { planBoatRoutes } from '../../domain/boat-routes';
import { isInTheWay, planCrowds, type Party } from '../../domain/crowds';
import { createRandom, type Vec2 } from '../../domain/geometry';
import type { Road } from '../../domain/landform';
import { planStreetLife, type Fixture } from '../../domain/street-life';
import { contains } from '../../domain/survey-heights';
import type { RaisedBuilding } from '../../domain/survey-sites';
import { plantTrees } from '../../domain/survey-trees';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { packThings, type Thing, type ThingTile } from '../../domain/tiles';

const METRE = 0.0725;
/** People are drawn a little larger than life, or they'd be lost next to the buildings. */
const PERSON = METRE * 1.2;
const CLOTHES = ['#f4f1ea', '#e9577f', '#2f9fb5', '#f2b84b', '#2d3350', '#7a5ac8', '#e8745a', '#66b88a', '#f7a8c4', '#3a6fd0', '#1f1c28', '#c9d6df']; // prettier-ignore
const GOING_OUT = ['#ff4fa3', '#37d7ff', '#f4f1ea', '#ffd34d', '#8a5bff', '#1f1c28', '#ff7a3c', '#e8e4ff'];
const HUTS = ['#ff9ebb', '#7fd9d0', '#ffd877', '#a9b8ff', '#ffb38a'];
const LAMPLIGHT = ['#ffb765', '#ffc27c', '#ffdba8'];
const HULLS = ['#ffffff', '#ffffff', '#f6efe2', '#cfe4ea', '#e98aa2', '#5f7fb0'];
const CLOTH = ['#ef7f9b', '#f6b45a', '#58b6b4', '#f7f2e8', '#6f86c8', '#f0d36a'];
const WHITE = 0xffffff;

/** Every kind of thing on the map, by name, with the width of the tiles it comes in. */
export interface Layer {
  name: string;
  tiles: ThingTile[];
}

const placed = ({ x, y, h, turn }: Fixture, size: number, color: string | number, extra?: Thing['extra']): Thing => ({ x, h, y, turn, size: [size, size, size], color, extra }); // prettier-ignore

/** Street furniture, parked cars, boats, umbrellas and everyone who's out and about. */
export function planStreets(
  land: SurveyedLand,
  planes: readonly Fixture[],
): { layers: Layer[]; parties: Party[] } {
  const life = planStreetLife(land, planes);
  const crowds = planCrowds(land, life.umbrellas, CLUB_SITES.map((c) => land.frame.toMap(c.game))); // prettier-ignore
  const random = createRandom(77);
  const pick = <T>(list: readonly T[]) => list[(random() * list.length) | 0];
  const groups = new Map<string, { width: number; things: Thing[] }>();
  const put = (name: string, width: number, thing: Thing) => {
    const group = groups.get(name);
    if (group) group.things.push(thing);
    else groups.set(name, { width, things: [thing] });
  };

  for (const lamp of life.lamps) {
    put('lamp', 40, placed(lamp, 1, WHITE));
    // The light falls under the head, which reaches out over the road.
    const [x, y] = [lamp.x + Math.cos(lamp.turn) * 0.16, lamp.y - Math.sin(lamp.turn) * 0.16];
    put('lamplight', 60, placed({ ...lamp, x, y, h: lamp.h + 0.035 }, 1.7, pick(LAMPLIGHT)));
  }
  const still: VehicleKind[] = ['sedan', 'hatch', 'suv', 'pickup', 'van'];
  const total = still.reduce((sum, k) => sum + FLEET[k].share, 0);
  for (const spot of life.parked) {
    let t = random() * total;
    const kind = still.find((k) => (t -= FLEET[k].share) < 0) ?? 'sedan';
    if (!isInTheWay(crowds, spot)) put(`parked:${kind}`, 24, placed({ ...spot, h: spot.h - 0.022 }, 1, pick(FLEET[kind].paint))); // prettier-ignore
  }
  for (const spot of life.moored) {
    const roll = random();
    const kind = roll < 0.5 ? 'speedboat' : roll < 0.78 ? 'sailboat' : 'cruiser';
    put(`moored:${kind}`, 40, placed(spot, 0.85 + random() * 0.3, pick(HULLS)));
  }
  for (const spot of life.umbrellas) if (!isInTheWay(crowds, spot)) put('umbrella', 24, placed(spot, 1, pick(CLOTH))); // prettier-ignore
  for (const spot of life.planes) put('plane', 80, placed(spot, 1.15, WHITE));

  for (const person of crowds.people) {
    const clothes = pick(person.act === 'dance' ? GOING_OUT : CLOTHES);
    put(`person:${person.act}`, 16, placed(person, PERSON, clothes, [person.reach ?? 0, person.slope ?? 0]));
  }
  for (const party of crowds.parties) {
    put(`party:${party.kind}`, 40, placed(party, METRE, WHITE));
    put('dancefloor', 40, placed({ ...party, h: party.h + 0.012 }, METRE, WHITE));
  }
  for (const hut of crowds.huts) put('hut', 40, placed(hut, METRE * 1.15, pick(HUTS)));

  return {
    layers: [...groups].map(([name, { width, things }]) => ({ name, tiles: packThings(things, width) })),
    parties: crowds.parties,
  };
}

/** Trees of each species, each a little different in size and shade. */
export function planTrees(
  land: SurveyedLand,
  most: number,
  greens: Uint8Array,
  planes: readonly Fixture[],
): Layer[] {
  // prettier-ignore
  const random = createRandom(5);
  const things = new Map<string, Thing[]>();
  for (const { species, x, y, size } of plantTrees(land, most, greens)) {
    if (planes.some((p) => Math.hypot(p.x - x, p.y - y) < 2.2)) continue;
    const shade = Math.round(Math.min(1, 0.76 + random() * 0.24) * 255);
    const tall = size * (0.9 + random() * 0.3);
    const tree: Thing = { x, h: land.heightAt(x, y) - 0.03, y, turn: random() * 6.28, size: [size, tall, size], color: (shade << 16) | (shade << 8) | shade }; // prettier-ignore
    const list = things.get(species);
    if (list) list.push(tree);
    else things.set(species, [tree]);
  }
  return [...things].map(([species, list]) => ({ name: `tree:${species}`, tiles: packThings(list, 40) }));
}

/** What the landmarks need to know about the land they stand on. Positions are in game metres. */
export interface LandmarkFacts {
  /** Roof heights at the stations, then at the clubs. */
  roofs: number[];
  /** The parking spots at the air base that are free, for each kind of equipment. */
  parked: Vec2[][];
  fence: { at: Vec2; turn: number }[];
}
export function planLandmarks(land: SurveyedLand, buildings: readonly RaisedBuilding[]): LandmarkFacts {
  const { scale, frame } = land;
  const roofAt = (game: Vec2) => {
    const [x, y] = frame.toMap(game);
    return buildings.reduce((top, b) => (Math.hypot(b.x - x, b.y - y) < b.reach && contains(b.outline, x, y) ? Math.max(top, b.height) : top), 0); // prettier-ignore
  };
  const isClear = (game: Vec2, room: number) => land.buildingAt(...frame.toMap(game)) > room * scale;
  const fence: LandmarkFacts['fence'] = [];
  FENCE.forEach((a, i) => {
    const b = FENCE[(i + 1) % FENCE.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let far = 3; far < length; far += 6) {
      const at: Vec2 = [a[0] + ((b[0] - a[0]) * far) / length, a[1] + ((b[1] - a[1]) * far) / length];
      const [x, y] = frame.toMap(at);
      // Roads pass through, and the fence stops at the water.
      if (land.roadAt(x, y) > 0.1 && land.shoreAt(x, y) > 0 && isClear(at, 1)) fence.push({ at, turn });
    }
  });
  return {
    roofs: [...STATIONS, ...CLUB_SITES].map(({ game }) => roofAt(game)),
    parked: PARKED.map(({ kind, spots }) => spots.filter((p) => isClear(p, kind === 'jet' || kind === 'transport' ? 5 : 1))), // prettier-ignore
    fence,
  };
}

/** A road, track or course, as three numbers for each spot: x, y and height. */
export interface Track {
  roadClass: Road['roadClass'];
  halfWidth?: number;
  deck: Float32Array;
  widths?: Float32Array;
  medians?: Float32Array;
}
export interface Tracks {
  roads: Track[];
  rails: Track[];
  runways: Track[];
  courses: Track[];
}
export function planTracks(land: SurveyedLand, boats: number): Tracks {
  const track = ({ roadClass, halfWidth, deck, widths, medians }: Road): Track => ({
    roadClass,
    halfWidth,
    deck: Float32Array.from(deck.flat()),
    widths: widths && Float32Array.from(widths),
    medians: medians && Float32Array.from(medians),
  });
  const courses = planBoatRoutes(land, { x0: 60, y0: -130, x1: 1000, y1: 1180 }, Math.ceil(boats * 0.7));
  return {
    // Cars need a little room to drive.
    roads: land.roads.filter((r) => r.deck.length > 20).map(track),
    rails: [...land.rails]
      .sort((a, b) => b.deck.length - a.deck.length)
      .slice(0, 9)
      .map(track),
    runways: land.runways.map(track),
    courses: courses.map((line) => ({ roadClass: 2, deck: Float32Array.from(line.flatMap(([x, y]) => [x, y, land.heightAt(x, y)])) })), // prettier-ignore
  };
}
