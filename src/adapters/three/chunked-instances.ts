import {
  Group,
  InstancedMesh,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Color,
  type Material,
  type Matrix4,
} from 'three';

export interface Instance {
  matrix: Matrix4;
  color: Color;
}

interface Options {
  /** Full detail, used close to the camera. */
  near: BufferGeometry;
  /** A simple stand-in for distant chunks. */
  far: BufferGeometry;
  material: Material;
  shadow?: Material;
  /** Width of each chunk, in map units. */
  chunk?: number;
  /** Room around each chunk for tall or moving things. */
  margin?: number;
}

interface Chunk {
  centre: Vector3;
  radius: number;
  near: InstancedMesh;
  far: InstancedMesh;
  shadow?: InstancedMesh;
}

/**
 * Thousands of copies of one model, split into chunks. Chunks off screen are
 * skipped, and distant ones use a simpler shape, so detail costs little.
 */
export class ChunkedInstances {
  readonly group = new Group();
  private readonly chunks: Chunk[] = [];

  constructor(items: readonly Instance[], options: Options) {
    const { chunk: size = 120, margin = 34 } = options;
    const cells = new Map<string, Instance[]>();
    const at = new Vector3();
    for (const item of items) {
      at.setFromMatrixPosition(item.matrix);
      const key = `${Math.floor(at.x / size)},${Math.floor(at.z / size)}`;
      const cell = cells.get(key);
      if (cell) cell.push(item);
      else cells.set(key, [item]);
    }
    for (const [key, cell] of cells) {
      const [i, j] = key.split(',').map(Number);
      const centre = new Vector3((i + 0.5) * size, 6, (j + 0.5) * size);
      this.chunks.push(this.createChunk(cell, centre, size * 0.71 + margin, options));
    }
  }

  private createChunk(
    items: Instance[],
    centre: Vector3,
    radius: number,
    { near, far, material, shadow }: Options,
  ): Chunk {
    const detailed = new InstancedMesh(near, material, items.length);
    items.forEach(({ matrix, color }, i) => {
      detailed.setMatrixAt(i, matrix);
      detailed.setColorAt(i, color);
    });
    const copy = (geometry: BufferGeometry, surface: Material) => {
      const mesh = new InstancedMesh(geometry, surface, 1);
      mesh.count = items.length;
      mesh.instanceMatrix = detailed.instanceMatrix;
      mesh.instanceColor = detailed.instanceColor;
      return mesh;
    };
    const chunk: Chunk = {
      centre,
      radius,
      near: detailed,
      far: copy(far, material),
      shadow: shadow && copy(far, shadow),
    };
    for (const mesh of [chunk.near, chunk.far, chunk.shadow]) {
      if (!mesh) continue;
      mesh.boundingSphere = new Sphere(centre, radius);
      this.group.add(mesh);
    }
    if (chunk.shadow) chunk.shadow.renderOrder = 1;
    return chunk;
  }

  update(camera: Vector3, detailRange: number, viewRange: number, shadows: boolean, shadowRange = viewRange) {
    for (const { centre, radius, near, far, shadow } of this.chunks) {
      const distance = camera.distanceTo(centre) - radius;
      near.visible = distance < detailRange;
      far.visible = !near.visible && distance < viewRange;
      if (shadow) shadow.visible = shadows && distance < shadowRange;
    }
  }
}
