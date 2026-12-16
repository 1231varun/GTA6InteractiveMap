import { Color, Group, Matrix4, Vector3 } from 'three';
import { createRandom } from '../../domain/geometry';
import { BLOCK, INTERIORS, LOTS, lotKey, type InteriorKind, type InteriorSite } from '../../domain/interiors';
import type { BuiltArea, Land, Landform } from '../../domain/landform';
import { buildingModel, plainBuilding, type BuildingModel } from './building-models';
import { ChunkedInstances, type Instance } from './chunked-instances';
import { box } from './geometry-kit';
import { interiorModel } from './interior-models';
import type { Materials } from './materials';
import { displayColor } from './palette';

const WALLS = {
  centre: ['#f4e6d3', '#e9d3c8', '#cfdcdc', '#f1c9b4', '#b9d3cf', '#f5dfa8', '#e3d9d2', '#c8ccd0'],
  town: ['#efe3cf', '#dcc9b4', '#c9d4c8', '#e8c7a8', '#d7d2c6'],
  beach: ['#ffe3d3', '#c9ece4', '#fff1c2', '#ffd0c4', '#e4dcf5', '#ffffff'],
  works: ['#c9c6bf', '#b7bec0', '#d3c3ab', '#a9b3a8'],
};
const BEACH = new Set([
  'Washington Beach',
  'Ocean Beach',
  'Waning Sands',
  'Key Lento',
  'Southwind',
  'Capri',
  'Gloriana Key',
  'Corsair Key',
  'Bayside',
]);
const WORKS = new Set([
  'Balsero',
  'Stockyard',
  'Salton',
  'Port Vice City',
  'Waxman Island',
  'Ambrosia',
  'Bonanza',
]);

interface Character {
  walls: string[];
  low: BuildingModel[];
  mid: BuildingModel[];
  tall: BuildingModel[];
}
function characterOf({ name, height }: BuiltArea): Character {
  if (WORKS.has(name)) return { walls: WALLS.works, low: ['warehouse', 'warehouse', 'shopRow', 'midrise'], mid: ['midrise', 'warehouse'], tall: ['midrise'] };
  if (BEACH.has(name)) return { walls: WALLS.beach, low: ['villa', 'bungalow', 'seaside', 'shopRow'], mid: ['seaside', 'seaside', 'balconies'], tall: ['balconies', 'roundTower'] };
  if (height > 8) return { walls: WALLS.centre, low: ['shopRow', 'midrise'], mid: ['midrise', 'balconies'], tall: ['glassTower', 'glassTower', 'steppedTower', 'roundTower', 'balconies'] };
  return { walls: WALLS.town, low: ['bungalow', 'bungalow', 'villa', 'shopRow'], mid: ['midrise', 'shopRow'], tall: ['balconies', 'midrise'] };
} // prettier-ignore

interface Block {
  x: number;
  y: number;
  density: number;
  area: BuiltArea;
}

/** Every street block, with the town or district that shapes it most. */
function findBlocks(areas: readonly BuiltArea[]): Block[] {
  const blocks = new Map<string, Block>();
  for (const area of areas) {
    const reach = area.radius * 1.3;
    for (let i = Math.floor((area.x - reach) / BLOCK); i <= (area.x + reach) / BLOCK; i++)
      for (let j = Math.floor((area.y - reach) / BLOCK); j <= (area.y + reach) / BLOCK; j++) {
        const x = (i + 0.5) * BLOCK;
        const y = (j + 0.5) * BLOCK;
        const density = 1.25 - Math.hypot(x - area.x, y - area.y) / area.radius;
        const key = `${i},${j}`;
        const current = blocks.get(key);
        if (
          density > 0 &&
          (!current || density * (area.height + 2) > current.density * (current.area.height + 2))
        )
          blocks.set(key, { x, y, density, area });
      }
  }
  return [...blocks.values()];
}

