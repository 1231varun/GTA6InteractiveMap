/* Measures the land from a map picture and writes the files the app draws it from.

     npx tsx tools/survey/get-tiles.ts real 6 <coarse folder>
     npx tsx tools/survey/get-tiles.ts real 7 <fine folder>
     node --max-old-space-size=16000 --import tsx tools/survey/build-survey.ts <coarse folder> <fine folder> <marker folder>

   The coarse picture, at 1.5 m per cell, gives everything that takes a wide view: bridges, railways, the road
   network and the hills. The fine one, at 0.75 m, gives exact edges and buildings. */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { deflateSync } from 'node:zlib';
import type { Vec2 } from '../../src/domain/geometry';
import { COVER, COVER_LAYERS, SURFACE_LAYERS, TILE, packLayers, writeBuildings, writeLines, type SurveyBuilding, type SurveyInfo, type SurveyLine } from '../../src/domain/survey-format'; // prettier-ignore
import type { DetailReply, DetailSetup } from './detail';
import { GROUP } from './patches';
import { solveHills, splitWater } from './hills';
import { KIND, LEVEL_LIGHT, type Kind } from './kinds';
import { Picture, readKinds } from './picture';
import { readSign, type Sign } from './signs';
import { STROKE, strokeOf } from './strokes';
import { bridgeGaps, closeGaps, distanceTo, eachPatch, joinStraight, maskFrom, shareAround, simplify, steady, thin, traceNetwork, type Mask } from './raster'; // prettier-ignore
import type { Part } from './roofs';

const [coarseFolder, fineFolder, markerFolder] = process.argv.slice(2);
/** Only reads the buildings again, and leaves the rest of the current survey as it is. */
const onlyBuildings = process.argv.includes('--buildings');
/** The same for the hills. */
const onlyHills = process.argv.includes('--hills');
/** Built beside the current survey, which keeps working until this one is complete. */
const FINAL = 'public/survey';
const OUT = onlyBuildings || onlyHills ? FINAL : 'survey-next';
const CELL = 1.5;
/** The whole picture is 64 tiles wide. The state sits in this part of it. */
const FIRST = [12, 8];
const COUNT = [40, 52];
const WIDTH = COUNT[0] * TILE;
const HEIGHT = COUNT[1] * TILE;
const CORNER: [number, number] = [-15872 + FIRST[0] * TILE * CELL, 13312 - FIRST[1] * TILE * CELL];
const toGame = (x: number, y: number, cell = CELL): Vec2 => [CORNER[0] + x * cell, CORNER[1] - y * cell];

const started = Date.now();
const say = (text: string) =>
  console.log(`${((Date.now() - started) / 1000).toFixed(0).padStart(4)} s  ${text}`);

/* ── Colours to kinds ── */

const rgb = new Picture(coarseFolder).window(FIRST[0] * TILE, FIRST[1] * TILE, WIDTH, HEIGHT);
say('picture read');
const shared = (size: number) => new Uint8Array(new SharedArrayBuffer(size));
const { kind: seen, railColour } = readKinds(rgb, WIDTH);
const kind = shared(seen.length);
kind.set(seen);
say('kinds settled');

const maskOf = (...kinds: number[]): Mask => {
  const wanted = new Uint8Array(256);
  for (const k of kinds) wanted[k] = 1;
  return maskFrom(kind.length, (i) => wanted[kind[i]] === 1);
};

// Odd colours are painted roofs, ships and signs when they stand on paving or water, bare earth otherwise.
eachPatch(maskOf(KIND.unknown), WIDTH, (cells) => {
  let [hard, soft] = [0, 0];
  for (const i of cells)
    for (const n of [i - 1, i + 1, i - WIDTH, i + WIDTH]) {
      const k = kind[n];
      if (k === KIND.unknown || k === undefined) continue;
      if (k >= KIND.paved || k === KIND.water) hard++;
      else soft++;
    }
  const becomes = cells.length < 30 ? KIND.paved : hard > soft ? KIND.low : KIND.marsh;
  for (const i of cells) kind[i] = becomes;
});

