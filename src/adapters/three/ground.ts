import { BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, type Material } from 'three';
import type { GroundGrid } from '../../domain/ground-grid';
import { keepOnCard } from './geometry-kit';

const HORIZON = 7000;

function terrain({ x0, y0, step, columns, rows, heights }: GroundGrid) {
  const positions = new Float32Array(columns * rows * 3);
  const normals = new Float32Array(columns * rows * 3);
  const at = (i: number, j: number) => heights[Math.max(0, Math.min(rows - 1, j)) * columns + Math.max(0, Math.min(columns - 1, i))]; // prettier-ignore
  for (let j = 0, o = 0; j < rows; j++)
    for (let i = 0; i < columns; i++, o += 3) {
      positions[o] = x0 + i * step;
      positions[o + 1] = at(i, j);
      positions[o + 2] = y0 + j * step;
      const dx = (at(i - 1, j) - at(i + 1, j)) / (2 * step);
      const dy = (at(i, j - 1) - at(i, j + 1)) / (2 * step);
      const length = Math.hypot(dx, 1, dy);
      normals[o] = dx / length;
      normals[o + 1] = 1 / length;
      normals[o + 2] = dy / length;
    }
  // Open sea is left to the plane underneath.
  const index = new Uint32Array((columns - 1) * (rows - 1) * 6);
  let o = 0;
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0; i + 1 < columns; i++) {
      const a = j * columns + i;
      const c = a + columns;
      if (!heights[a] && !heights[a + 1] && !heights[c] && !heights[c + 1]) continue;
      index.set([a, c, a + 1, a + 1, c, c + 1], o);
      o += 6;
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(index.slice(0, o), 1));
  geometry.computeBoundingSphere();
  return keepOnCard(geometry);
}

/** The land, over one large plane that carries the sea out to the horizon. */
export function createGround(grid: GroundGrid, material: Material) {
  const group = new Group();
  const [x, y] = [grid.x0 + (grid.columns / 2) * grid.step, grid.y0 + (grid.rows / 2) * grid.step];
  const sea = new PlaneGeometry(HORIZON * 2, HORIZON * 2, 96, 96).rotateX(-Math.PI / 2).translate(x, -0.01, y); // prettier-ignore
  const meshes = [new Mesh(terrain(grid), material), new Mesh(sea, material)];
  group.add(...meshes);
  return {
    group,
    use(next: Material) {
      for (const mesh of meshes) mesh.material = next;
    },
  };
}
