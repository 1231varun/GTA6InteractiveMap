import { BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, Sphere, Vector3, type Material } from 'three'; // prettier-ignore
import type { GroundGrid } from '../../domain/ground-grid';

const HORIZON = 7000;
/** The land is drawn in pieces this many squares wide, so those off screen cost nothing. */
const PIECE = 64;
/** Squares to a step, from afar and from close by. All pieces use the same one, so no gaps open between them. */
const STEPS = [4, 2, 1];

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
  const corners = [new BufferAttribute(positions, 3), new BufferAttribute(normals, 3)];
  const pieces: { geometry: BufferGeometry; levels: number[] }[] = [];
  for (let j = 0; j + 1 < rows; j += PIECE)
    for (let i = 0; i + 1 < columns; i += PIECE) {
      const index: number[] = [];
      const levels = STEPS.map((s) => {
        for (let b = j; b < Math.min(j + PIECE, rows - 1); b += s)
          for (let a = i; a < Math.min(i + PIECE, columns - 1); a += s) {
            const [right, down] = [Math.min(a + s, columns - 1), Math.min(b + s, rows - 1)];
            const [p, q, r, t] = [
              b * columns + a,
              b * columns + right,
              down * columns + a,
              down * columns + right,
            ];
            // Open sea is left to the plane underneath.
            if (heights[p] || heights[q] || heights[r] || heights[t]) index.push(p, r, q, q, r, t);
          }
        return index.length;
      });
      if (!index.length) continue;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', corners[0]);
      geometry.setAttribute('normal', corners[1]);
      geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
      const half = (PIECE / 2) * step;
      geometry.boundingSphere = new Sphere(new Vector3(x0 + i * step + half, 10, y0 + j * step + half), half * 1.42 + 30); // prettier-ignore
      pieces.push({ geometry, levels });
    }
  return pieces;
}

/** The land, over one large plane that carries the sea out to the horizon. */
export function createGround(grid: GroundGrid, material: Material) {
  const group = new Group();
  const [x, y] = [grid.x0 + (grid.columns / 2) * grid.step, grid.y0 + (grid.rows / 2) * grid.step];
  const sea = new PlaneGeometry(HORIZON * 2, HORIZON * 2, 96, 96).rotateX(-Math.PI / 2).translate(x, -0.01, y); // prettier-ignore
  const pieces = terrain(grid);
  const meshes = [...pieces.map(({ geometry }) => new Mesh(geometry, material)), new Mesh(sea, material)];
  group.add(...meshes);
  const adapt = (pixel: number) => {
    const level = grid.step < pixel * 1.5 ? 0 : grid.step < pixel * 8 ? 1 : 2;
    for (const { geometry, levels } of pieces) {
      const from = level ? levels[level - 1] : 0;
      geometry.setDrawRange(from, levels[level] - from);
    }
  };
  adapt(0);
  return {
    group,
    /** Picks how finely to draw, by how much land a pixel covers. */
    adapt,
    use(next: Material) {
      for (const mesh of meshes) mesh.material = next;
    },
  };
}
