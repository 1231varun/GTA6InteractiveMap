/* One patch of the fine pass. Runs on its own thread; see build-survey.ts. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { deflateSync } from 'node:zlib';
import { EDGE_STEP, SHORE_STEP, SURFACE_LAYERS, TILE, packLayers } from '../../src/domain/survey-format';
import { KIND } from './kinds';
import { GROUP } from './patches';
import { Picture, readKinds } from './picture';
import { eachPatch, signedDistance, simplifyRing, soften, squareUp, type Mask } from './raster';
import { readParts, type Part } from './roofs';
import { STROKE, StrokeIndex, cleanEdge, type StrokeKind } from './strokes';

export interface DetailSetup {
  folder: string;
  out: string;
  /** Part of the whole picture that's surveyed, in 256-cell tiles of the coarse picture. */
  first: [number, number];
  count: [number, number];
  /** What the coarse pass decided, shared by every thread. */
  kind: SharedArrayBuffer;
  deck: SharedArrayBuffer;
  surface: SharedArrayBuffer;
  /** Every road as a run of smooth segments, in coarse cells. See StrokeIndex. */
  strokes: SharedArrayBuffer;
}
export interface DetailReply {
  /** Tiles written, as column and row of the finest level. */
  tiles: string[];
  bytes: number;
  /** Outlines in fine cells from the corner of the surveyed part. */
  parts: Part[];
}

const setup = workerData as DetailSetup;
const picture = new Picture(setup.folder);
const [coarseKind, coarseDeck, surface] = [setup.kind, setup.deck, setup.surface].map(
  (b) => new Uint8Array(b),
);
const strokes = new StrokeIndex(new Float32Array(setup.strokes));
const WIDTH = setup.count[0] * TILE;
const HEIGHT = setup.count[1] * TILE;
/** Fine cells in a coarse tile. */
const CORE = TILE * 2;
const FINE_CELL = 0.75;
/** Metres between a road's curve and the picture: up to the first they agree, and past the second they don't. */
const AGREES = [0.9, 4.6] as const;

/** Kinds at full detail, with the coarse pass settling whatever takes a wider view to know. */
function kindsAt(x0: number, y0: number, span: number) {
  const rgb = picture.window(setup.first[0] * CORE + x0, setup.first[1] * CORE + y0, span, span);
  const { kind } = readKinds(rgb, span);
  const deck: Mask = new Uint8Array(span * span);
  for (let y = 0; y < span; y++)
    for (let x = 0; x < span; x++) {
      const [cx, cy] = [(x0 + x) >> 1, (y0 + y) >> 1];
      if (cx < 0 || cy < 0 || cx >= WIDTH || cy >= HEIGHT) continue;
      const i = y * span + x;
      const coarse = coarseKind[cy * WIDTH + cx];
      const isRoad = kind[i] === KIND.road || kind[i] === KIND.highway;
      if (kind[i] === KIND.unknown || (coarse === KIND.rail && !isRoad)) kind[i] = coarse;
      // The coarse pass has already taken the helipads out of the highways.
      else if (kind[i] === KIND.highway && coarse !== KIND.highway && coarse !== KIND.road) kind[i] = coarse;
      if (kind[i] >= KIND.paved && coarseDeck[cy * WIDTH + cx]) deck[i] = 1;
    }
  return { rgb, kind, deck };
}

function measureSurface(column: number, row: number) {
  const margin = 92;
  const span = CORE + margin * 2;
  const { kind, deck } = kindsAt(column * CORE - margin, row * CORE - margin, span);
  // A parasol or a bench on the sand is a speck of grey on the picture, and not worth paving.
  eachPatch(
    kind.map((k) => (k >= KIND.paved && k !== KIND.road ? 1 : 0)),
    span,
    (cells) => {
      if (cells.length > 90) return;
      const around = kind[cells[0] - 1];
      if (around && around < KIND.paved && around !== KIND.water) for (const i of cells) kind[i] = around;
    },
  );
  const maskOf = (...kinds: number[]) => kind.map((k) => (kinds.includes(k) ? 1 : 0));
  /** Fences and garden walls share the buildings' colours, but they're only a cell or two thick. */
  const withoutWalls = (mask: Mask) => {
    const inside = signedDistance(mask, span);
    eachPatch(mask, span, (cells) => {
      if (cells.every((i) => inside[i] < 2)) for (const i of cells) mask[i] = 0;
    });
    return mask;
  };
  /** Metres to the edge of a shape, with the stairs of the picture smoothed off. */
  const edgeOf = (mask: Mask, passes: number) => {
    const marked = mask.reduce((sum, v) => sum + v, 0);
    if (marked === 0 || marked === mask.length)
      return new Float32Array(mask.length).fill(marked ? 999 : -999);
    const far = signedDistance(mask, span).map((d) => Math.max(-130, Math.min(130, d)));
    return soften(far, span, passes).map((d) => d * FINE_CELL);
  };
  /** Where a road's own smooth curve matches the picture, its edge is drawn from the curve. */
  const roadEdge = (mask: Mask, kinds: readonly StrokeKind[], passes = 5) => {
    const curve = strokes.field(column * TILE - margin / 2, row * TILE - margin / 2, span, 2, kinds);
    return cleanEdge(edgeOf(mask, passes), curve.map((d) => d * FINE_CELL * 2), AGREES); // prettier-ignore
  };
  const road = maskOf(KIND.road, KIND.highway, KIND.track);
  const roads = roadEdge(road, [STROKE.street, STROKE.highway]);
  // Paving runs on under the road for a little way, so the two never leave a gap between them.
  const beside = signedDistance(kind.map((k, i) => (k >= KIND.paved && !road[i] ? 1 : 0)), span); // prettier-ignore
  const paved = edgeOf(beside.map((d, i) => (d > 0 || (road[i] && d > -4) ? 1 : 0)) as unknown as Mask, 3);
  const layers: [Float32Array, number][] = [
    [edgeOf(kind.map((k, i) => (k === KIND.water || deck[i] ? 0 : 1)), 3), SHORE_STEP], // prettier-ignore
    [roads, EDGE_STEP],
    [roadEdge(maskOf(KIND.highway), [STROKE.highway]), EDGE_STEP],
    [paved.map((d, i) => Math.max(d, roads[i])), EDGE_STEP],
    [edgeOf(maskOf(KIND.sand), 3), EDGE_STEP],
    [edgeOf(withoutWalls(maskOf(KIND.low, KIND.tall)), 1), EDGE_STEP],
    [edgeOf(kind.map((k, i) => (k === KIND.rail || deck[i] ? 1 : 0)), 2), EDGE_STEP], // prettier-ignore
    [roadEdge(maskOf(KIND.path), [STROKE.path], 2), EDGE_STEP],
  ];
  const fine = new Uint8Array(CORE * CORE * SURFACE_LAYERS);
  layers.forEach(([field, step], layer) => {
    for (let y = 0; y < CORE; y++)
      for (let x = 0; x < CORE; x++) {
        const metres = field[(y + margin) * span + x + margin];
        fine[(y * CORE + x) * SURFACE_LAYERS + layer] = Math.max(0, Math.min(255, Math.round(128 + metres / step))); // prettier-ignore
      }
  });
  return fine;
}

