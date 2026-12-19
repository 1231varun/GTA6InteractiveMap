import type { BaseMaps } from '../../application/base-maps';
import type { Guide } from '../../application/guide';
import {
  FLAT_VIEW,
  type MapRenderer,
  type ScreenPoint,
  type TimeOfDay,
  type ViewMode,
} from '../../application/ports';
import { GUIDE_TOPICS, REGION_PAGES } from '../../data/guide-topics';
import { PLACES } from '../../data/places';
import { REGIONS } from '../../data/regions';
import type { Vec2 } from '../../domain/geometry';
import { WANTED, type Wanted } from '../../domain/loot';
import type { Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import type { Stop } from '../../domain/trail';
import { AlignmentCard } from './alignment-card';
import { showBackupCard } from './backup-card';
import { CardShell } from './card-shell';
import { beforeEnd } from './chapter-tab';
import type { Actions, Ui } from './context';
import { Controls } from './controls';
import { $, isFramed } from './dom';
import { GuideReader } from './guide-reader';
import { Gestures } from './gestures';
import { Layout } from './layout';
import { LayersMenu } from './layers-menu';
import { isWanted, lootName, lootView } from './loot-tab';
import { Overlay } from './overlay';
import { Panel } from './panel';
import { showPinCard } from './pin-card';
import { titleOf } from './pin-row';
import { showGroupCard, showPlaceCard } from './place-card';
import { SavedView } from './saved-view';
import { SearchBox } from './search-box';
import { Steps } from './steps';
import type { Toast } from './toast';
import { TrailBar } from './trail-bar';
import { VideoPlayer } from './video-player';

const CITY_VIEW = { x: 722, z: 706, d: 165, p: 1.02, yaw: 0.5 };
/** Guide pages link to one pin, or to everything a page is about. */
const PIN_LINK = /^#pin=([^,]+)$/;
const PAGE_LINK = /^#show=([\w-]+)$/;
const GUIDE_PAGE = /\/(guides|credits)\/(?:([\w-]+)\/)?/;
/** What a page is about, for naming it before it has loaded. */
function nameOfPage(address: string) {
  const [, folder, slug] = GUIDE_PAGE.exec(address) ?? [];
  const region = REGION_PAGES.findIndex((r) => r.slug === slug);
  const topic = GUIDE_TOPICS.find((t) => t.slug === slug);
  return topic?.name ?? REGIONS[region]?.name ?? (folder === 'credits' ? 'Credits' : 'Guide');
}
/** Share of the camera's distance that fits in the height of the screen. */
const VISIBLE = 0.63;
const PLACE_DISTANCE = [0, 620, 260, 160];

/** Puts the interface together and carries out what its parts ask for. */
export class App implements Actions {
  private readonly ui: Ui;
  private readonly overlay: Overlay;
  private readonly gestures: Gestures;
  private readonly controls: Controls;
  private readonly alignment: AlignmentCard;
  private readonly savedView: SavedView;
  private readonly reader: GuideReader;
  private readonly steps: Steps;
  private readonly panel: Panel;
  private awaitingSpot: ((at: Vec2) => void) | null = null;

  constructor(guide: Guide, maps: BaseMaps, renderer: MapRenderer, toast: Toast) {
    const layout = new Layout(renderer);
    this.ui = {
      guide,
      maps,
      renderer,
      toast,
      layout,
      card: new CardShell(layout),
      actions: this,
      selected: null,
    };
    this.gestures = new Gestures(this.ui, (at, isTouch) => this.tap(at, isTouch));
    this.overlay = new Overlay(this.ui, () => this.gestures.isActive, () => this.alignment?.isOpen ?? false); // prettier-ignore
    this.alignment = new AlignmentCard(this.ui, this.overlay);
    this.controls = new Controls(this.ui);
    this.savedView = new SavedView(guide, renderer);
    const panel = (this.panel = new Panel(this.ui));
    new LayersMenu(this.ui);
    new SearchBox(this.ui);
    const player = new VideoPlayer((message) => toast.notify(message));
    this.reader = new GuideReader({
      open: (address) => this.openGuide(address),
      close: () => this.closeGuide(),
      follow: (hash) => this.openLinked(hash),
      play: (address, title) => player.play(address, title),
      onTitle: (title) => this.steps.current.kind === 'guide' && this.steps.rename(title),
      toggleFound: (id) => this.toggleFound(id),
      found: () => guide.foundIds,
      onCover: (isCovered) => renderer.setPaused(isCovered),
    });
    let bar: TrailBar | null = null;
    this.steps = new Steps({
      arrive: (stop, keepsView) => this.arrive(stop, keepsView),
      facts: () =>
        this.steps.current.kind === 'guide'
          ? this.reader.isOpen
            ? { scroll: this.reader.scroll }
            : {}
          : { view: [renderer.goal.x, renderer.goal.z, renderer.goal.d] },
      onChange: () => bar?.refresh(),
    });
    bar = new TrailBar(this.steps);

    for (const event of ['progress', 'filters', 'frame'] as const)
      guide.events.on(event, () => {
        if (event !== 'frame') panel.render();
        if (event === 'progress') this.reader.showFound();
        this.controls.refresh();
        this.overlay.regroup();
      });
    maps.events.on('change', () => this.controls.refresh());
    maps.events.on('align', () => this.alignment.start());
  }

  async start() {
    const { guide, maps, renderer, layout } = this.ui;
    const { settings } = guide;
    const linked = location.hash;
    layout.toggle(layout.isPhone);
    renderer.setTime(settings.time);
    renderer.setStyle(settings.style);
    renderer.setFocus(settings.inside);
    renderer.start((seconds) => this.gestures.step(seconds), () => this.afterFrame()); // prettier-ignore
    renderer.home();
    if (settings.base) await maps.choose(settings.base);
    if (settings.mode === '3d') this.setMode('3d');
    if (!this.savedView.restore(true)) renderer.jump(renderer.goal);
    if (this.steps.resume()) this.arrive(this.steps.current, true);
    else this.steps.startWith(() => this.openFirst(linked));
    addEventListener('hashchange', () => {
      // Going back and forward changes the address too, and those steps are already taken care of.
      if (this.steps.isOurs) return;
      const typed = location.hash;
      this.steps.adopt();
      this.savedView.restore();
      this.openLinked(typed);
    });
    void guide.startSync();
  }
  /** Someone who came from a guide page of ours, opened on its own, gets a way back to it here. */
  private openFirst(hash: string) {
    const from = document.referrer;
    const pages = new URL('.', location.href).href;
    const isOurs = !isFramed() && hash && from.startsWith(pages) && GUIDE_PAGE.test(from);
    if (!isOurs) return this.openLinked(hash);
    const pin = PIN_LINK.exec(hash)?.[1];
    this.steps.visit({ kind: 'guide', id: from + (pin ? `#${pin}` : ''), title: nameOfPage(from) });
    this.steps.goOn();
    this.openLinked(hash);
  }
  private openGuide(address: string) {
    this.steps.whenSettled(() => {
      const title = nameOfPage(address);
      this.steps.visit({ kind: 'guide', id: address, title });
      this.reader.show(address, title);
    });
  }
  private toggleFound(id: string) {
    const { guide, card, selected } = this.ui;
    const pin = guide.find(id);
    // Tasks have no pin of their own, only a tick.
    if (!pin && !guide.tasks.some((t) => t.id === id)) return;
    guide.toggleDone(id);
    // Its card may be waiting under the guide.
    if (pin && card.isOpen && selected === pin) showPinCard(this.ui, pin, true);
  }
  /** Closing a guide leads to the map as it was, however many pages were read in between. */
  private closeGuide() {
    if (!this.reader.isOpen) return;
    const back = this.steps.stepsToMap;
    if (back) this.steps.go(-back, true);
    else {
      this.steps.clear();
      this.hideCard();
    }
    this.reader.hide();
  }
  /** Shows somewhere they've been before. */
  private arrive(stop: Stop, keepsView: boolean) {
    const { guide, renderer, card } = this.ui;
    if (stop.kind === 'guide') return this.reader.show(stop.id, stop.title, stop.scroll);
    this.reader.hide();
    const view = keepsView ? undefined : stop.view;
    const pins = stop.kind === 'pin' || stop.kind === 'group' ? stop.id.split(',').flatMap((id) => guide.find(id) ?? []) : []; // prettier-ignore
    if (stop.kind === 'place') this.showPlace(stop.id, !view);
    else if (stop.kind === 'group' && pins.length) this.showGroup(pins);
    else if (!pins.length) this.hideCard();
    else if (!card.isOpen || this.ui.selected !== pins[0]) this.showPin(pins[0], !view);
    if (view) renderer.fly({ x: view[0], z: view[1], d: view[2] });
    this.savedView.remember();
  }
  private openLinked(hash: string) {
    const id = PIN_LINK.exec(hash)?.[1];
    const pin = id && this.ui.guide.find(decodeURIComponent(id));
    if (pin) return this.openPin(pin);
    const slug = PAGE_LINK.exec(hash)?.[1];
    const chapter = Number(/^chapter-(\d)$/.exec(slug ?? '')?.[1]);
    if (chapter) return this.showChapter(chapter);
    const loot = WANTED.find((wanted) => slug === `loot-${wanted}`);
    if (loot) return this.openLoot(loot);
    const topic = GUIDE_TOPICS.find((t) => t.slug === slug);
    const region = REGIONS[REGION_PAGES.findIndex((r) => r.slug === slug)];
    if (!topic && !region) return;
    const { guide } = this.ui;
    this.steps.whenSettled(() => {
      this.steps.visit({ kind: 'show', id: slug!, title: topic?.name ?? region.name });
      this.reader.hide();
    });
    this.hideCard();
    if (guide.settings.inside) this.setInside(false);
    if (topic) guide.showOnly(topic.name, topic.categories);
    this.lookAt(guide.pins.filter((p) => guide.isShown(p) && (topic || region.places.has(p.place))));
  }
  /** Shows only what has to be done before one chapter ends, whatever chapter the player has set. */
  private showChapter(chapter: number) {
    const { guide } = this.ui;
    this.steps.whenSettled(() => {
      this.steps.visit({ kind: 'show', id: `chapter-${chapter}`, title: beforeEnd(chapter) });
      this.reader.hide();
    });
    this.hideCard();
    if (guide.settings.inside) this.setInside(false);
    guide.showWhere(beforeEnd(chapter), (p) => guide.closesIn(p, chapter), true);
    this.lookAt(guide.pins.filter((p) => guide.isShown(p)));
  }
  /** Ranks the places with one kind of loot in the panel, and leaves only those on the map. */
  openLoot(wanted: Wanted) {
    const { guide, layout } = this.ui;
    this.steps.whenSettled(() => {
      this.steps.visit({ kind: 'show', id: `loot-${wanted}`, title: lootName(wanted) });
      this.reader.hide();
    });
    this.hideCard();
    if (guide.settings.inside) this.setInside(false);
    this.panel.showLoot(wanted);
    const view = { ...lootView };
    guide.showWhere(lootName(wanted), (p) => isWanted(p, view) && !p.loot!.typical);
    this.fitShown();
    layout.toggle(false);
  }
  fitShown() {
    const { guide } = this.ui;
    this.lookAt(guide.pins.filter((p) => guide.isShown(p)));
  }
  /** Fits a set of pins into the part of the map that's free. */
  private lookAt(pins: Pin[]) {
    const { guide, renderer, layout } = this.ui;
    renderer.home();
    if (!pins.length) return;
    const at = pins.map((p) => guide.positionOf(p));
    const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const [width, height] = layout.free;
    const unitsPerPixel = Math.max((x1 - x0) / width, (y1 - y0) / height) * 1.2;
    const d = Math.max(90, (unitsPerPixel * renderer.size[1]) / VISIBLE);
    if (d < renderer.goal.d) renderer.fly({ x: (x0 + x1) / 2, z: (y0 + y1) / 2, d });
  }
  private afterFrame() {
    if (!this.overlay.update()) return;
    this.controls.update();
    this.savedView.remember();
  }

  private tap({ x, y }: ScreenPoint, isTouch: boolean) {
    const { renderer, guide } = this.ui;
    const at = renderer.groundAt(x, y);
    if (this.alignment.isOpen) return this.alignment.tap(at);
    if (this.awaitingSpot) {
      const then = this.awaitingSpot;
      this.stopAwaiting();
      return then(at);
    }
    if (this.overlay.openAt(x, y, isTouch)) return;
    const site = renderer.pickSite(x, y);
    const building = site && guide.find(site);
    if (building && guide.isShown(building)) this.openPin(building);
    else this.closeCard();
  }

  /* ── Actions ── */

  openPin(pin: Pin, fly = true) {
    this.visit({ kind: 'pin', id: pin.id, title: titleOf(this.ui, pin) }, () => this.showPin(pin, fly));
  }
  openPlace(key: string) {
    this.visit({ kind: 'place', id: key, title: (PLACES as Places)[key].name }, () => this.showPlace(key));
  }
  openGroup(pins: Pin[]) {
    const id = pins.map((p) => p.id).join(',');
    this.visit({ kind: 'group', id, title: `${pins.length} pins` }, () => this.showGroup(pins));
  }
  private visit(stop: Stop, show: () => void) {
    this.steps.whenSettled(() => {
      this.steps.visit(stop);
      this.reader.hide();
      show();
    });
  }
  private showPin(pin: Pin, fly = true) {
    const { guide, renderer, ui } = { ...this.ui, ui: this.ui };
    this.alignment.stop(true);
    ui.selected = pin;
    showPinCard(ui, pin);
    if (fly) {
      const [x, z] = guide.positionOf(pin);
      const closeUp = guide.settings.mode === '3d' && pin.interior ? 34 : 70;
      renderer.fly({ x, z, d: Math.min(renderer.goal.d, closeUp) });
    }
    this.overlay.regroup();
  }
  private showPlace(key: string, fly = true) {
    const { guide, renderer } = this.ui;
    this.ui.selected = null;
    showPlaceCard(this.ui, key);
    const [x, z] = guide.positionOfPlace(key);
    if (fly)
      renderer.fly({ x, z, d: Math.min(renderer.goal.d, PLACE_DISTANCE[(PLACES as Places)[key].tier]) });
    this.overlay.regroup();
  }
  private showGroup(pins: Pin[]) {
    this.ui.selected = null;
    showGroupCard(this.ui, pins);
    this.overlay.regroup();
  }
  openAlignment() {
    this.alignment.start();
  }
  openBackup() {
    this.ui.selected = null;
    showBackupCard(this.ui);
    this.overlay.regroup();
  }
  closeCard() {
    if (this.awaitingSpot) return this.stopAwaiting();
    if (this.alignment.isOpen) return this.alignment.stop();
    if (!this.hideCard()) return;
    // The card came off the bare map, so closing it is a step back there. From a guide, the way back to it stays.
    this.steps.whenSettled(() => {
      if (!['pin', 'place', 'group'].includes(this.steps.current.kind)) return;
      if (this.steps.before?.kind === 'map') this.steps.go(-1, true);
      else this.steps.clear();
    });
  }
  private hideCard() {
    if (!this.ui.card.isOpen) return false;
    this.ui.selected = null;
    this.ui.card.hide();
    this.overlay.regroup();
    return true;
  }

  setMode(mode: ViewMode, keepView = false) {
    const { guide, maps, renderer, toast } = this.ui;
    if (mode === '3d' && !maps.isDrawn) {
      maps.showDrawn();
      toast.notify("Your own images are flat, so 3D uses Afterglow's map");
    }
    const leavesInside = mode === '2d' && guide.settings.inside;
    guide.set({ mode, ...(leavesInside ? { inside: false } : {}) });
    if (leavesInside) renderer.setFocus(false);
    if (mode === '2d') renderer.fly(FLAT_VIEW);
    else renderer.fly(keepView ? { rise: 1 } : { p: 0.98, rise: 1, d: Math.min(renderer.goal.d, 1500) });
  }
  setTime(time: TimeOfDay) {
    this.ui.guide.set({ time });
    this.ui.renderer.setTime(time);
  }
  setInside(on: boolean) {
    const { guide, renderer, maps, toast } = this.ui;
    if (on) {
      if (!maps.isDrawn) {
        maps.showDrawn();
        toast.notify("Interiors are on Afterglow's own map");
      }
      if (guide.settings.mode !== '3d') this.setMode('3d');
      if (renderer.goal.d > 420) renderer.fly(CITY_VIEW);
    } else toast.notify('Showing all pins again');
    guide.set({ inside: on });
    renderer.setFocus(on);
  }

  askForSpot(message: string, then: (at: Vec2) => void) {
    const { layout, card, toast } = this.ui;
    this.awaitingSpot = then;
    $('#gl').classList.add('place');
    this.overlay.setVisible(false);
    if (layout.isPhone) card.hide();
    toast.notify(`${message}. Press Esc to cancel.`);
  }
  private stopAwaiting() {
    this.awaitingSpot = null;
    $('#gl').classList.remove('place');
    this.overlay.setVisible(true);
    this.ui.toast.clear();
  }
}
