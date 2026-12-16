import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Quaternion, Vector3, type Material } from 'three'; // prettier-ignore
import { planBoatRoutes } from '../../domain/boat-routes';
import { createRandom } from '../../domain/geometry';
import type { Road } from '../../domain/landform';
import { lanesAt } from '../../domain/road-markings';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { boatModel, wakeModel, type BoatKind } from './boats';
import { box, merge } from './geometry-kit';
import type { Materials } from './materials';
import { displayColor } from './palette';
import { planeModel } from './planes';
import { FLEET, vehicleModel, type VehicleKind } from './vehicles';

type Deck = Road['deck'];

/** A spot part-way along a deck, and the direction of travel there. */
function along(deck: Deck, at: number) {
  const last = deck.length - 1;
  const k = Math.min(last - 1, Math.max(0, Math.floor(at)));
  const f = at - k;
  const [[ax, ay, ah], [bx, by, bh]] = [deck[k], deck[k + 1]];
  return {
    x: ax + (bx - ax) * f,
    y: ay + (by - ay) * f,
    h: ah + (bh - ah) * f,
    dx: bx - ax,
    dy: by - ay,
    dh: bh - ah,
  };
}
/** A fan of light on the road ahead. Its coordinates double as the distance from its bright end. */
function beamModel() {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, -0.06, 0, 0, 0.06, 0.95, 0, -0.3, 0.95, 0, -0.3, 0, 0, 0.06, 0.95, 0, 0.3], 3)); // prettier-ignore
  return g;
}
const matrix = new Matrix4();
const [spot, size, turn] = [new Vector3(), new Vector3(), new Quaternion()];
const [east, ahead] = [new Vector3(1, 0, 0), new Vector3()];

function put(
  mesh: InstancedMesh,
  i: number,
  x: number,
  h: number,
  y: number,
  dx: number,
  dh: number,
  dy: number,
  scale = 1,
) {
  // prettier-ignore
  ahead.set(dx, 0, dy).normalize();
  turn.setFromUnitVectors(east, ahead);
  // Turning straight back has no single axis, so name one.
  if (ahead.x < -0.9999) turn.set(0, 1, 0, 0);
  matrix.compose(spot.set(x, h, y), turn, size.set(scale, scale, scale));
  if (dh) {
    const pitch = Math.atan2(dh, Math.hypot(dx, dy));
    matrix.multiply(new Matrix4().makeRotationZ(pitch));
  }
  mesh.setMatrixAt(i, matrix);
}
const instances = (model: BufferGeometry, materials: Materials, count: number) => {
  const mesh = new InstancedMesh(model, materials.painted, count);
  mesh.frustumCulled = false;
  return mesh;
};

const CELL = 12;
/** How many cars to check each frame for having been left behind. */
const CHECKED = 60;
/** Cars for each spot on a road where one could be. */
const BUSY = 0.17;

interface Car {
  kind: VehicleKind;
  route: Road;
  deck: Deck;
  at: number;
  direction: number;
  speed: number;
  /** Which lane it keeps to, from 0 on the inside to nearly 1 on the outside. */
  lane: number;
}

/**
 * Cars on the measured roads. They keep to their lane and turn round at dead ends. There are far more
 * roads than cars, so the ones left behind reappear on a road near wherever you're looking.
 */