// Helipads, police shields and hospital crosses are drawn in the highways' cream, but they're tiny.
const signs: Record<Sign, [number, number][]> = { helipad: [], police: [], hospital: [] };
const finePicture = new Picture(fineFolder);
eachPatch(maskOf(KIND.highway), WIDTH, (cells) => {
  if (cells.length > 900) return;
  let [x0, x1, y0, y1] = [Infinity, 0, Infinity, 0];
  for (const i of cells) {
    const [x, y] = [i % WIDTH, Math.floor(i / WIDTH)];
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  const [x, y] = [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2];
  const reach = 24;
  const [left, top] = [(FIRST[0] * TILE + x) * 2 - reach, (FIRST[1] * TILE + y) * 2 - reach].map(Math.round);
  const around = finePicture.window(left, top, reach * 2, reach * 2);
  const isCream = (dx: number, dy: number) => {
    const o = ((dy + reach) * reach * 2 + dx + reach) * 3;
    return around[o + 2] - around[o] >= 24 && around[o] + around[o + 1] + around[o + 2] > 570;
  };
  const sign = readSign(isCream, (x1 - x0 + 1) * 2, (y1 - y0 + 1) * 2);
  if (sign) signs[sign].push(toGame(x, y).map(Math.round) as [number, number]);
  const beside = kind[cells[0] - 1];
  for (const i of cells) kind[i] = beside === KIND.highway ? KIND.paved : beside;
});
// The app keeps its own checked list of these, in src/data/stations.ts.
for (const name of ['police', 'hospital'] as const)
  say(`${name}: ${signs[name].map((p) => p.join(',')).join('  ')}`);

/* ── Railways ── */

/** Shrinks a mask to half size, keeping a cell if any of its four was marked. */
function halve(mask: Mask, width: number): Mask {
  const [w, h] = [width >> 1, mask.length / width / 2];
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = y * 2 * width + x * 2;
      out[y * w + x] = mask[o] | mask[o + 1] | mask[o + width] | mask[o + width + 1];
    }
  return out;
}
const HALF = WIDTH >> 1;
const tracks = halve(railColour, WIDTH);
const rail: Mask = new Uint8Array(tracks.length);
eachPatch(tracks, HALF, (cells) => {
  let [x0, x1, y0, y1] = [Infinity, 0, Infinity, 0];
  for (const i of cells) {
    const [x, y] = [i % HALF, Math.floor(i / HALF)];
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  const reach = Math.hypot(x1 - x0, y1 - y0);
  // Long and hardly any area: a line. Roofs are short and solid.
  if (reach > 55 && cells.length < reach * 7) for (const i of cells) rail[i] = 1;
});
const nearRail = distanceTo(rail, HALF);
for (let y = 0; y < HEIGHT; y++)
  for (let x = 0; x < WIDTH; x++) {
    const i = y * WIDTH + x;
    const d = nearRail[(y >> 1) * HALF + (x >> 1)];
    if (d <= 1 || (d <= 3 && (kind[i] === KIND.low || kind[i] === KIND.tall))) if (kind[i] !== KIND.road && kind[i] !== KIND.highway) kind[i] = KIND.rail; // prettier-ignore
  }
say('railways found');

/* ── Bridges and piers, so the shoreline runs underneath them ── */

const isMade = (k: number) => k >= KIND.paved;
const isRoad = (k: number) => k === KIND.road || k === KIND.highway || k === KIND.rail;
const half = (read: (k: number) => boolean): Mask => {
  const out = new Uint8Array(HALF * (HEIGHT >> 1));
  for (let i = 0; i < out.length; i++)
    out[i] = read(kind[Math.floor(i / HALF) * 2 * WIDTH + (i % HALF) * 2]) ? 1 : 0;
  return out;
};
const water = half((k) => k === KIND.water);
const toGround = distanceTo(
  half((k) => k !== KIND.water && !isMade(k)),
  HALF,
);
const [closeWater, wideWater] = [shareAround(water, HALF, 11), shareAround(water, HALF, 22)];
const deck: Mask = shared(WIDTH * HEIGHT);
for (let i = 0; i < kind.length; i++) {
  if (!isMade(kind[i])) continue;
  const h = (Math.floor(i / WIDTH) >> 1) * HALF + ((i % WIDTH) >> 1);
  if (closeWater[h] > 0.55 || (isRoad(kind[i]) && toGround[h] > 12 && wideWater[h] > 0.3)) deck[i] = 1;
}
const shoreMask: Mask = maskFrom(kind.length, (i) => kind[i] !== KIND.water && !deck[i]);
eachPatch(shoreMask, WIDTH, (cells) => {
  // A scrap of paving left in the middle of a bridge isn't an island.
  if (cells.length < 900 && cells.every((i) => isMade(kind[i])))
    for (const i of cells) [shoreMask[i], deck[i]] = [0, 1];
});
say('bridges and piers set apart');

if (OUT !== FINAL) rmSync(OUT, { recursive: true, force: true });
const save = (name: string, bytes: Uint8Array) => {
  mkdirSync(join(OUT, name, '..'), { recursive: true });
  const packed = deflateSync(bytes, { level: 9 });
  writeFileSync(join(OUT, name), packed);
  return packed.length;
};

/* ── Hills, from the shading on the picture and the heights recorded with each marker ── */

const RELIEF = 24;
const perRelief = RELIEF / CELL;
const [reliefWidth, reliefHeight] = [WIDTH / perRelief, HEIGHT / perRelief];
/** Markers that hang in the air, or stand on something tall. */
const OFF_GROUND = /knife|bridge|stunt|base_jumps|train|chargers|overpass|landmarks|fishing|underwater|curiosities|racing_venue|billboards/; // prettier-ignore
const spots: { x: number; y: number; z: number; isGrounded: boolean }[] = [];
type MarkerFile = { key?: string; markers?: { x?: number; y?: number; z?: number }[] }[];
for (const file of readdirSync(markerFolder))
  for (const { key = '', markers = [] } of JSON.parse(readFileSync(join(markerFolder, file), 'utf8')) as MarkerFile) // prettier-ignore
    for (const { x, y, z } of markers)
      if (x !== undefined && y !== undefined && z !== undefined)
        spots.push({ x: (x - CORNER[0]) / CELL, y: (CORNER[1] - y) / CELL, z, isGrounded: !OFF_GROUND.test(key) }); // prettier-ignore

/** Summits whose height is known: Mount Kalaga and Stone Hills, from the GTA Wiki. */
for (const [x, y, z] of [[-3430, 6371, 403.2], [-4515, 6258, 299.7]]) spots.push({ x: (x - CORNER[0]) / CELL, y: (CORNER[1] - y) / CELL, z, isGrounded: true }); // prettier-ignore

const shade = new Float32Array(reliefWidth * reliefHeight);
const isWet: Mask = new Uint8Array(shade.length);
for (let j = 0; j < reliefHeight; j++)
  for (let i = 0; i < reliefWidth; i++) {
    let [tone, seen, wet] = [0, 0, 0];
    for (let b = 0; b < perRelief; b++)
      for (let a = 0; a < perRelief; a++) {
        const o = (j * perRelief + b) * WIDTH + i * perRelief + a;
        const level = LEVEL_LIGHT[kind[o] as Kind];
        if (!shoreMask[o]) wet++;
        else if (level) {
          const off = (rgb[o * 3] + rgb[o * 3 + 1] + rgb[o * 3 + 2]) / level - 1;
          // Nothing on a hillside is drawn this much darker. It's a roof or a wall in its own colours.
          if (Math.abs(off) > 0.15) continue;
          tone += off;
          seen++;
        }
      }
    const o = j * reliefWidth + i;
    shade[o] = seen > perRelief ** 2 * 0.15 ? tone / seen : NaN;
    isWet[o] = wet > perRelief ** 2 / 2 ? 1 : 0;
  }
/** Only water that's wide all the way is the sea, so a river doesn't carry sea level up into the hills. */
const sea = splitWater(isWet, reliefWidth, (water) => {
  const inside = distanceTo(water, reliefWidth, 0);
  const toWide = distanceTo(
    maskFrom(water.length, (i) => inside[i] > 60 / RELIEF),
    reliefWidth,
    1,
  );
  return maskFrom(water.length, (i) => water[i] === 1 && toWide[i] <= 90 / RELIEF);
});
/** Several markers high up on one tower look like a hill. But where the map shows level ground, there's no hill. */
function isOnTower({ x, y, z }: { x: number; y: number; z: number }) {
  const [ci, cj] = [Math.floor(x / perRelief), Math.floor(y / perRelief)];
  let [shaded, seen] = [0, 0];
  for (let j = cj - 6; j <= cj + 6; j++)
    for (let i = ci - 6; i <= ci + 6; i++) {
      const tone = shade[j * reliefWidth + i];
      if (tone === undefined || Number.isNaN(tone)) continue;
      shaded += Math.abs(tone);
      seen++;
    }
  if (seen < 12) return false;
  const near = spots.filter((o) => o.isGrounded && Math.hypot(o.x - x, o.y - y) < 300).map((o) => o.z).sort((a, b) => a - b); // prettier-ignore
  // The stronger the shading, the higher the land can climb.
  return z > near[Math.floor(near.length * 0.3)] + 7 + (shaded / seen) * 2600;
}
const hills = solveHills({
  width: reliefWidth,
  cell: RELIEF,
  shade,
  sea,
  pond: maskFrom(sea.length, (i) => isWet[i] === 1 && !sea[i]),
  spots: spots
    .filter((spot) => {
      const { x, y, z, isGrounded } = spot;
      const k = kind[Math.floor(y) * WIDTH + Math.floor(x)];
      return isGrounded && z > -2 && k !== undefined && k !== KIND.low && k !== KIND.tall && !isOnTower(spot);
    })
    .map(({ x, y, z }) => ({ x: x / perRelief, y: y / perRelief, z })),
});
// Zero is kept for the sea, which is how the app tells it from low land.
const reliefSteps = Uint16Array.from(hills, (z, i) => (sea[i] ? 0 : Math.max(1, Math.round(z * 10))));
const reliefBytes = new Uint8Array(reliefSteps.buffer);
say(`hills: highest ${hills.reduce((top, z) => Math.max(top, z), 0).toFixed(0)} m`);
if (onlyHills) {
  save('relief.bin', reliefBytes);
  process.exit();
}

/* ── Roads, railways and runways as lines ── */

function linesOf(mask: Mask, shortest: number) {
  const inside = distanceTo(mask, HALF, 0);
  return traceNetwork(thin(mask, HALF), HALF, shortest).map((line) => {
    const widths = line.points
      .map(([x, y]) => inside[y * HALF + x] * 2 * CELL * 2 - CELL * 2)
      .sort((a, b) => a - b);
    return { ...line, width: Math.max(CELL * 2, widths[widths.length >> 1]), group: 0 };
  });
}
const lengthOf = (points: readonly Vec2[]) => points.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0); // prettier-ignore

