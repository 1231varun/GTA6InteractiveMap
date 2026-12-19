import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHAPTER_ENDS, TASKS } from '../../data/chapters';
import { GUIDE_TOPICS, REGION_PAGES } from '../../data/guide-topics';
import { REGIONS } from '../../data/regions';
import { SITE } from '../../data/site';
import { CHAPTERS } from '../../domain/chapters';
import { WANTED, holds, topOf } from '../../domain/loot';
import { offsetBetween } from '../../domain/compass';
import type { Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import { buildGuideWorld } from '../../../tools/guide-world';
import { readLicences } from '../../../tools/licences';
import { guideFor, guideForPlace } from '../ui/guide-links';
import { CHAPTER_PAGE } from './chapter-page';
import { buildGuidePages, type SiteFile } from './guide-pages';
import { LOOT_PAGE } from './loot-page';

let pins: Pin[];
let places: Places;
let files: SiteFile[];
let pages: SiteFile[];
beforeAll(() => {
  ({ pins, places } = buildGuideWorld());
  files = buildGuidePages(pins, places, readLicences());
  pages = files.filter((f) => f.path.endsWith('/index.html'));
});
const find = (html: string, pattern: RegExp) =>
  pattern
    .exec(html)?.[1]
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&') ?? '';
const titleOf = (html: string) => find(html, /<title>([^<]*)/);
const descriptionOf = (html: string) => find(html, /name="description"\s+content="([^"]*)/);

