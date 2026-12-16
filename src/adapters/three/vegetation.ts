import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Vector3,
  type Material,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hedgerows } from '../../domain/fields';
import { createRandom, noise } from '../../domain/geometry';
import { BLOCK } from '../../domain/interiors';
import type { Landform } from '../../domain/landform';
import { ChunkedInstances, type Instance } from './chunked-instances';
import { merge, part } from './geometry-kit';
import type { Materials } from './materials';
import type { Quality } from './quality';

const BARK = '#8a6f55';
/** What a piece of a tree is, for the shader. A palm leaf counts on from 2, at its rib, to 3 at its edge. */
const [WOOD, LEAVES, BLADE] = [0, 1, 2];
const trunk = (h: number, r: number, sides = 4, lean = 0) => {
  const g = new CylinderGeometry(r * 0.66, r, h, sides, 3, true).translate(0, h / 2, 0);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) at.setX(i, at.getX(i) + lean * (at.getY(i) / h) ** 2);
  return part(g, BARK, WOOD);
};

/** One palm leaf: a drooping strip, folded along its spine. */
function frond(angle: number, segments: number, droop: number, color: string, lean = 0) {
  const at = (t: number, side: number): number[] => {
    const width = 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1));
    const reach = t * (1.06 - droop * 0.25 * t);
    const height = 1.6 + Math.sin(t * Math.PI * 0.62) * 0.26 - droop * t * t * 0.62 - Math.abs(side) * width * 0.5;
    return [lean + Math.cos(angle) * reach - Math.sin(angle) * side * width, height, Math.sin(angle) * reach + Math.cos(angle) * side * width];
  };
  const vertices: number[] = [];
  const kinds: number[] = [];
  for (let i = 0; i < segments; i++) {
    const [a, b] = [i / segments, (i + 1) / segments];
    for (const s of [-1, 1]) {
      vertices.push(...at(a, 0), ...at(b, 0), ...at(a, s), ...at(a, s), ...at(b, 0), ...at(b, s));
      kinds.push(...[0, 0, 1, 1, 0, 1].map((edge) => BLADE + edge));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  return part(g, color).setAttribute('kind', new Float32BufferAttribute(kinds, 1));
} // prettier-ignore
const GREENS = ['#5f9b57', '#79b163', '#6aa75c'];
const palm = (leaves: number, segments: number, sides = 5) =>
  merge([
    trunk(1.64, 0.075, sides, 0.1),
    ...Array.from({ length: leaves }, (_, i) =>
      frond((i / leaves) * Math.PI * 2 + (i % 2) * 0.2, segments, [1.35, 0.7, 1][i % 3], GREENS[i % 3], 0.1),
    ),
  ]);

/** Gives a smooth ball or cone the uneven outline of foliage. */
function ruffle(geometry: BufferGeometry, amount: number, seed: number) {
  const at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const swell = 1 + amount * (noise(x * 5 + seed, z * 5 + y * 4 + seed) - 0.5) * 2;
    at.setXYZ(i, x * swell, y * (1 + (swell - 1) * 0.5), z * swell);
  }
  geometry.computeVertexNormals();
  return geometry;
}
/** A shape whose sides share their corners, so light rolls around it instead of showing each face. */
const ball = (radius: number, detail: number) => {
  const g = mergeVertices(new IcosahedronGeometry(radius, detail).deleteAttribute('uv').deleteAttribute('normal')); // prettier-ignore
  g.computeVertexNormals();
  return g;
};
const pine = (tiers: number, sides: number) =>
  merge([
    trunk(0.5, 0.11, 5),
    ...Array.from({ length: tiers }, (_, i) => {
      const t = i / tiers;
      const cone = new ConeGeometry(0.66 * (1 - t * 0.78), 1.5 / tiers + 0.34, sides, 2, true).rotateY(i * 1.3);
      const at = cone.attributes.position;
      // Branches: every other corner of the rim sticks out further, and hangs lower.
      for (let v = 0; v < at.count; v++) {
        const isRim = at.getY(v) < -(0.75 / tiers + 0.16);
        const swell = isRim ? (v % 2 ? 1.14 : 0.76) : 1;
        at.setXYZ(v, at.getX(v) * swell, at.getY(v) - (isRim && v % 2 ? 0.07 : 0), at.getZ(v) * swell);
      }
      cone.computeVertexNormals();
      return part(cone.translate(0, 0.62 + t * 1.5, 0), ['#3f6b48', '#4a7a50', '#568a59'][i % 3], LEAVES);
    }),
  ]); // prettier-ignore
const CROWN = [[0, 0.98, 0, 0.54, '#668f5d'], [0.38, 0.76, 0.14, 0.4, '#5a8453'], [-0.3, 0.8, 0.26, 0.42, '#729b64'], [0.02, 0.74, -0.38, 0.4, '#5f8a57'], [-0.34, 0.68, -0.2, 0.34, '#577f50'], [0.2, 1.18, -0.16, 0.34, '#7aa56a']] as const; // prettier-ignore
const broadleaf = (balls: number, detail: number) =>
  merge([
    trunk(0.62, 0.09, 6),
    ...CROWN.slice(0, balls).map(
      ([x, y, z, r, color], i) =>
      part(ruffle(ball(r * (balls < 3 ? 1.25 : 1), detail), 0.16, i * 7).scale(1, 0.84, 1).translate(x, y, z), color, LEAVES), // prettier-ignore
    ),
  ]);
