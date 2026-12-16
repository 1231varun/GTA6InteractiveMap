/* How the measured land is stored. The survey tool writes these files and the app reads them. */

/**
 * Layers of each surface picture, as distances to an edge: positive inside. Over water, the rail layer
 * holds bridges and piers instead, because no track is ever drawn there.
 */
export const SURFACE = { shore: 0, road: 1, highway: 2, paved: 3, sand: 4, building: 5, rail: 6, path: 7 } as const; // prettier-ignore
export const SURFACE_LAYERS = 8;
/** Metres per step in each distance layer. */
export const SHORE_STEP = 0.5;
export const EDGE_STEP = 0.25;

/** Layers of the rough ground cover, each a share from 0 to 255. */
export const COVER = {
  forest: 0,
  field: 1,
  park: 2,
  grass: 3,
  sand: 4,
  urban: 5,
  building: 6,
  depth: 7,
} as const;
export const COVER_LAYERS = 8;

export const TILE = 256;

export interface SurveyInfo {
  /** North-west corner of everything, in game units. */
  corner: [x: number, y: number];
  /** Metres per cell, and cells across and down. */
  base: { cell: number; width: number; height: number };
  cover: { cell: number; width: number; height: number };
  relief: { cell: number; width: number; height: number; step: number };
  /** Sharper pictures for near ground, as 256-cell tiles counted from the corner. */
  levels: { name: string; cell: number; columns: number; rows: number; tiles: string[] }[];
  /** Evidence of how tall buildings are: helipads, and roofs with a known height in metres. */
  helipads: [x: number, y: number][];
  roofs: [x: number, y: number, height: number][];
}

/** Values along a row barely change, so storing the differences packs far smaller. */
export function packLayers(data: Uint8Array, layers: number, width: number): Uint8Array {
  const out = new Uint8Array(data.length);
  const cells = data.length / layers;
  for (let k = 0; k < layers; k++)
    for (let i = 0; i < cells; i++)
      out[k * cells + i] = data[i * layers + k] - (i % width ? data[(i - 1) * layers + k] : i ? data[(i - width) * layers + k] : 0); // prettier-ignore
  return out;
}
export function unpackLayers(packed: Uint8Array, layers: number, width: number): Uint8Array {
  const out = new Uint8Array(packed.length);
  const cells = packed.length / layers;
  for (let k = 0; k < layers; k++)
    for (let i = 0; i < cells; i++)
      out[i * layers + k] = packed[k * cells + i] + (i % width ? out[(i - 1) * layers + k] : i ? out[(i - width) * layers + k] : 0); // prettier-ignore
  return out;
}

/** A road, railway or runway, in game units. */
export interface SurveyLine {
  kind: 'highway' | 'main' | 'lane' | 'rail' | 'runway';
  /** On average, in metres. */
  width: number;
  points: [x: number, y: number][];
  /** Half the width at each point, in metres. */
  halves: number[];
  /** Half the strip between two carriageways at each point. 0 where there's only one. */
  gaps: number[];
}
export type RoofShape = 'flat' | 'gable' | 'hip' | 'dome';
export interface SurveyBuilding {
  /** Drawn in the darker shade the map keeps for larger blocks. */
  isLarge: boolean;
  outline: [x: number, y: number][];
  roof: RoofShape;
  /** Which way the ridge runs, in radians clockwise from east. */
  ridge: number;
  /** A box standing on the roof of the volume listed before it. */
  isOnTop: boolean;
  /** Touches the volume listed before it. */
  isJoined: boolean;
}
const LINE_KINDS = ['highway', 'main', 'lane', 'rail', 'runway'] as const;
/** Points are stored in steps of 37.5 cm from the corner, half a cell of the finest picture. */
const POINT_STEP = 0.375;