describe('guide pages', () => {
  it('makes a page for every topic and region, and for finds with plenty to say about them', () => {
    expect(REGION_PAGES).toHaveLength(REGIONS.length);
    const isEntry = (p: SiteFile) => p.path.split('/').length === 4;
    // The list of guides, the chapters page, the loot page and the credits, besides the topics and regions.
    expect(pages.filter((p) => !isEntry(p))).toHaveLength(4 + GUIDE_TOPICS.length + REGIONS.length);
    const entries = pages.filter(isEntry);
    expect(entries.length).toBeGreaterThan(500);
    for (const { path, content } of entries) {
      for (const part of ['Where it is:', 'How to get there', '#pin=', 'Sources:', '"HowTo"'])
        expect(content, path).toContain(part);
      expect(content, path).not.toMatch(/undefined|NaN/);
    }
  });

  it('offers the guides as plain text, with an index that only points at real pages', () => {
    const plain = files.filter((f) => f.path.endsWith('.md'));
    expect(plain).toHaveLength(GUIDE_TOPICS.length);
    const addresses = new Set(files.map((f) => SITE.url + f.path.replace('index.html', '')));
    const index = files.find((f) => f.path === 'llms.txt')!.content;
    expect(index).toMatch(/^# .+\n\n> .+/);
    for (const { path, content } of [...plain, { path: 'llms.txt', content: index }]) {
      expect(content, path).not.toMatch(/undefined|NaN|\[object/);
      for (const [, url] of content.matchAll(/\]\(([^)#]+)/g))
        if (url.startsWith(SITE.url) && url !== SITE.url)
          expect(addresses.has(url), `${path}: ${url}`).toBe(true);
    }
  });

  it('carries a script the browser can read, although it is written as text', () => {
    for (const { content } of pages.slice(0, 3)) {
      const script = find(String(content), /<script>([\s\S]*?)<\/script>/);
      expect(script).toContain('afterglow:reader');
      expect(() => new Function(script)).not.toThrow();
    }
  });

  it('gives each page its own title and description, short enough for a search result', () => {
    const home = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    const all = [home, ...pages.map((p) => p.content)];
    expect(new Set(all.map(titleOf)).size).toBe(all.length);
    expect(new Set(all.map(descriptionOf)).size).toBe(all.length);
    for (const html of all) {
      expect(titleOf(html)).toContain('GTA 6');
      // A find's own name is never cut short.
      expect(titleOf(html).length).toBeLessThanOrEqual(html.includes('"HowTo"') ? 110 : 62);
      expect(descriptionOf(html).length).toBeGreaterThan(70);
      expect(descriptionOf(html).length).toBeLessThanOrEqual(160);
    }
    expect(find(home, /rel="canonical" href="([^"]*)/)).toBe(SITE.url);
  });

  it('lists what closes with each chapter, without story spoilers, and lets every task be ticked', () => {
    const html = pages.find((p) => p.path === `${CHAPTER_PAGE}index.html`)!.content;
    for (const chapter of CHAPTERS) expect(html).toContain(`id="chapter-${chapter}"`);
    for (const [chapter, { mission }] of CHAPTER_ENDS) expect(html, `Chapter ${chapter}`).toContain(mission);
    for (const task of TASKS) {
      expect(html.includes(`data-tick="${task.id}"`), task.name).toBe(!task.story);
      expect(task.sources.length, task.name).toBeGreaterThan(0);
      if (task.at)
        expect(
          pins.some((p) => p.id === task.at),
          task.name,
        ).toBe(true);
    }
    for (const pin of pins.filter((p) => p.closes && !p.story))
      expect(html, pin.name).toContain(`id="${pin.id}"`);
    for (const pin of pins.filter((p) => p.story)) expect(html).not.toContain(`id="${pin.id}"`);
    expect(html).not.toMatch(/undefined|NaN/);
  });

  it('ranks the loot, biggest first, and says how many sources agree on each figure', () => {
    const html = pages.find((p) => p.path === `${LOOT_PAGE}index.html`)!.content;
    const open = pins.filter((p) => !p.story && !p.loot?.typical);
    for (const wanted of WANTED)
      expect(html.includes(`id="loot-${wanted}"`), wanted).toBe(open.some((p) => holds(p.loot, wanted)));
    // The place that pays most leads the first table.
    const richest = open.filter((p) => holds(p.loot, 'any')).sort((a, b) => topOf(b.loot!, 'any') - topOf(a.loot!, 'any'))[0]; // prettier-ignore
    expect(html.indexOf('<tbody>')).toBeLessThan(html.indexOf(`#pin=${richest.id}"`));
    expect(html.slice(html.indexOf('<tbody>'), html.indexOf(`#pin=${richest.id}"`))).not.toContain('</tr>');
    expect(html).toMatch(/\d sources agree|Only one source/);
    for (const pin of pins.filter((p) => p.story)) expect(html).not.toContain(`#pin=${pin.id}"`);
    expect(html).not.toMatch(/undefined|NaN/);
  });

  it('has no broken links between pages, or to entries and pins', () => {
    const ids = new Set(pins.map((p) => p.id));
    const slugs = new Set([...GUIDE_TOPICS, ...REGION_PAGES].map((t) => t.slug));
    // The app also shows what closes with one chapter, and where one kind of loot is.
    const shows = new Set([...slugs, ...CHAPTERS.map((chapter) => `chapter-${chapter}`), ...WANTED.map((wanted) => `loot-${wanted}`)]); // prettier-ignore
    const byAddress = new Map(pages.map((p) => [SITE.url + p.path.replace('index.html', ''), p.content]));
    for (const { path, content } of pages) {
      const base = SITE.url + path.replace('index.html', '');
      for (const [, href] of content.matchAll(/href="([^"]+)"/g)) {
        if (href === '#marker' || (/^(https?|data):/.test(href) && !href.startsWith(SITE.url))) continue;
        const url = new URL(href, base);
        const [address, hash] = [url.origin + url.pathname, url.hash.slice(1)];
        if (/\.(md|txt)$/.test(address)) {
          expect(
            files.some((f) => SITE.url + f.path === address),
            `${path} links to ${href}`,
          ).toBe(true);
          continue;
        }
        if (/\.(png|svg|webp|webmanifest)$/.test(address)) {
          const file = new URL(`../../../public/${address.slice(SITE.url.length)}`, import.meta.url);
          expect(existsSync(file), `${path} links to ${href}`).toBe(true);
          continue;
        }
        if (address === SITE.url) {
          const [kind, value] = hash.split('=');
          if (kind === 'pin') expect(ids.has(value), href).toBe(true);
          else if (hash) expect(kind === 'show' && shows.has(value), href).toBe(true);
          continue;
        }
        expect(byAddress.has(address), `${path} links to ${href}`).toBe(true);
        if (hash) expect(byAddress.get(address), `${path} links to ${href}`).toContain(`id="${hash}"`);
      }
    }
    const welcome = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    for (const [, href] of welcome.matchAll(/href="((?:guides|credits)\/[^"]*)"/g))
      expect(byAddress.has(SITE.url + href), href).toBe(true);
    for (const slug of slugs) expect(welcome).toContain(`href="guides/${slug}/"`);
  });

  it('links every written entry to the map, and every pin back to a real guide', () => {
    const page = (path: string) => pages.find((p) => p.path === `${path}index.html`)?.content;
    for (const { slug, categories } of GUIDE_TOPICS) {
      const html = page(`guides/${slug}/`)!;
      expect(html).toContain(`#show=${slug}"`);
      for (const pin of pins.filter((p) => categories.includes(p.cat) && !p.imported && !p.story))
        expect(html).toContain(`href="../../#pin=${pin.id}"`);
    }
    let linked = 0;
    for (const pin of pins) {
      const link = guideFor(pin);
      if (!link) continue;
      linked++;
      const [path, id] = link.href.split('#');
      expect(page(path), link.href).toBeDefined();
      if (id) expect(page(path)!.includes(`id="${id}"`), link.href).toBe(true);
    }
    expect(linked).toBeGreaterThan(2000);
    for (const key of Object.keys(places)) {
      const link = guideForPlace(key);
      if (link) expect(page(link.href), key).toBeDefined();
    }
  });

  it('places all 41 relics at the right seven sites', () => {
    const relics = pins.filter((p) => p.partOf);
    expect(relics).toHaveLength(41);
    const sites = new Map(pins.filter((p) => p.cat === 'treasure' && !p.imported).map((p) => [p.id, p]));
    for (const relic of relics) {
      const { metres } = offsetBetween(sites.get(relic.partOf!)!.game!, relic.game!);
      expect(metres, relic.name).toBeLessThan(45);
      expect(relic.steps[0].length).toBeGreaterThan(5);
    }
    expect(new Set(relics.map((p) => p.partOf)).size).toBe(7);
    const page = pages.find((p) => p.path === 'guides/shipwrecks/index.html')!.content;
    for (const relic of relics) expect(page).toContain(`id="${relic.id}"`);
    expect(page).not.toMatch(/undefined|NaN/);
  });

  it('credits everything visitors receive, with full licences', () => {
    const page = pages.find((p) => p.path === 'credits/index.html')!.content;
    for (const name of ['three.js', 'Sofia Sans', 'jeanropke', 'gta6map', 'Rockstar Games'])
      expect(page).toContain(name);
    expect(page).toContain('Permission is hereby granted');
    expect(page).toContain('SIL OPEN FONT LICENSE');
    const { dependencies } = JSON.parse(
      readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
    );
    // Anything new that ships to visitors needs its own credit and licence here.
    expect(Object.keys(dependencies)).toEqual(['three']);
  });

  it('puts nothing above the top bar, and gives every guide its map', () => {
    for (const { path, content } of files.filter((f) => f.path.endsWith('.html'))) {
      // An SVG ignores the "hidden" attribute and takes up 150 pixels.
      const above = content.slice(content.indexOf('<body>'), content.indexOf('<header'));
      expect(above, path).toContain('width="0" height="0"');
      expect(above).not.toMatch(/<svg[^>]* hidden/);
    }
    expect(existsSync(new URL('../../../public/leonida.webp', import.meta.url))).toBe(true);
    for (const { path, content } of pages.filter((p) => p.path.startsWith('guides/')))
      expect(content, path).toContain('leonida.webp');
  });

  it('never gives the story away', () => {
    const secrets = pins.filter((p) => p.story);
    expect(secrets.length).toBeGreaterThan(3);
    for (const { content } of files)
      for (const secret of secrets) {
        expect(content).not.toContain(`id="${secret.id}"`);
        expect(content).not.toContain(secret.description);
      }
  });

  it('lists every page in the sitemap, and only once', () => {
    const sitemap = files.find((f) => f.path === 'sitemap.xml')!.content;
    const listed = [...sitemap.matchAll(/<loc>([^<]*)/g)].map((m) => m[1]);
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.sort()).toEqual(
      [SITE.url, ...pages.map((p) => SITE.url + p.path.replace('index.html', ''))].sort(),
    );
  });

  it('gives search engines the same questions and answers that visitors see', () => {
    const home = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    const data = JSON.parse(find(home, /ld\+json">([\s\S]*?)<\/script>/));
    const seen = home.slice(home.indexOf('<body>')).replace(/\s+/g, ' ');
    const faq = data['@graph'].find((part: { '@type': string }) => part['@type'] === 'FAQPage');
    expect(faq.mainEntity.length).toBeGreaterThan(3);
    for (const { name, acceptedAnswer } of faq.mainEntity)
      for (const text of [name, acceptedAnswer.text]) expect(seen).toContain(text);
  });

  it('writes details search engines can read', () => {
    for (const { content } of pages)
      for (const [, data] of content.matchAll(/ld\+json">(.*?)<\/script>/g))
        expect(JSON.parse(data)['@context']).toBe('https://schema.org');
  });
});
