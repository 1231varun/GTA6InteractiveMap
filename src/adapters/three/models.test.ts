import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { VehicleKind } from '../../data/fleet';
import { HIGH, LIGHT } from './quality';
import { distantVehicle, vehicleModel } from './vehicles';
import { treeModels } from './vegetation';

/** The share of a model's upper surface whose normals point down, weighed by area. Anything built inside out shows here. */
function wrongWayUp(geometry: BufferGeometry, middle: number) {
  const { position, normal } = geometry.attributes;
  let [wrong, all] = [0, 0];
  for (let i = 0; i < position.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k));
    const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    const outwards = a.clone().add(b).add(c).divideScalar(3).setX(0);
    outwards.y -= middle;
    const n = new Vector3().fromBufferAttribute(normal, i).setX(0);
    if (n.length() < 0.5 || outwards.y < 0.01) continue;
    all += area;
    if (n.dot(outwards) < 0) wrong += area;
  }
  return wrong / all;
}

describe('models', () => {
  it('builds every vehicle the right way out, so its paint reflects the sky and not the road', () => {
    for (const kind of ['sedan', 'hatch', 'suv', 'pickup', 'van', 'bus', 'truck'] as VehicleKind[]) {
      expect(wrongWayUp(vehicleModel(kind), 0.05), kind).toBeLessThan(0.2);
      expect(distantVehicle(kind).attributes.position.count).toBeLessThan(vehicleModel(kind).attributes.position.count); // prettier-ignore
    }
  });

  it('keeps every tree light enough for a forest, and far ones far lighter', () => {
    for (const quality of [HIGH, LIGHT])
      for (const [near, far] of Object.values(treeModels(quality))) {
        expect(near.attributes.position.count / 3).toBeLessThan(2200);
        expect(far.attributes.position.count / 3).toBeLessThan(110);
      }
  });
});
