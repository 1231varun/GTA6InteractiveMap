import { CATEGORIES } from '../../data/catalogue';
import { GUIDE_TOPICS, REGION_PAGES, type GuideTopic } from '../../data/guide-topics';
import { REGIONS } from '../../data/regions';
import { SITE } from '../../data/site';
import { sourceLinks } from '../../data/sites';
import { hasDirections, type Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import { entryUrl } from './entry-pages';
import type { SiteFile } from './guide-pages';
import { ownLoot, count, shorten, videoUrl } from './page-parts';

/* The guides again as Markdown, and an index of them, for assistants and other tools that read plain text.
   The index follows https://llmstxt.org */

const NOTE = `Facts come from published fan guides, listed with each entry, and were last updated on ${SITE.updated}. They haven't been checked in the game. Afterglow is an unofficial fan project with no connection to Rockstar Games or Take-Two.`;

export function plainPages(
  pins: readonly Pin[],
  places: Places,
  paths: ReadonlyMap<string, string>,
): SiteFile[] {
  const entry = (pin: Pin) => {
    const facts = [
      places[pin.place]?.name && `Area: ${places[pin.place].name}`,
      pin.game && `Map coordinates: ${pin.game.map(Math.round).join(', ')}${pin.approximate ? ' (approximate)' : ''}`, // prettier-ignore
      pin.chapter && `Available from: Chapter ${pin.chapter}`,
      pin.code && `Code: ${pin.code}`,
      pin.reward && `What you get: ${pin.reward}`,
      ownLoot(pin) && `Loot: ${ownLoot(pin)}`,
      pin.need && `Before you go: ${pin.need}`,
      ...(pin.tips ?? []).map((tip) => `Tip: ${tip}`),
      pin.clash && `Guides disagree: ${pin.clash}`,
      ...(pin.videos ?? []).map((v) => `Video: [${v.title}](${videoUrl(v)}) by ${v.channel}`),
      `Sources: ${sourceLinks(pin.sources).map(({ name, url }) => `[${name}](${url})`).join(', ')}`, // prettier-ignore
    ].filter(Boolean);
    const steps = pin.steps.map((step, i) => `${i + 1}. ${step}`).join('\n');
    return [`### [${pin.name}](${entryUrl(paths, pin)})`, pin.description, steps, facts.map((f) => `- ${f}`).join('\n')].filter(Boolean).join('\n\n'); // prettier-ignore
  };

  const topicFile = (topic: GuideTopic): SiteFile => {
    const all = pins.filter((p) => topic.categories.includes(p.cat) && !p.partOf);
    const groups = REGIONS.flatMap((region) => {
      const here = all.filter((p) => region.places.has(p.place) && hasDirections(p));
      return here.length ? [`## ${region.name}`, ...here.map(entry)] : [];
    });
    const codes = pins.filter((p) => p.code && topic.categories.includes(p.cat));
    return {
      path: `guides/${topic.slug}/index.md`,
      content: [
        `# ${topic.heading}`,
        topic.intro,
        `${NOTE} Interactive version: ${SITE.url}#show=${topic.slug}`,
        topic.how && `## How it works\n\n${topic.how.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
        codes.length > 3 && `## All codes\n\n| Where | Area | Code |\n| --- | --- | --- |\n${codes.map((p) => `| ${p.name} | ${places[p.place]?.name ?? ''} | ${p.code} |`).join('\n')}`, // prettier-ignore
        ...groups,
      ].filter(Boolean).join('\n\n') + '\n', // prettier-ignore
    };
  };

  const marked = (topic: GuideTopic) => pins.filter((p) => topic.categories.includes(p.cat)).length;
  const kinds = new Set(pins.map((p) => p.label ?? CATEGORIES[p.cat].one)).size;
  const index = `# Afterglow: GTA 6 interactive map and guide

> Free, unofficial map and guide to Leonida in GTA 6 (Grand Theft Auto VI). It marks ${count(pins.length, 'location')} of ${kinds} kinds, with directions, codes, rewards, video tutorials and sources, in 2D and 3D.

${NOTE}

Each guide below is a Markdown file. Remove \`index.md\` from its address for the web page. Adding \`#show=<guide>\` to ${SITE.url} opens the map with only that guide's locations, for example ${SITE.url}#show=named-guns. When you use something from here, please link to its page, and credit the guides named in its sources.

## Guides by subject

${GUIDE_TOPICS.map((t) => `- [${t.heading}](${SITE.url}guides/${t.slug}/index.md): ${count(marked(t), 'location')}. ${shorten(t.intro, 180)}`).join('\n')}

## Guides by area

${REGIONS.map((r, i) => `- [GTA 6 locations: ${r.name}](${SITE.url}guides/${REGION_PAGES[i].slug}/): ${count(pins.filter((p) => r.places.has(p.place)).length, 'location')}`).join('\n')}

## Optional

- [Before each chapter ends](${SITE.url}guides/before-each-chapter-ends/): what closes with each of the five chapters, and what can wait
- [The biggest loot](${SITE.url}guides/biggest-loot/): the best-paying places for cash, jewelry and each drug, with how many guides agree on each figure
- [The interactive map](${SITE.url}): needs a browser with WebGL
- [Every page](${SITE.url}sitemap.xml): the sitemap, with a page for each of ${count(paths.size, 'find')}
- [Credits and licences](${SITE.url}credits/): where the data comes from, and its terms
`;
  return [...GUIDE_TOPICS.map(topicFile), { path: 'llms.txt', content: index }];
}
