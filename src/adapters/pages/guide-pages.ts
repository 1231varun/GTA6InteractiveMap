import { CATEGORIES, GROUPS, SOURCES } from '../../data/catalogue';
import { CREDITS, GUIDE_SOURCES } from '../../data/credits';
import { kindGuide } from '../../data/details';
import { GUIDE_TOPICS, REGION_PAGES, type GuideTopic } from '../../data/guide-topics';
import { REGIONS } from '../../data/regions';
import { SITE } from '../../data/site';
import { sourceLinks } from '../../data/sites';
import { offsetBetween, roughDistance } from '../../domain/compass';
import type { Vec2 } from '../../domain/geometry';
import { IMPORT_SOURCE, hasDirections, type Category, type Pin, type Video } from '../../domain/pins';
import type { Place, Places, Region } from '../../domain/places';
import { esc } from '../ui/dom';
import { drawMap } from './page-map';
import { renderPage, type Crumb } from './page-template';

export interface SiteFile {
  path: string;
  content: string;
}

const GUIDES: Crumb = { name: 'Guides', path: 'guides/' };
const topicPath = ({ slug }: GuideTopic) => `guides/${slug}/`;
const regionPath = (i: number) => `guides/${REGION_PAGES[i].slug}/`;
const slugOf = (region: Region) => REGION_PAGES[REGIONS.indexOf(region)].slug;
/** From any guide page back to the site's address. */
const UP = '../../';

const groupColor = (category: Category) => GROUPS.find((g) => g.id === CATEGORIES[category].g)!.color;
const colorOf = (pin: Pin) => groupColor(pin.cat);
const mapLink = (pin: Pin) => `${UP}#pin=${encodeURIComponent(pin.id)}`;
/** The way back to the map, always beside the thing it shows. */
const pinButton = (pin: Pin) =>
  `<a class="to-map" href="${mapLink(pin)}" aria-label="Show ${esc(pin.name)} on the map">${MARKER}Show on map</a>`;
/** Drawn once in the page template, then reused, because some pages have hundreds. */
const MARKER = '<svg aria-hidden="true"><use href="#marker"/></svg>';
/** Opens the map with only this page's locations in view. */
const pageButton = (slug: string, text: string) =>
  `<p><a class="to-map main" href="${UP}#show=${slug}">${MARKER}${esc(text)}</a></p>`;
const sourceList = (sources: readonly string[]) =>
  sourceLinks(sources).map(({ name, url }) => `<a href="${esc(url)}" rel="noreferrer">${esc(name)}</a>`).join(', '); // prettier-ignore
const videoList = (videos: readonly Video[] = []) =>
  videos.length
    ? `<ul class="videos" aria-label="Videos">${videos.map((v) => `<li>▶ <a href="https://www.youtube.com/watch?v=${esc(v.id)}${v.start ? `&amp;t=${v.start}s` : ''}" rel="noreferrer">${esc(v.title)}</a> <span>${esc(v.channel)}</span></li>`).join('')}</ul>`
    : '';
