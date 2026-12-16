/* The world comes in square pieces, so only those around the camera have to be on the graphics card. Everything
   is stored as small whole numbers: a tile's own middle is zero, and REACH units from it is the largest number. */

/** How far a tile's numbers can go from its middle, in map units. That makes a step about 3 cm. */
export const REACH = 64;
const MOST = 32767;

export interface Tile {
  /** The middle, in map units. */
  x: number;
  y: number;
  /** Half the width of what's in it, and its highest point. */
  half: number;
  top: number;
}
/** One shape: corners, and triangles between them. */
export interface ShapeTile extends Tile {
  /** Four numbers for each corner: where it is, and one that's spare. */
  position: Int16Array;
  /** Which way it faces, from -127 to 127, and what it's made of. */
  facing: Int8Array;
  /** Four more for a building: along the wall, its own random number, how tall it is, the ground under it. */
  look?: Uint16Array;
  index: Uint16Array | Uint32Array;
  /** How much of the index to draw at each level of detail, from the plainest to all of it. */
  levels: number[];
}
/** Many copies of one model. */
export interface ThingTile extends Tile {
  /** Sixteen numbers for each: a matrix. */
  matrices: Float32Array;
  /** Red, green and blue for each, up to 255. */
  colors: Uint8Array;
}

export interface Thing {
  x: number;
  h: number;
  y: number;
  turn: number;
  /** Along, up and across. */
  size: readonly [number, number, number];
  /** "#rrggbb", or the same as a number. */
  color: string | number;
  /** Two numbers of the thing's own, kept in the unused last row of its matrix. */
  extra?: readonly [number, number];
}

const toRgb = (color: string | number) => (typeof color === 'number' ? color : parseInt(color.slice(1), 16));

/** Sorts things into tiles and packs them. */
export function packThings(things: readonly Thing[], width: number): ThingTile[] {
  const cells = new Map<string, Thing[]>();
  for (const thing of things) {
    const key = `${Math.floor(thing.x / width)},${Math.floor(thing.y / width)}`;
    const cell = cells.get(key);
    if (cell) cell.push(thing);
    else cells.set(key, [thing]);
  }
  return [...cells].map(([key, list]) => {
    const [i, j] = key.split(',').map(Number);
    const matrices = new Float32Array(list.length * 16);
    const colors = new Uint8Array(list.length * 3);
    let top = 0;
    list.forEach(({ x, h, y, turn, size: [a, b, c], color, extra }, n) => {
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      matrices.set([cos * a, 0, -sin * a, extra?.[0] ?? 0, 0, b, 0, extra?.[1] ?? 0, sin * c, 0, cos * c, 0, x, h, y, 1], n * 16); // prettier-ignore
      const rgb = toRgb(color);
      colors.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255], n * 3);
      top = Math.max(top, h);
    });
    return { x: (i + 0.5) * width, y: (j + 0.5) * width, half: width / 2, top, matrices, colors };
  });
}

/** Collects corners and triangles, then packs them into a tile. */
export class ShapeSheet {
  private readonly position: number[] = [];
  private readonly facing: number[] = [];
  private readonly look: number[] = [];
  /** Triangles for each level of detail. The first list is always drawn. */
  private readonly lists: number[][];
  private reach = 0;
  private top = 0;

  constructor(
    private readonly x: number,
    private readonly y: number,
    levels: number,
  ) {
    this.lists = Array.from({ length: levels }, () => []);
  }
  get isEmpty() {
    return !this.position.length;
  }
  corner(x: number, h: number, y: number, nx: number, nh: number, ny: number, made: number, look?: readonly number[]) {
    const [a, b] = [x - this.x, y - this.y];
    const whole = (v: number) => Math.max(-MOST, Math.min(MOST, Math.round((v / REACH) * MOST)));
    this.position.push(whole(a), whole(h), whole(b), 0);
    this.facing.push(Math.round(nx * 127), Math.round(nh * 127), Math.round(ny * 127), made);
    if (look) this.look.push(look[0], look[1], look[2], look[3]);
    this.reach = Math.max(this.reach, Math.abs(a), Math.abs(b));
    this.top = Math.max(this.top, h);
    return this.position.length / 4 - 1;
  } // prettier-ignore
  triangles(level: number, ...corners: number[]) {
    for (const c of corners) this.lists[level].push(c);
  }
  pack(): ShapeTile {
    const index = this.position.length / 4 > 65535 ? Uint32Array : Uint16Array;
    const all = new index(this.lists.reduce((sum, l) => sum + l.length, 0));
    const levels: number[] = [];
    let at = 0;
    for (const list of this.lists) {
      all.set(list, at);
      levels.push((at += list.length));
    }
    return {
      x: this.x,
      y: this.y,
      half: this.reach,
      top: this.top,
      position: new Int16Array(this.position),
      facing: new Int8Array(this.facing),
      ...(this.look.length ? { look: new Uint16Array(this.look) } : {}),
      index: all,
      levels,
    };
  }
}

/** Everything in a message that can be handed over instead of copied. */
export function buffersOf(value: unknown, found = new Set<ArrayBuffer>()): Set<ArrayBuffer> {
  if (ArrayBuffer.isView(value)) found.add(value.buffer as ArrayBuffer);
  else if (Array.isArray(value)) for (const item of value) buffersOf(item, found);
  else if (value && typeof value === 'object')
    for (const item of Object.values(value)) buffersOf(item, found);
  return found;
}
