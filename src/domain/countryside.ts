import { createRandom, type Vec2 } from './geometry';
import { BOUNDS, type Landform } from './landform';

export type RuralKind =
  | 'house' | 'trailer' | 'barn' | 'silo' | 'cabin' | 'stilts' | 'fuel' | 'store' | 'tower' | 'mast'
  | 'windpump' | 'bales' | 'greenhouse' | 'jetty' | 'boat' | 'pole'; // prettier-ignore

export interface RuralFeature {
  kind: RuralKind;
  x: number;
  y: number;
  /** Which way its front faces, in radians. */
  turn: number;
  size: number;
}

/** How much room each kind needs around it. */
const ROOM: Record<RuralKind, number> = {
  house: 1.5, trailer: 1.2, barn: 2, silo: 0.8, cabin: 1.2, stilts: 1.4, fuel: 2.2, store: 1.6, tower: 1.2, mast: 1,
  windpump: 0.8, bales: 1.1, greenhouse: 1.7, jetty: 1.2, boat: 0.8, pole: 0.2,
}; // prettier-ignore
const CELL = 5;

/** Remembers what stands where, so nothing is built on top of anything else. */
class Ground {
  private readonly cells = new Map<string, { x: number; y: number; room: number }[]>();

  isFree(x: number, y: number, room: number) {
    const [i, j] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (const other of this.cells.get(`${i + a},${j + b}`) ?? [])
          if (Math.hypot(other.x - x, other.y - y) < other.room + room) return false;
    return true;
  }
  take(x: number, y: number, room: number) {
    const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
    const cell = this.cells.get(key);
    if (cell) cell.push({ x, y, room });
    else this.cells.set(key, [{ x, y, room }]);
  }
}

/**
 * Fills the land between the towns: farms among the fields, cabins in the woods,
 * stilt houses in the swamp. It's scenery and marks no real location in the game.
 */
