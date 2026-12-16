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
import { KIND } from './kinds';
import { Picture, readKinds } from './picture';
import { bridgeGaps, closeGaps, distanceTo, eachPatch, joinStraight, maskFrom, shareAround, simplify, soften, steady, thin, traceNetwork, type Mask } from './raster'; // prettier-ignore
import type { Part } from './roofs';

const [coarseFolder, fineFolder, markerFolder] = process.argv.slice(2);
/** Only reads the buildings again, and leaves the rest of the current survey as it is. */
const onlyBuildings = process.argv.includes('--buildings');
/** Built beside the current survey, which keeps working until this one is complete. */
const FINAL = 'survey';
const OUT = onlyBuildings ? FINAL : 'survey-next';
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

// Helipads and signs are drawn in the highways' cream, but they're tiny.
/** Helipads are drawn as small rings on the roofs of tall buildings. */
const helipads: [number, number][] = [];
eachPatch(maskOf(KIND.highway), WIDTH, (cells) => {
  if (cells.length > 900) return;
  const xs = cells.map((i) => i % WIDTH);
  const ys = cells.map((i) => Math.floor(i / WIDTH));
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const isRound = Math.abs(x1 - x0 - (y1 - y0)) < 4 && x1 - x0 > 6 && x1 - x0 < 18;
  if (isRound) helipads.push(toGame((x0 + x1) / 2, (y0 + y1) / 2).map(Math.round) as [number, number]);
  const beside = kind[cells[0] - 1];
  for (const i of cells) kind[i] = beside === KIND.highway ? KIND.paved : beside;
});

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

/* ── Surface pictures ── */

if (!onlyBuildings) rmSync(OUT, { recursive: true, force: true });
const save = (name: string, bytes: Uint8Array) => {
  mkdirSync(join(OUT, name, '..'), { recursive: true });
  const packed = deflateSync(bytes, { level: 9 });
  writeFileSync(join(OUT, name), packed);
  return packed.length;
};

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

/* ── Hills, from the heights recorded with each marker ── */

const RELIEF = 48;
const [reliefWidth, reliefHeight] = [(WIDTH * CELL) / RELIEF, (HEIGHT * CELL) / RELIEF];
const spots: { x: number; y: number; z: number }[] = [];
const collect = (value: unknown): void => {
  if (Array.isArray(value)) return value.forEach(collect);
  if (!value || typeof value !== 'object') return;
  const { x, y, z } = value as Record<string, unknown>;
  if (typeof x === 'number' && typeof y === 'number' && typeof z === 'number') spots.push({ x: (x - CORNER[0]) / CELL, y: (CORNER[1] - y) / CELL, z }); // prettier-ignore
  Object.values(value).forEach(collect);
};
for (const file of readdirSync(markerFolder))
  collect(JSON.parse(readFileSync(join(markerFolder, file), 'utf8')));
const onLand = spots.filter(({ x, y, z }) => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT && z > -1 && shoreMask[Math.floor(y) * WIDTH + Math.floor(x)]); // prettier-ignore
const grounded = onLand.filter((spot) => {
  // Anything well above its neighbours is on a roof, a crane or a tower.
  const near = onLand.filter((o) => Math.hypot(o.x - spot.x, o.y - spot.y) < 220).map((o) => o.z).sort((a, b) => a - b); // prettier-ignore
  const isTown = cover[(Math.floor(spot.y / PATCH) * coverWidth + Math.floor(spot.x / PATCH)) * COVER_LAYERS + COVER.urban] > 60; // prettier-ignore
  return spot.z <= near[Math.floor(near.length * 0.3)] + (isTown ? 4 : 22);
});
const surfaceSpots = grounded.filter((spot) => {
  let [sum, weight] = [0, 0];
  for (const o of grounded) {
    const far = Math.hypot(o.x - spot.x, o.y - spot.y);
    if (far < 8 || far > 260) continue;
    sum += o.z / far;
    weight += 1 / far;
  }
  return !weight || spot.z > sum / weight - 14;
});
const relief = new Float32Array(reliefWidth * reliefHeight);
const [pull, aim] = [new Float32Array(relief.length), new Float32Array(relief.length)];
const isSea = new Uint8Array(relief.length);
const perRelief = RELIEF / CELL;
for (let j = 0; j < reliefHeight; j++)
  for (let i = 0; i < reliefWidth; i++) {
    let land = 0;
    for (let b = 4; b < perRelief; b += 8) for (let a = 4; a < perRelief; a += 8) land += shoreMask[(j * perRelief + b) * WIDTH + i * perRelief + a]; // prettier-ignore
    isSea[j * reliefWidth + i] = land < 5 ? 1 : 0;
  }