export function createCity(
  land: Landform,
  sites: readonly InteriorSite[],
  taken: ReadonlySet<string>,
  materials: Materials,
) {
  const random = createRandom(77);
  const pick = <T>(list: readonly T[]) => list[(random() * list.length) | 0];
  const colors = new Map(
    Object.values(WALLS)
      .flat()
      .map((hex) => [hex, displayColor(hex)]),
  );
  const placed = new Map<BuildingModel, Instance[]>();

  const add = (
    model: BuildingModel,
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    wall: string,
    turn: number,
  ) => {
    const matrix = new Matrix4()
      .makeRotationY(turn)
      .scale(new Vector3(w, h, d))
      .setPosition(x, land.heightAt(x, y) - 0.1, y);
    const shade = 0.94 + random() * 0.1;
    const list = placed.get(model) ?? [];
    list.push({ matrix, color: colors.get(wall)!.clone().multiplyScalar(shade) });
    placed.set(model, list);
  };
  const isClear = (x: number, y: number) =>
    land.urbanAt(x, y) >= 0.2 && land.shoreAt(x, y) >= 1.9 && land.roadAt(x, y) >= 1.15 &&
    !sites.some((s) => Math.abs(s.x - x) < 1.9 && Math.abs(s.y - y) < 1.9); // prettier-ignore

  for (const { x, y, density, area } of findBlocks(land.builtAreas)) {
    const { walls, low, mid, tall } = characterOf(area);
    const free = LOTS.filter(([a, b]) => !taken.has(lotKey(x + a, y + b)));
    if (area.height > 7 && random() < 0.5 * density && free.length === LOTS.length && isClear(x, y)) {
      const k = random();
      const height = area.height * (0.35 + k * k * 0.9) * (0.5 + 0.55 * density);
      add(
        height > 5 ? pick(tall) : pick(mid),
        x,
        y,
        3.5 + random() * 1.1,
        3.5 + random() * 1.1,
        height,
        pick(walls),
        0,
      );
      continue;
    }
    for (const [a, b] of free) {
      if (random() < 0.14 || !isClear(x + a, y + b)) continue;
      const height = Math.min(4.5, 0.7 + area.height * 0.28 * (0.5 + random()));
      const isMid = height > 1.9;
      const model = pick(isMid ? mid : low);
      const isHouse = model === 'villa' || model === 'bungalow';
      const size = isHouse ? 1.9 + random() * 0.4 : 1.6 + random() * 0.6;
      const turn = (b > 0 ? 0 : Math.PI) + (isHouse && random() < 0.35 ? Math.PI / 2 : 0);
      add(
        model,
        x + a,
        y + b,
        size,
        isHouse ? size : 1.6 + random() * 0.6,
        isHouse ? 1.5 + random() * 0.4 : height,
        pick(walls),
        turn,
      );
    }
  }

  const group = new Group();
  const layers: ChunkedInstances[] = [];
  const far = plainBuilding();
  for (const [model, items] of placed)
    layers.push(
      new ChunkedInstances(items, {
        near: buildingModel(model),
        far,
        material: materials.building,
        shadow: materials.shadow,
        chunk: 90,
      }),
    );

  const interiors = createInteriors(land, sites, materials);
  group.add(interiors.group);
  for (const layer of layers) group.add(layer.group);
  return {
    group,
    update(camera: Vector3, detailRange: number, shadows: boolean) {
      layers.forEach((l) => l.update(camera, detailRange, 9000, shadows));
      interiors.update(camera, detailRange, shadows);
    },
  };
}

/** The cutaway buildings you can look inside. */
export function createInteriors(land: Land, sites: readonly InteriorSite[], materials: Materials) {
  const group = new Group();
  const layers: ChunkedInstances[] = [];
  const block = box(2, 1.2, 1.8, 0, 0, 0);
  for (const kind of Object.keys(INTERIORS) as InteriorKind[]) {
    const color: Color = displayColor(INTERIORS[kind].color);
    const items = sites
      .filter((s) => s.kind === kind)
      .map(({ x, y, rotation, scale }) => ({
        matrix: new Matrix4()
          .makeRotationY(rotation)
          .scale(new Vector3(scale, scale, scale))
          .setPosition(x, land.heightAt(x, y) - 0.04, y),
        color,
      }));
    const near = interiorModel(kind);
    // Few enough to always draw in full; the plain block only casts the shadow.
    if (items.length)
      layers.push(new ChunkedInstances(items, { near, far: near, material: materials.interior, chunk: 260 }));
    if (items.length)
      layers.push(
        new ChunkedInstances(items, { near: block, far: block, material: materials.shadow, chunk: 260 }),
      );
  }
  for (const layer of layers) group.add(layer.group);
  return {
    group,
    update: (camera: Vector3, detailRange: number, shadows: boolean) =>
      layers.forEach((l) => l.update(camera, detailRange, 9000, shadows)),
  };
}