const highwayHalf = halve(maskOf(KIND.highway), WIDTH);
/** Both carriageways and the strip between them, as one. */
const wholeHighway = closeGaps(highwayHalf, HALF, 3);
const insideHighway = distanceTo(wholeHighway, HALF, 0);
const streets = halve(maskOf(KIND.road), WIDTH).map((v, i) => (v && !highwayHalf[i] ? 1 : 0));
const isLoopback = ({ points, from, to }: { points: Vec2[]; from: number; to: number }) =>
  from === to && points.length < 40;
const roadLines = joinStraight(
  [
    ...linesOf(wholeHighway, 25),
    ...bridgeGaps(linesOf(streets, 12), 34).map((line) => ({ ...line, group: line.width >= 11 ? 1 : 2 })),
  ].filter((line) => !isLoopback(line)),
);
const kindAt = (x: number, y: number) => kind[Math.floor(y) * WIDTH + Math.floor(x)];
const isHighwayAt = (x: number, y: number) =>
  kindAt(x, y) === KIND.highway || insideHighway[(y >> 1) * HALF + (x >> 1)] > 2;
const isStreetAt = (x: number, y: number) => {
  const k = kindAt(x, y);
  return k === KIND.road || k === KIND.highway || k === KIND.track;
};
/** Half the width of the strip between two carriageways, or 0 where there's only one. */
function gapsOf(points: readonly Vec2[], half: readonly number[]): number[] {
  const seen = points.map(([x, y], i) => {
    if (half[i] < 6.5) return 0;
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    const out = (side: number) => {
      let far = 0;
      while (far < half[i] && kindAt(x + nx * far * side, y + ny * far * side) !== KIND.highway) far += 0.25;
      return far;
    };
    return Math.max(0.5, (out(1) + out(-1)) / 2);
  });
  return seen.map((_, i) => {
    const near = seen.slice(Math.max(0, i - 8), i + 9).sort((a, b) => a - b);
    return near[near.length >> 1];
  });
}

