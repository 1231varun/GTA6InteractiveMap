import { BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three'; // prettier-ignore
import type { LandmarkModel } from '../../data/landmark-sites';
import { createRandom } from '../../domain/geometry';
import { box, merge, part } from './geometry-kit';

/* Landmarks built in metres, standing on y = 0 and facing +z. Kind 1 glows at night. */

const RED = '#d8493f';
const WHITE = '#f7f4ee';
const STEEL = '#aeb6bd';
const CONCRETE = '#cfc9bd';
const DARK = '#2a2f3a';
const GLASS = '#53707f';
const LAMP = '#ff5a48';
const WARM = '#ffe2a0';

/** A round piece standing on y, narrowing from one radius to another. */
const tube = (low: number, high: number, h: number, y: number, color: string, { x = 0, z = 0, sides = 16, kind = 0, open = false } = {}) =>
  part(new CylinderGeometry(high, low, h, sides, 1, open).translate(x, y + h / 2, z), color, kind); // prettier-ignore
const ball = (r: number, y: number, color: string, { x = 0, z = 0, flat = 1, kind = 0 } = {}) =>
  part(new SphereGeometry(r, 20, 14).scale(1, flat, 1).translate(x, y, z), color, kind);

/** A straight bar between two points. */
function bar(a: readonly number[], b: readonly number[], thick: number, color: string, kind = 0) {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(dx, dy, dz);
  const g = new CylinderGeometry(thick / 2, thick / 2, length, 5, 1);
  g.translate(0, length / 2, 0);
  g.rotateX(Math.acos(dy / length));
  g.rotateY(Math.atan2(dx, dz));
  return part(g.translate(a[0], a[1], a[2]), color, kind);
}
/** Legs with crossed braces, from a wide foot to a narrow top. */
function trestle(
  height: number,
  foot: number,
  top: number,
  levels: number,
  thick: number,
  color: (level: number) => string,
  legs = 4,
) {
  // prettier-ignore
  const parts: BufferGeometry[] = [];
  const corner = (k: number, level: number) => {
    const r = foot + ((top - foot) * level) / levels;
    const angle = (k / legs) * Math.PI * 2 + Math.PI / 4;
    return [Math.cos(angle) * r, (height * level) / levels, Math.sin(angle) * r];
  };
  for (let level = 0; level < levels; level++)
    for (let k = 0; k < legs; k++) {
      const c = color(level);
      parts.push(bar(corner(k, level), corner(k, level + 1), thick, c));
      parts.push(bar(corner(k, level), corner(k + 1, level + 1), thick * 0.55, c));
      parts.push(bar(corner(k + 1, level), corner(k, level + 1), thick * 0.55, c));
      parts.push(bar(corner(k, level + 1), corner(k + 1, level + 1), thick * 0.6, c));
    }
  return parts;
}
/** A railing around a round or square deck. */
const railing = (r: number, y: number, color = STEEL, sides = 14) =>
  [0.55, 1.1].map((h) => part(new TorusGeometry(r, 0.06, 4, sides).rotateX(Math.PI / 2).translate(0, y + h, 0), color)); // prettier-ignore

function mast(height: number, sign?: string) {
  const levels = Math.max(6, Math.round(height / 13));
  const width = Math.min(2.6, 1.3 + height / 200);
  const parts = trestle(height, width, width, levels, 0.5 + height / 900, (l) => (Math.floor(l / 2) % 2 ? WHITE : RED), 3); // prettier-ignore
  // Held up by cables in three directions.
  const tiers = height > 200 ? 5 : height > 70 ? 3 : 2;
  for (let t = 1; t <= tiers; t++)
    for (let k = 0; k < 3; k++) {
      const angle = (k / 3) * Math.PI * 2 + Math.PI / 4;
      const reach = height * (t > tiers / 2 ? 0.42 : 0.24);
      const y = (height * t) / tiers - 3;
      parts.push(bar([Math.cos(angle) * width, y, Math.sin(angle) * width], [Math.cos(angle) * reach, 0, Math.sin(angle) * reach], 0.16 + height / 2500, '#8b929a')); // prettier-ignore
    }
  for (let t = 1; t <= tiers; t++) parts.push(ball(0.9 + height / 300, (height * t) / tiers, LAMP, { x: width, kind: 1 })); // prettier-ignore
  for (const [y, turn] of [[0.62, 0.4], [0.7, 2.6], [0.8, 4.2]]) // prettier-ignore
    parts.push(part(new CylinderGeometry(1.5, 1.2, 0.9, 12).rotateX(Math.PI / 2).translate(0, height * y, width + 1).rotateY(turn), WHITE)); // prettier-ignore
  parts.push(tube(0.25, 0.1, height * 0.07, height, WHITE), ball(1 + height / 260, height * 1.07, LAMP, { kind: 1 })); // prettier-ignore
  parts.push(box(9, 3.6, 6, 11, 0, 6, '#d9d4c8'), box(9.6, 0.4, 6.6, 11, 3.6, 6, '#8f9699'));
  if (sign) parts.push(box(3.4, height * 0.34, 0.8, 0, height * 0.36, width + 0.7, sign, 1));
  return parts;
}

const waterTower = (height: number) => {
  const r = height * 0.2;
  return [
    ...trestle(height * 0.68, r * 1.05, r * 0.72, 3, 0.75, () => '#c9d3d6', 6),
    tube(1.1, 1.1, height * 0.7, 0, '#c9d3d6', { sides: 10 }),
    ball(r, height * 0.7, '#dfe8ea', { flat: 0.45 }),
    tube(r, r, height * 0.17, height * 0.7, '#eef4f4', { sides: 24 }),
    part(new TorusGeometry(r * 1.06, 0.18, 5, 24).rotateX(Math.PI / 2).translate(0, height * 0.71, 0), STEEL),
    tube(r * 1.03, r * 1.03, height * 0.045, height * 0.77, '#5fa7b8', { sides: 24, open: true }),
    part(new ConeGeometry(r * 1.04, height * 0.1, 24).translate(0, height * 0.92, 0), '#dbe4e6'),
    ball(0.8, height * 0.985, LAMP, { kind: 1 }),
  ];
};

const orangeTower = (height: number) => [
  tube(2.6, 1.3, height * 0.62, 0, '#4f9a52'),
  tube(4.2, 2.6, 1.2, 0, '#417f45'),
  ball(height * 0.23, height * 0.78, '#f58a1f', { flat: 0.94 }),
  tube(0.7, 0.5, 2.2, height * 0.98, '#5d7a35', { sides: 8 }),
  part(new SphereGeometry(2.6, 10, 6).scale(1.5, 0.18, 0.7).rotateZ(0.35).translate(3.2, height * 1.02, 0), '#4f9a52'), // prettier-ignore
  box(4.6, 3.4, 0.5, 0, height * 0.7, height * 0.225, '#fff4dc'),
];

function lighthouse(height: number, band: string) {
  const [low, high] = [height * 0.1, height * 0.062];
  const body = height * 0.8;
  const bands = 6;
  const at = (t: number) => low + (high - low) * t ** 0.8;
  return [
    ...Array.from(
      { length: bands },
      (_, k) =>
      tube(at(k / bands), at((k + 1) / bands), body / bands, (body * k) / bands, k % 2 ? band : WHITE, { sides: 20 }), // prettier-ignore
    ),
    tube(low * 1.25, low * 1.15, 1.2, 0, CONCRETE),
    tube(high * 1.1, high * 1.65, 1, body, '#4b5058'),
    ...railing(high * 1.6, body + 1),
    tube(high * 0.85, high * 0.85, height * 0.085, body + 1, '#ffe9b0', { sides: 10, kind: 1 }),
    part(
      new ConeGeometry(high * 1.15, height * 0.07, 12).translate(0, body + 1 + height * 0.12, 0),
      '#b4453d',
    ),
    box(low * 0.5, 2.4, 0.4, 0, 0, low * 0.98, DARK),
  ];
}

const stairs = (height: number, flights: number, width: number, color: string) =>
  Array.from({ length: flights }, (_, k) => {
    const [y0, y1] = [(height * k) / flights, (height * (k + 1)) / flights];
    const side = k % 2 ? 1 : -1;
    return bar([width * side, y0, 2.4], [-width * side, y1, 2.4], 0.5, color);
  });
const watchtower = () => {
  const [h, wood, pale] = [13, '#7d5a3c', '#a8835a'];
  return [
    ...trestle(h, 3.9, 3.3, 3, 0.45, () => wood),
    ...stairs(h, 4, 1.8, pale),
    box(7.6, 0.35, 7.6, 0, h, 0, pale),
    ...[[-3.7, 0, 0.16, 7.4], [3.7, 0, 0.16, 7.4], [0, -3.7, 7.4, 0.16], [0, 3.7, 7.4, 0.16]].map(([x, z, w, d]) => box(w, 0.16, d, x, h + 1.25, z, wood)), // prettier-ignore
    box(5, 1.1, 5, 0, h + 0.35, 0, '#8a6a48'),
    box(4.8, 1.3, 4.8, 0, h + 1.45, 0, '#ffdf9c', 1),
    ...[[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]].map(([x, z]) => box(0.3, 1.3, 0.3, x, h + 1.45, z, wood)), // prettier-ignore
    part(new ConeGeometry(4.9, 2, 4).rotateY(Math.PI / 4).translate(0, h + 3.75, 0), '#4f5b4a'),
    bar([0, h + 4.6, 0], [0, h + 8, 0], 0.12, STEEL),
    box(3.2, 2.4, 2.6, -6.5, 0, 3, '#6f5138'),
  ];
};
const burnedTower = () => [
  ...trestle(12, 3.9, 3.3, 3, 0.5, () => '#2b2523'),
  box(7, 0.3, 4, 0.6, 12, -0.8, '#221d1b'),
  bar([-2.4, 12, -2.4], [-2.2, 15.4, -2.2], 0.3, '#2b2523'),
  bar([2.4, 12, -2.4], [1.5, 14.2, -2], 0.3, '#2b2523'),
  bar([2.4, 12, 2.4], [2.9, 13.1, 2.2], 0.3, '#2b2523'),
  bar([-2.6, 0, 6], [2.8, 0.7, 4.6], 0.4, '#1d1917'),
];

const controlTower = (height: number) => {
  const r = height > 60 ? 4.6 : 3.6;
  const cab = r * 2.1;
  return [
    tube(r * 1.5, r * 0.92, height * 0.8, 0, '#e8e4da', { sides: 20 }),
    ...[0.25, 0.45, 0.65].map((t) => tube(r * 1.34 - t * r * 0.48, r * 1.33 - t * r * 0.48, 0.8, height * 0.8 * t, '#b9c3c8', { sides: 20 })), // prettier-ignore
    tube(r * 0.95, cab, height * 0.07, height * 0.79, '#dcd7cb', { sides: 12 }),
    tube(cab * 1.04, cab * 1.04, 0.7, height * 0.86, WHITE, { sides: 12 }),
    ...railing(cab * 1.02, height * 0.865),
    tube(cab * 0.78, cab * 0.97, height * 0.075, height * 0.868, '#9fe0e6', { sides: 8, kind: 1 }),
    tube(cab * 1.06, cab * 0.95, 0.9, height * 0.943, '#f3f0e8', { sides: 8 }),
    tube(1.3, 1.1, 1.6, height * 0.954, STEEL, { sides: 10 }),
    bar([0, height * 0.96, 0], [0, height * 1.08, 0], 0.3, STEEL),
    ball(0.8, height * 1.08, LAMP, { kind: 1 }),
    box(r * 5.4, 6, r * 4, 0, 0, -r * 1.6, '#ded9cd'),
    box(r * 5.5, 1.5, r * 4.1, 0, 3.2, -r * 1.6, GLASS),
  ];
};
const radarTower = (height: number) => [
  ...trestle(height, 3.6, 2.2, 4, 0.5, (l) => (l % 2 ? WHITE : RED)),
  box(5.4, 0.5, 5.4, 0, height, 0, STEEL),
  ...railing(2.9, height + 0.4, STEEL, 4),
  tube(0.7, 0.6, 2, height + 0.5, '#e9edf0', { sides: 10 }),
];
/** The part of a radar that turns. */
export const antennaModel = () => {
  const dish = new CylinderGeometry(6, 6, 2.6, 18, 1, true, -0.55, 1.1);
  return merge([
    part(dish.translate(0, 1.6, -5), '#e9edf0'),
    bar([0, 0.4, 0], [0, 1.6, 0.8], 0.3, RED),
    box(1.2, 0.4, 1.6, 0, 0.2, 0, STEEL),
  ]);
};

const radome = (height: number) => {
  const r = height * 0.45;
  const shell = new IcosahedronGeometry(r, 2);
  shell.computeVertexNormals();
  return [
    tube(r * 0.95, r * 0.9, height * 0.2, 0, '#c9c4b7', { sides: 20 }),
    part(shell.translate(0, height * 0.2 + r * 0.72, 0), '#f3f5f4'),
    box(2.2, 2.6, 1, 0, 0, r * 0.95, DARK),
    ball(0.5, height * 0.2 + r * 1.74, LAMP, { kind: 1 }),
  ];
};
const observatory = () => [
  tube(6.2, 6.2, 5.6, 0, '#cbbca0', { sides: 24 }),
  tube(6.5, 6.5, 0.7, 5.4, '#8c7b63', { sides: 24 }),
  part(new SphereGeometry(6.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 6.1, 0), '#9a7a58'),
  box(1.7, 6.3, 6.6, 0, 6.2, 3, '#1d1a1c'),
  bar([0, 8, 1], [0, 12.4, 6.6], 1.1, '#6d7379'),
  box(9, 3.6, 6.5, -8, 0, -2, '#bdae93'),
  box(9.4, 0.5, 6.9, -8, 3.6, -2, '#7c6c57'),
  box(1.8, 2.5, 0.3, 0, 0, 6.2, DARK),
];
const concreteTower = (height: number) => {
  const floors = Math.round(height / 7.6);
  return [
    box(13, height, 13, 0, 0, 0, '#a59d90'),
    ...Array.from({ length: floors - 1 }, (_, k) => k + 1).flatMap((k) => {
      const y = (height * k) / floors;
      // Open balconies: a deep dark gap under every slab.
      return [box(19, 1.1, 19, 0, y, 0, '#bfb7a8'), box(19.2, 1.3, 0.5, 0, y + 1, 9.4, '#b3ab9c'), box(19.2, 1.3, 0.5, 0, y + 1, -9.4, '#b3ab9c'), box(0.5, 1.3, 19.2, 9.4, y + 1, 0, '#b3ab9c'), box(0.5, 1.3, 19.2, -9.4, y + 1, 0, '#b3ab9c')]; // prettier-ignore
    }),
    ...[[-8.4, -8.4], [8.4, -8.4], [-8.4, 8.4], [8.4, 8.4]].map(([x, z]) => box(2, height, 2, x, 0, z, '#b8b0a1')), // prettier-ignore
    box(20, 1.4, 20, 0, height, 0, '#c6beaf'),
    ...[0.6, 2.2, 3.8, 5.4].map((turn) => part(new CylinderGeometry(2.6, 1.2, 3.6, 12).rotateX(Math.PI / 2).translate(0, height + 4.6, 5).rotateY(turn), '#e6e9ea')), // prettier-ignore
    box(5, 3, 5, 0, height + 1.4, 0, '#8e877b'),
    bar([0, height + 4, 0], [0, height + 17, 0], 0.5, RED),
    ball(0.9, height + 17, LAMP, { kind: 1 }),
    box(11, 4.4, 7, 14, 0, -4, '#a89f91'),
  ];
};
const viewingTower = (height: number) => {
  const parts = [
    tube(2.6, 2.6, height * 0.78, 0, '#d8d2c6', { sides: 16 }),
    tube(3, 9.6, height * 0.1, height * 0.68, '#cbc5b8', { sides: 24 }),
    tube(9.8, 9.8, 0.9, height * 0.78, '#e0dace', { sides: 28 }),
    ...railing(9.6, height * 0.78 + 0.9, '#efeae0', 28),
    tube(5.4, 5.4, 0.6, height * 0.97, '#d8d2c6', { sides: 20 }),
    tube(0.5, 0.5, height * 0.18, height * 0.79, '#b9b3a6', { sides: 8 }),
  ];
  // The ramp winds once around before it reaches the deck.
  const steps = 40;
  const at = (k: number) => {
    const angle = (k / steps) * Math.PI * 1.8 - 0.4;
    const r = 25 - 15.5 * (k / steps) ** 2;
    return [Math.cos(angle) * r, (height * 0.78 * k) / steps, Math.sin(angle) * r];
  };
  for (let k = 0; k < steps; k++) {
    parts.push(bar(at(k), at(k + 1), 1.9, '#d0cabd'));
    if (k % 5 === 4) parts.push(tube(0.45, 0.45, at(k)[1], 0, '#b9b3a6', { x: at(k)[0], z: at(k)[2], sides: 8 })); // prettier-ignore
  }
  return parts;
};
const rideTower = (height: number) => [
  ...trestle(height, 1.7, 1.7, 8, 0.4, (l) => (l % 2 ? '#e9e3d4' : '#5aa6a0')),
  tube(6.4, 6.4, 2.6, height * 0.3, '#e7d27c', { sides: 20 }),
  tube(6.5, 6.5, 1.2, height * 0.335, GLASS, { sides: 20 }),
  part(new ConeGeometry(6.6, 1.8, 20).translate(0, height * 0.3 + 3.5, 0), '#cf5f4d'),
  tube(2.6, 2, 1.6, height, '#cf5f4d', { sides: 12 }),
  ball(0.7, height + 2.2, LAMP, { kind: 1 }),
  tube(9, 9, 0.6, 0, CONCRETE, { sides: 24 }),
];
const periscope = (height: number) => {
  const bend = new TorusGeometry(2.6, 2, 12, 12, Math.PI / 2).rotateY(-Math.PI / 2);
  return [
    tube(3.4, 2, 1.6, 0, WHITE),
    tube(2, 2, height - 4.6, 0, WHITE, { sides: 20 }),
    part(bend.translate(0, height - 4.6, 2.6), WHITE),
    part(new CylinderGeometry(2.5, 2, 2.4, 20).rotateX(Math.PI / 2).translate(0, height - 2, 3.8), WHITE),
    part(
      new CylinderGeometry(2.1, 2.1, 0.3, 20).rotateX(Math.PI / 2).translate(0, height - 2, 5),
      '#8fe3ee',
      1,
    ),
    ...[0.2, 0.45, 0.7].map((t) => part(new TorusGeometry(2.7, 0.22, 5, 18).rotateX(Math.PI / 2).translate(0, height * t, 0), '#dfe6e8')), // prettier-ignore
  ];
};
/** A fat radar blimp on its cable, nose to +z. */
export const blimpModel = () =>
  merge([
    part(new SphereGeometry(8.4, 24, 16).scale(1, 1, 2.3).translate(0, 0, 0), '#f6f7f6'),
    ball(5.6, -7.4, '#e4e8e8', { z: 3, flat: 0.62 }),
    ...[0, 2.1, 4.2].map((turn) => part(new SphereGeometry(5, 12, 8).scale(0.12, 1.15, 1).translate(0, 9.4, -15.5).rotateZ(turn), '#e9ecec')), // prettier-ignore
    ball(0.8, 8.8, LAMP, { kind: 1 }),
  ]);
const blimpPad = () => [
  tube(38, 38, 0.3, 0, '#d8d8d2', { sides: 48 }),
  tube(3.4, 2.6, 4.6, 0.3, '#8f979c'),
  bar([0, 4.6, 0], [0, 62, 0], 0.35, '#60676c'),
  box(6, 3, 3.2, 20, 0.3, -18, '#93a7b8'),
];
export const BLIMP_HEIGHT = 70;

const stoneRing = () => {
  const random = createRandom(9);
  return [
    ...Array.from({ length: 11 }, (_, k) => {
      const angle = (k / 11) * Math.PI * 2;
      const h = 3.4 + random() * 2.4;
      const g = box(1.8 + random(), h, 1.1, 0, -0.4, 0, ['#8f8c86', '#a09c94', '#7d7a75'][k % 3]);
      return g.rotateX((random() - 0.5) * 0.16).rotateY(angle + random() * 0.3).translate(Math.sin(angle) * 15, 0, Math.cos(angle) * 15); // prettier-ignore
    }),
    tube(6.5, 4.6, 0.9, -0.5, '#4b4340', { sides: 14, open: true }),
    tube(5.2, 5.2, 0.2, 0, '#231d1d', { sides: 14 }),
    part(new IcosahedronGeometry(1.6, 0).translate(0.6, 0.8, 0.3), '#ff8a4a', 1),
  ];
};
/** The wheel of a fairground ride, which turns. Its hub is at 0. */
export const wheelModel = (r: number) => {
  const parts = [-1.6, 1.6].flatMap((z) => [
    part(new TorusGeometry(r, 0.32, 6, 36).translate(0, 0, z), '#f2efe6'),
    part(new TorusGeometry(r * 0.62, 0.2, 5, 30).translate(0, 0, z), '#f2efe6'),
  ]);
  const cabins = 14;
  for (let k = 0; k < cabins; k++) {
    const angle = (k / cabins) * Math.PI * 2;
    const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
    for (const z of [-1.6, 1.6]) parts.push(bar([0, 0, z], [x, y, z], 0.24, '#e7e3d8'));
    parts.push(bar([x, y, -1.6], [x, y, 1.6], 0.3, STEEL));
    parts.push(box(2, 2.2, 2.2, x, y - 2.6, 0, ['#ef5f86', '#f3b63f', '#4fb3bf', '#8d6fd1'][k % 4]));
    parts.push(ball(0.45, 0, WARM, { x, z: 2, kind: 1 }).translate(0, y, 0));
  }
  parts.push(part(new CylinderGeometry(1.4, 1.4, 5, 12).rotateX(Math.PI / 2), '#ef5f86'));
  return merge(parts);
};
const wheelFrame = (height: number) => {
  const hub = height * 0.54;
  return [-3.2, 3.2].flatMap((z) => [
    bar([-height * 0.3, 0, z * 1.5], [0, hub, z], 0.8, '#d95f7d'),
    bar([height * 0.3, 0, z * 1.5], [0, hub, z], 0.8, '#d95f7d'),
    box(height * 0.8, 0.8, 1.4, 0, 0, z * 1.5, CONCRETE),
  ]);
};
const townSign = () => [
  ...[-22, -11, 0, 11, 22].map((x) => bar([x, 0, -2], [x, 12, 0], 0.5, STEEL)),
  box(50, 1, 0.8, 0, 3, 0, STEEL),
  ...Array.from({ length: 8 }, (_, k) => box(4.6, 7, 0.9, -21 + k * 6 + (k > 3 ? 1.6 : 0) - 0.8, 4.2, 0, '#ffffff', 1)), // prettier-ignore
];

const chimney = (height: number) => [
  tube(4.6, 3.1, height, 0, '#d8d2c6', { sides: 20 }),
  ...[0.72, 0.84, 0.96].map((t) => tube(3.75 - (t - 0.72) * 1.6, 3.7 - (t - 0.72) * 1.6, height * 0.05, height * t - height * 0.05, RED, { sides: 20 })), // prettier-ignore
  ...[0.6, 1].map((t) => ball(0.9, height * t, LAMP, { x: 3.6, kind: 1 })),
];
const reactor = () => [
  tube(17, 17, 32, 0, '#dcd7cb', { sides: 32 }),
  part(new SphereGeometry(17, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 32, 0), '#eae6dc'), // prettier-ignore
  tube(17.2, 17.2, 1.4, 31, '#b8b2a5', { sides: 32 }),
  ball(0.9, 42.6, LAMP, { kind: 1 }),
];

const USUAL: Partial<Record<LandmarkModel, number>> = { 'water-tower': 34, mast: 80, 'control-tower': 45, 'radar-tower': 26, radome: 18, lighthouse: 32, 'big-wheel': 32 }; // prettier-ignore

/** The standing part of a landmark, in metres. Turning and floating parts are separate. */
export function landmarkModel(
  model: LandmarkModel,
  height = USUAL[model] ?? 20,
  color?: string,
): BufferGeometry {
  // prettier-ignore
  const build: Record<LandmarkModel, () => BufferGeometry[]> = {
    mast: () => mast(height, color),
    'water-tower': () => waterTower(height),
    'orange-tower': () => orangeTower(height),
    lighthouse: () => lighthouse(height, color ?? RED),
    watchtower,
    'burned-tower': burnedTower,
    'control-tower': () => controlTower(height),
    'radar-tower': () => radarTower(height),
    radome: () => radome(height),
    observatory,
    'concrete-tower': () => concreteTower(height),
    'viewing-tower': () => viewingTower(height),
    'ride-tower': () => rideTower(height),
    blimp: blimpPad,
    periscope: () => periscope(height),
    chimney: () => chimney(height),
    reactor,
    'big-wheel': () => wheelFrame(height),
    'stone-ring': stoneRing,
    'town-sign': townSign,
  };
  return merge(build[model]());
}
