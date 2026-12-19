import { LOOT_NOTES, LOOT_SOURCES, PRICES } from '../../data/loot';
import {
  GOOD_NAMES,
  WANTED,
  WANTED_NAMES,
  agreement,
  byLoot,
  haulsOf,
  holds,
  inDollars,
  seenBy,
  sighting,
  sitesFor,
  worthOf,
  type Wanted,
} from '../../domain/loot';
import type { Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import { esc } from '../ui/dom';
import { drawMap } from './page-map';
import { UP, count, mapLink, pageButton, sourceList } from './page-parts';
import { renderPage, type Crumb } from './page-template';

export const LOOT_PAGE = 'guides/biggest-loot/';
/** Rows in each ranking. The map has the rest. */
const MOST = { any: 40, one: 25 };

/** One page that ranks the places by what they pay, for all loot and for each kind of it. */
export function lootPage(pins: readonly Pin[], places: Places, guides: Crumb, nameOf: (pin: Pin) => string) {
  // A place can be in several rankings. The dot on the map jumps to the first row it has.
  const listed = new Set<string>();
  const section = (wanted: Wanted) => {
    const all = pins.filter((p) => holds(p.loot, wanted));
    const ranked = all.filter((p) => !p.loot!.typical).sort((a, b) => byLoot(wanted)(a.loot!, b.loot!));
    if (!ranked.length) return null;
    const most = wanted === 'any' ? MOST.any : MOST.one;
    const rows = ranked.slice(0, most).map((pin, i) => {
      const loot = pin.loot!;
      const worth = worthOf(loot, wanted);
      const hauls = haulsOf(loot, wanted);
      const holding =
        wanted === 'any' || wanted === 'anydrug'
          ? hauls.map((h) => GOOD_NAMES[h.good].name.toLowerCase()).join(', ')
          : hauls.map((h) => h.amount).filter(Boolean).join(', '); // prettier-ignore
      const priced = sitesFor(loot, wanted);
      const seen = seenBy(loot, wanted);
      // For all loot the figure is what counts. For one kind, first whether it's there, then who prices it.
      const sure =
        wanted === 'any'
          ? `${esc(agreement(priced.length))}<br><span class="soft">${esc(priced.join(', '))}</span>`
          : `${esc(sighting(seen.length))}<br><span class="soft">${esc(seen.join(', '))}${worth ? `. Figure: ${esc(agreement(priced.length).toLowerCase())}` : ''}</span>`;
      const anchor = listed.has(pin.id) ? '' : ` id="${esc(pin.id)}"`;
      listed.add(pin.id);
      return `<tr${anchor}><td>${i + 1}. ${nameOf(pin)}<br><a class="soft" href="${mapLink(pin)}">${esc(places[pin.place]?.name ?? '')}, on the map</a></td><td>${worth ? `<b>${esc(inDollars(worth))}</b>` : 'No figure'}${holding ? `<br><span class="soft">${esc(holding)}</span>` : ''}</td><td>${sure}</td></tr>`;
    });
    const price = PRICES.filter((p) => p.good === wanted).map(
      (p) =>
        `<p>One ${esc(p.one)} sells for ${esc(inDollars(p.worth))}, depending on who buys it. ${agreement(p.sites.length)}: ${sourceList(p.pages)}.</p>`,
    );
    const name = wanted === 'any' ? 'The biggest takes' : WANTED_NAMES[wanted];
    const kinds = new Map<string, Pin[]>();
    for (const pin of all) {
      if (!pin.loot!.typical) continue;
      const kind = pin.label ?? '';
      kinds.set(kind, [...(kinds.get(kind) ?? []), pin]);
    }
    const byKind = [...kinds].map(([kind, list]) => {
      const worth = worthOf(list[0].loot!, wanted);
      const loot = list[0].loot!;
      const said =
        wanted === 'any' ? agreement(sitesFor(loot, wanted).length) : sighting(seenBy(loot, wanted).length);
      return `<li>${esc(kind)}: ${count(list.length, 'more place')}${worth ? `, ${esc(inDollars(worth))} each` : ''}. ${said}.</li>`;
    });
    return {
      wanted,
      name,
      total: ranked.length,
      html: `<h2 id="loot-${wanted}">${esc(name)}</h2>
${price.join('')}${pageButton(`loot-${wanted}`, `Show ${wanted === 'any' ? 'these' : `the ${name.toLowerCase()}`} on the map`)}
<div class="table"><table><thead><tr><th>Place</th><th>Worth</th><th>How sure</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
${ranked.length > most ? `<p class="soft">And ${count(ranked.length - most, 'more place')} on the map.</p>` : ''}
${byKind.length ? `<p class="soft">Guides also give one figure for every place of a kind:</p><ul>${byKind.join('')}</ul>` : ''}`,
    };
  };
  const sections = WANTED.flatMap((wanted) => section(wanted) ?? []);
  const path = LOOT_PAGE;
  const marked = pins.filter((p) => holds(p.loot, 'any') && !p.loot!.typical);
  const onPage = marked.filter((p) => listed.has(p.id));
  return {
    path: `${path}index.html`,
    content: renderPage({
      path,
      title: 'GTA 6 biggest loot: where the most cash and drugs are',
      description:
        'The best-paying robberies and stashes in GTA 6, ranked: banks, jewelry, gang houses, weed, acid, cocaine and more, with how many guides agree on each figure.',
      heading: 'GTA 6: the biggest loot',
      crumbs: [guides],
      intro: `<p>Where the money is in Leonida, biggest first: the whole take of each place, and the best places for each kind of loot.</p>
<p class="soft">${count(marked.length, 'place')} in all. Every figure was read on the guides named beside it, and "how sure" counts the different sites that agree. One site is a claim. Two that agree are worth trusting. Three or more settle it.</p>
<ul class="jump" aria-label="On this page">${sections.map((s) => `<li><a href="#loot-${s.wanted}">${esc(s.name)} (${s.total})</a></li>`).join('')}</ul>`,
      aside: drawMap(
        UP,
        onPage,
        marked.filter((p) => !listed.has(p.id)),
        'Map of Leonida with the places that pay most marked',
        '#ffbf66',
      ),
      body: `${sections.map((s) => s.html).join('\n')}
<h2 id="good-to-know">Good to know</h2>
<ul>${LOOT_NOTES.map((n) => `<li>${esc(n.text)} <span class="soft">(${agreement(n.sites.length)}: ${sourceList(n.pages)})</span></li>`).join('')}</ul>
<h2 id="how-sure">How sure is a figure?</h2>
<p>Guides get their figures from the card on the game's own map and from the runs their writers made. Both move: the card grows later in the story, and a run pays less when a safe is missed. So each place shows the range that the agreeing guides span. A figure that doesn't fit the others is left out, and the place's card on the map names it.</p>
<p>For one kind of loot, "how sure" first counts the sites that say a place has it, because guides agree on that far more often than on its price. A site that only repeats another one, or puts other guides together, isn't counted.</p>
<p class="links">Read for this page: ${sourceList(LOOT_SOURCES)}</p>`,
    }),
  };
}