const strokes: number[] = [];
/** Corners that matter, and a spot at least every so often to carry the changing width. */
function finish(
  line: SurveyLine['kind'],
  points: readonly Vec2[],
  half: readonly number[],
  gaps: readonly number[],
): SurveyLine {
  // prettier-ignore
  const order = new Map(points.map((p, i) => [p, i]));
  const kept: number[] = [];
  for (let from = 0; from < points.length - 1; from += 30) kept.push(...simplify(points.slice(from, from + 31), 0.07).map((p) => order.get(p)!).slice(from ? 1 : 0)); // prettier-ignore
  return {
    kind: line,
    width: half.reduce((sum, h) => sum + h, 0) / half.length * 2 * CELL,
    points: kept.map((i) => toGame(...points[i]) as [number, number]),
    halves: kept.map((i) => half[i] * CELL),
    gaps: kept.map((i) => gaps[i] * CELL),
  }; // prettier-ignore
}
const lines: SurveyLine[] = [];
for (const { points, width, group } of roadLines) {
  if (lengthOf(points) * CELL * 2 < 40) continue;
  const rough = points.map(([x, y]): Vec2 => [x * 2 + 1, y * 2 + 1]);
  const stroke = strokeOf(rough, group ? isStreetAt : isHighwayAt, width / CELL);
  const { points: p, half } = stroke;
  for (let i = 1; i < p.length; i++)
    strokes.push(...p[i - 1], half[i - 1], ...p[i], half[i], group ? STROKE.street : STROKE.highway);
  lines.push(finish((['highway', 'main', 'lane'] as const)[group], p, half, group ? half.map(() => 0) : gapsOf(p, half))); // prettier-ignore
}
// Footpaths and trails aren't lines of their own in the app, but their edges deserve the same care.
for (const { points, width } of joinStraight(linesOf(halve(maskOf(KIND.path), WIDTH), 10))) {
  if (width > 9 || points.length < 8) continue;
  const isPathAt = (x: number, y: number) => kindAt(x, y) === KIND.path;
  const { points: p, half } = strokeOf(points.map(([x, y]): Vec2 => [x * 2 + 1, y * 2 + 1]), isPathAt, width / CELL); // prettier-ignore
  for (let i = 1; i < p.length; i++) strokes.push(...p[i - 1], half[i - 1], ...p[i], half[i], STROKE.path);
}
/** Tracks and runways are long and gentle, so evening them out is enough. */
const plain = (
  name: SurveyLine['kind'],
  found: ReturnType<typeof linesOf>,
  straight: number,
  shortest: number,
) =>
  joinStraight(found, straight).forEach(({ points, width }) => {
    const even = steady(points, 24).map(([x, y]): Vec2 => [x * 2 + 1, y * 2 + 1]);
    if (lengthOf(even) * CELL < shortest || (name === 'runway' && width < 24)) return;
    lines.push(finish(name, even, even.map(() => width / 2 / CELL), even.map(() => 0))); // prettier-ignore
  });
