import { distanceTo } from './distance';
import type { Vec2 } from './geometry';
import { COVER, COVER_LAYERS, SHORE_STEP, SURFACE, SURFACE_LAYERS } from './survey-format';
import type { Survey } from './surveyed-land';

/* Jetties, decks and posts stand in the water, but the survey took the smallest of them for islands. Left like that,
   each would get a round beach of its own. */

/** In cells of the state-wide picture. Real islands this small are kept when they're sand or green. */
const LARGEST = 25;
const EDGE = 128;
/** The thinnest only come close to counting as land here, but do in the sharper pictures. */
const NEARLY = EDGE - 8;
/** A sandy spot this close to a building is its jetty. The building layer reaches 32 m. */
const BESIDE_HOUSE = 8;
/** How far the shore layer reaches, in metres. */
const REACH = 64;

/**
 * Turns them into water in the state-wide picture, and measures the shore around them again. The sharper pictures
 * still have them, so this also says in which cells of the cover picture the shore should come from this one.
 */
export function clearPlatforms(
  { info, base, cover, relief }: Survey,
  spots: readonly { game: Vec2; reach: number; keepsPier?: boolean }[] = [],
): Uint8Array {
  // prettier-ignore
  const { width, height, cell } = info.base;
  const { width: across, height: down } = info.cover;
  const per = width / across;
  const at = (i: number, layer: number) => base[i * SURFACE_LAYERS + layer];
  const isDry = (i: number) => at(i, SURFACE.shore) >= NEARLY;
  const cellOf = (i: number) =>
    Math.floor(Math.floor(i / width) / per) * across + Math.floor((i % width) / per);
  const isBuilt = (i: number) =>
    at(i, SURFACE.sand) >= EDGE
      ? at(i, SURFACE.building) > BESIDE_HOUSE
      : [SURFACE.paved, SURFACE.building, SURFACE.rail].some((layer) => at(i, layer) >= NEARLY);

  /** 1 once looked at, 2 when it's part of real land. */
  const state = new Uint8Array(width * height);
  const platforms: number[] = [];
  for (let start = 0; start < state.length; start++) {
    if (base[start * SURFACE_LAYERS + SURFACE.shore] < NEARLY || state[start]) continue;
    const body = [start];
    state[start] = 1;
    let isLand = false;
    for (let k = 0; k < body.length && !isLand; k++)
      for (const next of [body[k] - 1, body[k] + 1, body[k] - width, body[k] + width]) {
        if (next < 0 || next >= state.length || !isDry(next)) continue;
        if (state[next] === 2 || body.length > LARGEST) isLand = true;
        else if (!state[next]) {
          state[next] = 1;
          body.push(next);
        }
      }
    if (!isLand && relief[cellOf(start)] === 0 && body.filter(isBuilt).length > body.length * 0.3)
      platforms.push(...body);
    else for (const i of body) state[i] = 2;
  }

  // Named spots hold nothing but water, whatever the survey made of them.
  for (const { game, reach, keepsPier } of spots) {
    const [x, y] = [(game[0] - info.corner[0]) / cell, (info.corner[1] - game[1]) / cell];
    const far = reach / cell;
    for (let j = Math.floor(y - far); j <= y + far; j++)
      for (let i = Math.floor(x - far); i <= x + far; i++) {
        if (i < 0 || j < 0 || i >= width || j >= height || Math.hypot(i + 0.5 - x, j + 0.5 - y) > far)
          continue;
        const where = j * width + i;
        if (!keepsPier) for (let layer = 1; layer < SURFACE_LAYERS; layer++) base[where * SURFACE_LAYERS + layer] = 0; // prettier-ignore
        platforms.push(where);
      }
  }

  for (const spot of spots) evenOut(info, cover, spot);

  const cleared = new Uint8Array(across * down);
  if (!platforms.length) return cleared;
  for (const i of platforms) base[i * SURFACE_LAYERS + SURFACE.shore] = NEARLY;
  const ring = Math.ceil(REACH / info.cover.cell);
  for (const i of platforms) {
    const [c, j] = [cellOf(i) % across, Math.floor(cellOf(i) / across)];
    for (let b = Math.max(0, j - ring); b <= Math.min(down - 1, j + ring); b++)
      for (let a = Math.max(0, c - ring); a <= Math.min(across - 1, c + ring); a++)
        cleared[b * across + a] = 1;
  }

  // Around each, the water is as deep as the next real shore is far.
  const margin = Math.ceil(REACH / cell) + 1;
  const updates: [at: number, value: number][] = [];
  const hasLand = new Set<number>();
  for (let k = 0; k < cleared.length; k++) {
    if (!cleared[k]) continue;
    const [left, top] = [(k % across) * per, Math.floor(k / across) * per];
    const [x0, y0] = [Math.max(0, left - margin), Math.max(0, top - margin)];
    const [x1, y1] = [Math.min(width, left + per + margin), Math.min(height, top + per + margin)];
    const wide = x1 - x0;
    const land = new Uint8Array(wide * (y1 - y0));
    for (let i = 0; i < land.length; i++)
      land[i] = at((y0 + Math.floor(i / wide)) * width + x0 + (i % wide), SURFACE.shore) >= EDGE ? 1 : 0;
    const far = distanceTo(land, wide);
    for (let y = top; y < Math.min(height, top + per); y++)
      for (let x = left; x < Math.min(width, left + per); x++) {
        const i = (y - y0) * wide + x - x0;
        if (land[i]) hasLand.add(k);
        else updates.push([(y * width + x) * SURFACE_LAYERS + SURFACE.shore, EDGE - Math.min(REACH, far[i] * cell) / SHORE_STEP]); // prettier-ignore
      }
  }
  for (const [where, value] of updates) base[where] = Math.min(base[where], Math.max(0, value));
  // Where there's real land too, the sharper picture is worth more than a clean one.
  for (const k of hasLand) cleared[k] = 0;
  return cleared;
}

/** Gives a spot the depth of the water around it. Whatever was drawn there hid how deep it is. */
function evenOut(info: Survey['info'], cover: Uint8Array, { game, reach }: { game: Vec2; reach: number }) {
  const { width, height, cell } = info.cover;
  const [x, y] = [(game[0] - info.corner[0]) / cell, (info.corner[1] - game[1]) / cell];
  const [inner, outer] = [reach / cell + 1, reach / cell + 4];
  const inside: number[] = [];
  const around: number[] = [];
  for (let j = Math.max(0, Math.floor(y - outer)); j < Math.min(height, y + outer); j++)
    for (let i = Math.max(0, Math.floor(x - outer)); i < Math.min(width, x + outer); i++) {
      const far = Math.hypot(i + 0.5 - x, j + 0.5 - y);
      const at = (j * width + i) * COVER_LAYERS + COVER.depth;
      if (far <= inner) inside.push(at);
      else if (far <= outer) around.push(cover[at]);
    }
  const usual = around.sort((a, b) => a - b)[around.length >> 1] ?? 0;
  for (const at of inside) cover[at] = Math.max(cover[at], usual);
}
