import { createRandom, type Vec2 } from './geometry';
import { SURFACE } from './survey-format';
import { contains } from './survey-heights';
import type { SurveyedLand } from './surveyed-land';

/** Something that stands still by a street, on a beach or at a pier. */
export interface Fixture {
  x: number;
  y: number;
  /** Height of the ground or deck it stands on. */
  h: number;
  /** Which way it faces, in radians, turning from east towards north. */
  turn: number;
}
export interface StreetLife {
  lamps: Fixture[];
  parked: Fixture[];
  moored: Fixture[];
  umbrellas: Fixture[];
  planes: Fixture[];
}

/** Keeps things from standing on top of one another. */
export class Spacing {
  private readonly cells = new Map<string, Vec2[]>();
  constructor(private readonly gap: number) {}
  take(x: number, y: number) {
    const [i, j] = [Math.floor(x / this.gap), Math.floor(y / this.gap)];
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (const [ox, oy] of this.cells.get(`${i + a},${j + b}`) ?? [])
          if (Math.hypot(ox - x, oy - y) < this.gap) return false;
    const key = `${i},${j}`;
    this.cells.set(key, [...(this.cells.get(key) ?? []), [x, y]]);
    return true;
  }
}

/** The turn that makes something point this way. */
export const facing = (dx: number, dy: number) => Math.atan2(-dy, dx);
const METRE = 0.0725;

/** Lamps along the kerb, and cars parked beside it. */
function alongStreets(land: SurveyedLand, random: () => number) {
  const lamps: Fixture[] = [];
  const parked: Fixture[] = [];
  const spacing = new Spacing(1.1);
  for (const { deck, roadClass, halfWidth: usual = 0.3, widths } of land.roads) {
    let side = 1;
    const [mx, my] = deck[deck.length >> 1];
    if (land.isAirfield(mx, my)) continue;
    for (let i = 1; i + 1 < deck.length; i++) {
      const halfWidth = widths?.[i] ?? usual;
      const [[ax, ay, h], [bx, by]] = [deck[i], deck[i + 1]];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [-(by - ay) / length, (bx - ax) / length];
      const isTown = land.urbanAt(ax, ay) > 0.35;
      if (i % 6 === 0 && (isTown || roadClass === 0)) {
        side = -side;
        const off = (halfWidth + 0.05) * side;
        const [x, y] = [ax + nx * off, ay + ny * off];
        const isBridge = land.shoreAt(ax, ay) < 0;
        if ((isBridge || (land.roadAt(x, y) > 0.005 && land.buildingAt(x, y) > 0.03)) && spacing.take(x, y)) lamps.push({ x, y, h, turn: facing(-nx * side, -ny * side) }); // prettier-ignore
      }
      if (i % 2 || roadClass === 0 || !isTown || halfWidth < 0.2 || land.shoreAt(ax, ay) < 0.1) continue;
      for (const s of [-1, 1]) {
        if (random() > 0.34) continue;
        const [x, y] = [ax + nx * s * (halfWidth - 0.075), ay + ny * s * (halfWidth - 0.075)];
        // A kerb right behind means this isn't the mouth of another street.
        const kerb = land.roadAt(x + nx * s * 0.2, y + ny * s * 0.2);
        if (kerb > 0.03 && kerb < 0.2) parked.push({ x, y, h, turn: facing((bx - ax) * -s, (by - ay) * -s) });
      }
    }
  }
  return { lamps, parked };
}

interface Sweep {
  layer: number;
  /** Metres inside the edge of that layer, from and to. Negative is outside. */
  from: number;
  to: number;
  /** Map units between spots. */
  step: number;
  /** A quick look at a whole cell, to skip the parts that can't matter. */
  isWorth: (x: number, y: number) => boolean;
}
/** Walks along the edges of one kind of surface, and says which way is further in. */
function sweep(
  land: SurveyedLand,
  { layer, from, to, step, isWorth }: Sweep,
  visit: (x: number, y: number, inwards: Vec2) => void,
) {
  // prettier-ignore
  const { base, corner } = land.survey.info;
  const [x0, y0] = land.frame.toMap(corner);
  const cell = base.cell * METRE;
  const n = Math.max(1, Math.round(cell / step));
  for (let j = 1; j < base.height - 1; j++)
    for (let i = 1; i < base.width - 1; i++) {
      const rough = land.edgeOfCell(i, j, layer);
      if (rough < from - base.cell || rough > to + base.cell) continue;
      if (!isWorth(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell)) continue;
      for (let b = 0; b < n; b++)
        for (let a = 0; a < n; a++) {
          const [x, y] = [x0 + (i + (a + 0.5) / n) * cell, y0 + (j + (b + 0.5) / n) * cell];
          const inside = land.edgeAt(x, y, layer);
          if (inside < from || inside > to) continue;
          const e = 0.12;
          const slope: Vec2 = [land.edgeAt(x + e, y, layer) - land.edgeAt(x - e, y, layer), land.edgeAt(x, y + e, layer) - land.edgeAt(x, y - e, layer)]; // prettier-ignore
          const length = Math.hypot(...slope);
          if (length > 1) visit(x, y, [slope[0] / length, slope[1] / length]);
        }
    }
}