export function planCountryside(
  land: Landform,
  reserved: readonly { x: number; y: number }[],
): RuralFeature[] {
  const random = createRandom(5150);
  const ground = new Ground();
  for (const { x, y } of reserved) ground.take(x, y, 1.6);
  const features: RuralFeature[] = [];

  const add = (kind: RuralKind, x: number, y: number, turn: number, size = 0.9 + random() * 0.2) => {
    const room = ROOM[kind];
    const isDry = land.shoreAt(x, y) > room + 0.8 && !land.isWet(x, y, room * 0.8);
    const isRural = land.urbanAt(x, y) < 0.1;
    if (!isDry || !isRural || land.roadAt(x, y) < room * 0.55 || !ground.isFree(x, y, room)) return false;
    ground.take(x, y, room);
    features.push({ kind, x, y, turn, size });
    return true;
  };

  const settle = ([x, y]: Vec2, [nx, ny]: Vec2) => {
    const facing = Math.atan2(-nx, -ny);
    const [tx, ty] = [-ny, nx];
    const spot = (out: number, along: number): Vec2 => [x + nx * out + tx * along, y + ny * out + ty * along];
    const { wetland, forest, dry } = land.coverAt(x, y);
    if (land.isFarmed(...spot(4, 0))) {
      if (!add('house', ...spot(2.3, 0), facing)) return;
      const side = random() < 0.5 ? 1 : -1;
      add('barn', ...spot(4.6, side * 3.4), facing + (random() < 0.5 ? Math.PI / 2 : 0));
      if (random() < 0.75) add('silo', ...spot(6.6, side * 5), 0);
      if (random() < 0.4) add('silo', ...spot(7.6, side * 3.4), 0);
      if (random() < 0.45) add('windpump', ...spot(5.2, -side * 2.8), random() * 6.28);
      if (random() < 0.25) add('greenhouse', ...spot(8.4, -side * 2), facing);
      for (let i = 0; i < 3; i++)
        if (random() < 0.6) add('bales', ...spot(9 + random() * 5, (random() - 0.5) * 14), random() * 6.28);
    } else if (wetland > 0.45) add(random() < 0.7 ? 'stilts' : 'trailer', ...spot(2, 0), facing);
    else if (forest > 0.45) add('cabin', ...spot(2.1, 0), facing);
    else if (dry > 0.5 || random() < 0.3) {
      const count = 1 + ((random() * 4) | 0);
      for (let i = 0; i < count; i++) add('trailer', ...spot(2.1, i * 2.7), facing + (random() - 0.5) * 0.3);
    } else if (random() < 0.12) add('store', ...spot(2.4, 0), facing);
    else {
      add('house', ...spot(2.3, 0), facing);
      if (random() < 0.4) add('house', ...spot(2.3, 3.4), facing);
    }
  };

  /** Calls back every so often along a road, with the point and the way off it. */
  const along = (
    roadClass: number,
    gap: () => number,
    visit: (at: Vec2, away: Vec2, offset: number) => void,
  ) => {
    for (const road of land.roads) {
      if (road.roadClass !== roadClass) continue;
      let next = gap() * 0.5;
      for (let i = 0; i + 1 < road.deck.length; i++) {
        const [a, b] = [road.deck[i], road.deck[i + 1]];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        next -= length;
        if (next > 0 || length < 1e-3) continue;
        next = gap();
        const side = random() < 0.5 ? 1 : -1;
        const away: Vec2 = [(-(b[1] - a[1]) / length) * side, ((b[0] - a[0]) / length) * side];
        visit([a[0], a[1]], away, [0.85, 0.4, 0.1][roadClass]);
      }
    }
  };
  const facingRoad = ([nx, ny]: Vec2) => Math.atan2(-nx, -ny);
  along(0, () => 70 + random() * 60, ([x, y], n) => {
    if (add('fuel', x + n[0] * 3.6, y + n[1] * 3.6, facingRoad(n)))
      add('store', x + n[0] * 6.4 - n[1] * 2.6, y + n[1] * 6.4 + n[0] * 2.6, facingRoad(n));
  }); // prettier-ignore
  along(1, () => 9 + random() * 13, (at, n) => settle(at, n)); // prettier-ignore
  along(2, () => 6 + random() * 10, (at, n) => settle(at, n)); // prettier-ignore

  for (const area of land.builtAreas) {
    if (area.name === 'suburb') continue;
    for (let i = 0; i < 12; i++) {
      const angle = random() * 6.28;
      const reach = area.radius * 1.25 + 3 + random() * 5;
      if (add('tower', area.x + Math.cos(angle) * reach, area.y + Math.sin(angle) * reach, 0)) break;
    }
  }
  const anywhere = (tries: number, visit: (x: number, y: number) => void) => {
    for (let i = 0; i < tries; i++)
      visit(BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0), BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0));
  };
  let masts = 0;
  anywhere(5000, (x, y) => {
    if (masts < 14 && land.heightAt(x, y) > 15 && add('mast', x, y, random() * 6.28)) masts++;
  });

  // Jetties reach out from the shore, and boats wait a little way off it.
  anywhere(26000, (x, y) => {
    const shore = land.shoreAt(x, y);
    if (shore < -0.1 || shore > 0.5 || land.urbanAt(x, y) > 0.4 || !ground.isFree(x, y, 8)) return;
    const gx = land.shoreAt(x + 1, y) - land.shoreAt(x - 1, y);
    const gy = land.shoreAt(x, y + 1) - land.shoreAt(x, y - 1);
    if (Math.hypot(gx, gy) < 0.8) return;
    ground.take(x, y, ROOM.jetty);
    features.push({ kind: 'jetty', x, y, turn: Math.atan2(-gx, -gy), size: 0.9 + random() * 0.4 });
  });
  anywhere(5200, (x, y) => {
    const shore = land.shoreAt(x, y);
    if (shore > -2.2 || shore < -13 || !ground.isFree(x, y, 5)) return;
    ground.take(x, y, ROOM.boat);
    features.push({ kind: 'boat', x, y, turn: random() * 6.28, size: 0.8 + random() * 0.7 });
  });

  // Utility poles keep to one side of the main roads.
  for (const road of land.roads) {
    if (road.roadClass !== 1) continue;
    for (let i = 3; i + 1 < road.deck.length; i += 4) {
      const [[ax, ay], [bx, by]] = [road.deck[i], road.deck[i + 1]];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [-(by - ay) / length, (bx - ax) / length];
      const [x, y] = [ax + nx * 0.95, ay + ny * 0.95];
      if (land.shoreAt(x, y) < 1 || land.urbanAt(x, y) > 0.2 || land.roadAt(x, y) < 0.3) continue;
      if (ground.isFree(x, y, ROOM.pole))
        features.push({ kind: 'pole', x, y, turn: Math.atan2(nx, ny), size: 1 });
    }
  }
  return features;
}
