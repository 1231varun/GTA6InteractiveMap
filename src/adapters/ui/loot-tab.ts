import { PRICES } from '../../data/loot';
import {
  GOOD_NAMES,
  WANTED,
  WANTED_NAMES,
  agreement,
  backing,
  byLoot,
  confidenceOf,
  haulsOf,
  holds,
  inDollars,
  inShort,
  sighting,
  worthOf,
  type Loot,
  type Wanted,
} from '../../domain/loot';
import type { Pin } from '../../domain/pins';
import type { Ui } from './context';
import { $, esc, isFramed, onClick } from './dom';
import { pinBadge } from './icons';
import { bindRows, kindOf, titleOf } from './pin-row';

/** The address of the guide page with the same rankings. */
export const LOOT_GUIDE = 'guides/biggest-loot/';
/** The name the map shows while only places with this loot are on it. */
export const lootName = (wanted: Wanted) => (wanted === 'any' ? 'Biggest loot' : `Loot: ${WANTED_NAMES[wanted]}`); // prettier-ignore
/** Rows shown before the rest folds away. */
const MOST = 80;
/** From this many sites on, a figure counts as confirmed. */
const SURE = 2;

/** What the loot tab is showing. It stays as it is while the rest of the panel redraws. */
export const lootView: { wanted: Wanted; sure: boolean } = { wanted: 'any', sure: false };

/** Whether a pin belongs to what the loot tab shows now. */
export const isWanted = ({ loot }: Pin, { wanted, sure } = lootView) =>
  holds(loot, wanted) && (!sure || backing(loot, wanted).length >= SURE);

/** Three dots: lit for each site that agrees, up to three. */
export const pips = (sites: number, say = agreement) =>
  `<span class="conf c${confidenceOf(sites)}" role="img" aria-label="${esc(say(sites))}" title="${esc(say(sites))}"><i></i><i></i><i></i></span>`;
/** For one kind of loot the dots say how sure it is to be there. For all loot, how sure the figure is. */
const dots = (loot: Loot, wanted: Wanted) =>
  pips(backing(loot, wanted).length, wanted === 'any' ? agreement : sighting);

/** What a place holds of what's wanted, in a few words: "5 bags", or the goods by name. */
function holding(loot: Loot, wanted: Wanted) {
  const hauls = haulsOf(loot, wanted);
  if (wanted === 'any' || wanted === 'anydrug')
    return hauls.map((h) => GOOD_NAMES[h.good].name.toLowerCase()).join(', ');
  return hauls.map((h) => h.amount).filter(Boolean).join(', '); // prettier-ignore
}
/** A row of the ranking: the place, what it holds, what that's worth and how sure it is. */
export function lootRow(ui: Ui, pin: Pin, wanted: Wanted) {
  const { guide } = ui;
  const loot = pin.loot!;
  const worth = worthOf(loot, wanted);
  const found = guide.isFound(pin);
  const detail = [kindOf(pin), guide.placeName(pin), !guide.isMasked(pin) && holding(loot, wanted)]
    .filter(Boolean)
    .join(', ');
  const figure = worth
    ? `<b title="${esc(inDollars(worth))}">${esc(inShort(worth))}</b>`
    : '<b class="none">no figure</b>';
  return `<button class="item loot${found ? ' found' : ''}" data-go="${esc(pin.id)}">${pinBadge(pin)}<span>${esc(titleOf(ui, pin))}<small>${esc(detail)}</small></span><span class="worth">${figure}${dots(loot, wanted)}</span></button>`;
}

