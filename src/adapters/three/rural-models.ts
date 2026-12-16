import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, type BufferGeometry } from 'three';
import type { RuralKind } from '../../domain/countryside';
import { box, gable, merge, part } from './geometry-kit';

/* Original designs for the country, in map units. Their front faces +z. */

const WOOD = '#9a7a5c';
const PALE = '#ece5d8';
const TIN = '#b4bcc0';
const DARK = '#4f565e';
const RUST = '#b5624a';

const tube = (
  r0: number,
  r1: number,
  h: number,
  x: number,
  y: number,
  z: number,
  color: string,
  sides = 12,
) => part(new CylinderGeometry(r0, r1, h, sides).translate(x, y + h / 2, z), color);
const cone = (r: number, h: number, x: number, y: number, z: number, color: string, sides = 12) =>
  part(new ConeGeometry(r, h, sides).translate(x, y + h / 2, z), color);
const legs = (w: number, d: number, h: number, color: string, thick = 0.07) =>
  [-1, 1].flatMap((a) => [-1, 1].map((b) => box(thick, h, thick, (a * w) / 2, 0, (b * d) / 2, color)));
/** A beam between two points in the same x plane or z plane. */
const beam = (from: [number, number, number], to: [number, number, number], thick: number, color: string) => {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(dx, dy, dz);
  const g = new BoxGeometry(thick, length, thick);
  g.rotateX(Math.atan2(dz, Math.hypot(dx, dy)));
  g.rotateZ(-Math.atan2(dx, dy));
  return part(g.translate(from[0] + dx / 2, from[1] + dy / 2, from[2] + dz / 2), color);
};

