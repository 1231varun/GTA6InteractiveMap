import { BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three';
import { box, merge, part } from './geometry-kit';

/* Vehicles point towards +x. Sizes are in map units, where 0.0725 is a metre. Parts of kind 1 glow at night. */

const GLASS = '#33424f';
const DARK = '#262a30';
const TYRE = '#1f2226';

/** A box whose top is shorter than its base, for bonnets, cabins and windscreens. */
function wedge(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  w0: number,
  w1: number,
  lean: [back: number, front: number],
  color: string,
) {
  // prettier-ignore
  const low = [[x0, -w0 / 2], [x1, -w0 / 2], [x1, w0 / 2], [x0, w0 / 2]]; // prettier-ignore
  const high = [[x0 + lean[0], -w1 / 2], [x1 - lean[1], -w1 / 2], [x1 - lean[1], w1 / 2], [x0 + lean[0], w1 / 2]]; // prettier-ignore
  const v: number[] = [];
  low.forEach(([ax, az], i) => {
    const [bx, bz] = low[(i + 1) % 4];
    const [[cx, cz], [dx, dz]] = [high[i], high[(i + 1) % 4]];
    v.push(ax, y0, az, cx, y1, cz, bx, y0, bz, bx, y0, bz, cx, y1, cz, dx, y1, dz);
  });
  for (const [i, j, k] of [[0, 2, 1], [0, 3, 2]]) for (const n of [i, j, k]) v.push(high[n][0], y1, high[n][1]); // prettier-ignore
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return part(g, color);
}
const wheels = (xs: number[], width: number, radius: number) =>
  xs.flatMap((x) => [-1, 1].map((s) => part(new CylinderGeometry(radius, radius, 0.02, 10).rotateX(Math.PI / 2).translate(x, radius, (s * width) / 2), TYRE))); // prettier-ignore
const lights = (front: number, back: number, width: number, height: number) =>
  [-1, 1].flatMap((s) => [
    box(0.008, 0.016, 0.03, front, height, s * width, '#fff4cf', 1),
    box(0.008, 0.014, 0.034, back, height + 0.004, s * width, '#ff4b3e', 1),
  ]);
/** Keeps the light off the road under a vehicle, so it doesn't seem to float. */
const under = (length: number, width: number) => box(length, 0.004, width, 0, 0.001, 0, '#14161c');

const MODELS = {
  sedan: () => [under(0.36, 0.15), wedge(-0.175, 0.175, 0.022, 0.062, 0.135, 0.13, [0.004, 0.008], '#ffffff'), wedge(-0.12, 0.085, 0.062, 0.102, 0.118, 0.096, [0.035, 0.05], GLASS), box(0.1, 0.004, 0.094, -0.025, 0.102, 0), ...wheels([-0.11, 0.11], 0.13, 0.024), ...lights(0.176, -0.176, 0.046, 0.042)],
  hatch: () => [under(0.3, 0.145), wedge(-0.145, 0.145, 0.022, 0.066, 0.13, 0.126, [0.002, 0.012], '#ffffff'), wedge(-0.143, 0.07, 0.066, 0.112, 0.116, 0.098, [0.022, 0.05], GLASS), box(0.125, 0.004, 0.096, -0.05, 0.112, 0), ...wheels([-0.095, 0.095], 0.126, 0.023), ...lights(0.146, -0.146, 0.044, 0.046)],
  suv: () => [under(0.37, 0.16), wedge(-0.18, 0.18, 0.03, 0.082, 0.142, 0.138, [0.002, 0.006], '#ffffff'), wedge(-0.178, 0.085, 0.082, 0.132, 0.13, 0.112, [0.014, 0.04], GLASS), box(0.2, 0.006, 0.11, -0.055, 0.132, 0), ...wheels([-0.115, 0.115], 0.138, 0.029), ...lights(0.181, -0.181, 0.05, 0.056)],
  pickup: () => [under(0.42, 0.16), wedge(-0.205, 0.205, 0.032, 0.078, 0.144, 0.14, [0.002, 0.006], '#ffffff'), wedge(-0.03, 0.115, 0.078, 0.128, 0.13, 0.112, [0.012, 0.04], GLASS), box(0.085, 0.005, 0.11, 0.028, 0.128, 0), box(0.155, 0.004, 0.11, -0.115, 0.079, 0, DARK), ...[-1, 1].map((s) => box(0.17, 0.022, 0.01, -0.115, 0.076, s * 0.065)), box(0.01, 0.022, 0.13, -0.2, 0.076, 0), ...wheels([-0.13, 0.13], 0.14, 0.03), ...lights(0.206, -0.206, 0.05, 0.054)],
  van: () => [under(0.4, 0.16), wedge(-0.195, 0.195, 0.03, 0.15, 0.148, 0.136, [0.004, 0.075], '#ffffff'), wedge(0.092, 0.186, 0.09, 0.14, 0.15, 0.138, [0.006, 0.05], GLASS), ...wheels([-0.125, 0.125], 0.14, 0.027), ...lights(0.194, -0.196, 0.052, 0.052)],
  bus: () => [under(0.9, 0.2), wedge(-0.44, 0.44, 0.032, 0.22, 0.186, 0.178, [0.004, 0.01], '#ffffff'), box(0.82, 0.07, 0.19, -0.005, 0.112, 0, GLASS), box(0.012, 0.1, 0.16, 0.436, 0.09, 0, GLASS), box(0.16, 0.022, 0.1, -0.2, 0.22, 0, '#d7dbde'), box(0.2, 0.02, 0.1, 0.14, 0.22, 0, '#d7dbde'), ...wheels([-0.27, 0.28], 0.18, 0.036), ...lights(0.44, -0.44, 0.066, 0.056)],
  truck: () => [under(1.04, 0.2), box(0.72, 0.21, 0.184, -0.15, 0.07, 0, '#f1efea'), box(0.72, 0.022, 0.15, -0.15, 0.048, 0, DARK), wedge(0.25, 0.48, 0.035, 0.2, 0.17, 0.16, [0.004, 0.05], '#ffffff'), wedge(0.4, 0.478, 0.12, 0.185, 0.174, 0.164, [0.004, 0.03], GLASS), ...wheels([-0.42, -0.33, 0.12, 0.21, 0.4], 0.17, 0.036), ...lights(0.478, -0.51, 0.06, 0.06)],
}; // prettier-ignore
export type VehicleKind = keyof typeof MODELS;

export const vehicleModel = (kind: VehicleKind) => merge(MODELS[kind]());
/** From further away: just the shadow, the body and the windows, which every model lists first. */
export const distantVehicle = (kind: VehicleKind) => merge(MODELS[kind]().slice(0, 3));

/** How common each kind is, and the colours it comes in. */
export const FLEET: Record<VehicleKind, { share: number; paint: string[]; length: number }> = (() => {
  const everyday = ['#f4f2ee', '#f4f2ee', '#2f3742', '#1f2329', '#9aa3ab', '#c9ced2', '#c8483f', '#4e7fa6', '#e0a24a', '#6f8f6c', '#7a6aa0', '#df7f98']; // prettier-ignore
  const work = ['#f6f4ef', '#f6f4ef', '#e8e2d2', '#3d5f80', '#d98b4a'];
  return {
    sedan: { share: 0.32, paint: everyday, length: 0.36 },
    hatch: { share: 0.2, paint: [...everyday, '#58b6b4', '#f0c65a'], length: 0.3 },
    suv: { share: 0.22, paint: everyday, length: 0.37 },
    pickup: { share: 0.12, paint: everyday, length: 0.42 },
    van: { share: 0.07, paint: work, length: 0.4 },
    bus: { share: 0.025, paint: ['#f3efe6', '#57a8b0', '#ef8fa8'], length: 0.9 },
    truck: { share: 0.045, paint: ['#c8483f', '#3d5f80', '#f4f2ee', '#2f3742', '#e0a24a'], length: 1.04 },
  };
})();
