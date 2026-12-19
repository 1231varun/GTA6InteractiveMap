import { CATEGORIES, GROUPS, SOURCES, TOTALS, type GroupId } from '../../data/catalogue';
import { REGIONS } from '../../data/regions';
import { AFTER_STORY, CHAPTERS } from '../../domain/chapters';
import { INTERIORS } from '../../domain/interiors';
import { byLoot, holds, type Wanted } from '../../domain/loot';
import { CATEGORIES as CATEGORY_IDS, IMPORT_SOURCE, kindKey, type Category, type Pin } from '../../domain/pins'; // prettier-ignore
import type { Ui } from './context';
import { $, each, esc, onClick } from './dom';
import { renderChapterTab } from './chapter-tab';
import { badge, houseBadge, kindBadge } from './icons';
import { lootRow, lootView, renderLootTab } from './loot-tab';
import { bindRows, pinRow } from './pin-row';

const OWN = 'My pins';
/** Rows per region: a taste of each, or plenty once one is picked. */
const ROWS = { all: 25, one: 400 };
const number = (n: number) => n.toLocaleString('en-US');

/** The side panel: filters, chapters, enterable buildings, the list and what 100% needs. */
export class Panel {
  private region = '';
  /** The list runs by region, or with the biggest loot first. */
  private byLoot = false;
  /** Categories whose kinds are unfolded. */
  private readonly unfolded = new Set<Category>();

  constructor(private readonly ui: Ui) {
    $('#tabs').addEventListener('click', (e) => this.showTab((e.target as HTMLElement).dataset.tab));
    onClick(document, '#backup', () => {
      ui.layout.makeRoom();
      ui.actions.openBackup();
    });
    onClick(document, '#addpin', () => {
      ui.layout.makeRoom();
      ui.actions.askForSpot('Tap the map to add a pin', (at) => {
        if (ui.guide.settings.inside) ui.actions.setInside(false);
        const pin = ui.guide.addPin(at);
        ui.actions.openPin(pin, false);
        const name = ui.card.field<HTMLInputElement>('name');
        name.focus();
        name.select();
      });
    });
    this.render();
  }

