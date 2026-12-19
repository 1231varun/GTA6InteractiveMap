import type { Closing, Timed } from './chapters';
import type { Vec2 } from './geometry';
import type { Land } from './landform';
import type { Loot } from './loot';
import type { Places } from './places';
import type { Projection } from './projection';

export const CATEGORIES = [
  'gun', 'cache', 'shopgun', 'safe', 'stash', 'lab', 'bank', 'jewel', 'fence', 'atm', 'store', 'scoop',
  'card', 'scan', 'style', 'flamingo', 'meteor', 'dive', 'treasure', 'watch', 'art', 'egg',
  'car', 'fun', 'jump', 'flight', 'race', 'game', 'fish', 'event',
  'home', 'sight', 'mine', 'food', 'shop', 'garage', 'cash', 'service', 'travel',
] as const; // prettier-ignore
export type Category = (typeof CATEGORIES)[number];

/** A tutorial on YouTube. */
export interface Video {
  id: string;
  title: string;
  channel: string;
  /** Second to start from. */
  start?: number;
}
/** A second thing to do at the same place. */
export interface Extra {
  title: string;
  description: string;
  steps: string[];
}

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
  /** Keys of the source list, or web addresses. */
  sources: string[];
  /** A more exact kind than the category, such as "Bar". */
  label?: string;
  need?: string;
  reward?: string;
  /** What it pays, with the number of sites that agree. */
  loot?: Loot;
  tips?: string[];
  videos?: Video[];
  extras?: Extra[];
  code?: string;
  clash?: string;
  /** Chapter it becomes available. */
  chapter?: number;
  /** When it stops being possible, if it does. */
  closes?: Closing;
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

/** Names the exact kind a pin belongs to within its category. Every random event is a kind of its own. */
export const kindKey = (pin: Pick<Pin, 'cat' | 'label' | 'name'>) =>
  `${pin.cat}/${pin.cat === 'event' ? pin.name : (pin.label ?? '')}`;

/** Whether there's anything to read about a pin besides its name. */
export const hasDirections = (pin: Pin) => !pin.imported || !!pin.description || pin.steps.length > 0;

/** Written by hand from published guides. */
export type GuideEntry = Pin;

/** Our own directions for an imported marker. */
export interface MarkerNote {
  partOf: string;
  steps: string[];
  sources: string[];
}

/** What newer guides say about a pin. Anything given here takes the place of what the pin had. */
export type Details = Partial<
  Pick<Pin, 'name' | 'description' | 'steps' | 'need' | 'code' | 'reward' | 'tips' | 'clash' | 'videos' | 'extras' | 'story' | 'chapter' | 'closes'> // prettier-ignore
> & { sources: string[] };
/** A pin of its own that no marker covers. Without a position it sits roughly in its area. */
export interface Addition {
  id: string;
  cat: Category;
  label?: string;
  name: string;
  game?: Vec2;
  place?: string;
}

/** A better position for a pin. */
export interface Move {
  game: Vec2;
  /** Set when the old town was wrong too. */
  place?: string;
  /** Only the right area, because no source gives the exact spot. */
  approximate?: boolean;
}

/** Everything written about the pins, kept apart from where they are. */
export interface GuideBook {
  notes?: Readonly<Record<string, MarkerNote>>;
  details?: ReadonlyMap<string, Details>;
  additions?: readonly Addition[];
  labels?: Readonly<Record<string, string>>;
  /** Written entries and the marker that shows the same thing. */
  sameAs?: Readonly<Record<string, string>>;
  moved?: Readonly<Record<string, Move>>;
  /** The district a pin is in, where it isn't the nearest one. */
  placed?: Readonly<Record<string, string>>;
  /** When pins open and close, where guides say. */
  timing?: ReadonlyMap<string, Timed>;
  /** What single places pay. */
  loot?: ReadonlyMap<string, Loot>;
  /** What every place of a kind pays, for those nobody wrote about one by one. */
  kindLoot?: Readonly<Record<string, Loot>>;
}

type MarkerRow = [id: string, x: number, y: number, name: string | 0, low?: number, code?: string];
export interface MarkerFile {
  links: Record<string, number[]>;
  groups: { c: string; l: string; m: MarkerRow[] }[];
}