/** From a distance a single bush on a stick will do. */
const distantBroadleaf = () => merge([trunk(0.5, 0.09, 3), part(ball(0.62, 1).scale(1.1, 0.86, 1.1).translate(0, 0.84, 0), '#668f5d', LEAVES)]); // prettier-ignore

export type Species = 'palm' | 'pine' | 'broadleaf';

function speciesAt(
  land: Landform,
  x: number,
  y: number,
  shore: number,
  random: () => number,
): Species | null {
  if (land.isWet(x, y, 0.1)) return null;
  const { wetland, forest } = land.coverAt(x, y);
  if (forest > 0.45) return 'pine';
  const tropical = y > 430;
  // Trees crowd along the water, and leave the fields to the crops.
  if (land.isWet(x, y, 2.6)) return tropical && random() < 0.35 ? 'palm' : 'broadleaf';
  if (land.isFarmed(x, y)) return null;
  if (tropical && (shore < 9 || y > 960)) return 'palm';
  const thicket = noise(x * 0.12, y * 0.12) > 0.45;
  if (wetland > 0.45) return thicket ? 'broadleaf' : null;
  // Open country: thick groves with room to breathe between them.
  const grove = noise(x * 0.034 + 11, y * 0.034) * 0.7 + noise(x * 0.11, y * 0.11 + 4) * 0.3;
  if (random() > (grove > 0.57 ? 0.95 : 0.12)) return null;
  return tropical && random() < 0.4 ? 'palm' : 'broadleaf';
}

export function createVegetation(land: Landform, quality: Quality, materials: Materials) {
  const random = createRandom(1977);
  const trees: Record<Species, Instance[]> = { palm: [], pine: [], broadleaf: [] };
  const plant = (species: Species, x: number, y: number, size: number) => {
    const shade = 0.82 + random() * 0.3;
    trees[species].push({
      matrix: new Matrix4().makeRotationY(random() * 6.28).scale(new Vector3(size, size * (0.9 + random() * 0.3), size)).setPosition(x, land.heightAt(x, y) - 0.05, y),
      color: new Color(shade, shade, shade),
    });
  }; // prettier-ignore
  for (let i = 0; i < quality.trees; i++) {
    const x = 66 + random() * 780;
    const y = -82 + random() * 1250;
    const shore = land.shoreAt(x, y);
    if (shore < 1 || land.roadAt(x, y) < 1 || land.urbanAt(x, y) > 0.2) continue;
    const species = speciesAt(land, x, y, shore, random);
    if (species) plant(species, x, y, 0.8 + random() * 0.75);
  }
  for (const [hx, hy] of hedgerows(60, -80, 850, 1170, quality.high ? 1.5 : 3.4)) {
    const [x, y] = [hx + (random() - 0.5) * 0.5, hy + (random() - 0.5) * 0.5];
    if (random() < 0.45 || !land.isFarmed(x, y) || land.shoreAt(x, y) < 4 || land.urbanAt(x, y) > 0.1)
      continue;
    if (land.roadAt(x, y) > 0.7 && !land.isWet(x, y)) plant('broadleaf', x, y, 0.3 + random() * 0.45);
  }
  // Street trees on the corners of town blocks.
  for (const { x, y, radius } of land.builtAreas)
    for (let i = Math.floor((x - radius) / BLOCK); i <= (x + radius) / BLOCK; i++)
      for (let j = Math.floor((y - radius) / BLOCK); j <= (y + radius) / BLOCK; j++) {
        const px = i * BLOCK + (random() < 0.5 ? 0.62 : BLOCK - 0.62);
        const py = j * BLOCK + (random() < 0.5 ? 0.62 : BLOCK - 0.62);
        if (
          random() < (quality.high ? 0.4 : 0.15) &&
          land.urbanAt(px, py) > 0.22 &&
          land.shoreAt(px, py) > 1.5 &&
          land.roadAt(px, py) > 0.5
        )
          plant(py > 430 ? 'palm' : 'broadleaf', px, py, 0.55 + random() * 0.25);
      }

  return growTrees(trees, quality, materials);
}

/** Draws planted trees, in full detail near the camera and simply further away. */
export function growTrees(
  trees: Record<Species, Instance[]>,
  quality: Quality,
  materials: Materials,
  shadow?: Material,
) {
  const models = treeModels(quality);
  const group = new Group();
  const layers = (Object.keys(models) as Species[]).map((species) => {
    const [near, far] = models[species];
    return new ChunkedInstances(trees[species], { near, far, material: materials.tree, shadow, chunk: 50 });
  });
  for (const layer of layers) group.add(layer.group);
  return {
    group,
    count: trees.palm.length + trees.pine.length + trees.broadleaf.length,
    update: (camera: Vector3, hasShadows = false) =>
      layers.forEach((l) =>
        l.update(camera, quality.detailRange * 0.3, quality.treeRange, hasShadows, quality.detailRange * 0.6),
      ),
  };
}

/** Each species in full, and simply for a distance. */
export function treeModels(quality: Quality): Record<Species, [near: BufferGeometry, far: BufferGeometry]> {
  return quality.high
    ? {
        palm: [palm(18, 6, 8), palm(8, 2, 4)],
        pine: [pine(7, 18), pine(3, 8)],
        broadleaf: [broadleaf(6, 2), distantBroadleaf()],
      }
    : {
        palm: [palm(14, 4, 6), palm(7, 2, 3)],
        pine: [pine(5, 12), pine(2, 6)],
        broadleaf: [broadleaf(4, 2), distantBroadleaf()],
      };
}
