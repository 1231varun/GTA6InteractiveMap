import { BufferGeometry, Object3D, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ShapeSheet, packThings, type Tile } from '../../domain/tiles';
import { TileLayer, outside, type Sight } from './tile-layer';

const sight = (x: number, y: number, half = 10): Sight => ({
  camera: new Vector3(x, 12, y),
  corners: [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]],
  margin: 10,
  pixel: 0.02,
  distance: 12,
  far: 500,
}); // prettier-ignore

describe('tiles around the camera', () => {
  const tiles: Tile[] = Array.from({ length: 50 }, (_, i) => ({ x: i * 10 + 5, y: 5, half: 5, top: 1 }));
  const make = () => {
    const dispose = vi.fn();
    const layer = new TileLayer(tiles, () => ({ objects: [new Object3D()], dispose }), () => 100); // prettier-ignore
    return { layer, dispose };
  };

  it('knows how far a spot is outside the screen, whichever way round its corners go', () => {
    const { corners } = sight(0, 0);
    expect(outside({ corners }, 0, 0)).toBeCloseTo(-10);
    expect(outside({ corners }, 25, 0)).toBeCloseTo(15);
    expect(outside({ corners: [...corners].reverse() }, 25, 0)).toBeCloseTo(15);
  });

  it('keeps what is near and a margin around it, and lets go of what is left behind', () => {
    const { layer, dispose } = make();
    layer.update(sight(50, 5));
    const first = layer.count;
    expect(first).toBeGreaterThan(3);
    expect(first).toBeLessThan(9);
    expect(layer.update(sight(50, 5))).toBe(false);
    // Back and forth a little costs nothing.
    layer.update(sight(56, 5));
    expect(dispose).not.toHaveBeenCalled();
    for (let x = 56; x < 400; x += 8) layer.update(sight(x, 5));
    expect(dispose.mock.calls.length).toBeGreaterThan(20);
    expect(layer.count).toBeLessThan(12);
    expect(layer.group.children).toHaveLength(layer.count);
  });

  it('brings in a few at a time while moving, so no frame takes long', () => {
    const { layer } = make();
    layer.update(sight(50, 5));
    const before = layer.count;
    layer.update(sight(90, 5));
    expect(layer.count - before).toBeLessThanOrEqual(3);
  });
});

describe('packed tiles', () => {
  it('keeps corners to within a few centimetres, and each level of detail apart', () => {
    const sheet = new ShapeSheet(100, 200, 2);
    const a = sheet.corner(101.5, 3.25, 190, 0, 1, 0, 7);
    const b = sheet.corner(99, 0, 201, 1, 0, 0, 7);
    sheet.triangles(1, a, b, a);
    sheet.triangles(0, b, a, b);
    const tile = sheet.pack();
    expect((tile.position[0] / 32767) * 64 + 100).toBeCloseTo(101.5, 2);
    expect((tile.position[1] / 32767) * 64).toBeCloseTo(3.25, 2);
    expect([...tile.index]).toEqual([b, a, b, a, b, a]);
    expect(tile.levels).toEqual([3, 6]);
    expect([...tile.facing.slice(0, 4)]).toEqual([0, 127, 0, 7]);
  });

  it('sorts things by where they are, with their place, turn and colour', () => {
    const size = [2, 2, 2] as const;
    const tiles = packThings([{ x: 5, h: 1, y: 6, turn: 0, size, color: '#ff8000' }, { x: 45, h: 0, y: 6, turn: 0, size, color: 0, extra: [7, 8] }], 40); // prettier-ignore
    expect(tiles).toHaveLength(2);
    expect([...tiles[0].matrices].map((v) => v + 0)).toEqual(
      [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 5, 1, 6, 1].map((v) => v + 0),
    );
    expect([...tiles[0].colors]).toEqual([255, 128, 0]);
    expect([tiles[1].matrices[3], tiles[1].matrices[7]]).toEqual([7, 8]);
    expect(new BufferGeometry()).toBeDefined();
  });
});
