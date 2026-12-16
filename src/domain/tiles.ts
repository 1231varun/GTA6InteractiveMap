import type { Vec2 } from './geometry';

/** The square of the game world that a set of tiles divides up. */
export interface TileGrid {
  /** North-west corner, in game units. */
  corner: Vec2;
  /** Width of the square, in game units. */
  size: number;
  /** Width of one tile's picture. */
  pixels: number;
}
/** What fan maps use: 32,768 game units wide, centred on the origin. */
export const FAN_GRID: TileGrid = { corner: [-16384, 16384], size: 32768, pixels: 1024 };

export interface TileAddress {
  z: number;
  x: number;
  y: number;
}

export interface TileRange {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface TileSet {
  id: string;
  name: string;
  /** Which tiles exist at each level. */
  ranges: Record<number, TileRange>;
  /** Other people's additions: tile key to the folder that holds it. */
  patches: ReadonlyMap<string, string>;
  /** The grey the author fills buildings with, darkest and lightest, 0 to 255. */
  buildings?: Shade;
  /** Left out for the usual fan map grid. */
  grid?: TileGrid;
  /** The game's own map: no names drawn on it, and colours that are already easy on the eye. */
  isGameMap?: boolean;
  /** Who the picture belongs to, shown on the map. */
  credit?: string;
}
export type Shade = readonly [from: number, to: number];

/** North-west corner and width, in game units. */
export interface TileBounds {
  corner: Vec2;
  size: number;
}

/** How the camera sees the ground, whichever way it's tilted. */
export interface GroundView {
  isVisible(bounds: TileBounds): boolean;
  /** Game units covered by one screen pixel at the nearest part of a tile. */
  unitsPerPixel(bounds: TileBounds): number;
}

export const tileKey = ({ z, x, y }: TileAddress) => `${z}/${x}/${y}`;

const hasTile = ({ ranges }: TileSet, { z, x, y }: TileAddress) => {
  const r = ranges[z];
  return !!r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
};

export function tileBounds({ z, x, y }: TileAddress, grid = FAN_GRID): TileBounds {
  const size = grid.size / 2 ** z;
  return { corner: [grid.corner[0] + x * size, grid.corner[1] - y * size], size };
}

/**
 * The tiles that cover a view, coarsest first and nearest first within a level.
 * Each area keeps splitting until a tile pixel is no bigger than a screen pixel,
 * so near ground is sharp and distant ground stays cheap. Coarser tiles are
 * included as well: they fill the view until the sharper ones arrive.
 */
export function tilesFor(view: GroundView, set: TileSet): TileAddress[] {
  const { grid = FAN_GRID } = set;
  const found: TileAddress[] = [];
  let level: TileAddress[] = [{ z: 0, x: 0, y: 0 }];
  while (level.length) {
    const seen = level
      .filter((tile) => hasTile(set, tile))
      .map((tile) => ({ tile, bounds: tileBounds(tile, grid) }))
      .filter(({ bounds }) => view.isVisible(bounds))
      .map(({ tile, bounds }) => ({ tile, bounds, unitsPerPixel: view.unitsPerPixel(bounds) }))
      .sort((a, b) => a.unitsPerPixel - b.unitsPerPixel);
    found.push(...seen.map(({ tile }) => tile));
    level = seen
      .filter(({ bounds, unitsPerPixel }) => bounds.size / grid.pixels > unitsPerPixel)
      .flatMap(({ tile: { z, x, y } }) =>
        [0, 1].flatMap((j) => [0, 1].map((i) => ({ z: z + 1, x: x * 2 + i, y: y * 2 + j }))),
      );
  }
  return found;
}

/** Tiles at one level that are in view and close enough, nearest first. */
export function tilesNear(view: GroundView, set: TileSet, level: number, farthest: number): TileAddress[] {
  const range = set.ranges[level];
  if (!range) return [];
  const near: { tile: TileAddress; distance: number }[] = [];
  for (let y = range.y0; y <= range.y1; y++)
    for (let x = range.x0; x <= range.x1; x++) {
      const tile = { z: level, x, y };
      const bounds = tileBounds(tile, set.grid);
      const distance = view.unitsPerPixel(bounds);
      if (distance < farthest && view.isVisible(bounds)) near.push({ tile, distance });
    }
  return near.sort((a, b) => a.distance - b.distance).map(({ tile }) => tile);
}

/** The drawn part of a whole-map tile. Everything outside it is plain black. */
export interface Sheet {
  /** Edges as a share of the tile, 0 to 1. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Typical colour along the edge, so the sea can carry on past it. */
  edge: [number, number, number];
}

const BLACK = 24;

export function findSheet(pixels: ArrayLike<number>, size: number): Sheet {
  const at = (x: number, y: number) => (y * size + x) * 4;
  const isBlack = (i: number) => pixels[i] + pixels[i + 1] + pixels[i + 2] < BLACK;
  const isEmpty = (read: (k: number) => number) => {
    let black = 0;
    for (let k = 0; k < size; k++) if (isBlack(read(k))) black++;
    return black > size * 0.97;
  };
  let [x0, y0, x1, y1] = [0, 0, size - 1, size - 1];
  while (x0 < x1 && isEmpty((k) => at(x0, k))) x0++;
  while (x1 > x0 && isEmpty((k) => at(x1, k))) x1--;
  while (y0 < y1 && isEmpty((k) => at(k, y0))) y0++;
  while (y1 > y0 && isEmpty((k) => at(k, y1))) y1--;
  // Step in past the blurred edge, unless the map runs to the edge of the tile.
  const step = Math.ceil(size / 512);
  if (x0 > 0) x0 += step;
  if (y0 > 0) y0 += step;
  if (x1 < size - 1) x1 -= step;
  if (y1 < size - 1) y1 -= step;

  const rim: number[] = [];
  for (let x = x0; x <= x1; x++) rim.push(at(x, y0), at(x, y1));
  for (let y = y0; y <= y1; y++) rim.push(at(x0, y), at(x1, y));
  const middle = (channel: number) => {
    const values = rim.map((i) => pixels[i + channel]).sort((a, b) => a - b);
    return (values[values.length >> 1] ?? 0) / 255;
  };
  return {
    x0: x0 / size,
    y0: y0 / size,
    x1: (x1 + 1) / size,
    y1: (y1 + 1) / size,
    edge: [middle(0), middle(1), middle(2)],
  };
}
