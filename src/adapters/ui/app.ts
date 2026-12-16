import type { BaseMaps } from '../../application/base-maps';
import type { Guide } from '../../application/guide';
import {
  FLAT_VIEW,
  type MapRenderer,
  type ScreenPoint,
  type TimeOfDay,
  type ViewMode,
} from '../../application/ports';
import { PLACES } from '../../data/places';
import type { Vec2 } from '../../domain/geometry';
import type { Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import { AlignmentCard } from './alignment-card';
import { showBackupCard } from './backup-card';
import { CardShell } from './card-shell';
import type { Actions, Ui } from './context';
import { Controls } from './controls';
import { $ } from './dom';
import { Gestures } from './gestures';
import { Layout } from './layout';
import { LayersMenu } from './layers-menu';
import { Overlay } from './overlay';
import { Panel } from './panel';
import { showPinCard } from './pin-card';
import { showGroupCard, showPlaceCard } from './place-card';
import { SavedView } from './saved-view';
import { SearchBox } from './search-box';
import type { Toast } from './toast';

const CITY_VIEW = { x: 722, z: 706, d: 165, p: 1.02, yaw: 0.5 };
/** Guide pages link to a pin with this. */
const PIN_LINK = /^#pin=([^,]+)$/;
const PLACE_DISTANCE = [0, 620, 260, 160];

/** Puts the interface together and carries out what its parts ask for. */
export class App implements Actions {
  private readonly ui: Ui;
  private readonly overlay: Overlay;
  private readonly gestures: Gestures;
  private readonly controls: Controls;
  private readonly alignment: AlignmentCard;
  private readonly savedView: SavedView;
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
    const panel = new Panel(this.ui);
    new LayersMenu(this.ui);
    new SearchBox(this.ui);

    for (const event of ['progress', 'filters', 'frame'] as const)
      guide.events.on(event, () => {
        if (event !== 'frame') panel.render();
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
    else if (!settings.inside) await maps.comeBack();
    if (settings.mode === '3d') this.setMode('3d');
    if (!this.savedView.restore(true)) renderer.jump(renderer.goal);
    this.openLinked(linked);
    addEventListener('hashchange', () => this.openLinked(location.hash));
    void guide.startSync();
  }
  private openLinked(hash: string) {
    const id = PIN_LINK.exec(hash)?.[1];
    const pin = id && this.ui.guide.find(decodeURIComponent(id));
    if (pin) this.openPin(pin);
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
    const building = renderer.pickSite(x, y);
    if (building && guide.isShown(building)) this.openPin(building);
    else this.closeCard();
  }

  /* ── Actions ── */

  openPin(pin: Pin, fly = true) {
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
  openPlace(key: string) {
    const { guide, renderer } = this.ui;
    this.ui.selected = null;
    showPlaceCard(this.ui, key);
    const [x, z] = guide.positionOfPlace(key);
    renderer.fly({ x, z, d: Math.min(renderer.goal.d, PLACE_DISTANCE[(PLACES as Places)[key].tier]) });
    this.overlay.regroup();
  }
  openGroup(pins: Pin[]) {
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
    if (!this.ui.card.isOpen) return;
    this.ui.selected = null;
    this.ui.card.hide();
    this.overlay.regroup();
  }

  setMode(mode: ViewMode, keepView = false) {
    const { guide, maps, renderer, toast } = this.ui;
    if (mode === '3d' && !maps.canTilt) {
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
        maps.stepAside();
        toast.notify("Interiors are on Afterglow's own map");
      }
      if (guide.settings.mode !== '3d') this.setMode('3d');
      if (renderer.goal.d > 420) renderer.fly(CITY_VIEW);
    } else toast.notify('Showing all pins again');
    guide.set({ inside: on });
    renderer.setFocus(on);
    if (!on) void maps.comeBack();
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
