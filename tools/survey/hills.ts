/** Everything known about the lie of the land, on one grid with north at the top. */
export interface HillClues {
  width: number;
  /** Metres. */
  cell: number;
  /** How much lighter than level ground each cell is drawn: 0.1 is a tenth. NaN where nothing can be told. */
  shade: Float32Array;
  /** 1 for the sea, which is at zero. */
  sea: Uint8Array;
  /** 1 for ponds, lakes and rivers, which lie flat at any height. */
  pond: Uint8Array;
  /** Measured heights, in cells and metres. Some are on roofs or down a mine, so they're weighed, not trusted. */
  spots: readonly { x: number; y: number; z: number }[];
}

/**
 * The map is lit from the north-west, so a slope that climbs that way is drawn darker. Compared with pairs of
 * markers of known height, a slope of 1 in 1 is drawn this much darker.
 */
const SHADE_PER_SLOPE = 0.155;
/** Steep slopes run out of contrast. A shade this strong stands for twice the slope it seems to. */
const STRETCH = 0.1;
const LIGHT = { east: Math.cos((132 * Math.PI) / 180), north: Math.sin((132 * Math.PI) / 180) };

/* How far each clue may be off, in metres. */
const SHADE_ERROR = 2.5;
/** The shading says nothing about slopes across the light, so those are only kept from running wild. */
const ACROSS_ERROR = 9;
const BEND_ERROR = 2.2;
const POND_ERROR = 0.12;
const SPOT_ERROR = 0.4;
/** A marker this far from the land around it loses its say: far at first, while the land is still taking shape. */
const [FIRST_DOUBT, LAST_DOUBT] = [60, 10];

/** A grid half as fine, for a quick first answer. */
function coarser(clues: HillClues): HillClues {
  const { width, shade } = clues;
  const height = shade.length / width;
  const [w, h] = [width >> 1, height >> 1];
  const halve = <T extends Float32Array | Uint8Array>(from: T, to: T, pick: (four: number[]) => number) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = y * 2 * width + x * 2;
        to[y * w + x] = pick([from[o], from[o + 1], from[o + width], from[o + width + 1]]);
      }
    return to;
  };
  const mean = (four: number[]) => {
    const known = four.filter((v) => !Number.isNaN(v));
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : NaN;
  };
  const most = (four: number[]) => (four.reduce((a, b) => a + b, 0) > 2 ? 1 : 0);
  return {
    width: w,
    cell: clues.cell * 2,
    shade: halve(shade, new Float32Array(w * h), mean),
    sea: halve(clues.sea, new Uint8Array(w * h), most),
    pond: halve(clues.pond, new Uint8Array(w * h), most),
    spots: clues.spots.map(({ x, y, z }) => ({ x: x / 2, y: y / 2, z })),
  };
}

function finer(from: Float32Array, width: number): Float32Array {
  const height = from.length / width;
  const out = new Float32Array(from.length * 4);
  const at = (x: number, y: number) => from[Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))]; // prettier-ignore
  for (let y = 0; y < height * 2; y++)
    for (let x = 0; x < width * 2; x++) {
      const [fx, fy] = [x / 2 - 0.25, y / 2 - 0.25];
      const [i, j] = [Math.floor(fx), Math.floor(fy)];
      const [u, v] = [fx - i, fy - j];
      out[y * width * 2 + x] = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; // prettier-ignore
    }
  return out;
}

