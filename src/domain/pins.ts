import type { Vec2 } from './geometry';
import type { Landform } from './landform';
import type { Places } from './places';
import type { Projection } from './projection';

export const CATEGORIES = [
  'gun', 'cache', 'shopgun', 'safe', 'stash', 'lab', 'bank', 'jewel', 'fence', 'atm', 'store', 'scoop',
  'card', 'scan', 'style', 'flamingo', 'meteor', 'dive', 'treasure', 'watch', 'art', 'egg',
  'car', 'fun', 'jump', 'flight', 'race', 'game', 'fish', 'event',
  'home', 'sight', 'mine', 'food', 'shop', 'garage', 'cash', 'service', 'travel',
] as const; // prettier-ignore
export type Category = (typeof CATEGORIES)[number];

export interface Pin {
  id: string;
  cat: Category;
  name: string;
  /** Position on the drawn map. */
  x: number;
  y: number;
  place: string;
  description: string;
  steps: string[];
  sources: string[];
  /** A more exact kind than the category, such as "Bar". */
  label?: string;
  need?: string;
  code?: string;
  clash?: string;
  /** Chapter it becomes available. */
  chapter?: number;
  underwater?: boolean;
  approximate?: boolean;
  story?: boolean;
  /** Position in game coordinates, when known. */
  game?: Vec2;
  /** Imported: a name and a position, with no written steps. */
  imported?: boolean;
  /** The entry this one belongs to, such as the wreck a relic lies in. */
  partOf?: string;
  /** Set when the place can be entered. */
  interior?: string;
  /** Photo pair, when the photos are on this computer. */
  photos?: { label: string; url: string }[];
}

/** Written by hand from published guides. */
export type GuideEntry = Pin;

/** Our own directions for an imported marker. */
export interface MarkerNote {
  partOf: string;
  steps: string[];
  sources: string[];
}

type MarkerRow = [id: string, x: number, y: number, name: string | 0, low?: number, code?: string];
export interface MarkerFile {
  links: Record<string, number[]>;
  groups: { c: string; l: string; m: MarkerRow[] }[];
}

export const IMPORT_SOURCE = 'JR';
const AT_SEA: ReadonlySet<string> = new Set(['dive', 'treasure', 'fish', 'flight']);

/** Combines the written guide with imported marker positions. */
export function buildPins(
  entries: readonly GuideEntry[],
  markers: MarkerFile,
  places: Places,
  landform: Landform,
  projection: Projection,
  notes: Readonly<Record<string, MarkerNote>> = {},
): Pin[] {
  const towns = Object.entries(places).filter(([, p]) => p.tier > 1 && !p.water);
  const nearestPlace = (x: number, y: number) => {
    let best = towns[0][0];
    let distance = Infinity;
    for (const [key, p] of towns) {
      const d = Math.hypot(p.x - x, p.y - y) - (p.u ?? 0) * 0.4;
      if (d < distance) [distance, best] = [d, key];
    }
    return best;
  };
  const settle = (at: Vec2, atSea: boolean): Vec2 => (atSea ? at : landform.ashore(at[0], at[1]));

  const guide = entries.map((entry): Pin => {
    const link = markers.links[entry.id];
    const game = link ? ([link[0], link[1]] as Vec2) : undefined;
    const [x, y] = settle(game ? projection.toMap(game) : [entry.x, entry.y], !!entry.underwater);
    return { ...entry, x, y, game, approximate: game ? false : entry.approximate };
  });
  const imported = markers.groups.flatMap(({ c, l, m }) =>
    m.map(([id, X, Y, name, low, code]): Pin => {
      const underwater = !!low || AT_SEA.has(c);
      const [x, y] = settle(projection.toMap([X, Y]), underwater);
      return {
        id, cat: c as Category, name: name || l, label: l, description: name ? l : '', x, y, game: [X, Y],
        underwater, code, place: nearestPlace(x, y), imported: true,
        partOf: notes[id]?.partOf, steps: notes[id]?.steps ?? [], sources: [IMPORT_SOURCE, ...(notes[id]?.sources ?? [])],
      }; // prettier-ignore
    }),
  );
  return [...guide, ...imported];
}
