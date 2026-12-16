import { distanceTo } from './distance';
import { fieldCentre } from './fields';
import type { MapFrame } from './frames';
import { clamp, smoothstep, type Vec2 } from './geometry';
import { heightOn, sampleGround, type GroundGrid } from './ground-grid';
import type { Bridge, BuiltArea, Cover, Land, Road, RoadClass } from './landform';
import type { Places } from './places';
import { COVER, COVER_LAYERS, EDGE_STEP, SHORE_STEP, SURFACE, SURFACE_LAYERS, type SurveyBuilding, type SurveyInfo, type SurveyLine } from './survey-format'; // prettier-ignore

/** Everything the survey tool measured, ready to use. */
export interface Survey {
  info: SurveyInfo;
  base: Uint8Array;
  cover: Uint8Array;
  relief: Uint16Array;
  lines: SurveyLine[];
  buildings: SurveyBuilding[];
}

interface Grid {
  cell: number;
  width: number;
  height: number;
}
const CLASS: Partial<Record<SurveyLine['kind'], RoadClass>> = { highway: 0, main: 1, lane: 2 };
/** Map units between the spots a road is made of, close enough for its bends to look round. */
export const DECK_STEP = 0.45;
/** Beyond this many metres the fine shoreline picture is at its limit, and the rough one takes over. */
const NEAR_SHORE = 58;

/** Land drawn from measurements, in true proportion. */
export class SurveyedLand implements Land {
  readonly roads: Road[];
  readonly bridges: Bridge[] = [];
  /** Railways and runways, with the same kind of deck as a road. */
  readonly rails: Road[];
  readonly runways: Road[];
  readonly builtAreas: BuiltArea[];
  /** What the ground is drawn from. */
  readonly ground: GroundGrid;
  /** North-west corner, in map units. */
  private readonly left: number;
  private readonly top: number;
  private readonly farShore: Float32Array;
  private readonly farGrid: Grid;

  /** Without the lines and building outlines. They're only needed once, and take up a lot of memory. */
  readonly survey: Omit<Survey, 'lines' | 'buildings'>;

  constructor(
    survey: Survey,
    readonly frame: MapFrame,
    /** Map units in a metre. */
    readonly scale: number,
    places: Places,
  ) {
    const { info, cover, relief } = survey;
    this.survey = { info, base: survey.base, cover, relief };
    const { base, corner } = info;
    [this.left, this.top] = frame.toMap(corner);
    const step = 4;
    this.farGrid = { cell: base.cell * step, width: base.width / step, height: base.height / step };
    this.farShore = this.measureShore(step);
    this.builtAreas = Object.values(places).flatMap((p) =>
      p.u === undefined ? [] : [{ name: p.name, x: p.x, y: p.y, radius: p.u, height: p.h ?? 1 }],
    );
    this.ground = this.layGround();
    const ofKind = (...kinds: SurveyLine['kind'][]) => survey.lines.filter((l) => kinds.includes(l.kind));
    this.roads = ofKind('highway', 'main', 'lane').map((l) => this.layRoad(l, CLASS[l.kind]!));
    this.rails = ofKind('rail').map((l) => this.layRoad(l, 1));
    this.runways = ofKind('runway').map((l) => this.layRoad(l, 0));
  }

  /* ── Reading the pictures ── */

