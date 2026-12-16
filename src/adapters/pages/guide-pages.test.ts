import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { GUIDE_TOPICS, REGION_PAGES } from '../../data/guide-topics';
import { REGIONS } from '../../data/regions';
import { SITE } from '../../data/site';
import type { Pin } from '../../domain/pins';
import { buildWorld, places } from '../../guide-data';
import { buildGuidePages, type SiteFile } from './guide-pages';

let pins: Pin[];
let files: SiteFile[];
let pages: SiteFile[];
beforeAll(() => {
  pins = buildWorld(512).pins;
  files = buildGuidePages(pins, places);
  pages = files.filter((f) => f.path.endsWith('/index.html'));
});
const find = (html: string, pattern: RegExp) => pattern.exec(html)?.[1].replace(/&amp;/g, '&') ?? '';
const titleOf = (html: string) => find(html, /<title>([^<]*)/);
const descriptionOf = (html: string) => find(html, /name="description"\s+content="([^"]*)/);

describe('guide pages', () => {
  it('makes a page for every topic and region', () => {
    expect(REGION_PAGES).toHaveLength(REGIONS.length);
    expect(pages).toHaveLength(1 + GUIDE_TOPICS.length + REGIONS.length);
  });

  it('gives each page its own title and description, short enough for a search result', () => {
    const home = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    const all = [home, ...pages.map((p) => p.content)];
    expect(new Set(all.map(titleOf)).size).toBe(all.length);
    expect(new Set(all.map(descriptionOf)).size).toBe(all.length);
    for (const html of all) {
      expect(titleOf(html)).toContain('GTA 6');
      expect(titleOf(html).length).toBeLessThanOrEqual(62);
      expect(descriptionOf(html).length).toBeGreaterThan(70);
      expect(descriptionOf(html).length).toBeLessThanOrEqual(160);
    }
    expect(find(home, /rel="canonical" href="([^"]*)/)).toBe(SITE.url);
  });

  it('has no broken links between pages, or to entries and pins', () => {
    const ids = new Set(pins.map((p) => p.id));
    const byAddress = new Map(pages.map((p) => [SITE.url + p.path.replace('index.html', ''), p.content]));
    for (const { path, content } of pages) {
      const base = SITE.url + path.replace('index.html', '');
      for (const [, href] of content.matchAll(/href="([^"]+)"/g)) {
        if (/^(https?|data):/.test(href) && !href.startsWith(SITE.url)) continue;
        const url = new URL(href, base);
        const [address, hash] = [url.origin + url.pathname, url.hash.slice(1)];
        if (address === SITE.url) {
          if (hash) expect(ids.has(hash.replace('pin=', ''))).toBe(true);
          continue;
        }
        expect(byAddress.has(address), `${path} links to ${href}`).toBe(true);
        if (hash) expect(byAddress.get(address), `${path} links to ${href}`).toContain(`id="${hash}"`);
      }
    }
    const welcome = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
    for (const [, href] of welcome.matchAll(/href="(guides\/[^"]*)"/g))
      expect(byAddress.has(SITE.url + href), href).toBe(true);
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

  it('writes details search engines can read', () => {
    for (const { content } of pages)
      for (const [, data] of content.matchAll(/ld\+json">(.*?)<\/script>/g))
        expect(JSON.parse(data)['@context']).toBe('https://schema.org');
  });
});
