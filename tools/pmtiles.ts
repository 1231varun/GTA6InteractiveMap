import { gunzipSync } from 'node:zlib';

/** Reads part of a file, so a large map never has to be fetched whole. */
export type ReadBytes = (offset: number, length: number) => Promise<Uint8Array>;

interface Entry {
  id: number;
  offset: number;
  length: number;
  /** How many tiles in a row share this picture. 0 points to another directory. */
  run: number;
}
interface Header {
  root: [offset: number, length: number];
  leaves: number;
  tiles: number;
  isPacked: boolean;
}

const HEADER_LENGTH = 127;
const GZIP = 2;
/** A directory can point to another, but never more than a few deep. */
const MAX_DEPTH = 4;

/** Numbers every tile along a Hilbert curve, as the PMTiles format does. */
export function tileNumber(z: number, x: number, y: number): number {
  let id = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) {
    const [rx, ry] = [x & s ? 1 : 0, y & s ? 1 : 0];
    id += s * s * ((3 * rx) ^ ry);
    if (ry === 0) [x, y] = rx ? [s - 1 - y, s - 1 - x] : [y, x];
  }
  return id;
}

function readDirectory(bytes: Uint8Array): Entry[] {
  let at = 0;
  const next = () => {
    let value = 0;
    for (let scale = 1; ; scale *= 128) {
      const byte = bytes[at++];
      value += (byte & 127) * scale;
      if (byte < 128) return value;
    }
  };
  const entries = Array.from({ length: next() }, (): Entry => ({ id: 0, offset: 0, length: 0, run: 0 }));
  let id = 0;
  for (const entry of entries) entry.id = id += next();
  for (const entry of entries) entry.run = next();
  for (const entry of entries) entry.length = next();
  entries.forEach((entry, i) => {
    const offset = next();
    const before = entries[i - 1];
    entry.offset = offset === 0 && before ? before.offset + before.length : offset - 1;
  });
  return entries;
}

/** Picks single tiles out of a PMTiles file. https://github.com/protomaps/PMTiles */
export class TileArchive {
  private header?: Promise<Header>;
  private readonly directories = new Map<number, Promise<Entry[]>>();

  constructor(private readonly read: ReadBytes) {}

  async tile(z: number, x: number, y: number): Promise<Uint8Array | null> {
    const header = await (this.header ??= this.readHeader());
    const id = tileNumber(z, x, y);
    let [offset, length] = header.root;
    for (let depth = 0; depth < MAX_DEPTH; depth++) {
      const entries = await this.directory(offset, length, header.isPacked);
      const entry = entries.findLast((e) => e.id <= id);
      if (!entry) return null;
      if (entry.run)
        return id < entry.id + entry.run ? this.read(header.tiles + entry.offset, entry.length) : null;
      [offset, length] = [header.leaves + entry.offset, entry.length];
    }
    return null;
  }

  private async readHeader(): Promise<Header> {
    const bytes = await this.read(0, HEADER_LENGTH);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (new TextDecoder().decode(bytes.subarray(0, 7)) !== 'PMTiles' || bytes[7] !== 3)
      throw new Error('This is not a version 3 PMTiles file');
    const number = (at: number) => Number(view.getBigUint64(at, true));
    return {
      root: [number(8), number(16)],
      leaves: number(40),
      tiles: number(56),
      isPacked: bytes[97] === GZIP,
    };
  }
  private directory(offset: number, length: number, isPacked: boolean) {
    const known = this.directories.get(offset);
    if (known) return known;
    const fresh = this.read(offset, length).then((bytes) =>
      readDirectory(isPacked ? gunzipSync(bytes) : bytes),
    );
    this.directories.set(offset, fresh);
    // A dropped connection shouldn't spoil the map until the next restart.
    fresh.catch(() => this.directories.delete(offset));
    return fresh;
  }
}

/** Reads a file on the web in pieces. Refuses a server that would send all of it. */
export const readFrom =
  (url: string): ReadBytes =>
  async (offset, length) => {
    const response = await fetch(url, { headers: { Range: `bytes=${offset}-${offset + length - 1}` } });
    if (response.status !== 206) {
      await response.body?.cancel();
      throw new Error(`The map's server answered ${response.status}`);
    }
    return new Uint8Array(await response.arrayBuffer());
  };
