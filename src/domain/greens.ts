import { distanceTo } from './distance';
import { smoothstep } from './geometry';
import { COVER, COVER_LAYERS, SURFACE, SURFACE_LAYERS } from './survey-format';
import type { SurveyedLand } from './surveyed-land';

/** The highest share of grass on ordinary ground. Anything above it marks water that isn't a swimming pool. */
export const GREENEST = 200;
/** The lowest share on ordinary ground. Below it are jetties, platforms and posts that the survey took for land. */
export const PAVED = 110;
const LARGEST_PLATFORM = 25;
/** From here up to 255, how much a water is like a pond or a canal rather than the sea. */
const POND_FROM = 209;
const POND = 255;
/** Water this far from any shore is open sea, in metres. No river or canal is twice as wide. */
const OPEN_SEA = 58;
/** Sea water turns into canal water between these distances from the open sea, in metres. */
const CANAL_FROM = 240;
const CANAL_TO = 520;
/** Waters smaller than this, in square metres, are pools if a building is this close, in metres. */
const LARGEST_POOL = 700;
const POOLSIDE = 30;
/** Aircraft need concrete this far around the buildings of an airfield, in metres. The rest is mown grass. */
const APRON = 78;
/** How far from a runway an airfield reaches, in map units. */
const AIRFIELD = 34;

/**
 * The game's map paints all built-up ground one flat grey, whether it's a lawn, a verge or a square. This works out
 * how green each part of a town should be: hardly at all between tall buildings, and nearly everywhere else.
 * It also marks ponds and canals, which have grassy banks and darker water than the sea, and things standing in the
 * sea that aren't land. One number for each cell of the cover picture.
 */
