import { BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, type Material } from 'three';
import { BOUNDS, BOUNDS_HEIGHT, BOUNDS_WIDTH, type Land } from '../../domain/landform';

const HORIZON = 7000;

function terrain(land: Pick<Land, 'heightAt'>, step: number) {
  const columns = Math.round(BOUNDS_WIDTH / step);
  const rows = Math.round(BOUNDS_HEIGHT / step);
  const positions = new Float32Array((columns + 1) * (rows + 1) * 3);
  let o = 0;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const x = BOUNDS.x0 + (i / columns) * BOUNDS_WIDTH;
      const y = BOUNDS.y0 + (j / rows) * BOUNDS_HEIGHT;
      positions[o++] = x;
      positions[o++] = land.heightAt(x, y);
      positions[o++] = y;
    }
  const index = new Uint32Array(columns * rows * 6);
  o = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const a = j * (columns + 1) + i;
      const c = a + columns + 1;
      index.set([a, c, a + 1, a + 1, c, c + 1], o);
      o += 6;
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** The land, plus four large skirts that carry the sea out to the horizon. */
export function createGround(land: Pick<Land, 'heightAt'>, step: number, material: Material) {
  const group = new Group();
  const { x0, y0, x1, y1 } = BOUNDS;
  const meshes = [new Mesh(terrain(land, step), material)];
  const skirts = [[-HORIZON, -HORIZON, HORIZON, y0], [-HORIZON, y1, HORIZON, HORIZON], [-HORIZON, y0, x0, y1], [x1, y0, HORIZON, y1]]; // prettier-ignore
  for (const [a, b, c, d] of skirts)
    meshes.push(
      new Mesh(
        new PlaneGeometry(c - a, d - b).rotateX(-Math.PI / 2).translate((a + c) / 2, 0, (b + d) / 2),
        material,
      ),
    );
  group.add(...meshes);
  return {
    group,
    use(next: Material) {
      for (const mesh of meshes) mesh.material = next;
    },
  };
}
