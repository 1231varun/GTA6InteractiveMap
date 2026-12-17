import { distanceTo } from './distance';
import { SHORE_STEP, SURFACE, SURFACE_LAYERS } from './survey-format';

/* The survey took some roads for water: short pieces where they end or turn sharply, and longer ones on land that
   lead up to a bridge. Everything here puts that right in the layers themselves, for the whole state or one tile. */

/** Larger waters than this, in square metres, are real. */
const LARGEST = 420;
const EDGE = 128;
/** No patch that small holds a spot further than this from land, so open water can be skipped. */
const OPEN = EDGE - 30;
/** Steps are a quarter of a metre, so this is just outside an edge. */
const BESIDE = EDGE - 3;
/** How far the shore layer reaches, in metres. */
const REACH = 64;
/** The state is measured again in squares this many cells wide, and only where something changed. */
const BLOCK = 64;

/** Turns roads that were taken for water back into land. Says how many cells changed. */
export function dryRoads(layers: Uint8Array, width: number, cell: number): number {
  const count = layers.length / SURFACE_LAYERS;
  const at = (i: number, layer: number) => layers[i * SURFACE_LAYERS + layer];
  const isWet = (i: number) => at(i, SURFACE.shore) < EDGE;
  const isRoad = (i: number) => at(i, SURFACE.road) >= EDGE || at(i, SURFACE.highway) >= EDGE;
  const around = (i: number) => {
    const x = i % width;
    return [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i >= width ? i - width : -1, i + width < count ? i + width : -1]; // prettier-ignore
  };
  const changed: number[] = [];
  const raise = (i: number, layer: number) =>
    (layers[i * SURFACE_LAYERS + layer] = Math.max(at(i, layer), EDGE + 4));

  // Small patches of water hemmed in by road and paving are the ends of roads. Slivers along one are just its verge.
  const most = Math.max(2, Math.ceil(LARGEST / cell ** 2));
  /** 1 once looked at, 2 when it belongs to a water that's too large. */
  const seen = new Uint8Array(count);
  const steps = [-1, 1, -width, width];
  for (let start = 0; start < count; start++) {
    const shore = layers[start * SURFACE_LAYERS + SURFACE.shore];
    if (shore >= EDGE || shore < OPEN || seen[start] || isRoad(start)) continue;
    const patch = [start];
    seen[start] = 1;
    let [rim, road, paved] = [0, 0, 0];
    let isLarge = false;
    for (let k = 0; k < patch.length && !isLarge; k++) {
      const x = patch[k] % width;
      for (const step of steps) {
        const next = patch[k] + step;
        if (next < 0 || next >= count || (step === -1 && !x) || (step === 1 && x === width - 1)) continue;
        if (isWet(next) && !isRoad(next)) {
          if (seen[next] === 2 || patch.length > most || at(next, SURFACE.shore) < OPEN) isLarge = true;
          else if (!seen[next]) {
            seen[next] = 1;
            patch.push(next);
          }
          continue;
        }
        rim++;
        if (at(next, SURFACE.road) >= BESIDE || isRoad(next)) road++;
        else if (at(next, SURFACE.paved) >= BESIDE) paved++;
      }
    }
    if (isLarge) {
      for (const i of patch) seen[i] = 2;
      continue;
    }
    const isEnd = road >= rim * 0.2 && road + paved >= rim * 0.85;
    const isSliver = road >= rim * 0.3 && patch.length < rim * 1.2;
    if (!isEnd && !isSliver) continue;
    for (const i of patch) {
      raise(i, SURFACE.shore);
      if (isEnd) for (const layer of [SURFACE.paved, SURFACE.road]) raise(i, layer);
      changed.push(i);
    }
  }

  // A road is over water only if what lies beside it is water. Whichever side is nearest decides.
  const DRY = 1;
  const side = new Uint8Array(count);
  const queue: number[] = [];
  for (let i = 0; i < count; i++) {
    if (layers[i * SURFACE_LAYERS + SURFACE.shore] >= EDGE || !isRoad(i)) continue;
    const beside = around(i).filter((n) => n >= 0 && !isRoad(n));
    if (!beside.length) continue;
    side[i] = beside.some(isWet) ? 2 : DRY;
    queue.push(i);
  }
  for (let k = 0; k < queue.length; k++)
    for (const next of around(queue[k]))
      if (next >= 0 && !side[next] && isWet(next) && isRoad(next)) {
        side[next] = side[queue[k]];
        queue.push(next);
      }
  for (const i of queue)
    if (side[i] === DRY) {
      raise(i, SURFACE.shore);
      changed.push(i);
    }
  if (changed.length) remeasure(layers, width, cell, changed);
  return changed.length;
}

/** The shore is further away now, so beaches and banks move with it. */
function remeasure(layers: Uint8Array, width: number, cell: number, changed: readonly number[]) {
  const height = layers.length / SURFACE_LAYERS / width;
  const isWhole = width <= 4 * BLOCK;
  const size = isWhole ? Math.max(width, height) : BLOCK;
  const margin = isWhole ? 0 : Math.ceil(REACH / cell) + 1;
  const blocks = new Set<string>();
  for (const i of changed) {
    const [x, y] = [i % width, Math.floor(i / width)];
    for (const a of [-margin, margin]) for (const b of [-margin, margin]) blocks.add(`${Math.floor((x + a) / size)},${Math.floor((y + b) / size)}`); // prettier-ignore
  }
  // Measured from the water that's left, so every block has to see it as it was before any of them is changed.
  const updates: [at: number, value: number][] = [];
  for (const key of blocks) {
    const [bx, by] = key.split(',').map(Number);
    const [x0, y0] = [Math.max(0, bx * size - margin), Math.max(0, by * size - margin)];
    const [x1, y1] = [Math.min(width, (bx + 1) * size + margin), Math.min(height, (by + 1) * size + margin)];
    if (x1 <= x0 || y1 <= y0) continue;
    const across = x1 - x0;
    const wet = new Uint8Array(across * (y1 - y0));
    for (let i = 0; i < wet.length; i++)
      wet[i] = layers[((y0 + Math.floor(i / across)) * width + x0 + (i % across)) * SURFACE_LAYERS + SURFACE.shore] < EDGE ? 1 : 0; // prettier-ignore
    const far = distanceTo(wet, across);
    for (let i = 0; i < wet.length; i++) {
      const [x, y] = [x0 + (i % across), y0 + Math.floor(i / across)];
      if (wet[i] || Math.floor(x / size) !== bx || Math.floor(y / size) !== by) continue;
      // Beyond the edge of a tile there may be water that can't be seen from here.
      const toEdge = isWhole ? Math.min(x, y, width - 1 - x, height - 1 - y) + 1 : Infinity;
      const value = EDGE + Math.min(REACH - SHORE_STEP, Math.min(far[i], toEdge) * cell) / SHORE_STEP;
      updates.push([(y * width + x) * SURFACE_LAYERS + SURFACE.shore, value]);
    }
  }
  for (const [at, value] of updates) layers[at] = Math.max(layers[at], value);
}
