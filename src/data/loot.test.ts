import { describe, expect, it } from 'vitest';
import { GOODS, holds, type Loot } from '../domain/loot';
import { buildWorld } from '../guide-data';
import { KIND_LOOT, LOOT, LOOT_NOTES, LOOT_SOURCES, PRICES } from './loot';
import { siteOf } from './sites';

const { pins } = buildWorld(512);
/** Sites that only pass on what others wrote. A figure they repeat is no confirmation. */
const SECOND_HAND = ['gta6.house', 'aoeah.com', 'youtube.com', 'reddit.com'];

const check = (name: string, loot: Loot) => {
  if (loot.worth) {
    expect(loot.worth.low, name).toBeGreaterThan(0);
    expect(loot.worth.low, name).toBeLessThanOrEqual(loot.worth.high);
    // A figure for the whole take always has someone behind it.
    expect(loot.sites.length, name).toBeGreaterThan(0);
  }
  for (const haul of loot.hauls) {
    expect(GOODS, name).toContain(haul.good);
    expect(haul.sites.length, `${name}: ${haul.good}`).toBeGreaterThan(0);
    if (haul.worth) {
      expect(haul.worth.low, name).toBeLessThanOrEqual(haul.worth.high);
      expect(haul.priced.length, `${name}: ${haul.good}`).toBeGreaterThan(0);
    } else expect(haul.priced, `${name}: ${haul.good}`).toEqual([]);
    // Whoever prices it also says it's there.
    for (const site of haul.priced) expect(haul.sites, `${name}: ${haul.good}`).toContain(site);
  }
  expect(new Set(loot.hauls.map((h) => h.good)).size, name).toBe(loot.hauls.length);
  expect(holds(loot, 'any'), name).toBe(true);
  expect(loot.pages.length, name).toBeGreaterThan(0);
};

describe('what places pay', () => {
  it('belongs to pins that exist', () => {
    const ids = new Set(pins.map((p) => p.id));
    for (const id of LOOT.keys()) expect(ids.has(id), id).toBe(true);
    expect(LOOT.size).toBeGreaterThan(200);
  });

  it('has a figure or a haul for every place, each with the sites behind it', () => {
    for (const [id, loot] of LOOT) check(id, loot);
    for (const [kind, loot] of Object.entries(KIND_LOOT)) check(kind, loot);
  });

  it('speaks of kinds of place that are on the map', () => {
    const kinds = new Set(pins.map((p) => p.label));
    for (const kind of Object.keys(KIND_LOOT)) expect(kinds.has(kind), kind).toBe(true);
  });

  it('reaches the pins, and leaves a place its own figures when it has them', () => {
    const lombank = pins.find((p) => p.id === 'b-lombank')!;
    expect(lombank.loot).toBe(LOOT.get('b-lombank'));
    expect(lombank.loot!.typical).toBeUndefined();
    // The pages a figure was read on count as sources of the pin.
    for (const page of lombank.loot!.pages) expect(lombank.sources).toContain(page);
    const machines = pins.filter((p) => p.label === 'Towable ATM' && !LOOT.has(p.id));
    expect(machines.length).toBeGreaterThan(100);
    for (const pin of machines) expect(pin.loot?.typical, pin.id).toBe(true);
  });

  it('counts only sites that read or played it themselves', () => {
    for (const url of LOOT_SOURCES) {
      expect(url).toMatch(/^https:\/\/[^\s"'<>]+$/);
      expect(SECOND_HAND, url).not.toContain(siteOf(url));
    }
  });

  it('gives the price of one of something, and what is good to know, with sources', () => {
    for (const price of PRICES) {
      expect(GOODS).toContain(price.good);
      expect(price.worth.low).toBeLessThanOrEqual(price.worth.high);
      expect(price.sites.length, price.good).toBeGreaterThan(1);
    }
    for (const note of LOOT_NOTES) {
      expect(note.text).toMatch(/\.$/);
      expect(note.sites.length, note.text).toBeGreaterThan(2);
    }
  });
});
