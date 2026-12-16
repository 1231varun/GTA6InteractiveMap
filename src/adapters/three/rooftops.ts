import { CylinderGeometry, Group, Matrix4, Vector3 } from 'three';
import { createRandom, type Vec2 } from '../../domain/geometry';
import { contains } from '../../domain/survey-heights';
import type { RoofDeck } from './building-forms';
import { ChunkedInstances, type Instance } from './chunked-instances';
import { STYLE } from './facades';
import { box, merge, part } from './geometry-kit';
import type { Materials } from './materials';
import { displayColor } from './palette';

const DARK = '#59616b';
const METAL = '#c3cad0';
const round = (r: number, h: number, x: number, y: number, z: number, color: string, sides = 10) =>
  part(new CylinderGeometry(r, r, h, sides).translate(x, y + h / 2, z), color);

/** Things found on flat roofs. Sizes are in map units, where 0.0725 is a metre. */
const MODELS = {
  cooler: () => [box(0.17, 0.11, 0.13, 0, 0.015, 0, METAL), round(0.045, 0.012, -0.035, 0.125, 0, DARK), round(0.045, 0.012, 0.045, 0.125, 0, DARK), box(0.19, 0.02, 0.15, 0, 0, 0, DARK)],
  stairs: () => [box(0.26, 0.2, 0.2, 0, 0, 0, '#e8e2d8'), box(0.28, 0.02, 0.22, 0, 0.2, 0, '#b9b4ac'), box(0.07, 0.14, 0.012, 0.05, 0, 0.102, '#5d6a74')],
  ducts: () => [box(0.42, 0.05, 0.06, 0, 0.03, 0, METAL), box(0.06, 0.05, 0.24, 0.18, 0.03, 0.1, METAL), box(0.09, 0.1, 0.09, -0.2, 0, 0, DARK)],
  tank: () => [round(0.09, 0.17, 0, 0.09, 0, '#a9856a', 12), part(new CylinderGeometry(0, 0.1, 0.06, 12).translate(0, 0.29, 0), '#7d6350'), ...[-0.05, 0.05].flatMap((x) => [-0.05, 0.05].map((z) => box(0.012, 0.1, 0.012, x, 0, z, DARK)))],
  mast: () => [box(0.014, 0.75, 0.014, 0, 0, 0, '#d9dde0'), box(0.12, 0.01, 0.01, 0, 0.5, 0, '#d9dde0'), box(0.08, 0.01, 0.01, 0, 0.6, 0, '#d9dde0'), box(0.022, 0.03, 0.022, 0, 0.75, 0, '#ff5a6a')],
  solar: () => [-0.11, 0, 0.11].flatMap((z) => [box(0.4, 0.008, 0.075, 0, 0.05, z, '#2d4468'), box(0.4, 0.04, 0.008, 0, 0, z + 0.03, METAL)]),
  skylight: () => [box(0.5, 0.035, 0.1, 0, 0, 0, '#e9eef0'), box(0.47, 0.014, 0.07, 0, 0.035, 0, '#7fb1c4')],
}; // prettier-ignore
type Kind = keyof typeof MODELS;

/** Puts equipment on flat roofs: more on bigger ones, and of a kind that suits the building. */
export function createRooftops(decks: readonly RoofDeck[], materials: Materials, range: number) {
  const random = createRandom(909);
  const placed = new Map<Kind, Instance[]>();
  const color = displayColor('#ffffff');
  for (const { ring, height, area, style, isTall, pad } of decks) {
    if (area < 90) continue;
    const xs = ring.map((p) => p[0]);
    const ys = ring.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Equipment lines up with the longest wall.
    let [longest, turn] = [0, 0];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length > longest) [longest, turn] = [length, Math.atan2(-(b[1] - a[1]), b[0] - a[0])];
    });
    const used: Vec2[] = [];
    const isOnPad = (x: number, y: number) => !!pad && Math.hypot(pad[0] - x, pad[1] - y) < 1.05;
    const wanted = Math.min(style === STYLE.shed ? 14 : 9, 1 + Math.floor(area / (style === STYLE.shed ? 380 : 190)));
    for (let n = 0, tries = 0; n < wanted && tries < wanted * 5; tries++) {
      const [x, y] = [x0 + random() * (x1 - x0), y0 + random() * (y1 - y0)];
      const clear = [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].every(([a, b]) => contains(ring, x + a, y + b));
      if (!clear || isOnPad(x, y) || used.some((u) => Math.hypot(u[0] - x, u[1] - y) < 0.42)) continue;
      used.push([x, y]);
      const roll = random();
      const kind: Kind = style === STYLE.shed ? (roll < 0.6 ? 'skylight' : roll < 0.8 ? 'cooler' : 'solar')
        : n === 0 ? 'stairs' : isTall && n === 1 ? 'mast' : roll < 0.45 ? 'cooler' : roll < 0.68 ? 'ducts' : roll < 0.8 ? 'solar' : roll < 0.9 && !isTall ? 'tank' : 'cooler';
      const size = 0.9 + random() * 0.35;
      const matrix = new Matrix4().makeRotationY(turn + (random() < 0.3 ? Math.PI / 2 : 0)).scale(new Vector3(size, size, size)).setPosition(x, height, y);
      const list = placed.get(kind);
      if (list) list.push({ matrix, color });
      else placed.set(kind, [{ matrix, color }]);
      n++;
    }
  }
  const group = new Group();
  const layers = [...placed].map(([kind, items]) => {
    const model = merge(MODELS[kind]());
    const layer = new ChunkedInstances(items, { near: model, far: model, material: materials.car, chunk: 45 });
    group.add(layer.group);
    return layer;
  });
  return {
    group,
    update: (camera: Vector3) => layers.forEach((l) => l.update(camera, range, range, false)),
  };
} // prettier-ignore