function save(fine: Uint8Array, column: number, row: number) {
  const tiles: string[] = [];
  let bytes = 0;
  for (let b = 0; b < 2; b++)
    for (let a = 0; a < 2; a++) {
      const part = new Uint8Array(TILE * TILE * SURFACE_LAYERS);
      for (let y = 0; y < TILE; y++) {
        const from = ((b * TILE + y) * CORE + a * TILE) * SURFACE_LAYERS;
        part.set(fine.subarray(from, from + TILE * SURFACE_LAYERS), y * TILE * SURFACE_LAYERS);
      }
      if (part.every((v) => v === 0)) continue;
      const key = `${column * 2 + a},${row * 2 + b}`;
      const packed = deflateSync(packLayers(part, SURFACE_LAYERS, TILE), { level: 9 });
      mkdirSync(join(setup.out, 'close'), { recursive: true });
      writeFileSync(join(setup.out, 'close', `${key}.bin`), packed);
      tiles.push(key);
      bytes += packed.length;
    }
  // Averages of four for the level above, straight into the picture everyone shares.
  const line = CORE * SURFACE_LAYERS;
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++)
      for (let k = 0; k < SURFACE_LAYERS; k++) {
        const o = y * 2 * line + x * 2 * SURFACE_LAYERS + k;
        surface[((row * TILE + y) * WIDTH + column * TILE + x) * SURFACE_LAYERS + k] = (fine[o] + fine[o + SURFACE_LAYERS] + fine[o + line] + fine[o + line + SURFACE_LAYERS] + 2) >> 2; // prettier-ignore
      }
  return { tiles, bytes };
}

/** Wide enough to see the largest terminal whole, from whichever square it starts in. */
const REACH = 900;
function readBuildings(column: number, row: number): Part[] {
  const across = GROUP * TILE;
  let hasBuildings = false;
  for (let y = 0; y < across && !hasBuildings; y += 2)
    for (let x = 0; x < across; x += 2) {
      const [cx, cy] = [column * TILE + x, row * TILE + y];
      if (cx >= WIDTH || cy >= HEIGHT) continue;
      const k = coarseKind[cy * WIDTH + cx];
      if (k === KIND.low || k === KIND.tall) hasBuildings = true;
    }
  if (!hasBuildings) return [];
  const core = CORE * GROUP;
  const span = core + REACH * 2;
  const [x0, y0] = [column * CORE - REACH, row * CORE - REACH];
  const { rgb, kind } = kindsAt(x0, y0, span);
  const mask = kind.map((k) => (k === KIND.low || k === KIND.tall ? 1 : 0));
  // The window's own rim can't have neighbours.
  for (let i = 0; i < span; i++)
    mask[i] = mask[(span - 1) * span + i] = mask[i * span] = mask[i * span + span - 1] = 0;
  const tone = new Uint8Array(mask.length);
  const blue = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    const [b, g, r] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    tone[i] = (r + g + b) / 3;
    blue[i] = Math.max(0, b - r);
  }
  return readParts(mask, tone, blue, span, 34)
    .filter(({ anchor: [x, y] }) => x >= REACH && y >= REACH && x < REACH + core && y < REACH + core)
    .map((part) => ({
      ...part,
      outline: squareUp(simplifyRing(part.outline, Math.min(3, Math.max(1.1, Math.sqrt(part.area) * 0.02))), 4).map(([x, y]) => [x + x0, y + y0]), // prettier-ignore
    }));
}

parentPort!.on('message', ([job, column, row]: ['surface' | 'buildings', number, number]) => {
  const reply: DetailReply = { tiles: [], bytes: 0, parts: [] };
  if (job === 'buildings') reply.parts = readBuildings(column, row);
  else Object.assign(reply, save(measureSurface(column, row), column, row));
  parentPort!.postMessage(reply);
});
