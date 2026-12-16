import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KIND, isRailColour, kindOf } from './kinds';
import type { Mask } from './raster';

const TILE = 256;
/** Where the pixels start in a BMP file. */
const HEADER = 54;

/** A map picture kept as many small files, read one window at a time. */
export class Picture {
  private readonly index: string[];
  private readonly kept = new Map<string, Buffer>();
  readonly across: number;

  constructor(private readonly folder: string) {
    this.index = JSON.parse(readFileSync(join(folder, 'index.json'), 'utf8')) as string[];
    this.across = Math.sqrt(this.index.length);
  }

  /** Colours as blue, green and red, starting from a cell of the whole picture. */
  window(x0: number, y0: number, width: number, height: number): Uint8Array {
    const out = new Uint8Array(width * height * 3);
    for (let ty = Math.floor(y0 / TILE); ty * TILE < y0 + height; ty++)
      for (let tx = Math.floor(x0 / TILE); tx * TILE < x0 + width; tx++) {
        const tile = this.tile(ty * this.across + tx);
        const [left, right] = [Math.max(x0, tx * TILE), Math.min(x0 + width, (tx + 1) * TILE)];
        for (let y = Math.max(y0, ty * TILE); y < Math.min(y0 + height, (ty + 1) * TILE); y++) {
          const from = HEADER + ((y - ty * TILE) * TILE + left - tx * TILE) * 3;
          out.set(tile.subarray(from, from + (right - left) * 3), ((y - y0) * width + left - x0) * 3);
        }
      }
    return out;
  }
  private tile(i: number) {
    const name = this.index[i];
    const known = this.kept.get(name);
    if (known) return known;
    const tile = readFileSync(join(this.folder, `${name}.bmp`));
    if (this.kept.size > 400) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(name, tile);
    return tile;
  }
}

const BLEND = 255;

/** Works out what every cell is. Cells where two colours blend take the kind of the neighbour they match best. */
export function readKinds(rgb: Uint8Array, width: number): { kind: Uint8Array; railColour: Mask } {
  const size = rgb.length / 3;
  const kind = new Uint8Array(size);
  const railColour = new Uint8Array(size);
  let open: number[] = [];
  for (let i = 0; i < size; i++) {
    const o = i * 3;
    const [b, g, r] = [rgb[o], rgb[o + 1], rgb[o + 2]];
    if (isRailColour(r, g, b)) railColour[i] = 1;
    const differs = (n: number) =>
      n >= 0 && n < size && Math.abs(rgb[n * 3] - b) + Math.abs(rgb[n * 3 + 1] - g) + Math.abs(rgb[n * 3 + 2] - r) > 30; // prettier-ignore
    const seen = kindOf(r, g, b);
    const isBlend = differs(i - 1) || differs(i + 1) || differs(i - width) || differs(i + width);
    const isBright = (seen === KIND.road || seen === KIND.highway || seen === KIND.track) && r + g + b > 618;
    if (isBlend && !isBright) {
      kind[i] = BLEND;
      open.push(i);
    } else kind[i] = seen;
  }
  /** Which cell each one took its kind from. 0 means its own. */
  const origin = new Uint32Array(size);
  const apart = (a: number, b: number) =>
    Math.abs(rgb[a * 3] - rgb[b * 3]) + Math.abs(rgb[a * 3 + 1] - rgb[b * 3 + 1]) + Math.abs(rgb[a * 3 + 2] - rgb[b * 3 + 2]); // prettier-ignore
  for (let round = 0; round < 6 && open.length; round++) {
    const changes: [number, number][] = [];
    const left: number[] = [];
    for (const i of open) {
      let [best, gap] = [-1, Infinity];
      for (const n of [i - 1, i + 1, i - width, i + width]) {
        if (n < 0 || n >= size || kind[n] === BLEND) continue;
        const difference = apart(i, origin[n] || n);
        if (difference < gap) [best, gap] = [n, difference];
      }
      if (best < 0) left.push(i);
      else changes.push([i, best]);
    }
    for (const [i, n] of changes) {
      kind[i] = kind[n];
      origin[i] = origin[n] || n;
    }
    open = left;
  }
  for (const i of open) kind[i] = kindOf(rgb[i * 3 + 2], rgb[i * 3 + 1], rgb[i * 3]);
  return { kind, railColour };
}
