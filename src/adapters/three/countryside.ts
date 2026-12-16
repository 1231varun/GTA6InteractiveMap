import { Group, Matrix4, Vector3 } from 'three';
import { planCountryside, type RuralKind } from '../../domain/countryside';
import { createRandom } from '../../domain/geometry';
import type { Landform } from '../../domain/landform';
import { ChunkedInstances, type Instance } from './chunked-instances';
import type { Materials } from './materials';
import { displayColor } from './palette';
import { ruralModel } from './rural-models';

const PLAIN = ['#ffffff'];
/** Wall colours, where the model leaves them open. */
const PAINT: Partial<Record<RuralKind, string[]>> = {
  house: ['#f6efe2', '#dfe6df', '#f2dcc4', '#d4e0e6', '#efe2b8', '#e9d2c8'],
  trailer: ['#f3f1ea', '#e4ecec', '#f2e6cf'],
  stilts: ['#dcebe6', '#f3d9c5', '#f1ebdc', '#cfe0ea'],
  store: ['#f4e6d0', '#e6ded2'],
  barn: ['#ffffff', '#e9dccb', '#d9e2e4'],
  boat: ['#ffffff', '#ffe9d6', '#dff0f2'],
};
/** How far away each kind is still worth drawing. Everything else shows from 1,100 units. */
const RANGE: Partial<Record<RuralKind, number>> = {
  pole: 130,
  bales: 260,
  windpump: 420,
  boat: 620,
  jetty: 620,
};
const FARTHEST = 1100;
const SHADOWLESS: RuralKind[] = ['pole', 'bales', 'jetty', 'boat'];

/** Farms, cabins, jetties and everything else between the towns. */
export function createCountryside(
  land: Landform,
  sites: readonly { x: number; y: number }[],
  materials: Materials,
) {
  const random = createRandom(86);
  const placed = new Map<RuralKind, Instance[]>();
  for (const { kind, x, y, turn, size } of planCountryside(land, sites)) {
    const paint = PAINT[kind] ?? PLAIN;
    const matrix = new Matrix4()
      .makeRotationY(turn)
      .scale(new Vector3(size, size, size))
      .setPosition(x, land.heightAt(x, y) - 0.1, y);
    const color = displayColor(paint[(random() * paint.length) | 0]).multiplyScalar(0.93 + random() * 0.1);
    const list = placed.get(kind);
    if (list) list.push({ matrix, color });
    else placed.set(kind, [{ matrix, color }]);
  }
  const group = new Group();
  const layers = [...placed].map(([kind, items]) => {
    const model = ruralModel(kind);
    const shadow = SHADOWLESS.includes(kind) ? undefined : materials.shadow;
    const layer = new ChunkedInstances(items, { near: model, far: model, material: materials.car, shadow, chunk: 140 }); // prettier-ignore
    group.add(layer.group);
    return { layer, range: RANGE[kind] ?? FARTHEST };
  });
  return {
    group,
    update: (camera: Vector3, shadows: boolean) =>
      layers.forEach(({ layer, range }) => layer.update(camera, range, range, shadows)),
  };
}