/** Where the most of each kind of loot is, biggest first, with how many sources agree. */
export function renderLootTab(ui: Ui, pins: readonly Pin[]) {
  const { guide, layout, actions } = ui;
  const { wanted, sure } = lootView;
  const tab = $('#tab-loot');
  const scroll = tab.scrollTop;

  const holders = (what: Wanted) => pins.filter((p) => holds(p.loot, what));
  const chips = WANTED.flatMap((what) => {
    const n = holders(what).length;
    return n
      ? `<button data-want="${what}" aria-pressed="${what === wanted}">${esc(WANTED_NAMES[what])}<em>${n}</em></button>`
      : [];
  });
  const all = pins.filter((p) => isWanted(p));
  // Places nobody wrote about one by one share what guides say of their kind, so they make one row together.
  const ranked = all.filter((p) => !p.loot!.typical).sort((a, b) => byLoot(wanted)(a.loot!, b.loot!));
  const kinds = new Map<string, Pin[]>();
  for (const pin of all) if (pin.loot!.typical) kinds.set(kindOf(pin), [...(kinds.get(kindOf(pin)) ?? []), pin]); // prettier-ignore
  const kindRows = [...kinds]
    .sort((a, b) => byLoot(wanted)(a[1][0].loot!, b[1][0].loot!))
    .map(([kind, list]) => {
      const loot = list[0].loot!;
      const worth = worthOf(loot, wanted);
      return `<div class="kindloot"><span>${esc(kind)}<small>${list.length} more ${list.length === 1 ? 'place' : 'places'}${worth ? `, ${esc(inDollars(worth))} each` : ''}</small></span>${dots(loot, wanted)}<button data-kind="${esc(kind)}">Show on map</button></div>`;
    });
  const price = PRICES.filter((p) => p.good === wanted).map(
    (p) =>
      `One ${esc(p.one)} sells for ${esc(inDollars(p.worth))}, depending on who buys it. ${agreement(p.sites.length)}.`,
  );
  const hidden = holders(wanted).length - all.length;
  const guideLink = isFramed() ? '' : `<a class="guide-link" href="${LOOT_GUIDE}">The biggest loot, in the guide</a>`; // prettier-ignore

  tab.innerHTML = `<div class="chips" role="group" aria-label="Kind of loot">${chips.join('')}</div>
    <label class="check"><input type="checkbox" data-sure ${sure ? 'checked' : ''}>Only what two or more sources agree on</label>
    ${price.length ? `<p class="note">${price.join(' ')}</p>` : ''}
    ${
      ranked.length
        ? `<h3 class="region">Biggest first (${ranked.length})<button data-show>Show on map</button></h3>${ranked
            .slice(0, MOST)
            .map((p) => lootRow(ui, p, wanted))
            .join(
              '',
            )}${ranked.length > MOST ? `<p class="note">And ${ranked.length - MOST} more. Use Show on map to see them all.</p>` : ''}`
        : `<p class="note" style="margin-top:12px">${hidden ? 'Only one source names each of these. Untick the box above to see them.' : 'No guide names a place for this yet.'}</p>`
    }
    ${kindRows.length ? `<h3 class="region">By kind of place</h3><p class="note">Guides give one figure for all of these, not one for each place.</p>${kindRows.join('')}` : ''}
    <p class="note key"><span>${pips(1)}one source says so</span><span>${pips(2)}two agree</span><span>${pips(3)}three or more agree</span></p>
    <p class="note">${wanted === 'any' ? 'The dots count the different sites whose figures for the whole take fit together.' : `The dots count the different sites that say a place has ${esc(WANTED_NAMES[wanted].toLowerCase())}. Fewer of them put a price on it, and a place's card shows how many.`}</p>
    <p class="note">Figures come from published guides and the runs their writers made. The take on the game's own map grows later in the story, and goods sell for about three times as much at the best buyer as at the worst.</p>
    ${guideLink}`;
  tab.scrollTop = scroll;

  const show = (name: string, test: (pin: Pin) => boolean) => {
    if (guide.settings.inside) actions.setInside(false);
    guide.showWhere(name, test);
    layout.makeRoom();
    actions.fitShown();
  };
  onClick(tab, '[data-want]', ({ dataset }) => {
    lootView.wanted = dataset.want as Wanted;
    tab.scrollTop = 0;
    renderLootTab(ui, pins);
  });
  $<HTMLInputElement>('[data-sure]', tab).addEventListener('change', (e) => {
    lootView.sure = (e.target as HTMLInputElement).checked;
    renderLootTab(ui, pins);
  });
  onClick(tab, '[data-show]', () => {
    const view = { ...lootView };
    show(lootName(wanted), (p) => isWanted(p, view) && !p.loot!.typical);
  });
  onClick(tab, '[data-kind]', ({ dataset }) => {
    const view = { ...lootView };
    show(
      `Loot: ${dataset.kind!}`,
      (p) => isWanted(p, view) && !!p.loot!.typical && kindOf(p) === dataset.kind,
    );
  });
  bindRows(ui, tab);
}
