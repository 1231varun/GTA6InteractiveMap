import { describe, expect, it } from 'vitest';
import { agreement, sighting, inWords, backing, seenBy, byLoot, confidenceOf, holds, inDollars, inShort, sitesFor, topOf, wantedBy, worthOf, type Loot } from './loot'; // prettier-ignore

const farm: Loot = {
  worth: { low: 9400, high: 36200 },
  sites: ['A', 'B', 'C'],
  pages: [],
  hauls: [
    { good: 'weed', amount: 'a lot', sites: ['A', 'B'], priced: [] },
    { good: 'cash', worth: { low: 3500, high: 3500 }, sites: ['A'], priced: ['A'] },
  ],
};
const shop: Loot = {
  worth: { low: 1900, high: 13500 },
  sites: ['A'],
  pages: [],
  hauls: [{ good: 'weed', worth: { low: 2250, high: 2250 }, amount: '5 bags', sites: ['A', 'B', 'C'], priced: ['A', 'B'] }], // prettier-ignore
};
const boat: Loot = {
  sites: [],
  pages: [],
  hauls: [
    { good: 'cocaine', worth: { low: 2400, high: 4400 }, sites: ['A'], priced: ['A'] },
    { good: 'acid', worth: { low: 3000, high: 3000 }, sites: ['B', 'D'], priced: ['B', 'D'] },
  ],
};
const bank: Loot = { worth: { low: 135000, high: 205000 }, sites: ['A', 'B'], pages: [], hauls: [] };

describe('holds', () => {
  it('finds one good, any drug, or anything worth money', () => {
    expect(holds(farm, 'weed')).toBe(true);
    expect(holds(farm, 'acid')).toBe(false);
    expect(holds(boat, 'anydrug')).toBe(true);
    expect(holds(bank, 'anydrug')).toBe(false);
    expect(holds(bank, 'any')).toBe(true);
    expect(holds(undefined, 'any')).toBe(false);
    expect(holds({ sites: [], pages: [], hauls: [] }, 'any')).toBe(false);
  });
});

describe('topOf', () => {
  it('takes the whole take when anything will do', () => {
    expect(topOf(bank, 'any')).toBe(205000);
    expect(topOf(farm, 'any')).toBe(36200);
  });
  it('adds up the hauls when no guide gives a total', () => {
    expect(topOf(boat, 'any')).toBe(7400);
    expect(topOf(boat, 'anydrug')).toBe(7400);
  });
  it('counts only what is wanted, and nothing when no guide prices it', () => {
    expect(topOf(shop, 'weed')).toBe(2250);
    expect(topOf(farm, 'weed')).toBe(0);
    expect(topOf(farm, 'cash')).toBe(3500);
    expect(worthOf(farm, 'weed')).toBeUndefined();
    expect(worthOf(boat, 'anydrug')).toEqual({ low: 5400, high: 7400 });
  });
});

describe('byLoot', () => {
  it('puts the biggest first', () => {
    expect([shop, bank, farm].sort(byLoot('any'))).toEqual([bank, farm, shop]);
  });
  it('ranks a good by its own worth, then by the whole take', () => {
    expect([farm, shop].sort(byLoot('weed'))).toEqual([shop, farm]);
    const plot: Loot = { worth: { low: 500, high: 900 }, sites: ['A'], pages: [], hauls: [{ good: 'weed', sites: ['A'], priced: [] }] }; // prettier-ignore
    expect([plot, farm].sort(byLoot('weed'))).toEqual([farm, plot]);
  });
  it('lets the better confirmed one win a tie', () => {
    const one: Loot = { ...bank, sites: ['A'] };
    expect([one, bank].sort(byLoot('any'))).toEqual([bank, one]);
  });
});

describe('confidence', () => {
  it('counts the sites behind the figure for what is wanted', () => {
    expect(sitesFor(farm, 'any')).toEqual(['A', 'B', 'C']);
    expect(sitesFor(shop, 'weed')).toEqual(['A', 'B']);
    expect(sitesFor(boat, 'acid')).toEqual(['B', 'D']);
  });
  it('is only as sure as the least sure haul', () => {
    expect(sitesFor(boat, 'anydrug')).toEqual(['A']);
    expect(sitesFor(boat, 'any')).toEqual(['A']);
  });
  it('counts who says it is there when nobody prices it', () => {
    expect(sitesFor(farm, 'weed')).toEqual(['A', 'B']);
  });
  it('tells who says it is there from who agrees on the figure', () => {
    expect(seenBy(shop, 'weed')).toEqual(['A', 'B', 'C']);
    expect(seenBy(farm, 'any')).toEqual(['A', 'B', 'C']);
    expect(backing(shop, 'weed')).toEqual(['A', 'B', 'C']);
    expect(backing(shop, 'any')).toEqual(['A']);
  });
  it('tops out at three', () => {
    expect([0, 1, 2, 3, 7].map(confidenceOf)).toEqual([0, 1, 2, 3, 3]);
  });
  it('says it in words', () => {
    expect(agreement(3)).toBe('3 sources agree');
    expect(agreement(1)).toBe('Only one source');
    expect(agreement(0)).toBe('No source gives a figure');
    expect(sighting(2)).toBe("2 sources say it's here");
    expect(sighting(1)).toBe('Only one source says so');
  });
});

it('says everything a place pays in one line', () => {
  expect(inWords(farm)).toBe(
    "Whole take $9,400 to $36,200 (3 sources agree). Weed: a lot (2 sources say it's here). Cash: $3,500 (only one source).",
  );
  expect(inWords(bank)).toBe('Whole take $135,000 to $205,000 (2 sources agree).');
});

it('writes money in full and in short', () => {
  expect(inDollars({ low: 9400, high: 36200 })).toBe('$9,400 to $36,200');
  expect(inDollars({ low: 2500, high: 2500 })).toBe('$2,500');
  expect(inShort({ low: 9400, high: 36200 })).toBe('$9.4k–$36k');
  expect(inShort({ low: 135000, high: 205000 })).toBe('$135k–$205k');
  expect(inShort({ low: 420, high: 435 })).toBe('$420–$435');
  expect(inShort({ low: 2000, high: 2000 })).toBe('$2k');
});

describe('wantedBy', () => {
  it('knows the words people type for each kind of loot', () => {
    expect(wantedBy('weed')).toEqual(['weed']);
    expect(wantedBy('Acid')).toEqual(['acid']);
    expect(wantedBy('coke')).toEqual(['cocaine']);
    expect(wantedBy('crystal')).toEqual(['meth']);
    expect(wantedBy('marked bills')).toEqual(['marked']);
    expect(wantedBy('drugs')).toEqual(['anydrug']);
    expect(wantedBy('loot')).toEqual(['any']);
    expect(wantedBy('money')).toEqual(['cash', 'marked']);
  });
  it('waits for three letters, and for whole words to fit', () => {
    expect(wantedBy('we')).toEqual([]);
    expect(wantedBy('wee')).toEqual(['weed']);
    expect(wantedBy('weed farm')).toEqual([]);
    expect(wantedBy('port')).toEqual([]);
    expect(wantedBy('')).toEqual([]);
  });
});
