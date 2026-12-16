import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { createRandom, type Vec2 } from '../../domain/geometry';
import type { Bridge, Landform } from '../../domain/landform';
import type { Places } from '../../domain/places';
import type { Projection } from '../../domain/projection';
import { merge, part, ribbon } from './geometry-kit';
import type { Materials } from './materials';

const standing = (w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(0, h / 2, 0);

/** Generic shapes that show what kind of place you're looking at: runways, tracks, a dome, cranes. */
function landmarks(land: Landform, places: Places, projection: Projection): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const random = createRandom(404);
  const put = (g: BufferGeometry, color: string, [x, y]: Vec2, lift = 0, turn = 0) =>
    parts.push(part(g.rotateY(turn).translate(x, land.heightAt(x, y) + lift, y), color));
  const near = (key: string, dx = 0, dy = 0): Vec2 => [places[key].x + dx, places[key].y + dy];
  const at = (X: number, Y: number) => projection.toMap([X, Y]);

  const runway = ([x, y]: Vec2, length: number, turn: number) => {
    put(standing(length, 0.12, 2.6), '#70777c', [x, y], 0.12, turn);
    for (let i = -4; i <= 4; i++) {
      const o = (i * length) / 9.5;
      put(standing(length / 24, 0.05, 0.22), '#f4f1e4', [x + Math.cos(turn) * o, y - Math.sin(turn) * o], 0.25, turn);
    }
  };
  const track = ([x, y]: Vec2, rx: number, ry: number, turn: number) => {
    const line = Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      const k = 1 + 0.16 * Math.sin(a * 3 + turn);
      return new Vector3(Math.cos(a) * rx * k, 0, Math.sin(a) * ry * k);
    });
    const loop = new CatmullRomCurve3(line, true);
    put(new TubeGeometry(loop, 120, 0.95, 6, true).scale(1, 0.14, 1), '#6b6f75', [x, y], 0.3, turn);
    put(new TubeGeometry(loop, 120, 0.06, 4, true).scale(1, 0.5, 1), '#f4f1e4', [x, y], 0.46, turn);
    for (let i = 0; i < 4; i++) put(standing(rx * 0.9, 0.34, 0.34), i % 2 ? '#e7ded0' : '#d98b6a', [x, y + ry + 1.8 + i * 0.34], i * 0.34);
  };
  const hangar = (p: Vec2) =>
    put(new CylinderGeometry(1.6, 1.6, 4, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), '#c5cdd0', p);

  runway(near('vcia', -1, 3), 30, 0.12);
  runway(near('vcia', -1, 9), 30, 0.12);
  put(standing(9, 1.6, 2.4), '#dfe5e4', near('vcia', 2, -3));
  for (let i = -3; i <= 3; i++) put(standing(0.5, 0.8, 1.6), '#eef2f0', near('vcia', 2 + i * 1.3, -1.2));
  put(new CylinderGeometry(0.34, 0.5, 4.4, 12).translate(0, 2.2, 0), '#dfe5e4', near('vcia', 8, -3));
  put(new CylinderGeometry(0.95, 0.6, 0.8, 12), '#54636c', near('vcia', 8, -3), 4.8);
  runway(near('milezero', -2, 1), 24, -0.05);
  hangar(near('milezero', -4, 4.6));
  hangar(near('milezero', 2, 4.8));
  runway(near('watson', 14, 12), 11, 0.5);
  runway(near('gellhornR', 10, 30), 12, -0.4);
  track(near('raceway'), 14, 8, 0.3);
  track(at(-3193, -3482), 7, 3.6, 0);
  track(near('ambrosia', -13, 21), 7, 3.4, 0.2);

  // A closed funfair's wheel
  const fair = near('gellhorn', -13, 1);
  put(new TorusGeometry(3, 0.1, 8, 48), '#e58c77', fair, 3.6, 0.5);
  put(new TorusGeometry(2.7, 0.05, 6, 48), '#f0c0a6', fair, 3.6, 0.5);
  for (let i = 0; i < 8; i++) put(new BoxGeometry(6, 0.06, 0.06).rotateZ((i * Math.PI) / 8), '#e58c77', fair, 3.6, 0.5);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    put(new BoxGeometry(0.34, 0.3, 0.34).translate(Math.cos(a) * 3, Math.sin(a) * 3 - 0.22, 0), i % 2 ? '#f5d28a' : '#7fc1bb', fair, 3.6, 0.5);
  }
  put(standing(0.3, 3.6, 1.6), '#b9b2a5', fair);
  // A concrete tower, an observatory, a stadium bowl and a refinery
  const tower = at(-2648, -6031);
  put(new CylinderGeometry(0.7, 1.15, 10, 20).translate(0, 5, 0), '#cfc8bb', tower);
  put(new CylinderGeometry(1.5, 1.05, 0.9, 20), '#b5aea1', tower, 10);
  put(new CylinderGeometry(0.05, 0.08, 3, 6).translate(0, 1.5, 0), '#d98b6a', tower, 10.4);
  const dome = at(-4426, 5358);
  put(new CylinderGeometry(1.9, 1.9, 1.5, 28).translate(0, 0.7, 0), '#e8e3d8', dome);
  put(new SphereGeometry(1.9, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), '#f3f1ea', dome, 1.5);
  const bowl = at(605, -1870);
  for (let i = 0; i < 4; i++) put(new CylinderGeometry(3.2 + i * 0.34, 3 + i * 0.34, 0.5 + i * 0.5, 36, 1, true).scale(0.85, 1, 1.5).translate(0, 0.25 + i * 0.25, 0), i % 2 ? '#dde7e6' : '#8fb9bd', bowl);
  for (let i = 0; i < 3; i++) {
    put(new CylinderGeometry(0.34, 0.56, 7, 16).translate(0, 3.5, 0), '#c9b7a5', near('ambrosia', 13 + i * 2.2, 18));
    put(new CylinderGeometry(0.4, 0.4, 0.5, 16), '#d9705a', near('ambrosia', 13 + i * 2.2, 18), 6.4);
    put(new CylinderGeometry(1, 1, 1.5, 20).translate(0, 0.75, 0), '#d8cfc0', near('ambrosia', 12 + i * 2.6, 25));
  }
  put(standing(8, 2.4, 4), '#b8a692', near('ambrosia', 15, 21));
  for (const key of ['prison', 'hamletpen']) {
    for (let i = 0; i < 3; i++) put(standing(6, 1.5, 1.4), '#bdb9ae', near(key, 0, -2.6 + i * 2.4));
    for (const [a, b] of [[-4.6, -4.4], [4.6, -4.4], [-4.6, 4], [4.6, 4]]) {
      put(standing(0.4, 2.6, 0.4), '#8f8b82', near(key, a, b));
      put(standing(0.8, 0.5, 0.8), '#6d7178', near(key, a, b), 2.6);
    }
  }
  // Stacked containers and cranes at the port
  const crates = ['#d96f4e', '#4f9ea6', '#e3b04f', '#7c8f5d', '#c9cfd0'];
  for (let i = 0; i < 90; i++) {
    const spot = near('port', -9 + Math.round(random() * 11) * 1.65, -4 + Math.round(random() * 11) * 0.72);
    if (land.shoreAt(...spot) < 0.9 || land.roadAt(...spot) < 0.7) continue;
    const stack = 1 + ((random() * 3) | 0);
    for (let k = 0; k < stack; k++) put(standing(1.5, 0.48, 0.55), crates[(random() * 5) | 0], spot, k * 0.5);
  }
  for (const x of [-6, 5]) {
    for (const [a, b] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.5], [0.6, 0.5]]) put(standing(0.14, 4, 0.14), '#e8a24d', near('port', x + a, 4.6 + b));
    put(standing(0.3, 0.3, 6), '#e8a24d', near('port', x, 6), 4);
    put(standing(0.2, 1.6, 0.2), '#e8a24d', near('port', x, 4.6), 4);
  }
  return parts;
} // prettier-ignore