const MODELS: Record<RuralKind, () => BufferGeometry[]> = {
  house: () => [
    box(1.7, 0.75, 1.15, 0, 0, 0, '#ffffff'), gable(1.35, 0.55, 1.9, 0.75, '#7c7f88').rotateY(Math.PI / 2), box(1.1, 0.05, 0.4, 0, 0.6, 0.74, PALE),
    ...[-0.5, 0.5].map((x) => box(0.06, 0.6, 0.06, x, 0, 0.9, PALE)), box(1.15, 0.07, 0.42, 0, 0, 0.74, '#cbbb9f'), box(0.2, 0.42, 0.03, 0, 0.06, 0.585, RUST),
    ...[-0.5, 0.5].map((x) => box(0.28, 0.26, 0.03, x, 0.25, 0.585, DARK)), box(0.17, 0.7, 0.17, -0.5, 0.75, -0.2, '#a9705a'), box(0.62, 0.45, 0.8, 1.12, 0, -0.1, PALE), box(0.7, 0.05, 0.9, 1.12, 0.45, -0.1, '#7c7f88'),
  ],
  trailer: () => [
    box(1.7, 0.5, 0.68, 0, 0.14, 0, '#ffffff'), box(1.76, 0.05, 0.74, 0, 0.64, 0, TIN), box(1.72, 0.07, 0.7, 0, 0.3, 0, '#8fb3b5'), box(0.17, 0.36, 0.03, 0.25, 0.16, 0.345, DARK),
    ...[-0.5, 0.62].map((x) => box(0.3, 0.17, 0.03, x, 0.36, 0.345, DARK)), box(0.7, 0.03, 0.45, 0.2, 0.56, 0.56, '#d9a45e'), ...[-0.12, 0.52].map((x) => box(0.03, 0.56, 0.03, x, 0, 0.76, PALE)), box(0.4, 0.1, 0.25, 0.25, 0, 0.47, WOOD),
  ],
  barn: () => [
    box(1.9, 1.05, 2.8, 0, 0, 0, RUST), gable(1.5, 0.55, 2.95, 1.35, '#8d9499'), box(1.98, 0.32, 2.95, 0, 1.04, 0, '#99a0a5'), box(0.95, 0.85, 0.04, 0, 0, 1.41, PALE), box(0.83, 0.75, 0.05, 0, 0, 1.415, '#8f4a38'),
    beam([-0.4, 0.04, 1.45], [0.4, 0.72, 1.45], 0.05, PALE), beam([0.4, 0.04, 1.45], [-0.4, 0.72, 1.45], 0.05, PALE), box(0.34, 0.3, 0.05, 0, 1.42, 1.46, DARK), box(0.3, 0.26, 0.3, 0, 1.86, 0, PALE), cone(0.26, 0.22, 0, 2.1, 0, '#8d9499', 4),
  ],
  silo: () => [
    tube(0.52, 0.52, 2.3, 0, 0, 0, TIN, 16), part(new SphereGeometry(0.52, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 2.3, 0), '#dfe4e5'), ...[0.5, 1, 1.5, 2].map((y) => tube(0.54, 0.54, 0.035, 0, y, 0, '#8e979b', 16)), box(0.1, 2.3, 0.07, 0, 0, 0.54, DARK),
  ],
  cabin: () => [
    box(1.3, 0.62, 1, 0, 0, 0, WOOD), gable(1.3, 0.62, 1.6, 0.62, '#5c5048').rotateY(Math.PI / 2), box(1.3, 0.06, 0.42, 0, 0, 0.7, '#b59a78'), box(1.4, 0.04, 0.45, 0, 0.56, 0.72, '#5c5048'),
    ...[-0.58, 0.58].map((x) => box(0.06, 0.56, 0.06, x, 0, 0.88, WOOD)), box(0.22, 0.42, 0.03, 0.2, 0.06, 0.51, '#5b4536'), box(0.26, 0.22, 0.03, -0.3, 0.26, 0.51, '#f0cf86'), box(0.22, 1.25, 0.22, 0.45, 0, -0.5, '#8d867c'),
  ],
  stilts: () => [
    ...legs(1.3, 1.15, 0.62, WOOD, 0.09), box(1.75, 0.06, 1.75, 0, 0.6, 0.15, '#b59a78'), box(1.15, 0.55, 0.95, 0, 0.66, -0.1, '#ffffff'), gable(1.2, 0.42, 1.4, 1.21, TIN).rotateY(Math.PI / 2).translate(0, 0, -0.1),
    ...[-0.85, 0.85].map((x) => box(0.04, 0.24, 1.7, x, 0.66, 0.15, PALE)), box(1.7, 0.24, 0.04, 0, 0.66, 1.0, PALE), beam([0.6, 0.02, 1.75], [0.6, 0.6, 1.02], 0.16, WOOD), box(0.2, 0.4, 0.03, 0, 0.66, 0.385, DARK), box(0.24, 0.02, 1.4, -0.5, 0.1, 1.7, WOOD),
  ],
  fuel: () => [
    box(2.5, 0.16, 1.35, 0, 1.05, 0.35, '#f4efe6'), box(2.54, 0.07, 1.39, 0, 1.08, 0.35, '#e2694c'), ...[-0.85, 0.85].map((x) => box(0.1, 1.05, 0.1, x, 0, 0.35, PALE)),
    ...[-0.5, 0.5].flatMap((x) => [box(0.17, 0.4, 0.14, x, 0.05, 0.35, '#e2694c'), box(0.5, 0.05, 0.34, x, 0, 0.35, '#cfc8bb')]), box(2, 0.75, 0.8, 0, 0, -1.1, '#ffffff'), box(2.08, 0.14, 0.88, 0, 0.75, -1.1, '#e2694c'), box(1.5, 0.42, 0.03, 0, 0.1, -0.69, '#6b8792'),
    box(0.09, 1.9, 0.09, 1.7, 0, 1, TIN), box(0.62, 0.5, 0.12, 1.7, 1.6, 1, '#f4efe6'), box(0.5, 0.16, 0.14, 1.7, 1.85, 1, '#e2694c'),
  ],
  store: () => [
    box(1.9, 0.82, 1.2, 0, 0, 0, '#ffffff'), box(1.98, 0.34, 0.1, 0, 0.75, 0.6, '#5fa39c'), box(1.9, 0.05, 0.42, 0, 0.62, 0.8, '#e0b76a'), box(1.3, 0.4, 0.03, 0.15, 0.1, 0.61, '#54636c'), box(0.2, 0.46, 0.03, -0.7, 0.02, 0.61, RUST), box(0.4, 0.18, 0.4, 0.4, 0.82, -0.2, TIN), ...[-0.85, 0.85].map((x) => box(0.05, 0.62, 0.05, x, 0, 0.98, PALE)),
  ],
  tower: () => [
    ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return beam([Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85], [Math.cos(a) * 0.55, 3.1, Math.sin(a) * 0.55], 0.08, TIN); }),
    tube(0.12, 0.12, 3.1, 0, 0, 0, TIN), tube(0.95, 0.8, 0.25, 0, 3, 0, '#d8e0e2', 20), tube(0.95, 0.95, 0.7, 0, 3.25, 0, '#eaf0f0', 20), tube(0.97, 0.97, 0.16, 0, 3.5, 0, '#6fb3bd', 20), cone(0.97, 0.45, 0, 3.95, 0, '#d8e0e2', 20), tube(1.08, 1.08, 0.04, 0, 3.02, 0, DARK, 20),
  ],
  mast: () => [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => beam([a * 0.42, 0, b * 0.42], [a * 0.06, 6.4, b * 0.06], 0.06, '#d9d3c8')), ...[1, 2.1, 3.2, 4.3, 5.4].map((y, i) => box(0.82 - i * 0.14, 0.05, 0.82 - i * 0.14, 0, y, 0, i % 2 ? '#e2694c' : '#f4efe6')),
    tube(0.02, 0.03, 1.3, 0, 6.4, 0, '#e2694c', 5), part(new CylinderGeometry(0.26, 0.1, 0.12, 12).rotateX(Math.PI / 2).translate(0, 4.7, 0.3), PALE), box(0.8, 0.5, 0.6, 1.1, 0, 0, PALE),
  ],
  windpump: () => [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => beam([a * 0.4, 0, b * 0.4], [a * 0.05, 2.6, b * 0.05], 0.05, TIN)), ...[0.8, 1.6].map((y) => box(0.66 - y * 0.2, 0.04, 0.66 - y * 0.2, 0, y, 0, TIN)),
    ...Array.from({ length: 10 }, (_, i) => part(new BoxGeometry(0.13, 0.5, 0.02).translate(0, 0.36, 0).rotateZ((i / 10) * Math.PI * 2).translate(0, 2.62, 0.16), '#dfe4e5')), box(0.02, 0.28, 0.5, 0, 2.5, -0.35, RUST), tube(0.5, 0.5, 0.2, 0.9, 0, 0.2, '#8e979b', 14),
  ],
  bales: () => [[-0.5, 0], [0.15, 0.5], [0.45, -0.35], [-0.15, -0.6]].map(([x, z], i) => part(new CylinderGeometry(0.24, 0.24, 0.4, 12).rotateZ(Math.PI / 2).rotateY(i * 0.7).translate(x, 0.24, z), i % 2 ? '#dcbf72' : '#cfae5e')),
  greenhouse: () => [
    ...[-0.75, 0.75].flatMap((x) => [part(new CylinderGeometry(0.62, 0.62, 2.6, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(x, 0.05, 0), '#d8e9e6'), ...[-1.2, -0.4, 0.4, 1.2].map((z) => part(new CylinderGeometry(0.64, 0.64, 0.05, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(x, 0.05, z), '#ffffff'))]),
  ],
  jetty: () => [
    box(0.42, 0.06, 3, 0, 0.22, 1.2, '#b59a78'), box(1.3, 0.06, 0.42, 0, 0.22, 2.6, '#b59a78'), ...[0, 0.9, 1.8, 2.6].flatMap((z) => [-0.2, 0.2].map((x) => box(0.06, 0.55, 0.06, x, -0.1, z, WOOD))), ...[-0.6, 0.6].map((x) => box(0.06, 0.55, 0.06, x, -0.1, 2.75, WOOD)),
    box(0.3, 0.12, 0.85, 0.62, 0.02, 1.7, '#f4f1ea'), box(0.2, 0.03, 0.65, 0.62, 0.13, 1.7, '#5f8fa3'),
  ],
  boat: () => [
    box(0.5, 0.2, 1.2, 0, 0, -0.1, '#f7f4ee'), part(new ConeGeometry(0.354, 0.55, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.4, 1).translate(0, 0.1, 0.77), '#f7f4ee'), box(0.52, 0.04, 1.22, 0, 0.12, -0.1, '#ffffff'), box(0.4, 0.02, 0.9, 0, 0.2, -0.15, '#c9a878'),
    box(0.34, 0.2, 0.42, 0, 0.2, 0.1, '#eef2f2'), box(0.36, 0.1, 0.36, 0, 0.28, 0.12, '#4c6675'), box(0.4, 0.03, 0.5, 0, 0.42, 0.05, '#ffffff'), box(0.16, 0.18, 0.12, 0, 0.1, -0.76, DARK),
  ],
  pole: () => [box(0.05, 1.5, 0.05, 0, 0, 0, '#7b6653'), box(0.62, 0.05, 0.05, 0, 1.32, 0, '#7b6653'), ...[-0.26, 0, 0.26].map((x) => box(0.03, 0.06, 0.03, x, 1.37, 0, '#dfe8e6'))],
}; // prettier-ignore

export const ruralModel = (kind: RuralKind) => merge(MODELS[kind]());