for (const { x, y, z } of surfaceSpots) {
  const i = Math.floor(y / perRelief) * reliefWidth + Math.floor(x / perRelief);
  aim[i] = (aim[i] * pull[i] + z) / (pull[i] + 1);
  pull[i]++;
}
for (let round = 0; round < 4000; round++)
  for (let j = 1; j < reliefHeight - 1; j++)
    for (let i = 1 + ((j + round) % 2); i < reliefWidth - 1; i += 2) {
      const o = j * reliefWidth + i;
      if (isSea[o]) continue;
      const average = (relief[o - 1] + relief[o + 1] + relief[o - reliefWidth] + relief[o + reliefWidth]) / 4;
      const weight = Math.min(0.75, pull[o] * 0.5);
      const next = average * (1 - weight) + aim[o] * weight;
      relief[o] += (next - relief[o]) * (weight ? 1 : 1.7);
    }
const smoothRelief = soften(relief, reliefWidth, 2);
const reliefBytes = new Uint8Array(
  Uint16Array.from(smoothRelief, (z) => Math.max(0, Math.round(z * 10))).buffer,
);
save('relief.bin', reliefBytes);
say(
  `hills: ${grounded.length} of ${spots.length} heights used, highest ${smoothRelief.reduce((top, z) => Math.max(top, z), 0).toFixed(0)} m`,
);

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
const finish = <T extends { points: Vec2[] }>(line: T) =>
  simplify(steady(line.points, 8), 0.35).map(
    ([x, y]): [number, number] => [...toGame(x + 0.5, y + 0.5, CELL * 2)] as [number, number],
  );
const lengthOf = (points: readonly Vec2[]) => points.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0); // prettier-ignore

const highwayHalf = halve(maskOf(KIND.highway), WIDTH);
const streets = halve(maskOf(KIND.road), WIDTH).map((v, i) => (v && !highwayHalf[i] ? 1 : 0));
const isLoopback = ({ points, from, to }: { points: Vec2[]; from: number; to: number }) =>
  from === to && points.length < 40;
const roadLines = [
  // Carriageways a few metres apart become one highway.
  ...linesOf(closeGaps(highwayHalf, HALF, 3), 25),
  ...bridgeGaps(linesOf(streets, 12), 34).map((line) => ({ ...line, group: line.width >= 11 ? 1 : 2 })),
].filter((line) => !isLoopback(line));
const lines: SurveyLine[] = joinStraight(roadLines)
  .map((line): SurveyLine => ({
    kind: (['highway', 'main', 'lane'] as const)[line.group],
    width: line.width,
    points: finish(line),
  })) // prettier-ignore
  .filter((line) => lengthOf(line.points) > 40);
const railHalf: Mask = half((k) => k === KIND.rail);
lines.push(
  ...joinStraight(linesOf(railHalf, 20), 0.85)
    .map((line): SurveyLine => ({ kind: 'rail', width: line.width, points: finish(line) }))
    .filter((line) => lengthOf(line.points) > 250),
  ...joinStraight(
    linesOf(
      closeGaps(
        half((k) => k === KIND.track),
        HALF,
        2,
      ),
      20,
    ),
    0.97,
  )
    .map((line): SurveyLine => ({ kind: 'runway', width: line.width, points: finish(line) }))
    .filter((line) => line.width > 24 && lengthOf(line.points) > 600),
);
save('lines.bin', writeLines(lines, CORNER));
for (const k of ['highway', 'main', 'lane', 'rail', 'runway'] as const) {
  const some = lines.filter((l) => l.kind === k);
  say(
    `${k}: ${some.length} lines, ${(some.reduce((s, l) => s + lengthOf(l.points), 0) / 1000).toFixed(0)} km`,
  );
}

/* ── Buildings ── */

/** Markers on roofs record how high the roof is. */
const roofs = spots.flatMap(({ x, y, z }): [number, number, number][] => {
  if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return [];
  const k = kind[Math.floor(y) * WIDTH + Math.floor(x)];
  const ground = smoothRelief[Math.floor(y / perRelief) * reliefWidth + Math.floor(x / perRelief)];
  if ((k !== KIND.low && k !== KIND.tall) || z - ground < 7 || z - ground > 260) return [];
  return [[...toGame(x, y).map(Math.round), Math.round(z - ground)] as [number, number, number]];
});
say(`${helipads.length} helipads, ${roofs.length} roofs with a known height`);
const info: SurveyInfo = {
  corner: CORNER,
  base: { cell: CELL * 4, width: WIDTH >> 2, height: HEIGHT >> 2 },
  cover: { cell: CELL * PATCH, width: coverWidth, height: coverHeight },
  relief: { cell: RELIEF, width: reliefWidth, height: reliefHeight, step: 0.1 },
  levels,
  helipads,
  roofs,
};
writeFileSync(join(OUT, 'survey.json'), JSON.stringify(info));
rmSync(FINAL, { recursive: true, force: true });
renameSync(OUT, FINAL);
say('done');
