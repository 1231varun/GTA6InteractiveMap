import { BoxGeometry, ConeGeometry, CylinderGeometry, type BufferGeometry } from 'three';
import { box, gable, merge, part } from './geometry-kit';

/* Original building designs on a unit footprint and unit height, stretched to fit each lot.
   Surface kinds: 0 wall with windows, 1 trim, 2 glass facade, 3 pool. */

const TRIM = '#e9e2d6';
const DARK = '#6d7178';
const METAL = '#a9b0b4';
const floors = (n: number, w: number, d: number, from = 0, to = 1, color = TRIM) =>
  Array.from({ length: n }, (_, i) =>
    box(w, 0.006, d, 0, from + ((to - from) * (i + 1)) / (n + 1), 0, color, 1),
  );
const plant = (y: number, scale = 1) => [
  box(0.3 * scale, 0.035, 0.22 * scale, -0.12 * scale, y, 0.1 * scale, METAL, 1),
  box(0.16 * scale, 0.025, 0.2 * scale, 0.2 * scale, y, -0.12 * scale, DARK, 1),
  part(
    new CylinderGeometry(0.05 * scale, 0.05 * scale, 0.04, 10).translate(0.18 * scale, y + 0.02, 0.2 * scale),
    METAL,
    1,
  ),
];
const parapet = (w: number, d: number, y: number, color = TRIM) => [
  box(w, 0.018, 0.025, 0, y, d / 2 - 0.012, color, 1),
  box(w, 0.018, 0.025, 0, y, -d / 2 + 0.012, color, 1),
  box(0.025, 0.018, d, w / 2 - 0.012, y, 0, color, 1),
  box(0.025, 0.018, d, -w / 2 + 0.012, y, 0, color, 1),
];