function cars(land: SurveyedLand, count: number, materials: Materials, glow: Material) {
  const random = createRandom(12);
  const routes = land.roads.filter((r) => r.deck.length > 20);
  const cells = new Map<string, { route: Road; at: number }[]>();
  for (const route of routes)
    // Busier roads are listed more often, so they're picked more often.
    for (let at = 1; at < route.deck.length - 1; at += [2, 4, 8][route.roadClass]) {
      const key = `${Math.floor(route.deck[at][0] / CELL)},${Math.floor(route.deck[at][1] / CELL)}`;
      const cell = cells.get(key);
      if (cell) cell.push({ route, at });
      else cells.set(key, [{ route, at }]);
    }
  const everywhere = [...cells.values()].flat();

  const drive = (car: Pick<Car, 'kind'>, { route, at }: { route: Road; at: number }): Car => {
    const { deck, roadClass } = route;
    const { isOneWay } = lanesAt(route, at);
    return Object.assign(car, {
      route,
      deck,
      at,
      direction: isOneWay || random() < 0.5 ? 1 : -1,
      speed: [4.2, 2.1, 1.4][roadClass] * (0.85 + random() * 0.35),
      lane: random(),
    });
  };
  const anywhere = () => everywhere[(random() * everywhere.length) | 0];
  const kinds = Object.keys(FLEET) as VehicleKind[];
  const pickKind = () => {
    let t = random();
    return kinds.find((k) => (t -= FLEET[k].share) < 0) ?? 'sedan';
  };
  const fleet = Array.from({ length: routes.length ? count : 0 }, () =>
    drive({ kind: pickKind() }, anywhere()),
  );
  const near = (x: number, y: number, range: number) => {
    for (let tries = 0; tries < 8; tries++) {
      const [angle, far] = [random() * Math.PI * 2, Math.sqrt(random()) * range];
      const cell = cells.get(`${Math.floor((x + Math.cos(angle) * far) / CELL)},${Math.floor((y + Math.sin(angle) * far) / CELL)}`); // prettier-ignore
      if (cell) return cell[(random() * cell.length) | 0];
    }
    return null;
  };

  let active = fleet.length;
  const group = new Group();
  const meshes = new Map(
    kinds.map((kind) => {
      const total = fleet.filter((c) => c.kind === kind).length;
      const mesh = instances(vehicleModel(kind), materials, Math.max(1, total));
      const { paint } = FLEET[kind];
      for (let i = 0; i < total; i++) mesh.setColorAt(i, displayColor(paint[(random() * paint.length) | 0]));
      group.add(mesh);
      return [kind, mesh];
    }),
  );
  /** Headlights, thrown on the road ahead. */
  const beams = new InstancedMesh(beamModel(), glow, Math.max(1, fleet.length));
  beams.frustumCulled = false;
  for (let i = 0; i < fleet.length; i++) beams.setColorAt(i, displayColor('#fff0cc'));
  group.add(beams);
  let checked = 0;
  let frame = 0;
  /** Quiet places get fewer cars, so a country lane doesn't fill up. */
  const roomFor = (x: number, y: number, range: number) => {
    let spots = 0;
    const reach = Math.ceil(range / CELL);
    const [ci, cj] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++)
        if (Math.hypot(i, j) <= reach) spots += cells.get(`${ci + i},${cj + j}`)?.length ?? 0;
    return Math.min(fleet.length, Math.round(spots * BUSY));
  };
  return {
    group,
    move(seconds: number, at: { x: number; z: number }, pixel: number) {
      const range = Math.min(260, Math.max(24, pixel * 1100));
      if (frame++ % 20 === 0) active = roomFor(at.x, at.z, range);
      for (let k = 0; k < Math.min(CHECKED, active); k++) {
        const car = fleet[(checked = (checked + 1) % active)];
        const [x, y] = car.deck[Math.floor(car.at)];
        if (Math.hypot(x - at.x, y - at.z) < range * 1.15) continue;
        const spot = near(at.x, at.z, range);
        if (spot) drive(car, spot);
      }
      const used = new Map(kinds.map((k) => [k, 0]));
      fleet.slice(0, active).forEach((car, i) => {
        car.at += car.speed * car.direction * seconds;
        const last = car.deck.length - 1.001;
        if (car.at > last || car.at < 0) {
          car.at = Math.min(last, Math.max(0, car.at));
          if (lanesAt(car.route, Math.floor(car.at)).isOneWay) car.at = last - car.at;
          else car.direction *= -1;
        }
        const { x, y, h, dx, dy, dh } = along(car.deck, car.at);
        const { inner, outer, lanes } = lanesAt(car.route, Math.floor(car.at));
        const off = inner + ((outer - inner) * (Math.floor(car.lane * lanes) + 0.5)) / lanes;
        const side = (off * car.direction) / (Math.hypot(dx, dy) || 1);
        const mesh = meshes.get(car.kind)!;
        const n = used.get(car.kind)!;
        used.set(car.kind, n + 1);
        const [px, py] = [x - dy * side, y + dx * side];
        const [ax, ay] = [dx * car.direction, dy * car.direction];
        const ground = Math.max(h, land.heightAt(px, py) + 0.03);
        put(mesh, n, px, ground + 0.02, py, ax, dh * car.direction, ay);
        const reach = FLEET[car.kind].length / 2 / (Math.hypot(ax, ay) || 1);
        put(beams, i, px + ax * reach, ground + 0.04, py + ay * reach, ax, dh * car.direction, ay);
      });
      beams.count = active;
      beams.instanceMatrix.needsUpdate = true;
      for (const [kind, mesh] of meshes) {
        mesh.count = used.get(kind)!;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/** Boats that follow the coast, each with its wake. */
function boats(land: SurveyedLand, count: number, materials: Materials) {
  const random = createRandom(31);
  const routes = planBoatRoutes(land, { x0: 60, y0: -130, x1: 1000, y1: 1180 }, Math.ceil(count * 0.7));
  const PLAN: { kind: BoatKind; share: number; pace: number; wake: number }[] = [
    { kind: 'speedboat', share: 0.42, pace: 1.5, wake: 0.75 },
    { kind: 'cruiser', share: 0.22, pace: 0.8, wake: 0.9 },
    { kind: 'sailboat', share: 0.2, pace: 0.35, wake: 0.35 },
    { kind: 'trawler', share: 0.1, pace: 0.45, wake: 0.8 },
    { kind: 'yacht', share: 0.06, pace: 0.5, wake: 1.6 },
  ];
  const fleet = Array.from({ length: routes.length ? count : 0 }, (_, i) => {
    const deck: Deck = routes[i % routes.length].map(([x, y]) => [x, y, land.heightAt(x, y)]);
    let t = random();
    const plan = PLAN.find((p) => (t -= p.share) < 0) ?? PLAN[0];
    return { plan, deck: i % 2 ? deck : deck.reverse(), at: random() * (deck.length - 2), speed: plan.pace * (0.8 + random() * 0.5), scale: 0.9 + random() * 0.25, phase: random() * 6 }; // prettier-ignore
  });
  const hulls = ['#ffffff', '#ffffff', '#f7efe0', '#cfe4ea', '#ef8fa8', '#5f7fb0'];
  const meshes = PLAN.map(({ kind }) => {
    const own = fleet.filter((b) => b.plan.kind === kind);
    const mesh = instances(boatModel(kind), materials, Math.max(1, own.length));
    mesh.count = own.length;
    own.forEach((_, i) => mesh.setColorAt(i, displayColor(hulls[(random() * hulls.length) | 0])));
    return { mesh, own };
  });
  const wakes = instances(wakeModel(), materials, Math.max(1, fleet.length));
  wakes.count = fleet.length;
  fleet.forEach((_, i) => wakes.setColorAt(i, displayColor('#ffffff')));
  let clock = 0;
  return {
    meshes: [...meshes.map((m) => m.mesh), wakes],
    move(seconds: number) {
      clock += seconds;
      let n = 0;
      for (const { mesh, own } of meshes) {
        own.forEach((boat, i) => {
          const last = boat.deck.length - 1.001;
          boat.at += boat.speed * seconds;
          if (boat.at > last) {
            boat.at = 0;
            boat.deck.reverse();
          }
          const { x, y, h, dx, dy } = along(boat.deck, boat.at);
          const bob = Math.sin(clock * 1.7 + boat.phase) * 0.01;
          put(mesh, i, x, h + 0.02 + bob, y, dx, 0, dy, boat.scale);
          put(wakes, n++, x, h + 0.045, y, dx, 0, dy, boat.scale * boat.plan.wake);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
      wakes.instanceMatrix.needsUpdate = true;
    },
  };
}

const CARRIAGES = 6;
/** Trains on the longest stretches of track, shuttling from end to end. */
function trains(land: SurveyedLand, materials: Materials) {
  const tracks = [...land.rails].sort((a, b) => b.deck.length - a.deck.length).slice(0, 9).filter((r) => r.deck.length > 120); // prettier-ignore
  const model = merge([
    box(1.36, 0.23, 0.23, 0, 0.05, 0),
    box(1.2, 0.07, 0.235, 0, 0.15, 0, '#33434f'),
    box(1.28, 0.03, 0.17, 0, 0.28, 0, '#c9ced2'),
    box(1.37, 0.03, 0.236, 0, 0.09, 0, '#ff7fa8'),
  ]);
  const mesh = instances(model, materials, tracks.length * CARRIAGES);
  const running = tracks.map(({ deck }, i) => ({ deck, at: (deck.length * (i + 1)) / 11, direction: i % 2 ? 1 : -1, wait: 0 })); // prettier-ignore
  running.forEach((_, t) => {
    for (let k = 0; k < CARRIAGES; k++) mesh.setColorAt(t * CARRIAGES + k, displayColor('#f1ece4'));
  });
  return {
    mesh,
    move(seconds: number) {
      running.forEach((train, t) => {
        const room = CARRIAGES * 3.24;
        if (train.wait > 0) train.wait -= seconds;
        else train.at += train.direction * 3 * seconds;
        const last = train.deck.length - 1.001 - room;
        if (train.at > last || train.at < 0) {
          train.at = Math.min(last, Math.max(0, train.at));
          train.direction *= -1;
          train.wait = 4;
        }
        for (let k = 0; k < CARRIAGES; k++) {
          const { x, y, h, dx, dy, dh } = along(train.deck, train.at + k * 3.24);
          put(mesh, t * CARRIAGES + k, x, h + 0.02, y, dx, dh, dy);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Planes coming in to land and taking off again on the two longest runways, which are the city airport's. */
function planes(land: SurveyedLand, materials: Materials) {
  const strips = [...land.runways].sort((a, b) => b.deck.length - a.deck.length).slice(0, 2);
  const flights = strips.flatMap(({ deck }, i) => {
    const [a, b] = [deck[0], deck[deck.length - 1]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 30) return [];
    const way = { x: (b[0] - a[0]) / length, y: (b[1] - a[1]) / length };
    return [0, 0.5].map((shift) => ({ a, way, length, t: (shift + i * 0.31) % 1, isLanding: shift === 0 }));
  });
  const mesh = instances(planeModel(), materials, flights.length);
  flights.forEach((_, i) => mesh.setColorAt(i, displayColor('#ffffff')));
  const FAR = 230;
  return {
    mesh,
    move(seconds: number) {
      flights.forEach((flight, i) => {
        flight.t = (flight.t + seconds / 46) % 1;
        const { a, way, length, t, isLanding } = flight;
        // Landing: a long straight descent, then a roll to a stop. Taking off is the same, backwards.
        const s = isLanding ? t : 1 - t;
        const air = 0.72;
        const reach = s < air ? -FAR * (1 - s / air) ** 1.0 + length * 0.12 * (s / air) : length * (0.12 + 0.76 * (1 - (1 - (s - air) / (1 - air)) ** 2)); // prettier-ignore
        const height = s < air ? 26 * Math.max(0, 1 - s / air) ** 1.25 : 0;
        const on = isLanding ? reach : length - reach;
        const [x, y] = [a[0] + way.x * on, a[1] + way.y * on];
        const pitch = height > 0 ? (isLanding ? 0.02 : 0.2) : 0;
        const fade = Math.min(1, s * 14, (1 - s) * 16 + (isLanding ? 0 : 1));
        put(mesh, i, x, Math.max(0.1, land.heightAt(x, y)) + height + 0.06, y, way.x, pitch, way.y, 1.15 * Math.max(0.001, fade)); // prettier-ignore
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Everything that moves on the measured land. */
export function createMovers(land: SurveyedLand, count: number, materials: Materials, glow: Material) {
  const [road, water, track, air] = [cars(land, count, materials, glow), boats(land, Math.round(count / 9), materials), trains(land, materials), planes(land, materials)]; // prettier-ignore
  const group = new Group();
  group.add(road.group, ...water.meshes, track.mesh, air.mesh);
  return {
    group,
    /** Small things only show up close; trains and planes can be seen from further away. */
    move(seconds: number, at: { x: number; z: number }, pixel: number) {
      road.group.visible = pixel < 0.3;
      if (road.group.visible) road.move(seconds, at, pixel);
      for (const mesh of water.meshes) mesh.visible = pixel < 0.5;
      if (pixel < 0.5) water.move(seconds);
      track.move(seconds);
      air.move(seconds);
    },
  };
}