export function writeShapes(
  shapes: readonly { tag: number; extra: number; points: readonly (readonly [number, number])[] }[],
  corner: readonly [number, number],
): Uint8Array {
  // prettier-ignore
  const size = shapes.reduce((sum, s) => sum + 2 + s.points.length * 2, 0);
  const out = new Uint16Array(size);
  let at = 0;
  for (const { tag, extra, points } of shapes) {
    out[at++] = points.length;
    out[at++] = tag * 4096 + Math.min(4095, Math.round(extra * 10));
    for (const [x, y] of points) {
      out[at++] = Math.round((x - corner[0]) / POINT_STEP);
      out[at++] = Math.round((corner[1] - y) / POINT_STEP);
    }
  }
  return new Uint8Array(out.buffer);
}
function* readShapes(bytes: Uint8Array, corner: readonly [number, number]) {
  const data = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  for (let at = 0; at < data.length;) {
    const count = data[at++];
    const head = data[at++];
    const points = Array.from({ length: count }, (): [number, number] => [corner[0] + data[at++] * POINT_STEP, corner[1] - data[at++] * POINT_STEP]); // prettier-ignore
    yield { tag: Math.floor(head / 4096), extra: (head % 4096) / 10, points };
  }
}
/** Lines are kept to the nearest 5 cm, each point as the step from the one before, so curves stay smooth. */
const LINE_STEP = 0.05;
export function writeLines(lines: readonly SurveyLine[], corner: readonly [number, number]): Uint8Array {
  const out = new Int32Array(lines.reduce((sum, l) => sum + 3 + l.points.length * 4, 0));
  let at = 0;
  for (const { kind, width, points, halves, gaps } of lines) {
    out.set([points.length, LINE_KINDS.indexOf(kind), Math.round(width * 100)], at);
    at += 3;
    let before = [0, 0, 0, 0];
    points.forEach(([x, y], i) => {
      const now = [x - corner[0], corner[1] - y, halves[i], gaps[i]].map((v) => Math.round(v / LINE_STEP));
      out.set(now.map((v, k) => v - before[k]), at); // prettier-ignore
      at += 4;
      before = now;
    });
  }
  return new Uint8Array(out.buffer);
}
export function readLines(bytes: Uint8Array, corner: readonly [number, number]): SurveyLine[] {
  const data = new Int32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const lines: SurveyLine[] = [];
  for (let at = 0; at < data.length;) {
    const [count, kind, width] = [data[at], data[at + 1], data[at + 2]];
    at += 3;
    const line: SurveyLine = { kind: LINE_KINDS[kind], width: width / 100, points: [], halves: [], gaps: [] };
    const now = [0, 0, 0, 0];
    for (let i = 0; i < count; i++, at += 4) {
      for (let k = 0; k < 4; k++) now[k] += data[at + k];
      const [x, y, half, gap] = now.map((v) => v * LINE_STEP);
      line.points.push([corner[0] + x, corner[1] - y]);
      line.halves.push(half);
      line.gaps.push(gap);
    }
    lines.push(line);
  }
  return lines;
}
const ROOFS: readonly RoofShape[] = ['flat', 'gable', 'hip', 'dome'];
/** Ridges are kept to the nearest degree, from 0 to 179. Joined volumes are marked by adding 200. */
const JOINED = 200;
export const writeBuildings = (list: readonly SurveyBuilding[], corner: readonly [number, number]) =>
  writeShapes(
    list.map(({ isLarge, isOnTop, isJoined, roof, ridge, outline }) => {
      const degrees = ((Math.round((ridge * 180) / Math.PI) % 180) + 180) % 180;
      return {
        tag: (isLarge ? 1 : 0) + ROOFS.indexOf(roof) * 2 + (isOnTop ? 8 : 0),
        extra: degrees + (isJoined ? JOINED : 0),
        points: outline,
      };
    }),
    corner,
  );
export const readBuildings = (bytes: Uint8Array, corner: readonly [number, number]): SurveyBuilding[] =>
  Array.from(readShapes(bytes, corner), ({ tag, extra, points }) => ({
    isLarge: (tag & 1) === 1,
    roof: ROOFS[(tag >> 1) & 3],
    isOnTop: (tag & 8) === 8,
    isJoined: extra >= JOINED,
    ridge: ((extra % JOINED) * Math.PI) / 180,
    outline: points,
  }));