export const IMPORT_SOURCE = 'JR';
const AT_SEA: ReadonlySet<string> = new Set(['dive', 'treasure', 'fish', 'flight']);

/** Adds what newer guides say to a pin, and keeps what they don't mention. */
export function applyDetails(pin: Pin, details?: Details): Pin {
  if (!details) return pin;
  const { sources, ...facts } = details;
  return { ...pin, ...facts, sources: [...new Set([...pin.sources, ...sources])] };
}

/** Combines the written guide with imported marker positions. */
export function buildPins(
  entries: readonly GuideEntry[],
  markers: MarkerFile,
  places: Places,
  landform: Pick<Land, 'ashore'>,
  projection: Projection,
  { notes = {}, details = new Map(), additions = [], labels = {}, sameAs = {}, moved = {}, placed = {}, timing = new Map(), loot = new Map(), kindLoot = {} }: GuideBook = {}, // prettier-ignore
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
  const twins = new Set(Object.values(sameAs));
  const twinOf = new Map<string, { game: Vec2; label: string }>();
  for (const { l, m } of markers.groups)
    for (const [id, X, Y] of m) if (twins.has(id)) twinOf.set(id, { game: [X, Y], label: l });

  const guide = entries.map((entry): Pin => {
    const link = markers.links[entry.id];
    const move = moved[entry.id];
    const twin = twinOf.get(sameAs[entry.id]);
    const game = move?.game ?? twin?.game ?? (link ? ([link[0], link[1]] as Vec2) : undefined);
    const [x, y] = settle(game ? projection.toMap(game) : [entry.x, entry.y], !!entry.underwater);
    const approximate = game ? !!move?.approximate : entry.approximate;
    const label = entry.label ?? labels[entry.id] ?? twin?.label;
    return {
      ...entry,
      x,
      y,
      game,
      approximate,
      label,
      place: placed[entry.id] ?? move?.place ?? entry.place,
    };
  });
  const imported = markers.groups.flatMap(({ c, l, m }) =>
    m.flatMap(([id, X, Y, name, low, code]): Pin[] => {
      if (twins.has(id)) return [];
      const underwater = !!low || AT_SEA.has(c);
      const game = moved[id]?.game ?? ([X, Y] as Vec2);
      const [x, y] = settle(projection.toMap(game), underwater);
      return [{
        id, cat: c as Category, name: name || l, label: l, description: '', x, y, game,
        underwater, code, place: placed[id] ?? moved[id]?.place ?? nearestPlace(x, y), imported: true,
        partOf: notes[id]?.partOf, steps: notes[id]?.steps ?? [], sources: [IMPORT_SOURCE, ...(notes[id]?.sources ?? [])],
      }]; // prettier-ignore
    }),
  );
  // Several without a position share an area, so they spread out around its middle.
  const crowd = new Map<string, number>();
  const extra = additions.map(({ id, cat, label, name, place, ...given }): Pin => {
    const move = moved[id];
    const game = move?.game ?? given.game;
    const middle = places[place ?? ''];
    const n = (crowd.get(place ?? '') ?? 0) + (game ? 0 : 1);
    crowd.set(place ?? '', n);
    const spread: Vec2 = [(middle?.x ?? 0) + Math.cos(n * 2.4) * (4 + n * 1.2), (middle?.y ?? 0) + Math.sin(n * 2.4) * (4 + n * 1.2)]; // prettier-ignore
    const [x, y] = settle(game ? projection.toMap(game) : spread, false);
    return { id, cat, label, name, x, y, game, approximate: move ? !!move.approximate : !game, place: move?.place ?? place ?? nearestPlace(x, y), description: '', steps: [], sources: [] }; // prettier-ignore
  });
  return [...guide, ...imported, ...extra].map((pin) => {
    const { chapter, closes } = timing.get(pin.id) ?? {};
    const known = applyDetails(pin, details.get(pin.id));
    const own = loot.get(pin.id);
    return {
      ...known,
      chapter: chapter ?? known.chapter,
      closes: closes ?? known.closes,
      loot: own ?? kindLoot[known.label ?? ''],
      // The pages a place's loot was read on are sources of that pin like any other.
      sources: own ? [...new Set([...known.sources, ...own.pages])] : known.sources,
    };
  });
}