export function planGreens(land: SurveyedLand, yards: readonly { x: number; y: number; radius: number }[]) {
  const { info, cover, base, relief } = land.survey;
  const { width, height, cell } = info.cover;
  const step = info.cover.cell * land.scale;
  const [x0, y0] = land.frame.toMap(info.corner);
  const built = new Uint8Array(width * height);
  const sums = new Float32Array((width + 1) * (height + 1));
  for (let j = 0, i = 0; j < height; j++)
    for (let c = 0; c < width; c++, i++) {
      const share = cover[i * COVER_LAYERS + COVER.building];
      built[i] = share > 20 ? 1 : 0;
      const at = (j + 1) * (width + 1) + c + 1;
      sums[at] = share / 255 + sums[at - 1] + sums[at - width - 1] - sums[at - width - 2];
    }
  /** How much of the ground around a cell is under buildings, within about 130 m. */
  const around = (c: number, j: number) => {
    const r = 5;
    const [l, t, e, b] = [Math.max(0, c - r), Math.max(0, j - r), Math.min(width, c + r + 1), Math.min(height, j + r + 1)]; // prettier-ignore
    const w = width + 1;
    return (sums[b * w + e] - sums[t * w + e] - sums[b * w + l] + sums[t * w + l]) / ((e - l) * (b - t));
  };
  const toBuilding = distanceTo(built, width);
  const strips = land.runways.flatMap((r) => r.deck.filter((_, i) => i % 16 === 0));
  const isAirfield = (x: number, y: number) =>
    strips.some(([ax, ay]) => Math.abs(ax - x) < AIRFIELD && Math.abs(ay - y) < AIRFIELD);

  const greens = new Uint8Array(width * height).fill(PAVED);
  for (let j = 0, i = 0; j < height; j++)
    for (let c = 0; c < width; c++, i++) {
      if (!cover[i * COVER_LAYERS + COVER.urban]) {
        greens[i] = GREENEST;
        continue;
      }
      const [x, y] = [x0 + (c + 0.5) * step, y0 + (j + 0.5) * step];
      if (yards.some((yard) => Math.hypot(yard.x - x, yard.y - y) < yard.radius)) continue;
      const share = isAirfield(x, y)
        ? smoothstep(APRON - 14, APRON + 14, toBuilding[i] * cell)
        : 1 - smoothstep(0.2, 0.4, around(c, j));
      greens[i] = PAVED + share * (GREENEST - PAVED);
    }

  // One cell more on every side, so the mark still holds where it's blended at the water's edge.
  const mark = (c: number, j: number, value: number) => {
    for (let b = Math.max(0, j - 1); b <= Math.min(height - 1, j + 1); b++)
      for (let a = Math.max(0, c - 1); a <= Math.min(width - 1, c + 1); a++)
        greens[b * width + a] = Math.max(greens[b * width + a], value);
  };

  // Canals and rivers are at sea level too, but far from the open sea.
  const open = new Uint8Array(width * height);
  for (let j = 0, i = 0; j < height; j++)
    for (let c = 0; c < width; c++, i++)
      open[i] = land.shoreAt(x0 + (c + 0.5) * step, y0 + (j + 0.5) * step) < -OPEN_SEA * land.scale ? 1 : 0;
  const toOpenSea = distanceTo(open, width);

  // Ponds lie higher than the sea, and are told from pools by their size.
  const fine = info.base.width;
  const per = fine / width;
  const isWater = (i: number) => base[i * SURFACE_LAYERS + SURFACE.shore] < 128;
  const cellOf = (i: number) =>
    [Math.floor((i % fine) / per), Math.floor(Math.floor(i / fine) / per)] as const;
  /** Heights are blended at the coast, so a cell only counts as high ground if everything around it does. */
  const isHigh = new Uint8Array(width * height);
  for (let j = 1; j < height - 1; j++)
    for (let c = 1; c < width - 1; c++)
      isHigh[j * width + c] = [-1, 0, 1].every((b) => [-1, 0, 1].every((a) => relief[(j + b) * width + c + a] > 0)) ? 1 : 0; // prettier-ignore
  const isInland = (i: number) => isWater(i) && isHigh[cellOf(i)[1] * width + cellOf(i)[0]] > 0;
  const seen = new Uint8Array(fine * info.base.height);
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !isWater(start)) continue;
    if (!isInland(start)) {
      const [c, j] = cellOf(start);
      const canal = smoothstep(CANAL_FROM, CANAL_TO, toOpenSea[j * width + c] * cell);
      if (canal > 0) mark(c, j, POND_FROM + (POND - POND_FROM) * canal);
      continue;
    }
    const body = [start];
    seen[start] = 1;
    for (let k = 0; k < body.length; k++)
      for (const next of [body[k] - 1, body[k] + 1, body[k] - fine, body[k] + fine])
        if (next >= 0 && next < seen.length && !seen[next] && isInland(next)) {
          seen[next] = 1;
          body.push(next);
        }
    const isSmall = body.length * info.base.cell ** 2 < LARGEST_POOL;
    const isByBuilding = body.some((i) => toBuilding[cellOf(i)[1] * width + cellOf(i)[0]] * cell < POOLSIDE);
    if (isSmall && isByBuilding) continue;
    for (const i of body) mark(...cellOf(i), POND);
  }
  // Ditches beside a road are too narrow to fill a cell. Their water only shows in the sharper pictures.
  for (let i = 0; i < seen.length; i++) {
    const shore = base[i * SURFACE_LAYERS + SURFACE.shore];
    if (shore < 128 || shore > 133) continue;
    const [c, j] = cellOf(i);
    if (isHigh[j * width + c] && toBuilding[j * width + c] * cell >= POOLSIDE) mark(c, j, POND);
  }

  // Jetties, platforms and posts are small, built, and alone in the sea. Left as land, each would get its own beach.
  // The thinnest only come close to counting as land here, but do in the sharper pictures.
  const NEARLY = 8;
  const isDry = (i: number) => base[i * SURFACE_LAYERS + SURFACE.shore] >= 128 - NEARLY;
  const isBuilt = (i: number) =>
    [SURFACE.paved, SURFACE.building, SURFACE.rail].some(
      (layer) => base[i * SURFACE_LAYERS + layer] >= 128 - NEARLY,
    ) && base[i * SURFACE_LAYERS + SURFACE.sand] < 128;
  /** 1 once looked at, 2 when it's part of real land. */
  const state = new Uint8Array(seen.length);
  const hasLand = new Uint8Array(width * height);
  const platforms: number[][] = [];
  for (let start = 0; start < state.length; start++) {
    if (state[start] || !isDry(start)) continue;
    const body = [start];
    state[start] = 1;
    let isLand = false;
    for (let k = 0; k < body.length && !isLand; k++)
      for (const next of [body[k] - 1, body[k] + 1, body[k] - fine, body[k] + fine]) {
        if (next < 0 || next >= state.length || !isDry(next)) continue;
        if (state[next] === 2 || body.length > LARGEST_PLATFORM) isLand = true;
        else if (!state[next]) {
          state[next] = 1;
          body.push(next);
        }
      }
    const [c, j] = cellOf(start);
    const isAtSea = relief[j * width + c] === 0 && greens[j * width + c] < POND_FROM;
    if (!isLand && isAtSea && body.filter(isBuilt).length > body.length * 0.3) platforms.push(body);
    else
      for (const i of body) {
        state[i] = 2;
        hasLand[cellOf(i)[1] * width + cellOf(i)[0]] = 1;
      }
  }
  for (const i of platforms.flat()) {
    const [c, j] = cellOf(i);
    for (let b = Math.max(0, j - 1); b <= Math.min(height - 1, j + 1); b++)
      for (let a = Math.max(0, c - 1); a <= Math.min(width - 1, c + 1); a++)
        if (!hasLand[b * width + a]) greens[b * width + a] = 0;
  }
  return greens;
}