const tipList = (tips: readonly string[] = []) =>
  tips.length ? `<ul class="tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** Cuts at a word, so a description never ends halfway through one. */
const shorten = (text: string, most: number) =>
  text.length <= most ? text : `${text.slice(0, text.lastIndexOf(' ', most - 1)).replace(/[,;:.]$/, '')}…`;

/** Builds the pages search engines read. They use the same data as the map, so the two always agree. */
export function buildGuidePages(
  allPins: readonly Pin[],
  places: Places,
  licences: readonly { name: string; text: string }[] = [],
): SiteFile[] {
  // Nobody should have the story spoiled by a search result.
  const pins = allPins.filter((p) => !p.story);
  const placeName = (pin: Pin) => places[pin.place]?.name ?? '';
  const inRegion = (region: Region, pin: Pin) => region.places.has(pin.place);
  /** "About 830 m south of the middle of Key Lento" */
  const whereabouts = (at: Vec2, place: Place) => {
    const { metres, direction } = offsetBetween(place.g!, at);
    return `About ${roughDistance(metres)} ${direction} of the middle of ${place.name}`;
  };
  const topicOf = (pin: Pin) => GUIDE_TOPICS.find((t) => t.categories.includes(pin.cat));

  /** What lies at a site, and which way to swim for it. */
  const partsTable = (site: Pin) => {
    const parts = pins.filter((p) => p.partOf === site.id && p.game);
    if (!parts.length || !site.game) return '';
    const rows = parts
      .map((p) => ({ p, ...offsetBetween(site.game!, p.game!) }))
      .sort((a, b) => a.metres - b.metres)
      .map(
        ({ p, metres, direction }) =>
          `<tr id="${esc(p.id)}"><td><a href="${mapLink(p)}">${esc(p.name)}</a></td><td>${metres < 4 ? 'At the middle' : `${roughDistance(metres)} ${direction}`}</td><td>${esc(p.steps.join(' '))}</td></tr>`,
      );
    return `<div class="table"><table><thead><tr><th>Relic</th><th>From the middle</th><th>What to look for</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  };

  const entry = (pin: Pin) => {
    // At sea a place name is no help, so say how far out it is.
    const place = places[pin.place];
    const where = pin.underwater && pin.game && place?.g ? whereabouts(pin.game, place) : placeName(pin);
    const facts = [where, pin.chapter && `from Chapter ${pin.chapter}`].filter(Boolean).join(', ');

    const table = partsTable(pin);
    return `<article id="${esc(pin.id)}"${table ? ' class="full"' : ''}><div class="head"><div><h3>${esc(pin.name)}</h3><p class="soft">${esc(facts)}</p></div>${pinButton(pin)}</div>
${pin.description ? `<p>${esc(pin.description)}</p>` : ''}
${pin.steps.length ? `<ol>${pin.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
${pin.code ? `<p class="box code">Code: <b>${esc(pin.code)}</b></p>` : ''}
${pin.reward ? `<p class="box"><strong>What you get:</strong> ${esc(pin.reward)}</p>` : ''}
${pin.need ? `<p class="box"><strong>Before you go:</strong> ${esc(pin.need)}</p>` : ''}
${tipList(pin.tips)}
${pin.clash ? `<p class="box"><strong>Guides disagree:</strong> ${esc(pin.clash)}</p>` : ''}
${(pin.extras ?? []).map((e) => `<h3>${esc(e.title)}</h3><p>${esc(e.description)}</p><ol>${e.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`).join('')}
${table}${videoList(pin.videos)}
<p class="links">Sources: ${sourceList(pin.sources)}</p></article>`;
  };

  /** How each kind of thing on a page works, before the list of where they are. */
  const kindSections = (topic: GuideTopic, all: readonly Pin[]) => {
    const tally = new Map<string, number>();
    for (const p of all) {
      const name = p.cat === 'event' ? p.name : (p.label ?? CATEGORIES[p.cat].one);
      tally.set(name, (tally.get(name) ?? 0) + 1);
    }
    const seen = new Set<string>();
    const sections = [...tally].sort((a, b) => b[1] - a[1]).flatMap(([name, n]) => {
      const guide = kindGuide(name);
      // Kinds that share an explanation are only explained once.
      if (!guide || seen.has(guide.what ?? name)) return [];
      seen.add(guide.what ?? name);
      return [`<section class="kind"><h3>${esc(name)} <span class="soft">(${n} on the map)</span></h3>${guide.what ? `<p>${esc(guide.what)}</p>` : ''}${guide.how.length ? `<ol>${guide.how.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}${guide.reward ? `<p class="box"><strong>What you get:</strong> ${esc(guide.reward)}</p>` : ''}${guide.need ? `<p class="box"><strong>What you need:</strong> ${esc(guide.need)}</p>` : ''}${tipList(guide.tips)}${guide.clash ? `<p class="box"><strong>Guides disagree:</strong> ${esc(guide.clash)}</p>` : ''}${videoList(guide.videos)}${guide.sources.length ? `<p class="links">Sources: ${sourceList(guide.sources)}</p>` : ''}</section>`];
    }); // prettier-ignore
    return sections.length || topic.how
      ? `<h2 id="how-it-works">How it works</h2>${topic.how ? `<ol class="how">${topic.how.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}${sections.join('')}`
      : '';
  };

  /** "12 doubloons" or "3 safes and 1 keypad door" */
  const kinds = (list: readonly Pin[]) => {
    const tally = new Map<string, number>();
    for (const { label } of list) tally.set(label!, (tally.get(label!) ?? 0) + 1);
    return [...tally]
      .map(([label, n]) =>
        esc(
          count(
            n,
            label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()),
          ),
        ),
      )
      .join(' and ');
  };

  /** Everything the map marks that has no written directions. */
  const alsoMarked = (rest: readonly Pin[]) => {
    if (!rest.length) return '';
    const groups = REGIONS.map((region) => {
      const here = rest.filter((p) => inRegion(region, p));
      const named = here.filter((p) => p.name !== p.label);
      const unnamed = here.filter((p) => p.name === p.label);
      const list = named
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) => `<li><a href="${mapLink(p)}">${esc(p.name)}</a></li>`);
      if (!here.length) return '';
      return `<h3>${esc(region.name)}</h3>${list.length ? `<ul class="names">${list.join('')}</ul>` : ''}${unnamed.length ? `<p class="soft">${list.length ? 'Also ' : ''}${kinds(unnamed)}.</p>` : ''}`;
    });
    const [name, url] = SOURCES[IMPORT_SOURCE];
    return `<h2>${count(rest.length, 'more location')} on the map</h2>
