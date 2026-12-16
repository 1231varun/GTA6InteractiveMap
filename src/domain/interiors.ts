import type { Landform } from './landform';
import type { Pin } from './pins';

/** Kinds of place you can walk into. Chosen by type; no official list exists. */
export const INTERIORS = {
  shop: { name: 'Clothes, hair and shops', color: '#ff8a6b' },
  cafe: { name: 'Cafes and fast food', color: '#ffc95c' },
  bar: { name: 'Bars and clubs', color: '#e67a96' },
  store: { name: 'Convenience and liquor', color: '#63d2b4' },
  bank: { name: 'Banks and payday loans', color: '#9fd06a' },
  gem: { name: 'Jewelry and pawn shops', color: '#7fc4ff' },
  gun: { name: 'Gun shops', color: '#e8554e' },
  gang: { name: 'Gang sites and labs', color: '#c2a06a' },
  home: { name: 'Safehouses and garages', color: '#ffa24d' },
  work: { name: 'Mod shops', color: '#8fa8c9' },
  gym: { name: 'Gyms', color: '#b6e067' },
} as const;
export type InteriorKind = keyof typeof INTERIORS;

export interface InteriorSite {
  kind: InteriorKind;
  pin: Pin;
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

const BY_LABEL: Record<string, InteriorKind> = {
  Bar: 'bar', Club: 'bar', 'Cafe or takeout': 'cafe', 'Fast food': 'cafe', 'Pawn shop': 'gem', 'Mod shop': 'work', Gym: 'gym',
}; // prettier-ignore
const BY_CATEGORY: Partial<Record<Pin['cat'], InteriorKind>> = {
  shop: 'shop', store: 'store', bank: 'bank', jewel: 'gem', shopgun: 'gun', stash: 'gang', lab: 'gang', home: 'home',
}; // prettier-ignore
const BY_ID: Record<string, InteriorKind> = {
  'o-anchor': 'bar', 'o-nine': 'bar', 'o-vault': 'bar', 'o-jack': 'bar', 'n-pawn': 'gem', 'n-dorado': 'gem', 'x-muscle': 'gym',
}; // prettier-ignore

export function interiorOf(pin: Pin): InteriorKind | undefined {
  if (pin.underwater) return undefined;
  return BY_ID[pin.id] ?? (pin.label ? BY_LABEL[pin.label] : undefined) ?? BY_CATEGORY[pin.cat];
}

/** Streets run every six units, with four building lots to a block. */
export const BLOCK = 6;
export const LOT_OFFSET = 1.28;
export const LOTS = [-LOT_OFFSET, LOT_OFFSET].flatMap((a) =>
  [-LOT_OFFSET, LOT_OFFSET].map((b) => [a, b] as const),
);
export const lotKey = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`;

/** Gives each enterable place its own lot, as close as possible to its position. Moves the pins to match. */
export function placeInteriors(landform: Landform, pins: readonly Pin[]) {
  const taken = new Set<string>();
  const sites: InteriorSite[] = [];
  const isClear = (x: number, y: number) =>
    !taken.has(lotKey(x, y)) &&
    landform.shoreAt(x, y) >= 1.7 &&
    landform.roadAt(x, y) >= 1.2 &&
    landform.urbanAt(x, y) >= 0.12;

  const inTown = (pin: Pin) => {
    const cx = Math.floor(pin.x / BLOCK);
    const cy = Math.floor(pin.y / BLOCK);
    let best: { x: number; y: number; rotation: number; scale: number } | undefined;
    let distance = Infinity;
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++)
        for (const [a, b] of LOTS) {
          const x = (cx + i + 0.5) * BLOCK + a;
          const y = (cy + j + 0.5) * BLOCK + b;
          const d = Math.hypot(x - pin.x, y - pin.y);
          if (d >= distance || !isClear(x, y)) continue;
          distance = d;
          best = { x, y, rotation: b > 0 ? 0 : Math.PI, scale: 1 };
        }
    return best;
  };
  const byTheRoad = (pin: Pin) => {
    let { x, y } = pin;
    for (let i = 0; i < 60; i++) {
      const crowded = sites.some((s) => Math.hypot(s.x - x, s.y - y) < 2.7);
      if (landform.shoreAt(x, y) >= 1.5 && landform.roadAt(x, y) >= 1.3 && !crowded) break;
      const angle = i * 2.4;
      const radius = 0.7 + i * 0.16;
      x = pin.x + Math.cos(angle) * radius;
      y = pin.y + Math.sin(angle) * radius;
    }
    return { x, y, rotation: (pin.x * 7 + pin.y * 13) % 6.28, scale: 1.12 };
  };

  for (const pin of pins) {
    const kind = interiorOf(pin);
    if (!kind) continue;
    const lot = landform.urbanAt(pin.x, pin.y) > 0.16 ? inTown(pin) : undefined;
    if (lot) taken.add(lotKey(lot.x, lot.y));
    const at = lot ?? byTheRoad(pin);
    sites.push({ ...at, kind, pin });
    Object.assign(pin, { x: at.x, y: at.y, interior: kind });
  }
  return { sites, taken };
}
