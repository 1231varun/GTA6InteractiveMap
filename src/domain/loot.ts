/** Things worth money that a place can hold. `drugs` is for guides that don't say which drug. */
export const GOODS = [
  'cash', 'marked', 'jewelry', 'weed', 'acid', 'cocaine', 'meth', 'pills', 'ecstasy', 'mushrooms', 'drugs',
] as const; // prettier-ignore
export type Good = (typeof GOODS)[number];
/** What a fence buys as narcotics. */
export const DRUGS: readonly Good[] = ['weed', 'acid', 'cocaine', 'meth', 'pills', 'ecstasy', 'mushrooms', 'drugs']; // prettier-ignore
/** What someone is looking for: one good, any drug, or anything worth money. */
export type Wanted = Good | 'anydrug' | 'any';

/** Dollars, from the lowest to the highest figure. */
export interface Range {
  low: number;
  high: number;
}
/** One kind of loot at a place. */
export interface Haul {
  good: Good;
  /** What it's worth there, when a guide gives a figure. */
  worth?: Range;
  /** How much of it there is, in plain words: "5 bags". */
  amount?: string;
  /** The different sites that say it's there. */
  sites: readonly string[];
  /** Those among them whose figures for its worth fit together. Empty when there's no figure. */
  priced: readonly string[];
}
/** What a place pays, and how sure that is. */
export interface Loot {
  /** The whole take, spanning the figures of the guides that agree. */
  worth?: Range;
  /** The different sites whose figures for the whole take fit together. */
  sites: readonly string[];
  hauls: readonly Haul[];
  /** A figure from a guide that doesn't fit the others. */
  odd?: string;
  /** Said of every place of this kind. Nobody checked this very one. */
  typical?: boolean;
  /** The pages all of this was read on. */
  pages: readonly string[];
}

/** How far to trust a figure: 0 nobody confirms it, 1 one site says so, 2 two agree, 3 three or more agree. */
export type Confidence = 0 | 1 | 2 | 3;
export const confidenceOf = (sites: number): Confidence => Math.max(0, Math.min(3, sites)) as Confidence;
export const CONFIDENCE_NAMES = ['Not confirmed', 'Low', 'Medium', 'High'] as const;
/** "3 sources agree", "Only one source", "No source gives a figure". */
export const agreement = (sites: number) =>
  sites > 1 ? `${sites} sources agree` : sites === 1 ? 'Only one source' : 'No source gives a figure';
/** The same for whether something is there at all: "3 sources say it's here". */
export const sighting = (sites: number) =>
  sites > 1
    ? `${sites} sources say it's here`
    : sites === 1
      ? 'Only one source says so'
      : 'No source says so';

const fits = (good: Good, wanted: Wanted) =>
  wanted === 'any' || (wanted === 'anydrug' ? DRUGS.includes(good) : good === wanted);
/** The hauls that are what's wanted. */
export const haulsOf = (loot: Loot, wanted: Wanted) => loot.hauls.filter((h) => fits(h.good, wanted));
/** Whether the place has what's wanted. Asking for anything at all also finds places with only a total. */
export const holds = (loot: Loot | undefined, wanted: Wanted): loot is Loot =>
  !!loot && (wanted === 'any' ? !!loot.worth || loot.hauls.length > 0 : haulsOf(loot, wanted).length > 0);

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
/** What the place pays in what's wanted. Nothing when no guide gives a figure for it. */
export function worthOf(loot: Loot, wanted: Wanted): Range | undefined {
  if (wanted === 'any' && loot.worth) return loot.worth;
  const priced = haulsOf(loot, wanted).flatMap((h) => h.worth ?? []);
  return priced.length
    ? { low: sum(priced.map((w) => w.low)), high: sum(priced.map((w) => w.high)) }
    : undefined;
}
/** The most the place can pay in what's wanted, or 0. */
export const topOf = (loot: Loot, wanted: Wanted) => worthOf(loot, wanted)?.high ?? 0;
/**
 * The sites behind the figure for what's wanted. Several hauls are only as sure as the least sure of them.
 * Where no guide gives a figure, the sites that say it's there at all.
 */
export function sitesFor(loot: Loot, wanted: Wanted): readonly string[] {
  if (wanted === 'any' && loot.worth) return loot.sites;
  const hauls = haulsOf(loot, wanted);
  const priced = hauls.filter((h) => h.worth);
  if (!priced.length) return [...new Set(hauls.flatMap((h) => h.sites))];
  return priced.reduce((least, h) => (h.priced.length < least.length ? h.priced : least), priced[0].priced);
}
/** The sites that say the place has what's wanted at all, whether or not they put a figure on it. */
export function seenBy(loot: Loot, wanted: Wanted): readonly string[] {
  const hauls = [...new Set(haulsOf(loot, wanted).flatMap((h) => h.sites))];
  return wanted === 'any' ? [...new Set([...loot.sites, ...hauls])] : hauls;
}
/**
 * How sure a place is for someone looking for what's wanted. For all loot that's the figure for the whole take.
 * For one kind of loot it's whether the place has it, which guides agree on far more often than on its price.
 */
