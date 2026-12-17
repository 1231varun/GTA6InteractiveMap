import { createRandom, type Vec2 } from '../../domain/geometry';
import { STYLE } from '../../domain/building-kinds';
import { contains } from '../../domain/survey-heights';
import type { RaisedBuilding } from '../../domain/survey-sites';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { ShapeSheet, type ShapeTile, type Thing } from '../../domain/tiles';
import { buildDeck, launchShip } from './at-sea-forms';
import { DETAIL, layPad, raiseBuilding, type RoofDeck } from './building-forms';

export const CITY_TILE = 40;

/** Things found on flat roofs. */
export type RoofThing = 'cooler' | 'stairs' | 'ducts' | 'tank' | 'mast' | 'solar' | 'skylight';

/** Every building on its real outline, tile by tile, largest first so a distant tile can stop early. */
export function planCity(
  land: SurveyedLand,
  buildings: readonly RaisedBuilding[],
  helipads: readonly Vec2[],
) {
  // Volumes that touch share one ground level, so their floors line up.
  let ground = 0;
  const cells = new Map<string, { building: RaisedBuilding; ground: number }[]>();
  for (const building of buildings) {
    const { x, y } = building;
    if (!building.isJoined) ground = Math.max(0.1, land.heightAt(x, y));
    const key = `${Math.floor(x / CITY_TILE)},${Math.floor(y / CITY_TILE)}`;
    const cell = cells.get(key);
    if (cell) cell.push({ building, ground });
    else cells.set(key, [{ building, ground }]);
  }
  const random = createRandom(909);
  const equipment = new Map<RoofThing, Thing[]>();
  const tiles = [...cells].map(([key, list]): ShapeTile => {
    const [i, j] = key.split(',').map(Number);
    const sheet = new ShapeSheet((i + 0.5) * CITY_TILE, (j + 0.5) * CITY_TILE, Object.keys(DETAIL).length);
    list.sort((a, b) => b.building.area * b.building.height - a.building.area * a.building.height);
    for (const { building, ground } of list) {
      if (building.ship) {
        launchShip(sheet, building.ship, ground, land.scale);
        continue;
      }
      if (building.lift && !building.isOnTop) {
        buildDeck(sheet, building.outline, building.lift, building.isDeck ? 0 : 2.4, ground, land.scale);
        if (building.isDeck) continue;
      }
      const deck = raiseBuilding(sheet, building, ground, land.scale);
      if (!deck) continue;
      const pad = building.hasHelipad && helipads.find((h) => contains(building.outline, h[0], h[1]));
      if (pad) layPad(sheet, pad, ground, deck.height - ground);
      equip({ ...deck, pad }, random, equipment);
    }
    const tile = sheet.pack();
    return { ...tile, top: tile.top + Math.max(...list.map((b) => b.ground)) };
  });
  return { tiles, equipment };
}

/** Puts equipment on a flat roof: more on bigger ones, and of a kind that suits the building. */
function equip({ ring, height, area, style, isTall, pad }: RoofDeck, random: () => number, placed: Map<RoofThing, Thing[]>) {
  if (area < 90) return;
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
    const kind: RoofThing = style === STYLE.shed ? (roll < 0.6 ? 'skylight' : roll < 0.8 ? 'cooler' : 'solar')
      : n === 0 ? 'stairs' : isTall && n === 1 ? 'mast' : roll < 0.45 ? 'cooler' : roll < 0.68 ? 'ducts' : roll < 0.8 ? 'solar' : roll < 0.9 && !isTall ? 'tank' : 'cooler';
    const size = 0.9 + random() * 0.35;
    const thing: Thing = { x, h: height, y, turn: turn + (random() < 0.3 ? Math.PI / 2 : 0), size: [size, size, size], color: 0xffffff };
    const list = placed.get(kind);
    if (list) list.push(thing);
    else placed.set(kind, [thing]);
    n++;
  }
} // prettier-ignore
