import { CATEGORIES } from '../../data/catalogue';
import { kindGuide } from '../../data/details';
import { GUIDE_TOPICS } from '../../data/guide-topics';
import { REGIONS } from '../../data/regions';
import { SITE } from '../../data/site';
import { offsetBetween, roughDistance } from '../../domain/compass';
import { hasDirections, type Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import { esc } from '../ui/dom';
import type { SiteFile } from './guide-pages';
import { drawMap } from './page-map';
import { MARKER, colorOf, mapLink, pinDetails, shorten, sourceList, stepList, videoList, videoUrl } from './page-parts'; // prettier-ignore
import { renderPage } from './page-template';

/** Less than this isn't worth a page: it would only repeat the list it came from. */
const LEAST_TEXT = 200;
const CLOSE_BY = 6;
/** Search results cut titles off at about this many letters. */
const BEST_TITLE = 60;
/** From an entry's page back to the site's address. */
const UP = '../../../';

const textOf = (pin: Pin) =>
  [pin.description, ...pin.steps, pin.reward, pin.need, ...(pin.tips ?? [])].filter(Boolean).join(' ');
const slugify = (text: string) =>
  text.normalize('NFKD').replace(/[̀-ͯ'’"“”]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); // prettier-ignore
const topicOf = (pin: Pin) => GUIDE_TOPICS.find((t) => t.categories.includes(pin.cat));

/**
 * The address of every entry that deserves a page: it has a name of its own, and enough said about it that isn't
 * said about anything else.
 */
export function entryPaths(pins: readonly Pin[], places: Places): Map<string, string> {
  const said = new Map<string, number>();
  for (const pin of pins) said.set(textOf(pin), (said.get(textOf(pin)) ?? 0) + 1);
  const taken = new Set<string>();
  const paths = new Map<string, string>();
  for (const pin of pins) {
    const topic = topicOf(pin);
    const text = textOf(pin);
    const isWorth = topic && !pin.story && !pin.partOf && hasDirections(pin) && pin.name !== pin.label;
    if (!isWorth || !pin.steps.length || text.length < LEAST_TEXT || said.get(text)! > 1) continue;
    const name = slugify(pin.name);
    const area = slugify(places[pin.place]?.name ?? '');
    // Two things with one name in one place would be the same page to a reader.
    const slug = [name, `${name}-${area}`].find((s) => !taken.has(s));
    if (!name || !slug) continue;
    taken.add(slug);
    paths.set(pin.id, `guides/${topic.slug}/${slug}/`);
  }
  return paths;
}

/** One page for each of those entries, which answers "where is it" before anything else. */
export function entryPages(
  pins: readonly Pin[],
  places: Places,
  paths: ReadonlyMap<string, string>,
): SiteFile[] {
  const link = (pin: Pin) => (paths.has(pin.id) ? UP + paths.get(pin.id) : mapLink(pin, UP));
  const placed = pins.filter((p) => p.game);
  /** How often a name is used, on its own and within each place. */
  const used = new Map<string, number>();
  for (const pin of pins)
    if (paths.has(pin.id))
      for (const key of [pin.name, `${pin.name}/${pin.place}`]) used.set(key, (used.get(key) ?? 0) + 1);

  /** What else is around, so a trip can cover more than one thing. */
  const closeBy = (pin: Pin) => {
    if (!pin.game) return [];
    const [x, y] = pin.game;
    return placed
      .filter((p) => p.id !== pin.id && p.partOf !== pin.id && hasDirections(p))
      .map((p) => ({ p, far: Math.hypot(p.game![0] - x, p.game![1] - y) }))
      .sort((a, b) => a.far - b.far)
      .slice(0, CLOSE_BY)
      .map(({ p }) => ({ p, ...offsetBetween(pin.game!, p.game!) }));
  };

  return pins.flatMap((pin): SiteFile[] => {
    const path = paths.get(pin.id);
    if (!path) return [];
    const topic = topicOf(pin)!;
    const place = places[pin.place];
    const region = REGIONS.find((r) => r.places.has(pin.place));
    const kind = pin.label ?? CATEGORIES[pin.cat].one;
    const area = [place?.name, region && !region.name.includes(place?.name ?? '-') && region.name].filter(Boolean).join(', '); // prettier-ignore
    const from = place?.g && pin.game && !place.loose ? offsetBetween(place.g, pin.game) : null;
    const offset = from && from.metres > 60 ? `, about ${roughDistance(from.metres)} ${from.direction} of the middle of ${place.name}` : ''; // prettier-ignore
    const guide = kindGuide(kind);
    const nearby = closeBy(pin);
    const near = nearby.map(
      ({ p, metres, direction }) =>
        `<li><a href="${link(p)}"><strong>${esc(p.name)}</strong><span>${esc(p.label ?? CATEGORIES[p.cat].one)}, ${metres < 12 ? 'right here' : `${roughDistance(metres)} ${direction}`}</span></a></li>`,
    );
    const isShared = used.get(pin.name)! > 1;
    const name = !isShared ? pin.name : used.get(`${pin.name}/${pin.place}`)! > 1 ? `${pin.name} (${kind.toLowerCase()})` : `${pin.name}, ${place?.name}`; // prettier-ignore
    const heading = `${name} location in GTA 6`;
    const title = heading.length > BEST_TITLE ? `${name} in GTA 6` : heading;
    const answer = `${kind}${area ? ` in ${area}` : ''}${offset}${pin.chapter ? `, from Chapter ${pin.chapter}` : ''}.`;
    const howTo = {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: `How to find ${pin.name} in GTA 6`,
      description: shorten(`${answer} ${pin.description}`, 300),
      step: pin.steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })),
      about: { '@type': 'VideoGame', name: 'Grand Theft Auto VI' },
      citation: pin.videos?.slice(0, 3).map(videoUrl),
    };
    return [
      {
        path: `${path}index.html`,
        content: renderPage({
          path,
          title,
          description: shorten(`Where to find ${pin.name} in GTA 6: ${pin.description} ${pin.steps.join(' ')}`, 158), // prettier-ignore
          heading,
          crumbs: [
            { name: 'Guides', path: 'guides/' },
            { name: topic.name, path: `guides/${topic.slug}/` },
          ],
          intro: `<p><strong>Where it is:</strong> ${esc(answer)}</p>${pin.description ? `<p>${esc(pin.description)}</p>` : ''}
<p><a class="to-map main" href="${mapLink(pin, UP)}">${MARKER}Show it on the map</a></p>`,
          aside: drawMap(UP, [pin], nearby.map(({ p }) => p), `Map showing where ${pin.name} is`, colorOf(pin)), // prettier-ignore
          body: `<h2 id="${esc(pin.id)}">How to get there</h2>${stepList(pin.steps)}
${pinDetails(pin)}
${pin.videos?.length ? `<h2>Videos</h2>${videoList(pin.videos)}` : ''}
${guide?.what ? `<h2>About this kind of find</h2><p>${esc(guide.what)}</p>` : ''}
${near.length ? `<h2>Close by</h2><ul class="grid">${near.join('')}</ul>` : ''}
<h2>More like this</h2><p><a href="../">${esc(topic.heading)}</a>. ${esc(topic.intro)}</p>
<p class="links">Sources: ${sourceList(pin.sources)}</p>`,
          schema: [howTo],
        }),
      },
    ];
  });
}

/** The site's full address for an entry's page, where it has one. */
export const entryUrl = (paths: ReadonlyMap<string, string>, pin: Pin) =>
  paths.has(pin.id)
    ? SITE.url + paths.get(pin.id)
    : `${SITE.url}guides/${topicOf(pin)?.slug ?? ''}/#${pin.id}`;
