import type { Good, Haul, Loot } from '../domain/loot';
import file from './loot.json';
import { siteName } from './sites';

/* What each place pays, and which pages say so. Every figure was read on the pages it lists, page by page,
   so the number of different sites behind a figure can be counted. loot.json keeps it small:
   pages are listed once, and everything else points to them by number. */

/**
 * The good, its lowest and highest worth (0 when no page gives one), how much there is, the pages that say it's
 * there, and how many of those, counted from the first, give figures that fit together.
 */
type PackedHaul = [
  good: Good,
  low: number,
  high: number,
  amount: string | 0,
  pages: number[],
  priced: number,
];
interface PackedLoot {
  /** The whole take. */
  w?: [low: number, high: number];
  /** Pages whose figures for the whole take fit together. */
  p?: number[];
  g?: PackedHaul[];
  /** A figure that doesn't fit the others. */
  x?: string;
}
/** What one of something usually sells for. */
type PackedPrice = [good: Good, one: string, low: number, high: number, pages: number[]];
interface Packed {
  pages: string[];
  prices: PackedPrice[];
  /** Rules that change what loot is worth, each with the pages that state it. */
  notes: [text: string, pages: number[]][];
  /** Said of every place of a kind. */
  kinds: Record<string, PackedLoot>;
  pins: Record<string, PackedLoot>;
}
const packed = file as unknown as Packed;

const sites = (pages: number[] = []) => [...new Set(pages.map((i) => siteName(packed.pages[i])))];
const unpack = ({ w, p, g = [], x }: PackedLoot, typical = false): Loot => ({
  worth: w && { low: w[0], high: w[1] },
  sites: sites(p),
  hauls: g.map(([good, low, high, amount, pages, priced]): Haul => ({
    good,
    worth: high ? { low, high } : undefined,
    amount: amount || undefined,
    sites: sites(pages),
    priced: sites(pages.slice(0, priced)),
  })),
  odd: x,
  typical: typical || undefined,
  pages: [...new Set([...(p ?? []), ...g.flatMap((haul) => haul[4])])].map((i) => packed.pages[i]),
});

/** What guides say about single places. */
export const LOOT: ReadonlyMap<string, Loot> = new Map(
  Object.entries(packed.pins).map(([id, loot]) => [id, unpack(loot)]),
);
/** What guides say about every place of a kind, such as any towable ATM. */
export const KIND_LOOT: Readonly<Record<string, Loot>> = Object.fromEntries(
  Object.entries(packed.kinds).map(([kind, loot]) => [kind, unpack(loot, true)]),
);
/** What one of something usually sells for, with the sites that say so. */
export const PRICES = packed.prices.map(([good, one, low, high, pages]) => ({
  good,
  one,
  worth: { low, high },
  sites: sites(pages),
  pages: pages.map((i) => packed.pages[i]),
}));
/** What's good to know before counting on a figure. */
export const LOOT_NOTES = packed.notes.map(([text, pages]) => ({
  text,
  sites: sites(pages),
  pages: pages.map((i) => packed.pages[i]),
}));
export const LOOT_SOURCES: readonly string[] = packed.pages;