  /** Opens the loot tab on one kind of loot. */
  showLoot(wanted: Wanted) {
    lootView.wanted = wanted;
    renderLootTab(this.ui, this.ui.guide.pins);
    this.showTab('loot');
    $('#tab-loot').scrollTop = 0;
  }
  private showTab(name?: string) {
    if (!name) return;
    each($('#tabs'), '[data-tab]', (tab) => {
      const active = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(active));
      $(`#tab-${tab.dataset.tab}`).hidden = !active;
    });
  }

  render() {
    const { guide } = this.ui;
    const pins = guide.pins;
    this.renderFilters(pins);
    renderChapterTab(this.ui, pins);
    renderLootTab(this.ui, pins);
    this.renderInteriors(pins);
    this.renderList(pins.filter((p) => guide.isShown(p)));
    this.renderTotals();
    const found = guide.foundCount;
    $('#progress span').textContent = `${number(found)} of ${number(pins.length)} pins found`;
    $('#progress i').style.width = `${(found / pins.length) * 100}%`;
  }

  private renderFilters(pins: Pin[]) {
    const { guide } = this.ui;
    const { off, offKinds, chapterNow, hideFound, story, labels } = guide.settings;
    const totals = new Map<Category, { all: number; found: number }>();
    const kinds = new Map<Category, Map<string, { name: string; n: number }>>();
    for (const pin of pins) {
      const t = totals.get(pin.cat) ?? { all: 0, found: 0 };
      t.all++;
      if (guide.isFound(pin)) t.found++;
      totals.set(pin.cat, t);
      const some = kinds.get(pin.cat) ?? new Map<string, { name: string; n: number }>();
      kinds.set(pin.cat, some);
      const key = kindKey(pin);
      const name = pin.cat === 'event' ? pin.name : (pin.label ?? CATEGORIES[pin.cat].one);
      some.set(key, { name, n: (some.get(key)?.n ?? 0) + 1 });
    }
    const inGroup = (id: GroupId) =>
      CATEGORY_IDS.filter((c) => CATEGORIES[c].g === id && (c !== 'mine' || totals.has(c)));
    const row = (c: Category) => {
      const { all, found } = totals.get(c) ?? { all: 0, found: 0 };
      const list = [...(kinds.get(c) ?? [])].sort((a, b) => b[1].n - a[1].n);
      const main = `<button class="cat" data-c="${c}" aria-pressed="${!off[c]}">${badge(c)}${CATEGORIES[c].name}<em>${found}/${all}</em></button>`;
      if (list.length < 2) return main;
      const open = this.unfolded.has(c);
      const inner = list.map(
        ([key, { name, n }]) =>
          `<button class="cat kind" data-kind="${esc(key)}" data-of="${c}" aria-pressed="${!off[c] && !offKinds[key]}">${kindBadge(c, name)}${esc(name)}<em>${n}</em></button>`,
      );
      return `<div class="catrow">${main}<button class="unfold" data-unfold="${c}" aria-expanded="${open}" aria-label="Kinds of ${esc(CATEGORIES[c].name.toLowerCase())}">›</button></div>${open ? `<div class="kinds">${inner.join('')}</div>` : ''}`;
    };
    const groups = GROUPS.map(({ id, name, color }) => {
      const some = inGroup(id).some((c) => !off[c]);
      return `<div class="group" style="--c:${color}"><button class="gh" data-g="${id}">${name}<span>${some ? 'Hide' : 'Show'}</span></button>${inGroup(id).map(row).join('')}</div>`;
    });
    const chapters = [0, ...CHAPTERS, AFTER_STORY].map(
      (n) =>
        `<option value="${n}" ${chapterNow === n ? 'selected' : ''}>${n === AFTER_STORY ? 'Story finished' : n ? `Chapter ${n}` : 'Not set'}</option>`,
    );
    const hidden = pins.filter((p) => guide.isOutOfReach(p)).length;
    const tick = (key: string, on: boolean, text: string) =>
      `<label><input type="checkbox" data-s="${key}" ${on ? 'checked' : ''}>${text}</label>`;
    const tab = $('#tab-filters');
    const scroll = tab.scrollTop;
    const [name, url] = SOURCES[IMPORT_SOURCE];
    tab.innerHTML = `<div class="quick"><button data-all="show">Show all</button><button data-all="hide">Hide all</button></div>
      ${groups.join('')}
      <p class="note" style="margin-bottom:12px">Extra marker names and positions come from <a href="${url}" target="_blank" rel="noreferrer">${esc(name)}</a>, fitted to this map.</p>
      <div class="set">
        <label>My chapter<select data-s="chapterNow">${chapters.join('')}</select></label>
        ${hidden ? `<p class="note">${hidden} pins are hidden because they aren't open in this chapter. The Chapters tab lists them.</p>` : ''}
        ${tick('hideFound', hideFound, "Hide what I've found")}${tick('story', story, 'Show story spoilers')}${tick('labels', labels, 'Show place names')}
      </div>`;
    tab.scrollTop = scroll;

    onClick(tab, '[data-c]', ({ dataset }) =>
      guide.toggleCategories([dataset.c as Category], !off[dataset.c!]),
    );
    onClick(tab, '[data-unfold]', ({ dataset }) => {
      const c = dataset.unfold as Category;
      if (!this.unfolded.delete(c)) this.unfolded.add(c);
      this.renderFilters(pins);
    });
    onClick(tab, '[data-kind]', ({ dataset }) => {
      const c = dataset.of as Category;
      guide.toggleKind(c, dataset.kind!, [...kinds.get(c)!.keys()]);
    });
    onClick(tab, '[data-g]', ({ dataset }) => {
      const members = inGroup(dataset.g as GroupId);
      guide.toggleCategories(
        members,
        members.some((c) => !off[c]),
      );
    });
    onClick(tab, '[data-all]', ({ dataset }) => guide.toggleCategories(CATEGORY_IDS, dataset.all === 'hide'));
    each(tab, '[data-s]', (field) =>
      field.addEventListener('change', () => {
        const key = field.dataset.s!;
        guide.set({
          [key]:
            field instanceof HTMLInputElement ? field.checked : Number((field as HTMLSelectElement).value),
        });
      }),
    );
  }

  private renderInteriors(pins: Pin[]) {
    const { guide, actions } = this.ui;
    const { inside, offIn } = guide.settings;
    const kinds = Object.entries(INTERIORS).map(([key, kind]) => ({
      key,
      ...kind,
      count: pins.filter((p) => p.interior === key).length,
    }));
    const rows = kinds.map(
      (k) =>
        `<button class="cat" data-k="${k.key}" aria-pressed="${!offIn[k.key]}" style="--c:${k.color}">${houseBadge}${k.name}<em>${k.count}</em></button>`,
    );
    const tab = $('#tab-inside');
    tab.innerHTML = `<p>${kinds.reduce((sum, k) => sum + k.count, 0)} places you can walk into, modelled in 3D. Tap a building to open it.</p>
      <div class="act"><button class="main" data-go-inside aria-pressed="${!inside}">${inside ? 'Back to all pins' : 'Show the buildings'}</button></div>
      ${rows.join('')}
      <p class="note" style="margin-top:10px">Chosen by the kind of place, such as shops, bars and banks. Nobody has an official list, and players count between 385 and 1,563 enterable buildings, so some will be missing. The models are simple stand-ins, not copies of the real buildings.</p>`;
    onClick(tab, '[data-go-inside]', () => actions.setInside(!inside));
    onClick(tab, '[data-k]', ({ dataset }) => {
      guide.toggleInterior(dataset.k!);
      if (!guide.settings.inside) actions.setInside(true);
    });
  }

  private renderList(shown: Pin[]) {
    const { guide } = this.ui;
    const inRegion = shown.filter((p) => !this.region || guide.regionOf(p) === this.region);
    const byRegion = new Map<string, Pin[]>([...REGIONS.map((r) => r.name), OWN].map((name) => [name, []]));
    for (const pin of inRegion) byRegion.get(guide.regionOf(pin))!.push(pin);
    const most = this.region ? ROWS.one : ROWS.all;
    const sections = [...byRegion].filter(([, list]) => list.length).map(([name, list]) => {
      const more = list.length - most;
      const hint = this.region ? `Showing the first ${most}. Turn off some filters to see the rest.` : `${more} more. Pick this region above to see them.`;
      return `<h3 class="region">${name} (${list.length})</h3>${list.slice(0, most).map((p) => pinRow(this.ui, p)).join('')}${more > 0 ? `<p class="note">${hint}</p>` : ''}`;
    }); // prettier-ignore
    // The same pins as one ranking. Those no guide puts a figure on can't be ranked, so they're counted instead.
    const paying = inRegion
      .filter((p) => holds(p.loot, 'any'))
      .sort((a, b) => byLoot('any')(a.loot!, b.loot!));
    const unpriced = inRegion.length - paying.length;
    const ranking = `${paying.length ? `<h3 class="region">Biggest loot first (${paying.length})</h3>` : ''}${paying.slice(0, ROWS.one).map((p) => lootRow(this.ui, p, 'any')).join('')}${paying.length > ROWS.one ? `<p class="note">Showing the first ${ROWS.one}.</p>` : ''}${unpriced ? `<p class="note" style="margin-top:12px">${paying.length ? `${number(unpriced)} more pins on the map have no loot figure.` : 'Nothing on the map has a loot figure. Turn on Loot and robberies under Filters, or open the Loot tab.'}</p>` : ''}`; // prettier-ignore
    const options = REGIONS.map(
      ({ name }) => `<option ${name === this.region ? 'selected' : ''}>${name}</option>`,
    );
    const tab = $('#tab-list');
    tab.innerHTML = `<div class="sorts"><select aria-label="Region" data-pick="region"><option value="">Every region</option>${options.join('')}</select>
      <select aria-label="Sort by" data-pick="sort"><option value="">By region</option><option value="loot" ${this.byLoot ? 'selected' : ''}>Biggest loot first</option></select></div>
      ${(this.byLoot ? ranking : sections.join('')) || '<p class="note" style="margin-top:12px">Nothing matches. Turn on more filters to fill this list.</p>'}`;
    each(tab, '[data-pick]', (select) =>
      select.addEventListener('change', () => {
        const { value } = select as HTMLSelectElement;
        if (select.dataset.pick === 'sort') this.byLoot = value === 'loot';
        else this.region = value;
        this.renderList(guide.pins.filter((p) => guide.isShown(p)));
      }),
    );
    bindRows(this.ui, tab);
  }

  private renderTotals() {
    const { guide, renderer, toast } = this.ui;
    const rows = TOTALS.map(
      ([name, total, needed, how, category]) =>
        `<div class="total"><h3>${name}<button data-only="${category}">Show on map</button></h3><dl><dt>In the game</dt><dd>${total}</dd><dt>Needed</dt><dd>${needed}</dd></dl><p>${how}</p></div>`,
    );
    const tab = $('#tab-totals');
    tab.innerHTML = `<p class="note">What the game counts, according to ConquestCapped. Totals can differ a little from the pins here, because sources count some items differently.</p>${rows.join('')}`;
    onClick(tab, '[data-only]', ({ dataset }) => {
      const only = dataset.only as Category;
      guide.set({ off: Object.fromEntries(CATEGORY_IDS.map((c) => [c, c !== only])) });
      renderer.home();
      toast.notify(`Showing only ${CATEGORIES[only].name.toLowerCase()}`);
    });
  }
}
