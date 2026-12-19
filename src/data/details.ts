import type { Vec2 } from '../domain/geometry';
import type { Addition, Category, Details, Extra, GuideBook, Video } from '../domain/pins';
import { PIN_TIMING } from './chapters';
import { MOVED, PLACED, SAME_AS } from './corrections';
import file from './details.json';
import { KIND_LOOT, LOOT } from './loot';
import { RELIC_NOTES } from './relics';

/* What the guides say about each pin and each kind of pin, in our own words. details.json keeps it small:
   sources and videos are listed once, and everything else points to them by number. */

/** Which video, and the second where this very thing is shown if it's known. */
type VideoRef = number | [video: number, start: number];
interface PackedPin {
  name?: string;
  d?: string;
  s?: string[];
  n?: string;
  code?: string;
  r?: string;
  t?: string[];
  c?: string;
  st?: 1;
  src?: number[];
  v?: VideoRef[];
  m?: [title: string, description: string, steps: string[]][];
}
interface PackedKind {
  w?: string;
  h?: string[];
  n?: string;
  r?: string;
  t?: string[];
  c?: string;
  src?: number[];
  v?: VideoRef[];
}
interface Packed {
  sources: string[];
  videos: [id: string, title: string, channel: string][];
  kinds: Record<string, PackedKind>;
  labels: Record<string, string>;
  added: [id: string, cat: Category, label: string | 0, name: string, x: number | null, y: number | null, place: string | 0][]; // prettier-ignore
  pins: Record<string, PackedPin>;
}
const packed = file as unknown as Packed;

const videos = packed.videos.map(([id, title, channel]): Video => ({ id, title, channel }));
/** Videos their makers have since taken down. */
const GONE = new Set(['DXlXdCW_7wo']);
const addresses = (list: number[] = []) => list.map((i) => packed.sources[i]);
const tutorials = (list: VideoRef[] = []) =>
  list
    .map((ref) => (typeof ref === 'number' ? videos[ref] : { ...videos[ref[0]], start: ref[1] }))
    .filter((v) => !GONE.has(v.id));
/** Leaves out whatever isn't there, so it can't wipe what a pin already has. */
const only = <T extends object>(facts: T) =>
  Object.fromEntries(Object.entries(facts).filter(([, v]) => v !== undefined)) as Partial<T>;

const details = new Map(
  Object.entries(packed.pins).map(([id, p]): [string, Details] => [
    id,
    {
      ...only({
        name: p.name,
        description: p.d,
        steps: p.s,
        need: p.n,
        code: p.code,
        reward: p.r,
        tips: p.t,
        clash: p.c,
        story: p.st ? true : undefined,
        videos: p.v && tutorials(p.v),
        extras: p.m?.map(([title, description, steps]): Extra => ({ title, description, steps })),
      }),
      sources: addresses(p.src),
    },
  ]),
);
const additions = packed.added.map(([id, cat, label, name, x, y, place]): Addition => ({
  id,
  cat,
  name,
  label: label || undefined,
  game: x === null || y === null ? undefined : ([x, y] as Vec2),
  place: place || undefined,
}));

/** Everything `buildPins` needs besides the entries and the markers. */
export const GUIDE_BOOK: GuideBook = {
  notes: RELIC_NOTES,
  details,
  additions,
  labels: packed.labels,
  sameAs: SAME_AS,
  moved: MOVED,
  placed: PLACED,
  timing: PIN_TIMING,
  loot: LOOT,
  kindLoot: KIND_LOOT,
};

/** How one kind of place works, for every pin of that kind. */
export interface KindGuide {
  what?: string;
  how: string[];
  need?: string;
  reward?: string;
  tips: string[];
  clash?: string;
  sources: string[];
  videos: Video[];
}
/** Kinds that share an explanation with a broader one. */
const EXPLAINED_BY: Record<string, string> = {
  'Street clothes': 'Clothes',
  'Big bank': 'Bank',
  'High-end jewelry store': 'Jewelry store',
  'Juice bar': 'Cafe or takeout',
  Airport: 'Transport',
  Tower: 'Landmark',
  'Water tower': 'Landmark',
  Lighthouse: 'Landmark',
  Stadium: 'Landmark',
  Museum: 'Landmark',
  Attraction: 'Landmark',
  Mountain: 'Landmark',
};
/** The first of these names that has an explanation, from the most exact to the broadest. */
export function kindGuide(...names: (string | undefined)[]): KindGuide | null {
  for (const name of names) {
    if (!name) continue;
    const kind = packed.kinds[name] ?? packed.kinds[EXPLAINED_BY[name]];
    if (kind) return { what: kind.w, how: kind.h ?? [], need: kind.n, reward: kind.r, tips: kind.t ?? [], clash: kind.c, sources: addresses(kind.src), videos: tutorials(kind.v) }; // prettier-ignore
  }
  return null;
}
export const ALL_SOURCES: readonly string[] = packed.sources;
export const ALL_VIDEOS: readonly Video[] = videos.filter((v) => !GONE.has(v.id));