export const backing = (loot: Loot, wanted: Wanted) =>
  wanted === 'any' ? sitesFor(loot, wanted) : seenBy(loot, wanted);
/**
 * Biggest first. What's wanted counts first, then the whole take, so a farm known for "a lot of weed"
 * still lands near the top when nobody put a price on the weed. Better confirmed breaks a tie.
 */
export const byLoot =
  (wanted: Wanted) =>
  (a: Loot, b: Loot): number =>
    topOf(b, wanted) - topOf(a, wanted) ||
    (b.worth?.high ?? 0) - (a.worth?.high ?? 0) ||
    backing(b, wanted).length - backing(a, wanted).length;

const dollars = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
/** "$9,400 to $36,200", or "$2,500" when both ends are the same. */
export const inDollars = ({ low, high }: Range) =>
  low === high ? dollars(high) : `${dollars(low)} to ${dollars(high)}`;
/** The same in less room: "$9.4k–$36k". */
export function inShort({ low, high }: Range) {
  const short = (n: number) =>
    n < 1000 ? dollars(n) : `$${(n / 1000).toFixed(n < 10000 && n % 1000 ? 1 : 0).replace(/\.0$/, '')}k`;
  return low === high ? short(high) : `${short(low)}–${short(high)}`;
}

/** How each good is called, and the other words people type for it. */
export const GOOD_NAMES: Record<Good, { name: string; words: string }> = {
  cash: { name: 'Cash', words: 'money dollars' },
  marked: { name: 'Marked bills', words: 'marked money dirty' },
  jewelry: { name: 'Jewelry', words: 'jewellery jewels' },
  weed: { name: 'Weed', words: 'marijuana cannabis' },
  acid: { name: 'Acid', words: 'lsd' },
  cocaine: { name: 'Cocaine', words: 'coke bricks' },
  meth: { name: 'Meth', words: 'crystal crystals' },
  pills: { name: 'Pills', words: 'painkillers' },
  ecstasy: { name: 'Ecstasy', words: 'molly mdma' },
  mushrooms: { name: 'Mushrooms', words: 'shrooms' },
  drugs: { name: 'Unknown drug', words: '' },
};
/** Everything a place pays in one line, for pages with no room for a table. */
export function inWords(loot: Loot): string {
  const whole = loot.worth
    ? [`Whole take ${inDollars(loot.worth)} (${agreement(loot.sites.length).toLowerCase()})`]
    : [];
  const hauls = loot.hauls.map((h) => {
    const facts = [h.amount, h.worth && inDollars(h.worth)].filter(Boolean).join(', ');
    const sure = h.worth ? agreement(h.priced.length) : sighting(h.sites.length);
    return `${GOOD_NAMES[h.good].name}${facts ? `: ${facts}` : ''} (${sure.toLowerCase()})`;
  });
  return `${[...whole, ...hauls].join('. ')}.`;
}

/** Every choice there is, in the order it's offered. */
export const WANTED: readonly Wanted[] = ['any', 'cash', 'marked', 'jewelry', 'anydrug', ...DRUGS];
export const WANTED_NAMES: Record<Wanted, string> = {
  ...(Object.fromEntries(GOODS.map((g) => [g, GOOD_NAMES[g].name])) as Record<Good, string>),
  anydrug: 'Any drug',
  any: 'All loot',
};
const SEARCH_WORDS: Record<Wanted, string> = {
  ...(Object.fromEntries(GOODS.map((g) => [g, `${GOOD_NAMES[g].name} ${GOOD_NAMES[g].words}`])) as Record<Good, string>), // prettier-ignore
  drugs: '',
  anydrug: 'drugs narcotics',
  any: 'loot biggest richest payout',
};
/** Typing fewer letters than this finds no loot, so "po" on the way to "port" doesn't bring up weed. */
const FEWEST_LETTERS = 3;
/** The kinds of loot a search is asking for. Every word typed has to start one of the words for it. */
export function wantedBy(query: string): Wanted[] {
  const typed = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!typed.length || typed.some((word) => word.length < FEWEST_LETTERS)) return [];
  return WANTED.filter((wanted) => {
    const words = SEARCH_WORDS[wanted].toLowerCase().split(' ');
    return typed.every((word) => words.some((w) => w.startsWith(word)));
  });
}