  /** A value between the four cells around a spot. This runs millions of times, so it makes no objects. */
  private blend(x: number, y: number, grid: Grid, data: ArrayLike<number>, layers = 1, layer = 0) {
    const cell = grid.cell * this.scale;
    const fx = clamp((x - this.left) / cell - 0.5, 0, grid.width - 1.001);
    const fy = clamp((y - this.top) / cell - 0.5, 0, grid.height - 1.001);
    const i = fx | 0;
    const j = fy | 0;
    const u = fx - i;
    const v = fy - j;
    const row = grid.width * layers;
    const o = j * row + i * layers + layer;
    return (data[o] * (1 - u) + data[o + layers] * u) * (1 - v) + (data[o + row] * (1 - u) + data[o + row + layers] * u) * v; // prettier-ignore
  }
  /** The same straight from one cell of the picture, without blending. */
  edgeOfCell(i: number, j: number, layer: number) {
    const at = (j * this.survey.info.base.width + i) * SURFACE_LAYERS + layer;
    return (this.survey.base[at] - 128) * (layer === SURFACE.shore ? SHORE_STEP : EDGE_STEP);
  }
  /** Signed metres to the edge of one kind of surface: positive inside it. */
  edgeAt(x: number, y: number, layer: number) {
    return (this.blend(x, y, this.survey.info.base, this.survey.base, SURFACE_LAYERS, layer) - 128) * (layer === SURFACE.shore ? SHORE_STEP : EDGE_STEP); // prettier-ignore
  }
  coverShare(x: number, y: number, layer: number) {
    return this.blend(x, y, this.survey.info.cover, this.survey.cover, COVER_LAYERS, layer) / 255;
  }