plain('rail', linesOf(half((k) => k === KIND.rail), 20), 0.85, 250); // prettier-ignore
plain('runway', linesOf(closeGaps(half((k) => k === KIND.track), HALF, 2), 20), 0.97, 600); // prettier-ignore
for (const k of ['highway', 'main', 'lane', 'rail', 'runway'] as const) {
  const some = lines.filter((l) => l.kind === k);
  say(`${k}: ${some.length} lines, ${(some.reduce((s, l) => s + lengthOf(l.points), 0) / 1000).toFixed(0)} km`); // prettier-ignore
}

/* ── Surface pictures ── */

save('lines.bin', writeLines(lines, CORNER));
save('relief.bin', reliefBytes);
const strokeBytes = new SharedArrayBuffer(strokes.length * 4);
new Float32Array(strokeBytes).set(strokes);
const surface = shared(onlyBuildings ? 8 : WIDTH * HEIGHT * SURFACE_LAYERS);
const closeTiles: string[] = [];
let closeBytes = 0;
const found: Part[][] = [];

/** Threads don't inherit the TypeScript loader, so each one starts it first. */
const START = `import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(new URL('./detail.ts', import.meta.url).href)}); });`; // prettier-ignore

type Job = [job: 'surface' | 'buildings', column: number, row: number];
const hasLand = (column: number, row: number) => {
  if (column < 0 || row < 0 || column >= COUNT[0] || row >= COUNT[1]) return false;
  for (let y = 0; y < TILE; y += 4)
    for (let x = 0; x < TILE; x += 4)
      if (kind[(row * TILE + y) * WIDTH + column * TILE + x] !== KIND.water) return true;
  return false;
};
const jobs: Job[] = [];
for (let row = 0; row < COUNT[1]; row += GROUP)
  for (let column = 0; column < COUNT[0]; column += GROUP) jobs.push(['buildings', column, row]);