/** Rows of cars along the edges of car parks and driveways, nose in. */
function inCarParks(land: SurveyedLand, random: () => number) {
  const parked: Fixture[] = [];
  const spacing = new Spacing(2.75 * METRE);
  const isWorth = (x: number, y: number) => land.roadAt(x, y) > 0;
  sweep(land, { layer: SURFACE.path, from: 2.5, to: 3.5, step: 0.2, isWorth }, (x, y, [ix, iy]) => {
    if (land.roadAt(x, y) < 0.12 || land.buildingAt(x, y) < 0.1 || !spacing.take(x, y)) return;
    const turn = facing(ix, iy) + (random() < 0.25 ? Math.PI : 0);
    if (random() < 0.5) parked.push({ x, y, h: land.heightAt(x, y) + 0.03, turn });
  });
  return parked;
}

/** Boats tied up beside piers and quays, which share a layer with the railways. */
function atPiers(land: SurveyedLand, random: () => number) {
  const moored: Fixture[] = [];
  const spacing = new Spacing(6 * METRE);
  // Railway bridges share that layer too, and nobody ties a boat to one, or to the wall of a house.
  const CELL = 1.3;
  const tracks = new Set<string>();
  for (const { deck } of land.rails)
    for (const [x, y] of deck)
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) tracks.add(`${Math.floor(x / CELL) + a},${Math.floor(y / CELL) + b}`); // prettier-ignore
  const isWorth = (x: number, y: number) => land.shoreAt(x, y) < 0 && land.edgeAt(x, y, SURFACE.road) < -20;
  sweep(land, { layer: SURFACE.rail, from: -7, to: -4.5, step: 0.2, isWorth }, (x, y, [ix, iy]) => {
    if (land.shoreAt(x, y) > -5 * METRE || land.buildingAt(x, y) < 9 * METRE) return;
    if (tracks.has(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) || !spacing.take(x, y)) return;
    if (random() < 0.45)
      moored.push({
        x,
        y,
        h: land.heightAt(x, y) + 0.02,
        turn: facing(ix, iy) + (random() < 0.5 ? Math.PI : 0),
      });
  });
  return moored;
}

/** Umbrellas in the sand near the water, where there's a town behind the beach. */
function onBeaches(land: SurveyedLand, random: () => number) {
  const umbrellas: Fixture[] = [];
  const { base, corner } = land.survey.info;
  const [x0, y0] = land.frame.toMap(corner);
  const cell = base.cell * METRE;
  for (let j = 1; j < base.height - 1; j++)
    for (let i = 1; i < base.width - 1; i++) {
      if (land.edgeOfCell(i, j, SURFACE.sand) < 5) continue;
      const [x, y] = [x0 + (i + random()) * cell, y0 + (j + random()) * cell];
      const shore = land.shoreAt(x, y);
      if (shore < 0.6 || shore > 5.5 || random() > 0.3 || land.roadAt(x, y) < 0.35) continue;
      const isBusy = [5, 10, 15, 20].some((r) => [0, 1, 2, 3].some((q) => land.urbanAt(x + Math.cos(q * 1.57) * r, y + Math.sin(q * 1.57) * r) > 0.5)); // prettier-ignore
      if (isBusy) umbrellas.push({ x, y, h: land.heightAt(x, y), turn: random() * 6.28 });
    }
  return umbrellas;
}

/** Planes at the gates, facing the terminal. None inside the given area, where no airline flies. */
export function planPlanes(land: SurveyedLand, closed: readonly Vec2[] = []): Fixture[] {
  const planes: Fixture[] = [];
  const spacing = new Spacing(4);
  // Streets and car parks are on the other side of a terminal. A plane needs about 35 m around it.
  const PARKING = -30;
  const streets = new Set<string>();
  const CELL = 1.3;
  for (const { deck, roadClass } of land.roads)
    if (roadClass < 2)
      for (const [x, y] of deck)
        for (const a of [-2, -1, 0, 1, 2]) for (const b of [-2, -1, 0, 1, 2]) streets.add(`${Math.floor(x / CELL) + a},${Math.floor(y / CELL) + b}`); // prettier-ignore
  const strips = land.runways.flatMap((r) => r.deck.filter((_, i) => i % 20 === 0));
  const isWorth = (x: number, y: number) =>
    land.isPaved(x, y) && strips.some(([ax, ay]) => Math.abs(ax - x) < 40 && Math.abs(ay - y) < 40);
  sweep(land, { layer: SURFACE.building, from: -31, to: -26, step: 0.4, isWorth }, (x, y, [ix, iy]) => {
    const clear = [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([a, b]) => land.buildingAt(x + a, y + b) > 0.35); // prettier-ignore
    // Only big buildings have gates.
    const isTerminal = land.buildingAt(x + ix * 3.3, y + iy * 3.3) < -0.8;
    const isLandside =
      land.edgeAt(x, y, SURFACE.path) > PARKING ||
      streets.has(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
    if (clear && isTerminal && !isLandside && !contains(closed, x, y) && spacing.take(x, y)) planes.push({ x, y, h: land.heightAt(x, y) + 0.06, turn: facing(ix, iy) }); // prettier-ignore
  });
  return planes;
}

export function planStreetLife(
  land: SurveyedLand,
  planes: readonly Fixture[] = planPlanes(land),
): StreetLife {
  // prettier-ignore
  const random = createRandom(4242);
  const { lamps, parked } = alongStreets(land, random);
  return {
    lamps,
    parked: [...parked, ...inCarParks(land, random)],
    moored: atPiers(land, random),
    umbrellas: onBeaches(land, random),
    planes: [...planes],
  };
}
