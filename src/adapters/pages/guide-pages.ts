import { CATEGORIES, GROUPS, SOURCES } from '../../data/catalogue';
import { GUIDE_TOPICS, REGION_PAGES, type GuideTopic } from '../../data/guide-topics';
import { REGIONS } from '../../data/regions';
import { SITE } from '../../data/site';
import { IMPORT_SOURCE, type Pin } from '../../domain/pins';
import type { Places, Region } from '../../domain/places';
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

const colorOf = (pin: Pin) => GROUPS.find((g) => g.id === CATEGORIES[pin.cat].g)!.color;
const mapLink = (pin: Pin) => `${UP}#pin=${encodeURIComponent(pin.id)}`;
const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** Cuts at a word, so a description never ends halfway through one. */
const shorten = (text: string, most: number) =>
  text.length <= most ? text : `${text.slice(0, text.lastIndexOf(' ', most - 1)).replace(/[,;:.]$/, '')}…`;

/** Builds the pages search engines read. They use the same data as the map, so the two always agree. */
export function buildGuidePages(allPins: readonly Pin[], places: Places): SiteFile[] {
  // Nobody should have the story spoiled by a search result.
  const pins = allPins.filter((p) => !p.story);
  const placeName = (pin: Pin) => places[pin.place]?.name ?? '';
  const inRegion = (region: Region, pin: Pin) => region.places.has(pin.place);
  const topicOf = (pin: Pin) => GUIDE_TOPICS.find((t) => t.categories.includes(pin.cat));

  const entry = (pin: Pin) => {
    const facts = [placeName(pin), pin.chapter && `from Chapter ${pin.chapter}`].filter(Boolean).join(', ');
    const sources = pin.sources.map((k) => `<a href="${esc(SOURCES[k][1])}">${esc(SOURCES[k][0])}</a>`);
    return `<article id="${esc(pin.id)}"><h3>${esc(pin.name)}</h3><p class="soft">${esc(facts)}</p>
<p>${esc(pin.description)}</p>
${pin.steps.length ? `<ol>${pin.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
${pin.code ? `<p class="box code">Code: <b>${esc(pin.code)}</b></p>` : ''}
${pin.need ? `<p class="box"><strong>Before you go:</strong> ${esc(pin.need)}</p>` : ''}
${pin.clash ? `<p class="box"><strong>Guides disagree:</strong> ${esc(pin.clash)}</p>` : ''}
<p class="links"><a href="${mapLink(pin)}">Show ${esc(pin.name)} on the map</a> · Sources: ${sources.join(', ')}</p></article>`;
  };

  /** Everything the map marks that has a name but no written steps. */
  const alsoMarked = (rest: readonly Pin[]) => {
    if (!rest.length) return '';
    const groups = REGIONS.map((region) => {
      const here = rest.filter((p) => inRegion(region, p));
      const named = here.filter((p) => p.name !== p.label);
      const unnamed = here.length - named.length;
      const list = named
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) => `<li><a href="${mapLink(p)}">${esc(p.name)}</a></li>`);
      if (!here.length) return '';
      return `<h3>${esc(region.name)}</h3>${list.length ? `<ul class="names">${list.join('')}</ul>` : ''}${unnamed ? `<p class="soft">${list.length ? 'And ' : ''}${unnamed} ${list.length ? 'more ' : ''}without a name of ${unnamed === 1 ? 'its' : 'their'} own.</p>` : ''}`;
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
        return `<li><a href="${skip ? '../' : ''}${t.slug}/"><strong>${esc(t.name)}</strong><span>${count(n, 'location')}</span></a></li>`;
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
    const written = REGIONS.flatMap((r) => all.filter((p) => !p.imported && inRegion(r, p)));
    const rest = all.filter((p) => p.imported);
    const hidden = allPins.filter((p) => p.story && topic.categories.includes(p.cat)).length;
    const path = topicPath(topic);
    const sections = REGIONS.map((region) => {
      const here = written.filter((p) => inRegion(region, p));
      return here.length
        ? `<h2 id="${slugOf(region)}">${esc(region.name)}</h2>${here.map(entry).join('')}`
        : '';
    });
    const body = `<div class="lead"><div><p>${esc(topic.intro)}</p>
<p>${count(written.length, 'entry', 'entries')} with details${rest.length ? `, and ${count(rest.length, 'more location')} marked on the map` : ''}.</p>
${hidden ? `<p class="soft">${hidden} more would give away the story, so ${hidden === 1 ? "it's" : "they're"} left out here. You can switch on story spoilers on the map.</p>` : ''}
<p><a href="${UP}">Open the interactive map</a> to filter them, see them in 3D and tick them off as you go.</p>
${jumpLinks(REGIONS.map((r) => ({ id: slugOf(r), name: r.name, n: written.filter((p) => inRegion(r, p)).length })).filter((r) => r.n))}</div>
${drawMap(written, rest, `Map of Leonida with ${topic.name.toLowerCase()} marked`, colorOf(all[0]))}</div>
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
        body,
        schema: [itemList(path, written)],
      }),
    };
  };

  const regionPage = (region: Region, i: number): SiteFile => {
    const all = pins.filter((p) => inRegion(region, p));
    const written = all.filter((p) => !p.imported && topicOf(p));
    const path = regionPath(i);
    const sections = GUIDE_TOPICS.map((topic) => {
      const here = written.filter((p) => topic.categories.includes(p.cat));
      if (!here.length) return '';
      const list = here.map(
        (p) =>
          `<article id="${esc(p.id)}"><h3><a href="../${topic.slug}/#${esc(p.id)}">${esc(p.name)}</a></h3><p class="soft">${esc(placeName(p))}</p><p>${esc(p.description)}</p></article>`,
      );
      return `<h2 id="${topic.slug}">${esc(topic.name)}</h2>${list.join('')}`;
    });
    const areas = [...region.places]
      .map((key) => places[key])
      .filter((p) => p && p.tier > 1 && !p.loose)
      .map((p) => `<li><strong>${esc(p.name)}.</strong> ${esc(p.info)}</li>`);
    const names = [...region.places].map((k) => places[k]).filter((p) => p?.tier === 2).map((p) => p.name); // prettier-ignore
    const body = `<div class="lead"><div><p>${count(written.length, 'guide entry covers', 'guide entries cover')} this area, and the map marks ${count(all.length, 'location')} here in total. Pick a name for the full directions.</p>
<p><a href="${UP}">Open the interactive map</a> to explore the area in 2D or 3D.</p>
${jumpLinks(GUIDE_TOPICS.map((t) => ({ id: t.slug, name: t.name, n: written.filter((p) => t.categories.includes(p.cat)).length })).filter((t) => t.n))}</div>
${drawMap(
  written,
  all.filter((p) => p.imported),
  `Map of ${region.name}`,
  '#ffb84d',
  true,
)}</div>
${sections.join('')}
<h2>Places in the area</h2><ul>${areas.join('')}</ul>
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
      body: `<p>Directions, codes and warnings for the things worth finding in Leonida. Every entry links to its spot on the <a href="../">interactive map</a>, where you can filter, search and keep track of what you've found.</p>
<h2>By what you're looking for</h2>${topicLinks()}<h2>By area</h2>${regionLinks('')}`,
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
      body: `<p>That page doesn't exist, or it has moved. Try <a href="${SITE.url}">the map</a> or <a href="${SITE.url}guides/">the list of guides</a>.</p>`,
    }),
  };

  const pages = [index, ...GUIDE_TOPICS.map(topicPage), ...REGIONS.map(regionPage)];
  const addresses = ['', ...pages.map((p) => p.path.replace('index.html', ''))];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((a) => `<url><loc>${SITE.url}${a}</loc><lastmod>${SITE.updated}</lastmod></url>`).join('\n')}
</urlset>
`;
  return [...pages, notFound, { path: 'sitemap.xml', content: sitemap }];
}