if (!onlyBuildings)
  for (let row = 0; row < COUNT[1]; row++)
    for (let column = 0; column < COUNT[0]; column++)
      // Distances to the shore reach a little way out to sea.
      if ([-1, 0, 1].some((y) => [-1, 0, 1].some((x) => hasLand(column + x, row + y)))) jobs.push(['surface', column, row]); // prettier-ignore

/** Hands out the jobs to as many threads as the computer can spare. */
async function finePass() {
  const workerData: DetailSetup = {
    folder: fineFolder,
    out: OUT,
    first: [FIRST[0], FIRST[1]],
    count: [COUNT[0], COUNT[1]],
    kind: kind.buffer,
    deck: deck.buffer as unknown as SharedArrayBuffer,
    surface: surface.buffer,
    strokes: strokeBytes,
  };
  let next = 0;
  const run = () =>
    new Promise<void>((resolve, reject) => {
      const worker = new Worker(START, { eval: true, workerData });
      const give = () => {
        if (next < jobs.length) worker.postMessage(jobs[next++]);
        else void worker.terminate().then(() => resolve());
      };
      worker.on('error', reject);
      worker.on('message', ({ tiles, bytes, parts }: DetailReply) => {
        closeTiles.push(...tiles);
        closeBytes += bytes;
        found.push(parts);
        give();
      });
      give();
    });
  await Promise.all(Array.from({ length: Math.max(1, cpus().length - 3) }, run));
}
await finePass();

const buildings: SurveyBuilding[] = found.flatMap((parts) =>
  parts.map(({ outline, isLarge, roof, ridge, isOnTop, block }, i) => ({
    isLarge,
    roof,
    ridge,
    isOnTop: isOnTop && parts[i - 1]?.block === block,
    isJoined: parts[i - 1]?.block === block,
    outline: outline.map(([x, y]): [number, number] => [...toGame(x, y, CELL / 2)] as [number, number]),
  })),
);
const buildingBytes = save('buildings.bin', writeBuildings(buildings, CORNER));
const count = (isIn: (b: SurveyBuilding) => boolean) => buildings.filter(isIn).length;
say(
  `${buildings.length} volumes in ${count((b) => !b.isJoined)} buildings, ${(buildingBytes / 1e3).toFixed(0)} kB`,
);
say(`${count((b) => b.roof === 'gable')} gables, ${count((b) => b.roof === 'hip')} hips, ${count((b) => b.roof === 'dome')} domes, ${count((b) => b.isOnTop)} boxes on roofs`); // prettier-ignore
if (onlyBuildings) process.exit();
say(`close: ${closeTiles.length} tiles, ${(closeBytes / 1e6).toFixed(1)} MB`);

function shrink(data: Uint8Array, width: number): Uint8Array {
  const [w, h] = [width >> 1, data.length / SURFACE_LAYERS / width / 2];
  const out = new Uint8Array(w * h * SURFACE_LAYERS);
  const row = width * SURFACE_LAYERS;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < SURFACE_LAYERS; k++) {
        const o = y * 2 * row + x * 2 * SURFACE_LAYERS + k;
        out[(y * w + x) * SURFACE_LAYERS + k] = (data[o] + data[o + SURFACE_LAYERS] + data[o + row] + data[o + row + SURFACE_LAYERS] + 2) >> 2; // prettier-ignore
      }
  return out;
}
const middle = shrink(surface, WIDTH);
const base = shrink(middle, WIDTH >> 1);