const MODELS = {
  /** Glass tower with fins and a lit crown. */
  glassTower: () => [
    box(0.98, 0.05, 0.98, 0, 0, 0, TRIM, 1), box(0.86, 0.9, 0.86, 0, 0.05, 0, '#9db8c4', 2),
    ...[-0.43, -0.14, 0.14, 0.43].flatMap((x) => [box(0.025, 0.93, 0.03, x, 0.05, 0.44, TRIM, 1), box(0.025, 0.93, 0.03, x, 0.05, -0.44, TRIM, 1), box(0.03, 0.93, 0.025, 0.44, 0.05, x, TRIM, 1), box(0.03, 0.93, 0.025, -0.44, 0.05, x, TRIM, 1)]),
    ...floors(8, 0.885, 0.885, 0.05, 0.95), ...parapet(0.9, 0.9, 0.95), ...plant(0.955, 1.2), box(0.012, 0.12, 0.012, 0, 0.98, 0, METAL, 1),
  ],
  /** Tiers that step back as it rises. */
  steppedTower: () => [
    box(0.98, 0.46, 0.98, 0, 0, 0), box(0.78, 0.28, 0.78, 0, 0.46, 0), box(0.56, 0.17, 0.56, 0, 0.74, 0), box(0.32, 0.06, 0.32, 0, 0.91, 0, TRIM, 1),
    part(new ConeGeometry(0.16, 0.09, 8).translate(0, 1.015, 0), TRIM, 1),
    ...parapet(0.98, 0.98, 0.46), ...parapet(0.78, 0.78, 0.74), ...parapet(0.56, 0.56, 0.91),
    ...[-0.33, 0, 0.33].flatMap((x) => [box(0.05, 0.46, 0.02, x, 0, 0.5, TRIM, 1), box(0.05, 0.46, 0.02, x, 0, -0.5, TRIM, 1), box(0.02, 0.46, 0.05, 0.5, 0, x, TRIM, 1), box(0.02, 0.46, 0.05, -0.5, 0, x, TRIM, 1)]),
  ],
  /** Round tower ringed with balconies. */
  roundTower: () => [
    part(new CylinderGeometry(0.44, 0.44, 0.94, 28).translate(0, 0.47, 0), '#a9c3c8', 2),
    ...Array.from({ length: 14 }, (_, i) => part(new CylinderGeometry(0.49, 0.49, 0.009, 28).translate(0, 0.06 + i * 0.065, 0), TRIM, 1)),
    part(new CylinderGeometry(0.3, 0.34, 0.06, 20).translate(0, 0.97, 0), TRIM, 1), box(0.95, 0.035, 0.95, 0, 0, 0, TRIM, 1),
  ],
  /** Apartment block with deep balconies front and back. */
  balconies: () => [
    box(0.94, 0.95, 0.66, 0, 0, 0), ...parapet(0.94, 0.66, 0.95), ...plant(0.955, 0.8),
    ...Array.from({ length: 9 }, (_, i) => 0.1 + i * 0.095).flatMap((y) => [1, -1].flatMap((s) => [box(0.88, 0.008, 0.14, 0, y, s * 0.39, TRIM, 1), box(0.88, 0.028, 0.012, 0, y + 0.008, s * 0.455, '#cfdcde', 1)])),
    ...[-0.44, -0.15, 0.15, 0.44].flatMap((x) => [box(0.018, 0.86, 0.14, x, 0.08, 0.39, TRIM, 1), box(0.018, 0.86, 0.14, x, 0.08, -0.39, TRIM, 1)]),
  ],
  /** Seaside block with rounded corners and a central fin. */
  seaside: () => [
    box(0.72, 0.86, 0.9, 0, 0, 0), part(new CylinderGeometry(0.18, 0.18, 0.86, 14).translate(0.34, 0.43, 0.27), '#ffffff', 0), part(new CylinderGeometry(0.18, 0.18, 0.86, 14).translate(-0.34, 0.43, 0.27), '#ffffff', 0),
    box(0.98, 0.86, 0.6, 0, 0, -0.14), box(0.16, 1.02, 0.08, 0, 0, 0.47, TRIM, 1), box(0.06, 0.9, 0.1, 0, 0.12, 0.5, '#f2a98c', 1),
    ...[0.24, 0.45, 0.66].flatMap((y) => [box(0.9, 0.016, 0.06, 0, y, 0.46, '#f7d6c2', 1), box(1.02, 0.012, 0.64, 0, y, -0.14, TRIM, 1)]), ...plant(0.865, 0.9),
  ],
  /** Plain mid-rise with a cornice and roof equipment. */
  midrise: () => [
    box(0.94, 0.94, 0.94, 0, 0, 0), box(1, 0.03, 1, 0, 0.94, 0, TRIM, 1), box(0.97, 0.02, 0.97, 0, 0.16, 0, TRIM, 1), box(0.42, 0.015, 0.14, 0, 0.13, 0.52, DARK, 1),
    ...plant(0.97), box(0.12, 0.09, 0.12, -0.3, 0.97, -0.28, '#b7a58f', 1), part(new ConeGeometry(0.1, 0.04, 8).translate(-0.3, 1.08, -0.28), DARK, 1),
  ],
  /** Workshop with roof lights and roller doors. */
  warehouse: () => [
    box(0.98, 0.72, 0.96, 0, 0, 0, '#ffffff', 1), ...[-0.33, 0, 0.33].map((x) => gable(0.32, 0.22, 0.95, 0.72, METAL, 1).translate(x, 0, 0)),
    ...[-0.3, 0.02, 0.34].flatMap((x) => [box(0.22, 0.46, 0.01, x, 0, 0.485, DARK, 1), box(0.22, 0.012, 0.016, x, 0.23, 0.487, TRIM, 1)]), box(1, 0.03, 0.98, 0, 0.7, 0, DARK, 1),
  ],
  /** Two-wing house with a pool. */
  villa: () => [
    box(0.54, 0.62, 0.5, -0.18, 0, -0.18), box(0.4, 0.4, 0.4, 0.24, 0, -0.22),
    part(new ConeGeometry(0.42, 0.34, 4).rotateY(Math.PI / 4).translate(-0.18, 0.79, -0.18), '#c9795c', 1), part(new ConeGeometry(0.32, 0.26, 4).rotateY(Math.PI / 4).translate(0.24, 0.53, -0.22), '#c9795c', 1),
    box(0.46, 0.04, 0.34, 0.16, 0, 0.25, '#eadfcc', 1), box(0.32, 0.045, 0.2, 0.16, 0, 0.25, '#63cbd6', 3), box(0.2, 0.3, 0.02, 0.26, 0, -0.01, DARK, 1), box(0.08, 0.2, 0.08, -0.32, 0.72, -0.28, TRIM, 1),
  ],
  /** Small house with a porch. */
  bungalow: () => [
    box(0.72, 0.5, 0.62, 0, 0, -0.06), gable(0.84, 0.36, 0.72, 0.5, '#8d8f96', 1).translate(0, 0, -0.06), box(0.62, 0.025, 0.2, 0, 0.42, 0.34, TRIM, 1),
    ...[-0.28, 0.28].map((x) => box(0.03, 0.42, 0.03, x, 0, 0.42, TRIM, 1)), box(0.64, 0.04, 0.22, 0, 0, 0.34, '#d8c9b2', 1), box(0.09, 0.3, 0.09, 0.22, 0.62, -0.2, '#b1705a', 1), box(0.14, 0.34, 0.015, 0, 0.03, 0.256, '#a8604a', 1),
  ],
  /** Row of small stores under awnings. */
  shopRow: () => [
    box(0.98, 0.8, 0.8, 0, 0, -0.08), box(1, 0.12, 0.82, 0, 0.78, -0.08, TRIM, 1), ...plant(0.9, 0.7),
    ...(['#e2836a', '#5fb3ac', '#e8b65c'] as const).flatMap((color, i) => { const x = -0.32 + i * 0.32; return [box(0.28, 0.03, 0.18, x, 0.44, 0.4, color, 1), box(0.26, 0.36, 0.01, x, 0.05, 0.325, '#54636c', 1), box(0.24, 0.1, 0.015, x, 0.6, 0.33, color, 1)]; }),
  ],
} satisfies Record<string, () => BufferGeometry[]>; // prettier-ignore

export type BuildingModel = keyof typeof MODELS;
export const BUILDING_MODELS = Object.keys(MODELS) as BuildingModel[];
export const buildingModel = (name: BuildingModel) => merge(MODELS[name]());
/** Stand-in for distant buildings. */
export const plainBuilding = () => part(new BoxGeometry(0.92, 0.95, 0.92).translate(0, 0.475, 0), '#ffffff');
