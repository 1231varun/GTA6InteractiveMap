import { ConeGeometry, Group, Matrix4, Vector3, type BufferGeometry, type Material } from 'three';
import { createRandom } from '../../domain/geometry';
import type { Fixture, StreetLife } from '../../domain/street-life';
import { boatModel, distantBoat, type BoatKind } from './boats';
import { ChunkedInstances, type Instance } from './chunked-instances';
import { box, merge, part } from './geometry-kit';
import { glowMaterial, glowModel } from './lights';
import type { Materials } from './materials';
import { displayColor } from './palette';
import { planeModel } from './planes';
import type { SharedUniforms } from './uniforms';
import { FLEET, distantVehicle, vehicleModel, type VehicleKind } from './vehicles';

/** A lamp post leaning over the road, with a head that glows at night. */
const lampModel = () =>
  merge([
    box(0.016, 0.6, 0.016, 0, 0, 0, '#8e959c'),
    box(0.17, 0.01, 0.012, 0.075, 0.595, 0, '#8e959c'),
    box(0.06, 0.014, 0.03, 0.14, 0.585, 0, '#ffe9b8', 1),
  ]);
const umbrellaModel = () =>
  merge([
    box(0.006, 0.16, 0.006, 0, 0, 0, '#f2ede2'),
    part(new ConeGeometry(0.125, 0.05, 8, 1, true).translate(0, 0.17, 0), '#ffffff'),
    ...[-1, 1].flatMap((s) => [
      box(0.14, 0.014, 0.045, 0.03, 0.012, s * 0.07, '#fbf6ea'),
      box(0.045, 0.04, 0.045, -0.045, 0.018, s * 0.07, '#fbf6ea'),
    ]),
  ]);

const matrixFor = ({ x, y, h, turn }: Fixture, scale = 1) =>
  new Matrix4()
    .makeRotationY(turn)
    .scale(new Vector3(scale, scale, scale))
    .setPosition(x, h, y);

/** Everything that stands still along the streets, on the beaches and at the piers. */
export function createStreetProps(
  { lamps, parked, moored, umbrellas, planes }: StreetLife,
  materials: Materials,
  uniforms: SharedUniforms,
  header: string,
  range: number,
) {
  const random = createRandom(77);
  const pick = <T>(list: readonly T[]) => list[(random() * list.length) | 0];
  const group = new Group();
  const layers: { layer: ChunkedInstances; reach: number }[] = [];
  const add = (
    items: Instance[],
    near: BufferGeometry,
    reach: number,
    {
      material = materials.painted,
      chunk = 60,
      far = near,
    }: { material?: Material; chunk?: number; far?: BufferGeometry } = {},
  ) => {
    // prettier-ignore
    // prettier-ignore
    if (!items.length) return;
    const layer = new ChunkedInstances(items, { near, far, material, chunk });
    layers.push({ layer, reach });
    group.add(layer.group);
  };
  const white = displayColor('#ffffff');
  add(lamps.map((f) => ({ matrix: matrixFor(f), color: white })), lampModel(), range * 0.55); // prettier-ignore
  const warm = [displayColor('#ffb765'), displayColor('#ffc27c'), displayColor('#ffdba8')];
  const pools = lamps.map((f) => {
    // The light falls under the head, which reaches out over the road.
    const [x, y] = [f.x + Math.cos(f.turn) * 0.16, f.y - Math.sin(f.turn) * 0.16];
    return { matrix: matrixFor({ ...f, x, y, h: f.h + 0.035 }, 1.7), color: pick(warm) };
  });
  add(pools, glowModel(), range * 2.4, { material: glowMaterial(uniforms, header), chunk: 90 });

  const still: VehicleKind[] = ['sedan', 'hatch', 'suv', 'pickup', 'van'];
  const total = still.reduce((sum, k) => sum + FLEET[k].share, 0);
  const cars = new Map<VehicleKind, Instance[]>(still.map((k) => [k, []]));
  for (const spot of parked) {
    let t = random() * total;
    const kind = still.find((k) => (t -= FLEET[k].share) < 0) ?? 'sedan';
    cars.get(kind)!.push({ matrix: matrixFor(spot), color: displayColor(pick(FLEET[kind].paint)) });
  }
  for (const [kind, items] of cars)
    add(items, vehicleModel(kind), range * 0.62, {
      material: materials.still,
      chunk: 30,
      far: distantVehicle(kind),
    });

  const boats = new Map<BoatKind, Instance[]>([['speedboat', []], ['cruiser', []], ['sailboat', []]]); // prettier-ignore
  const hulls = ['#ffffff', '#ffffff', '#f6efe2', '#cfe4ea', '#e98aa2', '#5f7fb0'];
  for (const spot of moored) {
    const roll = random();
    const kind: BoatKind = roll < 0.5 ? 'speedboat' : roll < 0.78 ? 'sailboat' : 'cruiser';
    boats
      .get(kind)!
      .push({ matrix: matrixFor(spot, 0.85 + random() * 0.3), color: displayColor(pick(hulls)) });
  }
  for (const [kind, items] of boats) add(items, boatModel(kind), range * 1.2, { far: distantBoat(kind) });

  const cloth = ['#ef7f9b', '#f6b45a', '#58b6b4', '#f7f2e8', '#6f86c8', '#f0d36a'];
  add(umbrellas.map((f) => ({ matrix: matrixFor(f), color: displayColor(pick(cloth)) })), umbrellaModel(), range * 0.5); // prettier-ignore
  add(planes.map((f) => ({ matrix: matrixFor(f, 1.15), color: white })), planeModel(), 900); // prettier-ignore

  return {
    group,
    counts: { lamps: lamps.length, parked: parked.length, moored: moored.length, umbrellas: umbrellas.length, planes: planes.length }, // prettier-ignore
    update: (camera: Vector3) =>
      layers.forEach(({ layer, reach }) => layer.update(camera, Math.min(range * 0.14, reach), reach, false)),
  };
}