function saveLevel(name: string, data: Uint8Array, width: number): SurveyInfo['levels'][number] {
  const [columns, rows] = [width / TILE, data.length / SURFACE_LAYERS / width / TILE];
  const tiles: string[] = [];
  let bytes = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const part = new Uint8Array(TILE * TILE * SURFACE_LAYERS);
      for (let y = 0; y < TILE; y++) {
        const from = ((j * TILE + y) * width + i * TILE) * SURFACE_LAYERS;
        part.set(data.subarray(from, from + TILE * SURFACE_LAYERS), y * TILE * SURFACE_LAYERS);
      }
      // Open sea needs no detail.
      if (part.every((v) => v === 0)) continue;
      tiles.push(`${i},${j}`);
      bytes += save(`${name}/${i},${j}.bin`, packLayers(part, SURFACE_LAYERS, TILE));
    }
  say(`${name}: ${tiles.length} tiles, ${(bytes / 1e6).toFixed(1)} MB`);
  return { name, cell: (CELL * WIDTH) / width, columns, rows, tiles };
}
const levels = [
  { name: 'close', cell: CELL / 2, columns: COUNT[0] * 2, rows: COUNT[1] * 2, tiles: closeTiles },
  saveLevel('near', surface, WIDTH),
  saveLevel('middle', middle, WIDTH >> 1),
];
say(`base: ${(save('base.bin', packLayers(base, SURFACE_LAYERS, WIDTH >> 2)) / 1e6).toFixed(1)} MB`);

/* ── Ground cover ── */

const PATCH = 16;
const [coverWidth, coverHeight] = [WIDTH / PATCH, HEIGHT / PATCH];
const cover = new Uint8Array(coverWidth * coverHeight * COVER_LAYERS);
for (let y = 0; y < coverHeight; y++)
  for (let x = 0; x < coverWidth; x++) {
    const count = new Float32Array(16);
    let [depth, wet] = [0, 0];
    for (let b = 0; b < PATCH; b++)
      for (let a = 0; a < PATCH; a++) {
        const i = (y * PATCH + b) * WIDTH + x * PATCH + a;
        count[kind[i]]++;
        if (kind[i] !== KIND.water) continue;
        // The paler the water, the shallower it is.
        wet++;
        depth += Math.max(0, Math.min(1, (110 - rgb[i * 3 + 2]) / 37));
      }
    const total = PATCH * PATCH;
    const share = (n: number) => Math.min(255, Math.round((n / total) * 255));
    const at = (y * coverWidth + x) * COVER_LAYERS;
    cover[at + COVER.forest] = share(count[KIND.forest]);
    cover[at + COVER.field] = share(count[KIND.marsh]);
    cover[at + COVER.park] = share(count[KIND.park]);
    cover[at + COVER.grass] = share(count[KIND.grass]);
    cover[at + COVER.sand] = share(count[KIND.sand]);
    const buildings = count[KIND.low] + count[KIND.tall];
    cover[at + COVER.urban] = share(count[KIND.paved] + count[KIND.path] + buildings);
    cover[at + COVER.building] = share(buildings);
    cover[at + COVER.depth] = wet ? Math.round((depth / wet) * 255) : 0;
  }
say(`cover: ${(save('cover.bin', packLayers(cover, COVER_LAYERS, coverWidth)) / 1e3).toFixed(0)} kB`);

/* ── Buildings ── */

/** Markers on roofs record how high the roof is. */
const roofs = spots.flatMap(({ x, y, z }): [number, number, number][] => {
  if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return [];
  const k = kind[Math.floor(y) * WIDTH + Math.floor(x)];
  const ground = hills[Math.floor(y / perRelief) * reliefWidth + Math.floor(x / perRelief)];
  if ((k !== KIND.low && k !== KIND.tall) || z - ground < 7 || z - ground > 260) return [];
  return [[...toGame(x, y).map(Math.round), Math.round(z - ground)] as [number, number, number]];
});
say(`${signs.helipad.length} helipads, ${roofs.length} roofs with a known height`);
const info: SurveyInfo = {
  corner: CORNER,
  base: { cell: CELL * 4, width: WIDTH >> 2, height: HEIGHT >> 2 },
  cover: { cell: CELL * PATCH, width: coverWidth, height: coverHeight },
  relief: { cell: RELIEF, width: reliefWidth, height: reliefHeight, step: 0.1 },
  levels,
  helipads: signs.helipad,
  roofs,
};
writeFileSync(join(OUT, 'survey.json'), JSON.stringify(info));
rmSync(FINAL, { recursive: true, force: true });
renameSync(OUT, FINAL);
say('done');
