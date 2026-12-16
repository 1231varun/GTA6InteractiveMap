import { CylinderGeometry, type BufferGeometry } from 'three';
import type { RoofThing } from '../world/plan-city';
import { box, merge, part } from './geometry-kit';

const DARK = '#59616b';
const METAL = '#c3cad0';
const round = (r: number, h: number, x: number, y: number, z: number, color: string, sides = 10) =>
  part(new CylinderGeometry(r, r, h, sides).translate(x, y + h / 2, z), color);

/** Things found on flat roofs. Sizes are in map units, where 0.0725 is a metre. */
const MODELS: Record<RoofThing, () => BufferGeometry[]> = {
  cooler: () => [box(0.17, 0.11, 0.13, 0, 0.015, 0, METAL), round(0.045, 0.012, -0.035, 0.125, 0, DARK), round(0.045, 0.012, 0.045, 0.125, 0, DARK), box(0.19, 0.02, 0.15, 0, 0, 0, DARK)],
  stairs: () => [box(0.26, 0.2, 0.2, 0, 0, 0, '#e8e2d8'), box(0.28, 0.02, 0.22, 0, 0.2, 0, '#b9b4ac'), box(0.07, 0.14, 0.012, 0.05, 0, 0.102, '#5d6a74')],
  ducts: () => [box(0.42, 0.05, 0.06, 0, 0.03, 0, METAL), box(0.06, 0.05, 0.24, 0.18, 0.03, 0.1, METAL), box(0.09, 0.1, 0.09, -0.2, 0, 0, DARK)],
  tank: () => [round(0.09, 0.17, 0, 0.09, 0, '#a9856a', 12), part(new CylinderGeometry(0, 0.1, 0.06, 12).translate(0, 0.29, 0), '#7d6350'), ...[-0.05, 0.05].flatMap((x) => [-0.05, 0.05].map((z) => box(0.012, 0.1, 0.012, x, 0, z, DARK)))],
  mast: () => [box(0.014, 0.75, 0.014, 0, 0, 0, '#d9dde0'), box(0.12, 0.01, 0.01, 0, 0.5, 0, '#d9dde0'), box(0.08, 0.01, 0.01, 0, 0.6, 0, '#d9dde0'), box(0.022, 0.03, 0.022, 0, 0.75, 0, '#ff5a6a')],
  solar: () => [-0.11, 0, 0.11].flatMap((z) => [box(0.4, 0.008, 0.075, 0, 0.05, z, '#2d4468'), box(0.4, 0.04, 0.008, 0, 0, z + 0.03, METAL)]),
  skylight: () => [box(0.5, 0.035, 0.1, 0, 0, 0, '#e9eef0'), box(0.47, 0.014, 0.07, 0, 0.035, 0, '#7fb1c4')],
}; // prettier-ignore

export const roofModel = (kind: RoofThing) => merge(MODELS[kind]());
