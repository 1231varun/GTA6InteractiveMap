import { BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three';
import type { VehicleKind } from '../../data/fleet';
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

const MODELS: Record<VehicleKind, () => BufferGeometry[]> = {
  sedan: () => [under(0.36, 0.15), wedge(-0.175, 0.175, 0.022, 0.062, 0.135, 0.13, [0.004, 0.008], '#ffffff'), wedge(-0.12, 0.085, 0.062, 0.102, 0.118, 0.096, [0.035, 0.05], GLASS), box(0.1, 0.004, 0.094, -0.025, 0.102, 0), ...wheels([-0.11, 0.11], 0.13, 0.024), ...lights(0.176, -0.176, 0.046, 0.042)],
  hatch: () => [under(0.3, 0.145), wedge(-0.145, 0.145, 0.022, 0.066, 0.13, 0.126, [0.002, 0.012], '#ffffff'), wedge(-0.143, 0.07, 0.066, 0.112, 0.116, 0.098, [0.022, 0.05], GLASS), box(0.125, 0.004, 0.096, -0.05, 0.112, 0), ...wheels([-0.095, 0.095], 0.126, 0.023), ...lights(0.146, -0.146, 0.044, 0.046)],
  suv: () => [under(0.37, 0.16), wedge(-0.18, 0.18, 0.03, 0.082, 0.142, 0.138, [0.002, 0.006], '#ffffff'), wedge(-0.178, 0.085, 0.082, 0.132, 0.13, 0.112, [0.014, 0.04], GLASS), box(0.2, 0.006, 0.11, -0.055, 0.132, 0), ...wheels([-0.115, 0.115], 0.138, 0.029), ...lights(0.181, -0.181, 0.05, 0.056)],
  pickup: () => [under(0.42, 0.16), wedge(-0.205, 0.205, 0.032, 0.078, 0.144, 0.14, [0.002, 0.006], '#ffffff'), wedge(-0.03, 0.115, 0.078, 0.128, 0.13, 0.112, [0.012, 0.04], GLASS), box(0.085, 0.005, 0.11, 0.028, 0.128, 0), box(0.155, 0.004, 0.11, -0.115, 0.079, 0, DARK), ...[-1, 1].map((s) => box(0.17, 0.022, 0.01, -0.115, 0.076, s * 0.065)), box(0.01, 0.022, 0.13, -0.2, 0.076, 0), ...wheels([-0.13, 0.13], 0.14, 0.03), ...lights(0.206, -0.206, 0.05, 0.054)],
  van: () => [under(0.4, 0.16), wedge(-0.195, 0.195, 0.03, 0.15, 0.148, 0.136, [0.004, 0.075], '#ffffff'), wedge(0.092, 0.186, 0.09, 0.14, 0.15, 0.138, [0.006, 0.05], GLASS), ...wheels([-0.125, 0.125], 0.14, 0.027), ...lights(0.194, -0.196, 0.052, 0.052)],
  bus: () => [under(0.9, 0.2), wedge(-0.44, 0.44, 0.032, 0.22, 0.186, 0.178, [0.004, 0.01], '#ffffff'), box(0.82, 0.07, 0.19, -0.005, 0.112, 0, GLASS), box(0.012, 0.1, 0.16, 0.436, 0.09, 0, GLASS), box(0.16, 0.022, 0.1, -0.2, 0.22, 0, '#d7dbde'), box(0.2, 0.02, 0.1, 0.14, 0.22, 0, '#d7dbde'), ...wheels([-0.27, 0.28], 0.18, 0.036), ...lights(0.44, -0.44, 0.066, 0.056)],
  truck: () => [under(1.04, 0.2), box(0.72, 0.21, 0.184, -0.15, 0.07, 0, '#f1efea'), box(0.72, 0.022, 0.15, -0.15, 0.048, 0, DARK), wedge(0.25, 0.48, 0.035, 0.2, 0.17, 0.16, [0.004, 0.05], '#ffffff'), wedge(0.4, 0.478, 0.12, 0.185, 0.174, 0.164, [0.004, 0.03], GLASS), ...wheels([-0.42, -0.33, 0.12, 0.21, 0.4], 0.17, 0.036), ...lights(0.478, -0.51, 0.06, 0.06)],
}; // prettier-ignore

/* ── The same vehicles close by, with rounded bodies ── */

/** A cut across a body: where along it, half its width, its lower and upper edge, and how round its shoulders are. */
type Cut = [x: number, half: number, low: number, high: number, round: number];
/** Skin stretched over a row of cuts, closed at both ends. Its corners are shared, so light rolls over it. */
function skin(cuts: readonly Cut[], color: string) {
  const ring = ([x, half, low, high, round]: Cut) => {
    const r = Math.min(round, half * 0.9, (high - low) * 0.9);
    const arc = [0, 1, 2, 3].map((k) => (k / 3) * (Math.PI / 2));
    const right = [[half * 0.94, low], [half, low + (high - low) * 0.3], ...arc.map((a) => [half - r + Math.cos(a) * r, high - r + Math.sin(a) * r])]; // prettier-ignore
    const points = [...right, [0, high + r * 0.12], ...right.map(([z, y]) => [-z, y]).reverse()];
    return points.map(([z, y]) => [x, y, z]);
  };
  const rings = cuts.map(ring);
  const n = rings[0].length;
  const index: number[] = [];
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k + 1 < n; k++) {
      const [a, b] = [i * n + k, (i + 1) * n + k];
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  for (const [first, isFront] of [[0, false], [(rings.length - 1) * n, true]] as const)
    for (let k = 1; k + 1 < n; k++) index.push(first, ...(isFront ? [first + k + 1, first + k] : [first + k, first + k + 1])); // prettier-ignore
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(rings.flat(2), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return part(g, color);
}

interface Plan {
  /** Half the length and half the width of the body, and how high it sits. */
  long: number;
  wide: number;
  low: number;
  /** Height along the body, from the tail to the nose. */
  line: [x: number, high: number][];
  /** The cabin: where its glass starts at the back, where the roof runs, and where the windscreen ends. */
  cabin: [back: number, roofBack: number, roofFront: number, front: number];
  roof: number;
  wheels: [number, number];
  radius: number;
  hasRoof?: boolean;
}
const PLANS: Partial<Record<VehicleKind, Plan>> = {
  sedan: { long: 0.176, wide: 0.067, low: 0.018, line: [[-1, 0.052], [-0.9, 0.066], [-0.5, 0.068], [0.35, 0.066], [0.82, 0.058], [1, 0.046]], cabin: [-0.135, -0.07, 0.022, 0.085], roof: 0.104, wheels: [-0.112, 0.112], radius: 0.0245 },
  hatch: { long: 0.146, wide: 0.065, low: 0.018, line: [[-1, 0.062], [-0.9, 0.07], [0.3, 0.07], [0.8, 0.06], [1, 0.048]], cabin: [-0.142, -0.105, 0.012, 0.07], roof: 0.113, wheels: [-0.094, 0.096], radius: 0.0235 },
  suv: { long: 0.18, wide: 0.071, low: 0.026, line: [[-1, 0.076], [-0.94, 0.084], [0.35, 0.084], [0.86, 0.078], [1, 0.062]], cabin: [-0.175, -0.145, 0.034, 0.09], roof: 0.134, wheels: [-0.115, 0.116], radius: 0.0295 },
  pickup: { long: 0.206, wide: 0.072, low: 0.028, line: [[-1, 0.08], [-0.97, 0.082], [0.4, 0.082], [0.9, 0.076], [1, 0.062]], cabin: [-0.034, -0.018, 0.07, 0.118], roof: 0.13, wheels: [-0.13, 0.132], radius: 0.0305 },
  van: { long: 0.196, wide: 0.073, low: 0.026, line: [[-1, 0.146], [-0.97, 0.152], [0.38, 0.152], [0.62, 0.118], [0.86, 0.082], [1, 0.064]], cabin: [0.066, 0.078, 0.084, 0.158], roof: 0.148, wheels: [-0.125, 0.126], radius: 0.0275, hasRoof: false },
}; // prettier-ignore

function roundedVehicle({ long, wide, low, line, cabin, roof, wheels: axles, radius, hasRoof = true }: Plan) {
  const body = line.map(([at, high], i): Cut => {
    const isEnd = i === 0 || i === line.length - 1;
    return [at * long, wide * (isEnd ? 0.84 : 1), low + (isEnd ? 0.01 : 0), high, 0.014];
  });
  // The corners of the bumpers curve in.
  body.splice(1, 0, [-0.965 * long, wide * 0.96, low + 0.003, (body[0][3] + body[1][3]) / 2, 0.014]);
  body.splice(-1, 0, [
    0.965 * long,
    wide * 0.95,
    low + 0.004,
    (body.at(-1)![3] + body.at(-2)![3]) / 2,
    0.014,
  ]);
  const [back, roofBack, roofFront, front] = cabin;
  const sill = Math.min(...line.slice(1, -2).map(([, h]) => h)) - 0.004;
  const top = wide * 0.74;
  const glass: Cut[] = [[back, wide * 0.86, sill, sill + 0.004, 0.003], [roofBack, top, sill, roof, 0.012], [roofFront, top, sill, roof, 0.012], [front, wide * 0.86, sill, sill + 0.004, 0.003]]; // prettier-ignore
  const shell: Cut[] = [[roofBack - 0.008, top * 0.94, roof - 0.006, roof - 0.003, 0.003], [roofBack + 0.006, top * 1.01, roof - 0.005, roof + 0.0025, 0.007], [roofFront - 0.006, top * 1.01, roof - 0.005, roof + 0.0025, 0.007], [roofFront + 0.008, top * 0.94, roof - 0.006, roof - 0.003, 0.003]]; // prettier-ignore
  const pillar = (x: number) => [-1, 1].map((s) => box(0.005, roof - sill - 0.004, 0.003, x, sill, s * wide * 0.79, '#ffffff').rotateX(s * 0)); // prettier-ignore
  const wheel = (x: number, s: number) => [
    part(new CylinderGeometry(radius * 1.2, radius * 1.2, 0.004, 14, 1, false, 0, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2).translate(x, radius, s * (wide + 0.0005)), '#101216'), // prettier-ignore
    part(new CylinderGeometry(radius, radius, 0.022, 16).rotateX(Math.PI / 2).translate(x, radius, s * (wide - 0.009)), TYRE), // prettier-ignore
    part(new CylinderGeometry(radius * 0.62, radius * 0.5, 0.004, 10).rotateX((s * Math.PI) / 2).translate(x, radius, s * (wide + 0.003)), '#aab1b8'), // prettier-ignore
  ];
  const [nose, tail] = [line.at(-1)![1], line[0][1]];
  return [
    under(long * 1.7, wide * 1.6),
    skin(body, '#ffffff'),
    skin(glass, GLASS),
    ...(hasRoof ? [skin(shell, '#ffffff'), ...pillar((roofBack + roofFront) / 2)] : []),
    ...axles.flatMap((x) => [-1, 1].flatMap((s) => wheel(x, s))),
    ...[-1, 1].flatMap((s) => [
      box(0.01, 0.011, 0.028, long * 0.972, nose * 0.72, s * wide * 0.66, '#fff4cf', 1),
      box(0.008, 0.012, 0.026, -long * 0.985, tail * 0.74, s * wide * 0.68, '#ff4b3e', 1),
      box(0.01, 0.007, 0.012, front - 0.03, sill + 0.004, s * (wide + 0.007), DARK),
    ]),
    box(0.006, 0.012, wide * 0.9, long * 0.985, nose * 0.36, 0, DARK),
    box(0.004, 0.008, 0.03, -long * 0.998, tail * 0.42, 0, '#e9e6da'),
  ];
}

export function vehicleModel(kind: VehicleKind) {
  const plan = PLANS[kind];
  if (!plan) return merge(MODELS[kind]());
  const parts = roundedVehicle(plan);
  // A pickup's bed lies open behind the cabin.
  if (kind === 'pickup') parts.push(box(0.15, 0.003, plan.wide * 1.6, -0.118, 0.0815, 0, '#1b1d22'));
  return merge(parts);
}
/** From further away: just the shadow, the body and the windows, which every model lists first. */
export const distantVehicle = (kind: VehicleKind) => merge(MODELS[kind]().slice(0, 3));
