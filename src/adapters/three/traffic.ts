import { CylinderGeometry, InstancedMesh, Matrix4 } from 'three';
import { createRandom } from '../../domain/geometry';
import type { Landform } from '../../domain/landform';
import { box, merge, part } from './geometry-kit';
import type { Materials } from './materials';
import { displayColor } from './palette';

const PAINT = ['#f4efe6', '#2f3b4a', '#e2574c', '#58a6b8', '#f0b64f', '#9aa3a8', '#6f8f5a', '#d98b6a'];

const carModel = () =>
  merge([
    box(0.46, 0.085, 0.2, 0, 0.04, 0),
    box(0.4, 0.04, 0.19, 0, 0.12, 0),
    box(0.22, 0.075, 0.17, -0.03, 0.155, 0, '#3b4654'),
    box(0.17, 0.012, 0.16, -0.03, 0.23, 0),
    ...[-0.14, 0.14].flatMap((x) => [-0.1, 0.1].map((z) => part(new CylinderGeometry(0.042, 0.042, 0.03, 10).rotateX(Math.PI / 2).translate(x, 0.042, z), '#23262b'))),
    ...[-0.07, 0.07].flatMap((z) => [box(0.015, 0.03, 0.04, 0.232, 0.075, z, '#fff6d8'), box(0.015, 0.03, 0.04, -0.232, 0.075, z, '#ff5a48')]),
  ]); // prettier-ignore

/** Cars that keep to their side of the highways and main roads. */
export function createTraffic(land: Landform, count: number, materials: Materials) {
  const random = createRandom(12);
  const routes = land.roads.filter((r) => r.roadClass < 2 && r.deck.length > 14);
  const weight = (r: (typeof routes)[number]) => (r.deck.length - 1) * (r.roadClass ? 1 : 2);
  const total = routes.reduce((sum, r) => sum + weight(r), 0);
  const cars = Array.from({ length: count }, () => {
    let t = random() * total;
    const route = routes.find((r) => (t -= weight(r)) < 0) ?? routes[0];
    const onHighway = route.roadClass === 0;
    return {
      deck: route.deck,
      at: random() * (route.deck.length - 1),
      direction: random() < 0.5 ? 1 : -1,
      speed: (onHighway ? 3.6 : 2) * (0.8 + random() * 0.5),
      lane: onHighway ? (random() < 0.5 ? 0.35 : 0.71) : 0.22,
    };
  });
  const mesh = new InstancedMesh(carModel(), materials.car, count);
  mesh.frustumCulled = false;
  cars.forEach((_, i) => mesh.setColorAt(i, displayColor(PAINT[(random() * PAINT.length) | 0])));
  const matrix = new Matrix4();
  return {
    mesh,
    move(seconds: number) {
      cars.forEach((car, i) => {
        const last = car.deck.length - 1;
        car.at = (car.at + car.speed * car.direction * seconds + last) % last;
        const k = Math.min(last - 1, Math.floor(car.at));
        const f = car.at - k;
        const [ax, ay, ah] = car.deck[k];
        const [bx, by, bh] = car.deck[k + 1];
        const dx = bx - ax;
        const dy = by - ay;
        const side = (car.lane * car.direction) / (Math.hypot(dx, dy) || 1);
        matrix
          .makeRotationY(Math.atan2(-dy * car.direction, dx * car.direction))
          .setPosition(ax + dx * f - dy * side, ah + (bh - ah) * f + 0.08, ay + dy * f + dx * side);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
