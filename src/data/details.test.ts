import { describe, expect, it } from 'vitest';
import { buildWorld } from '../guide-data';
import { CATEGORIES } from './catalogue';
import { ALL_SOURCES, ALL_VIDEOS, GUIDE_BOOK, kindGuide } from './details';
import { KIND_ICONS } from './kinds';
import { siteName, sourceLinks } from './sites';

const { pins } = buildWorld(512);

describe('what the guide says', () => {
  it('belongs to pins that exist, and covers most of them', () => {
    const ids = new Set(pins.map((p) => p.id));
    for (const id of GUIDE_BOOK.details!.keys()) expect(ids.has(id), id).toBe(true);
    const explained = pins.filter((p) => p.steps.length || p.description || kindGuide(p.name, p.label, CATEGORIES[p.cat].one)); // prettier-ignore
    expect(explained.length / pins.length).toBeGreaterThan(0.98);
  });

  it('names a source for everything it says', () => {
    for (const [id, d] of GUIDE_BOOK.details!) if (d.description || d.steps) expect(d.sources.length, id).toBeGreaterThan(0); // prettier-ignore
    for (const url of ALL_SOURCES) expect(url).toMatch(/^https:\/\/[^\s"'<>]+$/);
  });

  it('keeps directions short and complete', () => {
    for (const p of pins) {
      expect(p.description.length, p.id).toBeLessThan(420);
      for (const step of p.steps) expect(step.length, `${p.id}: ${step}`).toBeLessThan(300);
      // Notes from our own checking don't belong in the guide.
      for (const text of [p.description, p.clash ?? '', ...p.steps])
        expect(text).not.toMatch(/\bour (pin|pins|map|old text)\b/i);
    }
  });

  it('links only to real video addresses', () => {
    for (const { id, title, channel } of ALL_VIDEOS) {
      expect(id).toMatch(/^[\w-]{11}$/);
      expect(title.length).toBeGreaterThan(3);
      expect(channel.length).toBeGreaterThan(0);
    }
  });

  it('explains every kind of shop and service', () => {
    for (const kind of [
      'Barber',
      'Shoe shop',
      'Thrift store',
      'Mod shop',
      "Pay 'n' Spray",
      'Gym',
      'Police station',
      'Car dealer',
      'Big bank',
      'Tower',
    ])
      // prettier-ignore
      expect(kindGuide(kind)?.sources.length, kind).toBeGreaterThan(0);
    expect(kindGuide('Nothing like this')).toBeNull();
  });

  it('gives every kind on the map a picture that can be told from its neighbours', () => {
    const shops = new Set(pins.filter((p) => ['shop', 'garage', 'food'].includes(p.cat) && p.label).map((p) => p.label!)); // prettier-ignore
    const pictures = [...shops].map((s) => KIND_ICONS[s]?.icon ?? s);
    expect(new Set(pictures).size).toBe(shops.size);
  });

  it('lists a thing only once where two guides describe it', () => {
    const ids = new Set(pins.map((p) => p.id));
    for (const [entry, marker] of Object.entries(GUIDE_BOOK.sameAs!)) {
      expect(ids.has(entry), entry).toBe(true);
      expect(ids.has(marker), marker).toBe(false);
    }
    expect(ids.size).toBe(pins.length);
  });
});

it('names each site once, and prefers the page about this very pin', () => {
  const links = sourceLinks(['GF', 'https://www.gta6heists.com/robberies/x', 'https://www.powerpyx.com/a']);
  expect(links.map((l) => l.url)).toEqual(['https://www.gta6heists.com/robberies/x', 'https://www.powerpyx.com/a']);
  expect(siteName('https://www.powerpyx.com/a')).toBe('PowerPyx');
  expect(siteName('https://new.example/a')).toBe('new.example');
}); // prettier-ignore
