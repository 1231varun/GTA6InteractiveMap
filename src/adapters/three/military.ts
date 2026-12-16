import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, SphereGeometry } from 'three';
import type { Equipment } from '../../data/airbase';
import { box, merge, part } from './geometry-kit';

/* Parked military equipment, in metres and facing +z. Simple shapes of our own, not copies of real or in-game ones. */

const GREY = '#8d979f';
const PALE = '#a9b2b8';
const SAND = '#b5a888';
const OLIVE = '#7a7f5c';
const BLACK = '#23272e';

/** A flat panel with some thickness, from points seen from above. */
function panel(points: [x: number, z: number][], y: number, thick: number, color: string) {
  const v: number[] = [];
  const push = (h: number, flip: boolean) => {
    for (let i = 1; i + 1 < points.length; i++) {
      const three = flip ? [points[0], points[i + 1], points[i]] : [points[0], points[i], points[i + 1]];
      for (const [x, z] of three) v.push(x, h, z);
    }
  };
  push(y + thick, false);
  push(y, true);
  points.forEach(([x, z], i) => {
    const [nx, nz] = points[(i + 1) % points.length];
    v.push(x, y, z, nx, y, nz, x, y + thick, z, x, y + thick, z, nx, y, nz, nx, y + thick, nz);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return part(g, color);
}
const mirror = (points: [number, number][]) => points.map(([x, z]): [number, number] => [-x, z]).reverse();
const along = (low: number, high: number, length: number, x: number, y: number, z: number, color: string, sides = 10) =>
  part(new CylinderGeometry(high, low, length, sides).rotateX(Math.PI / 2).translate(x, y, z), color); // prettier-ignore

const jet = () => {
  const wing: [number, number][] = [[1, 3.4], [6.4, -2.6], [6.2, -4.4], [1, -4.6]]; // prettier-ignore
  const tail: [number, number][] = [[1, -4.8], [4, -7], [3.8, -8.2], [1, -7.2]]; // prettier-ignore
  const fin = (side: number) => {
    const g = box(0.18, 3.1, 3, 0, 0, 0, PALE);
    return g.rotateZ(-0.36 * side).translate(1.7 * side, 1.9, -5.6);
  };
  return [
    along(1.05, 0.95, 9.5, 0, 1.75, -1.6, GREY, 8),
    along(0.95, 0.12, 5.6, 0, 1.75, 5.9, GREY, 8),
    box(3, 1.1, 8.6, 0, 1.1, -2.2, GREY),
    part(new SphereGeometry(0.72, 10, 8).scale(0.9, 0.8, 2.3).translate(0, 2.5, 3.6), '#e3b35a'),
    ...[wing, mirror(wing), tail, mirror(tail)].map((p) => panel(p, 1.6, 0.18, PALE)),
    fin(1),
    fin(-1),
    ...[-0.75, 0.75].map((x) => along(0.62, 0.56, 1.1, x, 1.65, -7, BLACK)),
    ...[[0, 4.6], [1.5, -2.6], [-1.5, -2.6]].map(([x, z]) => box(0.3, 1.2, 0.55, x, 0, z, BLACK)), // prettier-ignore
  ];
};
const transport = () => {
  const wing: [number, number][] = [[2, 4], [20, 0.6], [20, -1.6], [2, -2]]; // prettier-ignore
  const tail: [number, number][] = [[0.6, -14], [7.5, -16], [7.5, -17.6], [0.6, -17.2]]; // prettier-ignore
  return [
    along(2.2, 2.2, 20, 0, 3.4, 0, GREY, 16),
    along(2.2, 0.7, 4.2, 0, 3.1, 12.1, GREY, 16),
    along(0.8, 2.2, 8, 0, 3.9, -14, GREY, 16),
    ...[wing, mirror(wing)].map((p) => panel(p, 5.4, 0.5, PALE)),
    ...[tail, mirror(tail)].map((p) => panel(p, 9.6, 0.3, PALE)),
    box(0.5, 6, 4.2, 0, 4.4, -15.6, PALE),
    ...[7, 13].flatMap((x) =>
      [x, -x].flatMap((s) => [
        along(0.75, 0.6, 4, s, 5, 2.4, GREY),
        part(new CylinderGeometry(2.2, 2.2, 0.12, 14).rotateX(Math.PI / 2).translate(s, 5, 4.6), '#5c646b'),
      ]),
    ),
    box(3.6, 1.2, 7, 0, 0.2, 0, BLACK),
  ];
};
const rotor = (r: number, y: number, z: number, blades: number) =>
  Array.from({ length: blades }, (_, k) =>
    box(r * 2, 0.08, 0.42, 0, 0, 0, '#3c424a')
      .rotateY((k / blades) * Math.PI)
      .translate(0, y, z),
  );
const helicopter = () => [
  part(new SphereGeometry(1.35, 12, 10).scale(0.85, 1, 1.5).translate(0, 1.75, 1), BLACK),
  box(1.5, 1.2, 2.2, 0, 1.2, -0.8, OLIVE),
  along(0.5, 0.2, 5.4, 0, 2.1, -4.6, OLIVE),
  box(0.16, 1.8, 0.9, 0, 2, -7.1, OLIVE),
  ...[-1.1, 1.1].flatMap((x) => [box(0.12, 0.12, 4, x, 0.1, 0.4, BLACK), box(0.5, 0.5, 1.5, x * 1.25, 1.1, 0.4, GREY)]), // prettier-ignore
  box(0.2, 0.7, 0.2, 0, 2.9, 0, BLACK),
  ...rotor(4.6, 3.6, 0, 2),
];
const lifter = () => [
  along(1.5, 1.5, 11, 0, 2.6, 0, OLIVE, 12),
  part(new SphereGeometry(1.5, 12, 10).scale(1, 1, 1.4).translate(0, 2.6, 5.5), BLACK),
  along(0.6, 1.5, 4, 0, 3.1, -7.2, OLIVE, 12),
  box(1.2, 2, 2.4, 0, 3.6, -6.2, OLIVE),
  box(1.2, 1.2, 2.2, 0, 3.8, 4.6, OLIVE),
  ...rotor(7.4, 5.2, 4.6, 3),
  ...rotor(7.4, 5.9, -6.2, 3),
  ...[-1.4, 1.4].flatMap((x) => [box(0.4, 1.1, 0.8, x, 0, 3.4, BLACK), box(0.4, 1.1, 0.8, x, 0, -3.6, BLACK)]), // prettier-ignore
];
const tank = () => [
  box(3.5, 0.9, 7.2, 0, 0.9, 0, SAND),
  ...[-1.45, 1.45].map((x) => box(0.75, 1.25, 7.4, x, 0, 0, '#4a463d')),
  box(2.5, 0.8, 3.5, 0, 1.8, -0.4, '#a89c7c'),
  box(1.9, 0.4, 2.2, 0, 2.6, -0.6, '#9d9173'),
  along(0.16, 0.13, 5.2, 0, 2.2, 3.8, '#8d8268', 8),
];
const carrier = () => [
  box(2.8, 1.5, 6.6, 0, 0.75, 0, OLIVE),
  box(2.4, 0.5, 4.6, 0, 2.2, -0.4, '#6d7252'),
  box(1, 0.5, 1.2, 0, 2.7, 0.2, '#5f6447'),
  along(0.09, 0.07, 1.9, 0, 2.95, 1.4, BLACK, 6),
  ...[-2.1, -0.7, 0.8, 2.2].flatMap((z) => [-1.35, 1.35].map((x) => box(0.45, 1.15, 1.15, x, 0, z, BLACK))),
];
const truck = () => [
  box(2.5, 0.5, 7, 0, 0.9, 0, BLACK),
  box(2.5, 1.7, 1.9, 0, 1.2, 2.5, OLIVE),
  box(2.3, 0.7, 0.2, 0, 2, 3.4, BLACK),
  box(2.6, 2, 4.4, 0, 1.4, -1.2, '#8c9070'),
  ...[-2.4, -1, 2.4].flatMap((z) => [-1.15, 1.15].map((x) => box(0.4, 1, 1, x, 0, z, BLACK))),
];

export const equipmentModel = (kind: Equipment) =>
  merge({ jet, transport, helicopter, lifter, tank, carrier, truck }[kind]());

/** Six metres of fence with barbed wire on top, along x. */
export const fenceModel = () =>
  merge([
    ...[-3, 0].map((x) => box(0.16, 2.9, 0.16, x, 0, 0, '#8f979d')),
    ...[0.1, 0.8, 1.5, 2.2, 2.9].map((y) => box(6, 0.07, 0.05, 0, y, 0, '#a4acb1')),
    ...[-2, 0, 2].map((x) => box(2.6, 0.05, 0.04, 0, 0, 0, '#a4acb1').rotateZ(0.8).translate(x, 1.4, 0)),
  ]);
/** A guard booth and a barrier across the road. */
export const gateModel = () =>
  merge([
    box(3, 2.9, 3, -6.4, 0, 0, '#ddd7c9'),
    box(3.1, 0.9, 3.1, -6.4, 1.4, 0, '#3f5866'),
    box(3.7, 0.3, 3.7, -6.4, 2.9, 0, '#6b7279'),
    box(0.5, 1.2, 0.5, -4.4, 0, 0, '#e0b23e'),
    ...[0, 1, 2, 3, 4].map((k) => box(1.8, 0.25, 0.25, -3.4 + k * 1.8, 1, 0, k % 2 ? '#f5f2ea' : '#d0453c')),
    ...[0, 1, 2].flatMap((k) => [box(1.8, 0.8, 0.6, 7 + k * 2.1, 0, (k % 2) * 0.5, '#cbc5b7')]),
  ]);