const DECK_WIDTH = [1.02, 0.52, 0.3];

/** A deck with rails and piers, plus cable towers on long highway spans. */
function bridge({ roadClass, deck }: Bridge): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const width = DECK_WIDTH[roadClass];
  const last = deck.length - 1;
  const across = (i: number) => {
    const a = deck[Math.max(0, i - 1)];
    const b = deck[Math.min(last, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  };
  const point = (i: number, offset: number, lift: number) => {
    const [x, y, h] = deck[i];
    const [nx, ny] = across(i);
    return [x + nx * offset, h + 0.1 + lift, y + ny * offset];
  };
  const strip = (from: number, to: number, liftFrom: number, liftTo: number, color: string) => {
    const v: number[] = [];
    for (let i = 0; i < last; i++)
      v.push(...point(i, from, liftFrom), ...point(i + 1, from, liftFrom), ...point(i, to, liftTo), ...point(i, to, liftTo), ...point(i + 1, from, liftFrom), ...point(i + 1, to, liftTo));
    parts.push(ribbon(v, color));
  };
  strip(-width, width, 0, 0, '#8b8784');
  for (const side of [-width, width]) {
    strip(side, side, -0.24, 0.15, '#e9dfcd');
    strip(side * 0.93, side * 0.89, 0.015, 0.015, '#fff3da');
  }
  if (roadClass === 0) strip(-0.08, 0.08, 0.1, 0.1, '#d9cdb9');
  else strip(-0.02, 0.02, 0.015, 0.015, '#ffd98f');

  const piece = (g: BufferGeometry, x: number, h: number, y: number, color: string) => parts.push(part(g.translate(x, h, y), color));
  for (let i = 5; i < last - 4; i += 5) {
    const [x, y, h] = deck[i];
    piece(new CylinderGeometry(0.14, 0.18, h + 0.4, 8), x, h / 2 - 0.15, y, '#b3ada2');
    piece(new BoxGeometry(width * 1.5, 0.14, 0.34).rotateY(-Math.atan2(across(i)[1], across(i)[0])), x, h - 0.08, y, '#b3ada2');
  }
  if (roadClass === 0 && last > 26)
    for (const k of [0.33, 0.67]) {
      const i = Math.round(last * k);
      const [x, y, h] = deck[i];
      const [nx, ny] = across(i);
      for (const side of [-width - 0.15, width + 0.15]) {
        const top = new Vector3(x + nx * side, h + 4.2, y + ny * side);
        piece(new BoxGeometry(0.24, 5.4, 0.24), top.x, h + 1.7, top.z, '#f0e4d0');
        for (const step of [-9, -6, -3, 3, 6, 9]) {
          const foot = deck[i + step];
          if (!foot) continue;
          const end = new Vector3(foot[0] + across(i + step)[0] * side, foot[2] + 0.2, foot[1] + across(i + step)[1] * side);
          const cable = new CylinderGeometry(0.018, 0.018, top.distanceTo(end), 4).rotateX(Math.PI / 2).lookAt(end.clone().sub(top));
          const middle = top.clone().add(end).multiplyScalar(0.5);
          piece(cable, middle.x, middle.y, middle.z, '#fff3da');
        }
      }
      piece(new BoxGeometry(width * 2 + 0.5, 0.26, 0.2).rotateY(-Math.atan2(ny, nx)), x, h + 3.7, y, '#f0e4d0');
    }
  return parts;
} // prettier-ignore

/** Everything that appears once: landmarks and bridges, merged into a single mesh. */
export const createScenery = (land: Landform, places: Places, projection: Projection, materials: Materials) =>
  new Mesh(merge([...landmarks(land, places, projection), ...land.bridges.flatMap(bridge)]), materials.prop);