/** One grid, starting from a guess. Conjugate gradients on the squared errors of every clue. */
function refine(clues: HillClues, start: Float32Array | null, rounds: number, steps: number): Float32Array {
  const { width, cell, shade, sea, pond, spots } = clues;
  const size = shade.length;
  const height = size / width;
  const z = start ? start.slice() : new Float32Array(size);
  for (let i = 0; i < size; i++) if (sea[i]) z[i] = 0;

  // Between four cells: the slope the shading asks for, and how strongly to listen.
  const wanted = new Float32Array(size);
  const along = new Float32Array(size);
  const flat = new Float32Array(size);
  for (let y = 0; y < height - 1; y++)
    for (let x = 0; x < width - 1; x++) {
      const i = y * width + x;
      const four = [i, i + 1, i + width, i + width + 1];
      const seen = four.filter((k) => !Number.isNaN(shade[k]) && !sea[k] && !pond[k]);
      if (seen.length > 1) {
        const tone = seen.reduce((sum, k) => sum + shade[k], 0) / seen.length;
        wanted[i] = (-tone * (1 + (tone / STRETCH) ** 2) * cell) / SHADE_PER_SLOPE;
        along[i] = 1 / SHADE_ERROR ** 2;
      }
      if (four.filter((k) => pond[k]).length > 2) flat[i] = 1 / POND_ERROR ** 2;
    }
  const across = 1 / (ACROSS_ERROR * (cell / 24)) ** 2;
  const bend = 1 / BEND_ERROR ** 2;
  const marks = spots.flatMap((s) => {
    const i = Math.floor(s.y) * width + Math.floor(s.x);
    return s.x >= 0 && s.y >= 0 && s.x < width && s.y < height && !sea[i] ? [{ i, z: s.z }] : [];
  });
  const hold = new Float32Array(size);
  const pull = new Float32Array(size);

  /** Adds up what every clue says about a surface. With `isAim`, only the fixed part. */
  const apply = (h: Float32Array, out: Float32Array, isAim: boolean) => {
    out.fill(0);
    for (let y = 0; y < height - 1; y++)
      for (let x = 0, i = y * width; x < width - 1; x++, i++) {
        const [a, b, c, d] = [h[i], h[i + 1], h[i + width], h[i + width + 1]];
        const east = isAim ? 0 : (b - a + d - c) / 2;
        const north = isAim ? 0 : (a - c + b - d) / 2;
        const climb = along[i] * (LIGHT.east * east + LIGHT.north * north - (isAim ? -wanted[i] : 0));
        const side = across * (LIGHT.east * north - LIGHT.north * east);
        const toEast = (climb * LIGHT.east - side * LIGHT.north + flat[i] * east) / 2;
        const toNorth = (climb * LIGHT.north + side * LIGHT.east + flat[i] * north) / 2;
        out[i] += toNorth - toEast;
        out[i + 1] += toEast + toNorth;
        out[i + width] -= toEast + toNorth;
        out[i + width + 1] += toEast - toNorth;
      }
    if (isAim) {
      for (let i = 0; i < size; i++) out[i] += pull[i];
    } else {
      for (let y = 1; y < height - 1; y++)
        for (let x = 1, i = y * width + 1; x < width - 1; x++, i++) {
          if (sea[i]) continue;
          const v = bend * (h[i - 1] + h[i + 1] + h[i - width] + h[i + width] - 4 * h[i]);
          out[i] -= 4 * v;
          out[i - 1] += v;
          out[i + 1] += v;
          out[i - width] += v;
          out[i + width] += v;
        }
      for (let i = 0; i < size; i++) out[i] += hold[i] * h[i];
    }
    for (let i = 0; i < size; i++) if (sea[i]) out[i] = 0;
  };
  const dot = (a: Float32Array, b: Float32Array) => {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += a[i] * b[i];
    return sum;
  };

  const [aim, rest, way, push] = [0, 1, 2, 3].map(() => new Float32Array(size));
  for (let round = 0; round < rounds; round++) {
    hold.fill(0);
    pull.fill(0);
    const doubt = FIRST_DOUBT * (LAST_DOUBT / FIRST_DOUBT) ** Math.min(1, round / (rounds - 2));
    for (const m of marks) {
      const trust = start || round ? 1 / (1 + ((m.z - z[m.i]) / doubt) ** 2) ** 2 : 1;
      hold[m.i] += trust / SPOT_ERROR ** 2;
      pull[m.i] += (trust * m.z) / SPOT_ERROR ** 2;
    }
    apply(z, aim, true);
    apply(z, push, false);
    for (let i = 0; i < size; i++) way[i] = rest[i] = aim[i] - push[i];
    let left = dot(rest, rest);
    const enough = left * 1e-9;
    for (let step = 0; step < steps && left > enough; step++) {
      apply(way, push, false);
      const move = left / dot(way, push);
      for (let i = 0; i < size; i++) {
        z[i] += way[i] * move;
        rest[i] -= push[i] * move;
      }
      const next = dot(rest, rest);
      for (let i = 0; i < size; i++) way[i] = rest[i] + (way[i] * next) / left;
      left = next;
    }
  }
  return z;
}

/** Works out the height of every cell, in metres, from the shading on the map and the heights of the markers. */
export function solveHills(clues: HillClues, levels = 4): Float32Array {
  if (levels <= 1) return refine(clues, null, 10, 900);
  const half = coarser(clues);
  return refine(clues, finer(solveHills(half, levels - 1), half.width), 4, 500);
}

/**
 * Water joined to the edge of the map by a wide channel is the sea. Everything else is a river, a lake
 * or a pond, and can sit at any height.
 */
export function splitWater(water: Uint8Array, width: number, narrow: (mask: Uint8Array) => Uint8Array) {
  const open = narrow(water);
  const sea = new Uint8Array(water.length);
  const height = water.length / width;
  const queue: number[] = [];
  const visit = (i: number) => {
    if (!open[i] || sea[i]) return;
    sea[i] = 1;
    queue.push(i);
  };
  for (let x = 0; x < width; x++) [x, (height - 1) * width + x].forEach(visit);
  for (let y = 0; y < height; y++) [y * width, y * width + width - 1].forEach(visit);
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i + width < water.length) visit(i + width);
  }
  return sea;
}