  private measureShore(step: number) {
    const { base } = this.survey.info;
    const { width, height } = this.farGrid;
    const land = new Uint8Array(width * height);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++)
        land[j * width + i] = this.survey.base[((j * step + step / 2) * base.width + i * step + step / 2) * SURFACE_LAYERS + SURFACE.shore] >= 128 ? 1 : 0; // prettier-ignore
    const [toLand, toSea] = [distanceTo(land, width, 1), distanceTo(land, width, 0)];
    return toLand.map((d, i) => (d > 0 ? -d : toSea[i]) * this.farGrid.cell);
  }

  shoreAt(x: number, y: number) {
    const near = this.edgeAt(x, y, SURFACE.shore);
    return (Math.abs(near) < NEAR_SHORE ? near : this.blend(x, y, this.farGrid, this.farShore)) * this.scale;
  }
  roadAt(x: number, y: number) {
    return -Math.max(this.edgeAt(x, y, SURFACE.road), this.edgeAt(x, y, SURFACE.rail)) * this.scale;
  }
  /** Distance to the nearest building. Negative inside one. */
  buildingAt(x: number, y: number) {
    return -this.edgeAt(x, y, SURFACE.building) * this.scale;
  }
  isPaved(x: number, y: number) {
    return this.edgeAt(x, y, SURFACE.paved) > 0;
  }
  isSand(x: number, y: number) {
    return this.edgeAt(x, y, SURFACE.sand) > 0;
  }
  urbanAt(x: number, y: number) {
    return Math.min(1, this.coverShare(x, y, COVER.urban) * 1.2);
  }
  coverAt(x: number, y: number): Cover {
    const forest = this.coverShare(x, y, COVER.forest);
    // Woods full of water are swamp.
    const isLow = this.coverShare(x, y, COVER.depth) > 0.02 || this.shoreAt(x, y) < 5;
    return {
      forest: isLow && y > 600 ? forest * 0.4 : forest,
      wetland: isLow && y > 600 ? forest : 0,
      farmland: this.coverShare(x, y, COVER.field),
      dry: 0,
    };
  }
  isFarmed(x: number, y: number) {
    return (
      this.coverShare(...fieldCentre(x, y), COVER.field) > 0.45 && this.coverShare(x, y, COVER.field) > 0.3
    );
  }
  /** Whether a spot is on a runway or close beside it. */
  isAirfield(x: number, y: number) {
    return this.runways.some(({ deck, halfWidth = 0 }) => {
      const [a, b] = [deck[0], deck[deck.length - 1]];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < halfWidth + 5;
    });
  }
  /** Rivers and lakes are part of the shoreline here. */
  isWet() {
    return false;
  }
  /** Positions are exact already. */
  ashore(x: number, y: number): Vec2 {
    return [x, y];
  }

  heightAt(x: number, y: number) {
    return heightOn(this.ground, x, y);
  }
  /** One spot for each cell of the relief picture, at its middle. */
  private layGround() {
    const { relief } = this.survey.info;
    const step = relief.cell * this.scale;
    // Only the sea is stored as zero. Lakes and rivers keep the height of the land they lie in.
    const sea = this.survey.relief.map((z) => (z ? 0 : 1));
    const bounds = { x0: this.left + step / 2, y0: this.top + step / 2, x1: this.left + (relief.width - 0.5) * step, y1: this.top + (relief.height - 0.5) * step }; // prettier-ignore
    let i = 0;
    return sampleGround(bounds, step, (x, y) => {
      const metres = this.survey.relief[i++] * relief.step;
      if (!metres) return 0;
      const shore = this.shoreAt(x, y);
      // Land eases down to the beach, so it never ends in a cliff where the sea starts.
      const byTheSea = this.blend(x, y, relief, sea) > 0 || this.blend(x + step, y, relief, sea) > 0 || this.blend(x - step, y, relief, sea) > 0 || this.blend(x, y + step, relief, sea) > 0 || this.blend(x, y - step, relief, sea) > 0; // prettier-ignore
      const ease = byTheSea ? smoothstep(0, 2.4, shore) : 1;
      return metres * this.scale * ease + (shore > 0 ? 0.12 : 0);
    });
  }

  /* ── Roads ── */

  private layRoad({ width, points, halves, gaps }: SurveyLine, roadClass: RoadClass): Road {
    const line = points.map((p) => this.frame.toMap(p));
    const deck: Road['deck'] = [];
    const widths: number[] = [];
    const medians: number[] = [];
    const add = (x: number, y: number, half: number, gap: number) => {
      deck.push([x, y, this.heightAt(x, y) + 0.03]);
      widths.push(half * this.scale);
      medians.push(gap * this.scale);
    };
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / DECK_STEP));
      for (let s = 0; s < n; s++) {
        const t = s / n;
        const mix = (from: number, to: number) => from + (to - from) * t;
        add(mix(a[0], b[0]), mix(a[1], b[1]), mix(halves[i], halves[i + 1]), mix(gaps[i], gaps[i + 1]));
      }
    }
    const last = line.length - 1;
    add(line[last][0], line[last][1], halves[last], gaps[last]);
    const halfWidth = (width / 2) * this.scale;
    const isOver = deck.map(([x, y]) => this.shoreAt(x, y) < 0);
    for (let i = 0; i < deck.length; i++) {
      if (!isOver[i]) continue;
      let end = i;
      while (end < deck.length && isOver[end]) end++;
      this.raiseBridge(deck, i, end, roadClass, halfWidth, widths);
      i = end;
    }
    return { roadClass, points: line, deck, halfWidth, widths, medians };
  }
  /** Long crossings rise to let boats through. Short ones stay low. */
  private raiseBridge(
    deck: Road['deck'],
    from: number,
    to: number,
    roadClass: RoadClass,
    halfWidth: number,
    widths: number[],
  ) {
    // prettier-ignore
    const ramp = 12;
    const [first, last] = [Math.max(0, from - ramp), Math.min(deck.length - 1, to + ramp)];
    const rise = clamp((to - from) * 0.0175, 0.12, roadClass === 0 ? 1.1 : 0.7);
    const [start, finish] = [deck[first][2], deck[last][2]];
    for (let i = first; i <= last; i++) {
      const t = (i - first) / Math.max(1, last - first);
      const reach = Math.min(1, Math.min(i - first, last - i) / Math.min(32, (last - first) / 2));
      const eased = reach * reach * (3 - 2 * reach);
      deck[i][2] = Math.max(deck[i][2], start + (finish - start) * t + rise * eased);
    }
    if (to - from > 4) this.bridges.push({ roadClass, halfWidth, deck: deck.slice(first, last + 1), widths: widths.slice(first, last + 1) }); // prettier-ignore
  }
}