<p>These have a position on the map, but no written directions yet. The names and positions come from <a href="${esc(url)}">${esc(name)}</a>.</p>${groups.join('')}`;
  };

  const codeTable = () => {
    const rows = pins
      .filter((p) => p.code)
      .sort((a, b) => Number(!!a.imported) - Number(!!b.imported) || a.name.localeCompare(b.name))
      .map(
        (p) =>
          `<tr><td><a href="${mapLink(p)}">${esc(p.name)}</a></td><td>${esc(placeName(p))}</td><td><b>${esc(p.code)}</b></td></tr>`,
      );
    return `<h2>All codes</h2><div class="table"><table><thead><tr><th>Where</th><th>Area</th><th>Code</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  };

  /** Links to the sections of a page. Pointless when there's only one. */
  const jumpLinks = (sections: { id: string; name: string; n: number }[]) =>
    sections.length > 1
      ? `<ul class="jump" aria-label="On this page">${sections.map(({ id, name, n }) => `<li><a href="#${id}">${esc(name)} (${n})</a></li>`).join('')}</ul>`
      : '';

  const topicLinks = (skip?: GuideTopic) =>
    `<ul class="grid">${GUIDE_TOPICS.filter((t) => t !== skip)
      .map((t) => {
        const n = pins.filter((p) => t.categories.includes(p.cat)).length;
        return `<li><a style="--c:${groupColor(t.categories[0])}" href="${skip ? '../' : ''}${t.slug}/"><strong>${esc(t.name)}</strong><span>${count(n, 'location')}</span></a></li>`;
      })
      .join('')}</ul>`;
  const regionLinks = (prefix: string, skip = -1) =>
    `<ul class="grid">${REGIONS.map((r, i) =>
      i === skip
        ? ''
        : `<li><a href="${prefix}${REGION_PAGES[i].slug}/"><strong>${esc(r.name)}</strong><span>${count(pins.filter((p) => inRegion(r, p)).length, 'location')}</span></a></li>`,
    ).join('')}</ul>`;

  const itemList = (path: string, list: readonly Pin[]) => ({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: list.length,
    itemListElement: list.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: p.name,
      url: `${SITE.url}${path}#${p.id}`,
    })),
  });

  const topicPage = (topic: GuideTopic): SiteFile => {
    const all = pins.filter((p) => topic.categories.includes(p.cat));
    const written = REGIONS.flatMap((r) =>
      all.filter((p) => hasDirections(p) && !p.partOf && inRegion(r, p)),
    );
    const rest = all.filter((p) => !hasDirections(p) && !p.partOf);
    const parts = all.filter((p) => p.partOf).length;
    const hidden = allPins.filter((p) => p.story && topic.categories.includes(p.cat)).length;
    const path = topicPath(topic);
    const sections = REGIONS.map((region) => {
      const here = written.filter((p) => inRegion(region, p));
      return here.length
        ? `<h2 id="${slugOf(region)}">${esc(region.name)}</h2><div class="cards">${here.map(entry).join('')}</div>`
        : '';
    });
    const intro = `<p>${esc(topic.intro)}</p>
<p class="soft">${count(written.length, 'entry', 'entries')} with details${parts ? `, covering ${count(parts, 'relic')}` : ''}${rest.length ? `, and ${count(rest.length, 'more location')} marked on the map` : ''}.${hidden ? ` ${hidden} more would give away the story, so ${hidden === 1 ? "it's" : "they're"} left out here. You can switch on story spoilers on the map.` : ''}</p>
${pageButton(topic.slug, 'See them all on the map')}
${jumpLinks(REGIONS.map((r) => ({ id: slugOf(r), name: r.name, n: written.filter((p) => inRegion(r, p)).length })).filter((r) => r.n))}`;
    const aside = drawMap(UP, written, rest, `Map of Leonida with ${topic.name.toLowerCase()} marked`, colorOf(all[0])); // prettier-ignore
    const body = `${kindSections(topic, all)}
${topic.categories.includes('safe') ? codeTable() : ''}${sections.join('')}${alsoMarked(rest)}
<h2>More guides</h2>${topicLinks(topic)}`;
    return {
      path: `${path}index.html`,
      content: renderPage({
        path,
        title: topic.title(written.length),
        description: shorten(topic.intro, 155),
        heading: topic.heading,
        crumbs: [GUIDES],
        intro,
        aside,
        body,
        schema: [itemList(path, written)],
      }),
    };
  };

  const regionPage = (region: Region, i: number): SiteFile => {
    const all = pins.filter((p) => inRegion(region, p));
    const written = all.filter((p) => !p.imported && p.description && topicOf(p));
    const path = regionPath(i);
    const sections = GUIDE_TOPICS.map((topic) => {
      const here = written.filter((p) => topic.categories.includes(p.cat));
      if (!here.length) return '';
      const list = here.map(
        (p) =>
          `<article id="${esc(p.id)}"><div class="head"><div><h3><a href="../${topic.slug}/#${esc(p.id)}">${esc(p.name)}</a></h3><p class="soft">${esc(placeName(p))}</p></div>${pinButton(p)}</div><p>${esc(p.description)}</p></article>`,
      );
      return `<h2 id="${topic.slug}">${esc(topic.name)}</h2><div class="cards small">${list.join('')}</div>`;
    });
    const areas = [...region.places]
      .map((key) => places[key])
      .filter((p) => p && p.tier > 1 && !p.loose)
      .map((p) => `<article><h3>${esc(p.name)}</h3><p>${esc(p.info)}</p></article>`);
    const names = [...region.places].map((k) => places[k]).filter((p) => p?.tier === 2).map((p) => p.name); // prettier-ignore
    const intro = `<p>${count(written.length, 'guide entry covers', 'guide entries cover')} this area, and the map marks ${count(all.length, 'location')} here in total. Pick a name for the full directions.</p>
${pageButton(REGION_PAGES[i].slug, 'Explore this area on the map')}
${jumpLinks(GUIDE_TOPICS.map((t) => ({ id: t.slug, name: t.name, n: written.filter((p) => t.categories.includes(p.cat)).length })).filter((t) => t.n))}`;
    const aside = drawMap(UP, written, all.filter((p) => !written.includes(p)), `Map of ${region.name}`, '#ff5c9d'); // prettier-ignore
    const body = `${sections.join('')}
<h2>Places in the area</h2><div class="cards small">${areas.join('')}</div>
<h2>Other areas</h2>${regionLinks('../', i)}`;
    return {
      path: `${path}index.html`,
      content: renderPage({
        path,
        title: REGION_PAGES[i].title,
        description: shorten(
          `Guns, safes, loot and collectibles in ${region.name}${names.length > 1 ? `, including ${names.slice(0, 3).join(', ')}` : ''}. ${count(all.length, 'location')} on a free GTA 6 interactive map.`,
          158,
        ),
        heading: `GTA 6 locations: ${region.name}`,
        crumbs: [GUIDES],
        intro,
        aside,
        body,
        schema: [itemList(path, written)],
      }),
    };
  };

  const index: SiteFile = {
    path: 'guides/index.html',
    content: renderPage({
      path: GUIDES.path,
      title: 'GTA 6 guides: locations, safe codes and collectibles',
      description:
        'Free GTA 6 guides to named guns, safe codes, rare cars, banks, stash houses and collectibles, each linked to its spot on an interactive map of Leonida.',
      heading: 'GTA 6 location guides',
      crumbs: [],
      intro: `<p>Directions, codes and warnings for the things worth finding in Leonida. Every entry links to its spot on the map, where you can filter, search and keep track of what you've found.</p>
<p><a class="to-map main" href="../">${MARKER}Open the interactive map</a></p>`,
      aside: drawMap('../', [], [], 'Map of Leonida', '#ff5c9d'),
      body: `<h2>By what you're looking for</h2>${topicLinks()}<h2>By area</h2>${regionLinks('')}`,
    }),
  };
  const notFound: SiteFile = {
    path: '404.html',
    content: renderPage({
      path: '404.html',
      title: 'Page not found | Afterglow',
      description: 'This page does not exist.',
      heading: 'There is nothing here',
      crumbs: [],
      isHidden: true,
      body: '',
      intro: `<p>That page doesn't exist, or it has moved. Try <a href="${SITE.url}">the map</a> or <a href="${SITE.url}guides/">the list of guides</a>.</p>`,
    }),
  };

  const link = ({ name, url }: { name: string; url: string }) => `<a href="${esc(url)}">${esc(name)}</a>`;
  const credits: SiteFile = {
    path: 'credits/index.html',
    content: renderPage({
      path: 'credits/',
      title: 'Credits and licences | Afterglow GTA 6 map',
      description:
        'Who made the code, lettering, location data and guides that the Afterglow GTA 6 map is built on, with their licences in full.',
      heading: 'Credits and licences',
      crumbs: [],
      intro: `<p>Afterglow stands on other people's work. Thank you to everyone here.</p>`,
      body: `<h2>Used on this site</h2><div class="cards">${CREDITS.map((c) => `<article><h3>${link(c)}</h3><p class="soft">By ${esc(c.by)}</p><p>${esc(c.use)}</p><p class="box">${esc(c.terms)}</p></article>`).join('')}</div>
<h2>Guides we learned from</h2><p>The written entries are in our own words, based on facts from these guides. Each entry names the ones it used.</p>
<ul class="names">${GUIDE_SOURCES.map((s) => `<li>${link(s)}</li>`).join('')}</ul>
<h2>The shape of Leonida</h2><p>The coastline, hills, roads and building outlines follow the game's own map, which belongs to Rockstar Games and Take-Two Interactive. They were measured from pictures of that map, and only the measurements are kept. The pictures aren't part of this site.</p>
<h2>Made for Afterglow</h2><p>The way the map looks, the 3D models, the icons, the sunset scene and the written text were made for this project. Nothing was taken from the game's files, and no game screenshots, logos or artwork are used.</p>
<h2>The game</h2><p>Grand Theft Auto VI, its name, its characters and its places belong to Rockstar Games and Take-Two Interactive. Afterglow is an unofficial fan project. Neither company made, approved or supports it.</p>
<h2>Something wrong?</h2><p>If your work is here and you'd like the credit changed or the work removed, please <a href="https://github.com/1231varun/GTA6InteractiveMap/issues">open an issue on GitHub</a>.</p>
${licences.length ? `<h2>Licences in full</h2>${licences.map(({ name, text }) => `<details><summary>${esc(name)}</summary><pre>${esc(text)}</pre></details>`).join('')}` : ''}`,
    }),
  };

  const pages = [index, ...GUIDE_TOPICS.map(topicPage), ...REGIONS.map(regionPage), credits];
  const addresses = ['', ...pages.map((p) => p.path.replace('index.html', ''))];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((a) => `<url><loc>${SITE.url}${a}</loc><lastmod>${SITE.updated}</lastmod></url>`).join('\n')}
</urlset>
`;
  return [...pages, notFound, { path: 'sitemap.xml', content: sitemap }];
}
