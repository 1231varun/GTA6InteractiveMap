import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { TileArchive, tileNumber, type ReadBytes } from './pmtiles';

const varint = (value: number): number[] => (value < 128 ? [value] : [(value % 128) + 128, ...varint(Math.floor(value / 128))]); // prettier-ignore
type Row = [id: number, run: number, length: number, offset: number];
const directory = (rows: Row[]) =>
  gzipSync(
    Uint8Array.from([
      ...varint(rows.length),
      ...rows.flatMap(([id], i) => varint(id - (rows[i - 1]?.[0] ?? 0))),
      ...rows.flatMap(([, run]) => varint(run)),
      ...rows.flatMap(([, , length]) => varint(length)),
      ...rows.flatMap(([, , , offset]) => varint(offset + 1)),
    ]),
  );

/** A tiny map: one tile at level 0, and a second directory for level 1, where two tiles share a picture. */
function archive() {
  const pictures = new TextEncoder().encode('worldseatown');
  const leaf = directory([
    [1, 2, 3, 5],
    [3, 1, 4, 8],
  ]);
  const root = directory([
    [0, 1, 5, 0],
    [1, 0, leaf.length, 0],
  ]);
  const header = new Uint8Array(127);
  header.set(new TextEncoder().encode('PMTiles'));
  header[7] = 3;
  header[97] = 2;
  const view = new DataView(header.buffer);
  const leaves = 127 + root.length;
  for (const [at, value] of [[8, 127], [16, root.length], [40, leaves], [56, leaves + leaf.length]]) view.setBigUint64(at, BigInt(value), true); // prettier-ignore
  const file = Buffer.concat([header, root, leaf, pictures]);
  return vi.fn<ReadBytes>(async (offset, length) => new Uint8Array(file.subarray(offset, offset + length)));
}
const text = (bytes: Uint8Array | null) => bytes && new TextDecoder().decode(bytes);

describe('PMTiles', () => {
  it('numbers tiles the way the format describes', () => {
    expect([[0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], [2, 0, 0]].map(([z, x, y]) => tileNumber(z, x, y))).toEqual([0, 1, 2, 3, 4, 5]); // prettier-ignore
    expect(tileNumber(12, 3423, 1763)).toBe(19078479);
  });

  it('finds tiles in the first directory, in a nested one, and shared between neighbours', async () => {
    const tiles = new TileArchive(archive());
    expect(text(await tiles.tile(0, 0, 0))).toBe('world');
    expect(text(await tiles.tile(1, 0, 0))).toBe('sea');
    expect(text(await tiles.tile(1, 0, 1))).toBe('sea');
    expect(text(await tiles.tile(1, 1, 1))).toBe('town');
    expect(await tiles.tile(1, 1, 0)).toBeNull();
  });

  it('reads each directory only once', async () => {
    const read = archive();
    const tiles = new TileArchive(read);
    await tiles.tile(1, 0, 0);
    const before = read.mock.calls.length;
    await tiles.tile(1, 1, 1);
    expect(read.mock.calls.length).toBe(before + 1);
  });

  it('recovers after a dropped connection', async () => {
    const read = archive();
    const tiles = new TileArchive(read);
    await tiles.tile(0, 0, 0);
    read.mockRejectedValueOnce(new Error('offline'));
    await expect(tiles.tile(1, 1, 1)).rejects.toThrow('offline');
    expect(text(await tiles.tile(1, 1, 1))).toBe('town');
  });
});
