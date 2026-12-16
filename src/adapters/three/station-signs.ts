import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { box, merge, part } from './geometry-kit';

export type SignKind = 'police' | 'hospital' | 'fire' | 'dealer' | 'club';

/* Signs that stand on a roof and turn slowly, so a station can be told from any side. In metres. */

const SIZE = 4.6;
const plate = (points: [number, number][], depth: number, color: string, kind = 1) => {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x * SIZE, y * SIZE)));
  return part(new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), color, kind); // prettier-ignore
};
const round = (r: number, sides = 28): [number, number][] =>
  Array.from({ length: sides }, (_, i) => [Math.cos((i / sides) * Math.PI * 2) * r, Math.sin((i / sides) * Math.PI * 2) * r]); // prettier-ignore
const star = (outer: number, inner: number, points = 5): [number, number][] =>
  Array.from({ length: points * 2 }, (_, i) => {
    const [r, angle] = [i % 2 ? inner : outer, (i / points) * Math.PI + Math.PI / 2];
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });
const SHIELD: [number, number][] = [[0, 1], [0.42, 0.78], [0.86, 0.74], [0.84, 0.1], [0.62, -0.48], [0, -1], [-0.62, -0.48], [-0.84, 0.1], [-0.86, 0.74], [-0.42, 0.78]]; // prettier-ignore
const CROSS: [number, number][] = [[-0.2, 0.64], [0.2, 0.64], [0.2, 0.2], [0.64, 0.2], [0.64, -0.2], [0.2, -0.2], [0.2, -0.64], [-0.2, -0.64], [-0.2, -0.2], [-0.64, -0.2], [-0.64, 0.2], [-0.2, 0.2]]; // prettier-ignore
const FLAME: [number, number][] = [[0.02, 0.74], [0.3, 0.32], [0.36, 0.04], [0.5, 0.2], [0.52, -0.24], [0.28, -0.6], [0, -0.68], [-0.3, -0.6], [-0.52, -0.2], [-0.4, 0.16], [-0.2, 0.02], [-0.14, 0.4]]; // prettier-ignore
const CAR: [number, number][] = [[-0.72, -0.26], [-0.7, 0.04], [-0.44, 0.1], [-0.24, 0.38], [0.26, 0.38], [0.46, 0.1], [0.7, 0.04], [0.72, -0.26]]; // prettier-ignore
const GLASS: [number, number][] = [[-0.56, 0.56], [0.56, 0.56], [0.06, -0.06], [0.06, -0.5], [0.34, -0.6], [-0.34, -0.6], [-0.06, -0.5], [-0.06, -0.06]]; // prettier-ignore

export function signModel(kind: SignKind) {
  const pole = box(0.5, 6, 0.5, 0, 0, 0, '#8b939b');
  const lift = 6 + SIZE;
  const face = {
    police: [plate(SHIELD, 0.8, '#2f6fe0'), plate(star(0.5, 0.22), 1.2, '#ffffff')],
    hospital: [plate(round(0.96), 0.8, '#ffffff'), plate(CROSS, 1.2, '#e23b3b')],
    fire: [plate(round(0.96), 0.8, '#df3f2c'), plate(FLAME, 1.2, '#ffd34d')],
    dealer: [
      plate([[-1.1, 0.66], [1.1, 0.66], [1.1, -0.66], [-1.1, -0.66]], 0.8, '#ff8a3c'),
      plate(CAR, 1.2, '#ffffff'),
      ...[-0.4, 0.4].map((x) => plate(round(0.17, 14).map(([a, b]): [number, number] => [a + x, b - 0.28]), 1.4, '#2a2f3a', 0)),
    ],
    club: [plate(round(0.96), 0.7, '#3a1760', 0), plate(GLASS, 1.1, '#ff4fa3'), plate(star(0.24, 0.1).map(([a, b]): [number, number] => [a + 0.5, b + 0.5]), 1.2, '#5fe3ff')],
  }[kind]; // prettier-ignore
  return merge([pole, ...face.map((g) => g.translate(0, lift, 0))]);
}
